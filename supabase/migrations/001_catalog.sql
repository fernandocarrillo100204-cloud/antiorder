-- Ejecutar una vez en SQL Editor de un proyecto Supabase vacío.
begin;
create table public.brands (name text primary key check(length(name) between 1 and 200));
create table public.categories (name text primary key check(length(name) between 1 and 200));
create table public.channels (
 id text primary key check(id in ('stock','bajo-pedido','emprendedor','mayoreo')),
 name text not null, markup integer, minimum integer not null check(minimum between 1 and 10000),
 active boolean not null default true,
 check ((id='mayoreo' and markup is null) or (id<>'mayoreo' and markup is not null and markup between 0 and 10000))
);
insert into public.channels values ('stock','Stock',150,1,true),('bajo-pedido','Bajo pedido',125,3,true),('emprendedor','Paq. emprendedor',110,10,true),('mayoreo','Mayoreo',null,30,true);
create table public.products (
 id text primary key, name text not null, brand text not null references public.brands(name),
 category text not null references public.categories(name), description text not null default '',
 active boolean not null default true, featured boolean not null default false, supplier_sku text
);
create table public.product_images (product_id text primary key references public.products(id), image text not null);
create table public.product_channels (product_id text references public.products(id), channel_id text references public.channels(id), primary key(product_id,channel_id));
create table public.product_variants (
 id text primary key, product_id text not null references public.products(id),
 sku text not null, size text not null default '', color text not null default '',
 stock integer not null check(stock between 0 and 100000), cost_cents integer not null check(cost_cents between 1 and 100000000)
);
create unique index variants_sku_unique on public.product_variants(lower(sku));
create index variants_product_idx on public.product_variants(product_id);
create table public.orders (
 code text primary key check(code ~ '^MZ-[A-Z2-9]{5}$'), channel text not null references public.channels(id), channel_name text not null,
 created_at timestamptz not null, status text not null check(status in ('pendiente','por-cotizar','cotizado','cancelado')),
 pieces integer not null check(pieces>0), markup integer, minimum integer not null, total_cents bigint
);
create table public.order_items (
 order_code text references public.orders(code), variant_id text not null references public.product_variants(id),
 product_id text not null references public.products(id), sku text not null, name text not null,
 size text not null,color text not null, quantity integer not null check(quantity>0),
 cost_cents bigint not null,unit_price_cents bigint,subtotal_cents bigint,
 primary key(order_code,variant_id)
);
create table public.admins(user_id uuid primary key references auth.users(id) on delete cascade);
-- Sin acceso desde el navegador; todas las operaciones comerciales pasan por el servidor.
alter table public.brands enable row level security;
alter table public.categories enable row level security;
alter table public.channels enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.product_channels enable row level security;
alter table public.product_variants enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.admins enable row level security;
revoke all on table public.brands,public.categories,public.channels,public.products,public.product_images,public.product_channels,public.product_variants,public.orders,public.order_items,public.admins from anon, authenticated;
grant all on table public.brands,public.categories,public.channels,public.products,public.product_images,public.product_channels,public.product_variants,public.orders,public.order_items,public.admins to service_role;

create function public.read_catalog_state(include_orders boolean default false) returns jsonb
language sql stable set search_path=public,pg_temp as $$
select jsonb_build_object(
 'channels',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'markup',markup,'minimum',minimum,'active',active) order by case id when 'stock' then 1 when 'bajo-pedido' then 2 when 'emprendedor' then 3 else 4 end) from public.channels),'[]'::jsonb),
 'products',coalesce((select jsonb_agg(jsonb_build_object(
   'id',p.id,'name',p.name,'brand',p.brand,'category',p.category,'description',p.description,
   'image',coalesce(i.image,''),'active',p.active,'featured',p.featured,'supplierSku',p.supplier_sku,
   'channels',coalesce((select jsonb_agg(pc.channel_id) from public.product_channels pc where pc.product_id=p.id),'[]'::jsonb),
   'variants',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'sku',v.sku,'size',v.size,'color',v.color,'stock',v.stock,'costCents',v.cost_cents) order by v.sku) from public.product_variants v where v.product_id=p.id),'[]'::jsonb)
 ) order by p.name) from public.products p left join public.product_images i on i.product_id=p.id),'[]'::jsonb),
 'orders',case when include_orders then coalesce((select jsonb_agg(jsonb_build_object(
   'code',o.code,'channel',o.channel,'channelName',o.channel_name,'createdAt',o.created_at,'status',o.status,
   'pieces',o.pieces,'markup',o.markup,'minimum',o.minimum,'totalCents',o.total_cents,
   'items',coalesce((select jsonb_agg(jsonb_build_object('variantId',l.variant_id,'productId',l.product_id,'sku',l.sku,'name',l.name,'size',l.size,'color',l.color,
    'quantity',l.quantity,'costCents',l.cost_cents,'unitPriceCents',l.unit_price_cents,'subtotalCents',l.subtotal_cents) order by l.sku) from public.order_items l where l.order_code=o.code),'[]'::jsonb)
 ) order by o.created_at desc) from public.orders o),'[]'::jsonb) else '[]'::jsonb end
);
$$;

