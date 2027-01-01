begin;
-- Índices de relaciones y búsqueda, sin permisos públicos.
create index if not exists products_brand_idx on public.products(brand);
create index if not exists products_category_idx on public.products(category);
create index if not exists product_channels_channel_idx on public.product_channels(channel_id,product_id);
create index if not exists orders_channel_idx on public.orders(channel);
create index if not exists order_items_product_idx on public.order_items(product_id);
create index if not exists order_items_variant_idx on public.order_items(variant_id);
create index if not exists orders_created_idx on public.orders(created_at desc);
create index if not exists orders_expiry_idx on public.orders(created_at) where channel='stock' and status='pendiente';
alter table public.products add column supplier_photo_url text check(supplier_photo_url is null or supplier_photo_url ~ '^https://chunchimayorista[.]com/wp-content/uploads/');
alter table public.orders add column request_key uuid unique, add column request_fingerprint text;
alter table public.orders drop constraint orders_status_check;
alter table public.orders add constraint orders_status_check check(status in ('pendiente','por-cotizar','cotizado','confirmado','cancelado'));

create table public.catalog_import_batches(token uuid primary key,payload jsonb not null,expires_at timestamptz not null);
create index catalog_batches_expiry_idx on public.catalog_import_batches(expires_at);
create table public.catalog_rate_limits(bucket text primary key,window_start timestamptz not null,hits int not null check(hits>=1));
create index catalog_rate_window_idx on public.catalog_rate_limits(window_start);
create table public.catalog_settings(key text primary key,value text not null);
create table public.catalog_admin_invites(email text primary key check(email=lower(email)));
alter table public.catalog_import_batches enable row level security;
alter table public.catalog_rate_limits enable row level security;
alter table public.catalog_settings enable row level security;
alter table public.catalog_admin_invites enable row level security;
revoke all on public.catalog_import_batches,public.catalog_rate_limits,public.catalog_settings,public.catalog_admin_invites from public,anon,authenticated;
grant all on public.catalog_import_batches,public.catalog_rate_limits,public.catalog_settings,public.catalog_admin_invites to service_role;

-- El servidor valida el usuario a través de Supabase Auth y vincula solo la invitación aprobada.
create function public.claim_catalog_admin(p_user uuid,p_verified_email text) returns boolean
language plpgsql set search_path=public,pg_temp as $$
begin
 if exists(select 1 from public.admins where user_id=p_user) then return true; end if;
 if p_verified_email is null or length(p_verified_email)>300 then return false; end if;
 delete from public.catalog_admin_invites where email=lower(trim(p_verified_email));
 if not found then return false; end if;
 insert into public.admins(user_id) values(p_user) on conflict do nothing;
 return true;
end;$$;

create function public.catalog_channels_json() returns jsonb language sql stable set search_path=public,pg_temp as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'markup',markup,'minimum',minimum,'active',active) order by case id when 'stock' then 1 when 'bajo-pedido' then 2 when 'emprendedor' then 3 else 4 end),'[]'::jsonb) from public.channels
$$;
create function public.catalog_product_json(p_id text) returns jsonb language sql stable set search_path=public,pg_temp as $$
 select jsonb_build_object('id',p.id,'name',p.name,'brand',p.brand,'category',p.category,'description',p.description,'image',coalesce(i.image,''),'active',p.active,'featured',p.featured,
 'channels',coalesce((select jsonb_agg(pc.channel_id) from public.product_channels pc where pc.product_id=p.id),'[]'::jsonb),
 'variants',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'sku',v.sku,'size',v.size,'color',v.color,'stock',v.stock,'costCents',v.cost_cents) order by v.sku) from public.product_variants v where v.product_id=p.id),'[]'::jsonb))
 from public.products p left join public.product_images i on i.product_id=p.id where p.id=p_id
$$;
create function public.read_catalog_page(p_channel text,p_page integer,p_limit integer,p_brand text,p_category text,p_section text,p_search text) returns jsonb
language sql stable set search_path=public,pg_temp as $$
 with eligible as materialized (
  select p.id,p.name,p.brand,p.category,p.featured from public.products p
  join public.product_channels pc on pc.product_id=p.id and pc.channel_id=p_channel
  where p.active and exists(select 1 from public.channels c where c.id=p_channel and c.active)
  and exists(select 1 from public.product_variants v where v.product_id=p.id and (p_channel<>'stock' or v.stock>0))
  and (p_section in ('Todos','Menudeo','Inicio','') or (p_section='Más vendidos' and p.featured) or (p_section<>'Más vendidos' and p.category=p_section))
 ), filtered as materialized (
  select e.* from eligible e where (p_brand='' or e.brand=p_brand) and (p_category='' or e.category=p_category)
   and (p_search='' or strpos(lower(e.name||' '||e.brand),lower(p_search))>0 or exists(select 1 from public.product_variants v where v.product_id=e.id and strpos(lower(v.sku),lower(p_search))>0))
 ), paged as (
  select * from filtered order by name,id limit greatest(1,least(p_limit,100)) offset (greatest(1,least(p_page,10000))-1)*greatest(1,least(p_limit,100))
 )
 select jsonb_build_object('channels',public.catalog_channels_json(),'products',coalesce((select jsonb_agg(public.catalog_product_json(id) order by name,id) from paged),'[]'::jsonb),'total',(select count(*) from filtered),
 'brands',coalesce((select jsonb_agg(brand order by brand) from (select distinct brand from eligible)b),'[]'::jsonb),
 'categories',coalesce((select jsonb_agg(category order by category) from (select distinct category from eligible)c),'[]'::jsonb))
$$;
create function public.read_catalog_selection(p_variants text[]) returns jsonb
language sql stable set search_path=public,pg_temp as $$
 select jsonb_build_object('channels',public.catalog_channels_json(),'products',coalesce((select jsonb_agg(public.catalog_product_json(product_id)) from (select distinct product_id from public.product_variants where id=any(p_variants)) p),'[]'::jsonb),'orders','[]'::jsonb)
$$;
create function public.import_catalog_drafts(p_payload jsonb) returns jsonb
language plpgsql set search_path=public,pg_temp as $$
declare p jsonb; inserted int:=0; skipped int:=0;
begin
 if jsonb_typeof(p_payload) is distinct from 'array' or jsonb_array_length(p_payload)>100 then raise exception 'Lote no válido'; end if;
 lock table public.products,public.product_variants,public.channels,public.product_channels in share row exclusive mode;
 for p in select value from jsonb_array_elements(p_payload) loop
  if exists(select 1 from public.products where id=p->>'id') or exists(select 1 from public.product_variants pv join jsonb_array_elements(p->'variants') v on (pv.id=v->>'id' or lower(pv.sku)=lower(v->>'sku'))) then skipped:=skipped+1;continue;end if;
  -- Nunca confiar en stock, estado o canales de una importación.
  p:=p||jsonb_build_object('active',false,'featured',false,'channels',jsonb_build_array('bajo-pedido','emprendedor','mayoreo'),'expectedStock','{}'::jsonb,
   'variants',(select jsonb_agg(v||jsonb_build_object('stock',0)) from jsonb_array_elements(p->'variants') v));
  perform public.save_catalog_product(p);
  if nullif(p->>'sourcePhotoUrl','') is not null then
   update public.products set supplier_photo_url=p->>'sourcePhotoUrl' where id=p->>'id';
  end if;
  inserted:=inserted+1;
 end loop;
 return jsonb_build_object('imported',inserted,'skipped',skipped);
end;$$;
create function public.set_catalog_active(p_ids text[],p_active boolean) returns integer
language plpgsql set search_path=public,pg_temp as $$
declare n integer;
begin
 if coalesce(cardinality(p_ids),0) not between 1 and 100 then raise exception 'Selección inválida';end if;
 lock table public.products,public.product_variants,public.channels,public.product_channels in share row exclusive mode;
 update public.products set active=p_active where id=any(p_ids) and active is distinct from p_active;
 get diagnostics n=row_count;return n;
end;$$;

create function public.allow_catalog_request(p_bucket text,p_limit int,p_seconds int) returns boolean
language plpgsql set search_path=public,pg_temp as $$
declare n integer; t timestamptz:=clock_timestamp();
begin
 if p_limit not between 1 and 1000 or p_seconds not between 1 and 86400 or length(p_bucket)>160 then raise exception 'Límite inválido';end if;
 delete from public.catalog_rate_limits where window_start<t-interval '1 day';
 insert into public.catalog_rate_limits(bucket,window_start,hits) values(p_bucket,t,1)
 on conflict(bucket) do update set hits=case when catalog_rate_limits.window_start<=t-make_interval(secs=>p_seconds) then 1 else least(catalog_rate_limits.hits+1,p_limit+1) end,
 window_start=case when catalog_rate_limits.window_start<=t-make_interval(secs=>p_seconds) then t else catalog_rate_limits.window_start end
 returning hits into n;
 return n<=p_limit;