create function public.save_catalog_product(payload jsonb) returns void language plpgsql set search_path=public,pg_temp as $$
declare p_id text := payload->>'id'; v jsonb; cid text;
begin
 lock table public.products,public.product_variants,public.channels,public.product_channels in share row exclusive mode;
 if exists(select 1 from public.product_variants pv where pv.product_id=p_id and pv.stock is distinct from (payload->'expectedStock'->>pv.id)::integer) then raise exception 'El inventario fue modificado';end if;
 -- No borrar variantes con historial. Se puede editar inventario o desactivar producto.
 if exists(select 1 from public.product_variants pv where pv.product_id=p_id and not exists(select 1 from jsonb_array_elements(payload->'variants') j where j->>'id'=pv.id)) then raise exception 'No eliminar variantes existentes'; end if;
 insert into public.brands(name) values(payload->>'brand') on conflict do nothing;
 insert into public.categories(name) values(payload->>'category') on conflict do nothing;
 insert into public.products(id,name,brand,category,description,active,featured,supplier_sku)
 values(p_id,payload->>'name',payload->>'brand',payload->>'category',payload->>'description',(payload->>'active')::boolean,(payload->>'featured')::boolean,payload->>'supplierSku')
 on conflict(id) do update set name=excluded.name,brand=excluded.brand,category=excluded.category,description=excluded.description,active=excluded.active,featured=excluded.featured;
 insert into public.product_images values(p_id,payload->>'image') on conflict(product_id) do update set image=excluded.image;
 delete from public.product_channels where product_id=p_id;
 for cid in select jsonb_array_elements_text(payload->'channels') loop insert into public.product_channels values(p_id,cid);end loop;
 for v in select jsonb_array_elements(payload->'variants') loop
  if exists(select 1 from public.product_variants where id=v->>'id' and product_id<>p_id) then raise exception 'Variante de otro producto';end if;
  insert into public.product_variants(id,product_id,sku,size,color,stock,cost_cents)
  values(v->>'id',p_id,v->>'sku',v->>'size',v->>'color',(v->>'stock')::integer,(v->>'costCents')::integer)
  on conflict(id) do update set sku=excluded.sku,size=excluded.size,color=excluded.color,stock=excluded.stock,cost_cents=excluded.cost_cents;
 end loop;
end;$$;

create function public.save_catalog_channel(payload jsonb) returns void language plpgsql set search_path=public,pg_temp as $$
begin
 lock table public.products,public.product_variants,public.channels,public.product_channels in share row exclusive mode;
 update public.channels set name=payload->>'name',markup=(payload->>'markup')::integer,minimum=(payload->>'minimum')::integer,active=(payload->>'active')::boolean where id=payload->>'id';
end;$$;

create function public.place_catalog_order(payload jsonb) returns void language plpgsql set search_path=public,pg_temp as $$
declare c public.channels%rowtype; v public.product_variants%rowtype; p public.products%rowtype; line jsonb; quantity_n integer; pieces_n integer:=0; total_n bigint:=0; unit_n bigint; subtotal_n bigint;
begin
 -- Serializa confirmaciones con cambios de inventario/precio y verifica los datos congelados.
 lock table public.products,public.product_variants,public.channels,public.product_channels in share row exclusive mode;
 select * into c from public.channels where id=payload->>'channel' and active;
 if not found or c.minimum<>(payload->>'minimum')::integer or c.name<>payload->>'channelName' or c.markup is distinct from (payload->>'markup')::integer then raise exception 'Canal modificado';end if;
 if jsonb_array_length(payload->'items')=0 or jsonb_array_length(payload->'items')>200 then raise exception 'Detalle invalido';end if;
 insert into public.orders(code,channel,channel_name,created_at,status,pieces,markup,minimum,total_cents)
 values(payload->>'code',c.id,c.name,(payload->>'createdAt')::timestamptz,case when c.id='mayoreo' then 'por-cotizar' else 'pendiente' end,(payload->>'pieces')::integer,c.markup,c.minimum,case when c.id='mayoreo' then null else (payload->>'totalCents')::bigint end);
 for line in select jsonb_array_elements(payload->'items') loop
  select * into v from public.product_variants where id=line->>'variantId';
  if not found then raise exception 'Variante inexistente';end if;
  select * into p from public.products where id=v.product_id and active;
  if not found or not exists(select 1 from public.product_channels where product_id=p.id and channel_id=c.id) then raise exception 'Producto no disponible';end if;
  quantity_n:=(line->>'quantity')::integer;
  if quantity_n not between 1 and 1000 or v.cost_cents<>(line->>'costCents')::integer or v.sku<>line->>'sku' or p.name<>line->>'name' or v.size<>line->>'size' or v.color<>line->>'color' then raise exception 'Datos modificados';end if;
  if c.id='stock' then
    if v.stock<quantity_n then raise exception 'Existencias insuficientes';end if;
    update public.product_variants set stock=stock-quantity_n where id=v.id;
  end if;
  if c.id='mayoreo' then unit_n:=null;subtotal_n:=null;
  else unit_n:=round(v.cost_cents::numeric*(100+c.markup)/100);subtotal_n:=unit_n*quantity_n;
    if unit_n is distinct from (line->>'unitPriceCents')::bigint or subtotal_n is distinct from (line->>'subtotalCents')::bigint then raise exception 'Precio modificado';end if;
    total_n:=total_n+subtotal_n;
  end if;
  pieces_n:=pieces_n+quantity_n;
  insert into public.order_items(order_code,variant_id,product_id,sku,name,size,color,quantity,cost_cents,unit_price_cents,subtotal_cents)
  values(payload->>'code',v.id,p.id,v.sku,p.name,v.size,v.color,quantity_n,v.cost_cents,unit_n,subtotal_n);
 end loop;
 if pieces_n<c.minimum or pieces_n<>(payload->>'pieces')::integer or (c.id<>'mayoreo' and total_n is distinct from (payload->>'totalCents')::bigint) then raise exception 'Pedido no valido';end if;
end;$$;

create function public.quote_catalog_order(payload jsonb) returns void language plpgsql set search_path=public,pg_temp as $$
declare o public.orders%rowtype; m integer; total_n bigint;
begin
 select * into o from public.orders where code=payload->>'code' for update;
 if not found or o.channel<>'mayoreo' or o.status<>'por-cotizar' then raise exception 'No se puede cotizar';end if;
 m:=(payload->>'markup')::integer;
 if m is null or m not between 0 and 10000 then raise exception 'Porcentaje invalido';end if;
 update public.order_items set unit_price_cents=round(cost_cents::numeric*(100+m)/100),subtotal_cents=round(cost_cents::numeric*(100+m)/100)*quantity where order_code=o.code;
 select sum(subtotal_cents) into total_n from public.order_items where order_code=o.code;
 update public.orders set status='cotizado',markup=m,total_cents=total_n where code=o.code;
end;$$;

create function public.cancel_catalog_order(order_code text) returns void language plpgsql set search_path=public,pg_temp as $$
declare o public.orders%rowtype; line public.order_items%rowtype;
begin
 lock table public.products,public.product_variants,public.channels,public.product_channels in share row exclusive mode;
 select * into o from public.orders where code=$1 for update;
 if not found or o.status='cancelado' then raise exception 'Pedido no disponible';end if;
 if o.channel='stock' then
  for line in select * from public.order_items where order_items.order_code=o.code loop
   update public.product_variants set stock=stock+line.quantity where id=line.variant_id;
  end loop;
 end if;
 update public.orders set status='cancelado' where code=o.code;
end;$$;

revoke execute on function public.read_catalog_state(boolean),public.save_catalog_product(jsonb),public.save_catalog_channel(jsonb),public.place_catalog_order(jsonb),public.quote_catalog_order(jsonb),public.cancel_catalog_order(text) from public,anon,authenticated;
grant execute on function public.read_catalog_state(boolean),public.save_catalog_product(jsonb),public.save_catalog_channel(jsonb),public.place_catalog_order(jsonb),public.quote_catalog_order(jsonb),public.cancel_catalog_order(text) to service_role;
-- Únicamente fotografías; nunca subir documentos confidenciales.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('product-images','product-images',true,4000000,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
commit;