end;$$;
create function public.catalog_order_json(p_code text) returns jsonb
language sql stable set search_path=public,pg_temp as $$
 select jsonb_build_object('code',o.code,'channel',o.channel,'channelName',o.channel_name,'createdAt',o.created_at,'status',o.status,'pieces',o.pieces,'markup',o.markup,'minimum',o.minimum,'totalCents',o.total_cents,
 'items',coalesce((select jsonb_agg(jsonb_build_object('variantId',l.variant_id,'productId',l.product_id,'sku',l.sku,'name',l.name,'size',l.size,'color',l.color,'quantity',l.quantity,'costCents',l.cost_cents,'unitPriceCents',l.unit_price_cents,'subtotalCents',l.subtotal_cents) order by l.sku) from public.order_items l where l.order_code=o.code),'[]'::jsonb))
 from public.orders o where o.code=p_code
$$;
create function public.find_catalog_request(p_key uuid,p_fingerprint text) returns jsonb
language plpgsql stable set search_path=public,pg_temp as $$
declare o public.orders%rowtype;
begin
 select * into o from public.orders where request_key=p_key;
 if not found then return null;end if;
 if o.request_fingerprint is distinct from p_fingerprint then raise exception 'Solicitud ya utilizada con otros productos';end if;
 return public.catalog_order_json(o.code);
end;$$;
create function public.place_catalog_order_once(p_payload jsonb,p_key uuid,p_fingerprint text) returns jsonb
language plpgsql set search_path=public,pg_temp as $$
declare existing jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_key::text,0));
 existing:=public.find_catalog_request(p_key,p_fingerprint);
 if existing is not null then return existing;end if;
 perform public.place_catalog_order(p_payload);
 update public.orders set request_key=p_key,request_fingerprint=p_fingerprint where code=p_payload->>'code';
 return public.catalog_order_json(p_payload->>'code');
end;$$;
create function public.expire_catalog_orders() returns integer
language plpgsql set search_path=public,pg_temp as $$
declare code_n text;n int:=0;
begin
 if not exists(select 1 from public.orders where channel='stock' and status='pendiente' and created_at<=now()-interval '24 hours') then return 0;end if;
 lock table public.products,public.product_variants,public.channels,public.product_channels in share row exclusive mode;
 for code_n in select code from public.orders where channel='stock' and status='pendiente' and created_at<=now()-interval '24 hours' for update loop
  perform public.cancel_catalog_order(code_n);n:=n+1;
 end loop;
 return n;
end;$$;
create function public.confirm_catalog_order(p_code text) returns void
language plpgsql set search_path=public,pg_temp as $$
begin
 update public.orders set status='confirmado' where code=p_code and status='pendiente' and (channel<>'stock' or created_at>now()-interval '24 hours');
 if not found then raise exception 'El pedido no está pendiente o venció';end if;
end;$$;
-- Toda función nueva es exclusiva del servidor.
revoke execute on function public.claim_catalog_admin(uuid,text),public.catalog_channels_json(),public.catalog_product_json(text),public.read_catalog_page(text,integer,integer,text,text,text,text),public.read_catalog_selection(text[]),public.import_catalog_drafts(jsonb),public.set_catalog_active(text[],boolean),public.allow_catalog_request(text,int,int),public.catalog_order_json(text),public.find_catalog_request(uuid,text),public.place_catalog_order_once(jsonb,uuid,text),public.expire_catalog_orders(),public.confirm_catalog_order(text) from public,anon,authenticated;
grant execute on function public.claim_catalog_admin(uuid,text),public.catalog_channels_json(),public.catalog_product_json(text),public.read_catalog_page(text,integer,integer,text,text,text,text),public.read_catalog_selection(text[]),public.import_catalog_drafts(jsonb),public.set_catalog_active(text[],boolean),public.allow_catalog_request(text,int,int),public.catalog_order_json(text),public.find_catalog_request(uuid,text),public.place_catalog_order_once(jsonb,uuid,text),public.expire_catalog_orders(),public.confirm_catalog_order(text) to service_role;
commit;
