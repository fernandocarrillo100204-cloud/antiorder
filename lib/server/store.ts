import "server-only";
import {randomBytes,randomInt,randomUUID,createHash} from "node:crypto";
import {mkdirSync,readFileSync,writeFileSync,renameSync,existsSync} from "node:fs";
import {join} from "node:path";
import type {State,Product,Channel,Order,CatalogPage} from "../types";
import {demoMode,service} from "../supabase/server";
import {seed} from "./seed";
import {BusinessError,makeOrder,reserveStock,quoteOrder,cancelOrder,validateProduct,validateChannel,normalizeLines,publicCatalog,channelFor} from "./domain";
const dir=join(process.cwd(),".demo");
const path=join(dir,"store.json");
export function demoDir(){mkdirSync(dir,{recursive:true});return dir}
function localState():State{
 demoDir();
 if(!existsSync(path)){save(seed())}
 return JSON.parse(readFileSync(path,"utf8"));
}
function save(state:State){const tmp=path+"."+randomBytes(6).toString("hex");writeFileSync(tmp,JSON.stringify(state,null,2),{mode:0o600});renameSync(tmp,path)}
async function rpc<T>(name:string,args:Record<string,unknown>={}):Promise<T>{
 const {data,error}=await service().rpc(name,args);
 if(error){console.error("[database]",name,error.code);if(error.code==="P0001"||error.code==="23505")throw new BusinessError("Los datos cambiaron o el SKU ya existe. Actualiza e inténtalo de nuevo.");
 throw new Error("No fue posible consultar la base de datos.")}
 return data as T;
}
export async function readState(includeOrders=false):Promise<State>{
 if(demoMode()){if(includeOrders)await expireOrders();const state=localState();return includeOrders?state:{...state,orders:[]}}
 if(includeOrders)await expireOrders();
 return rpc<State>("read_catalog_state",{include_orders:includeOrders});
}
function code(){const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";return "MZ-"+Array.from({length:5},()=>alphabet[randomInt(alphabet.length)]).join("")}
const localRequests=new Map<string,{hash:string;code:string}>();
function validRequestKey(raw:unknown):string{
 if(raw===undefined||raw===null)return randomUUID();
 if(typeof raw!=="string"||!(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw)))throw new BusinessError("Identificador de pedido no válido.");
 return raw;
}
export async function expireOrders(){
 if(demoMode()){
  const state=localState();let changed=false;
  for(const o of state.orders)if(o.channel==="stock"&&o.status==="pendiente"&&Date.parse(o.createdAt)<=Date.now()-86400000){cancelOrder(state,o.code);changed=true}
  if(changed)save(state);return;
 }
 await rpc<number>("expire_catalog_orders");
}
export async function readCartState(raw:unknown):Promise<State>{
 const lines=normalizeLines(raw);
 if(demoMode()){await expireOrders();return readState()}
 await expireOrders();return rpc<State>("read_catalog_selection",{p_variants:lines.map(l=>l.variantId)});
}
export async function readChannels():Promise<Channel[]>{
 return demoMode()?localState().channels:rpc<Channel[]>("catalog_channels_json");
}
export async function readCatalogPage(channel:unknown,page:number,brand:string,category:string,section:string,search:string):Promise<CatalogPage>{
 const pageSize=48;
 if(channel==="stock")await expireOrders();
 let state:State, total:number, brands:string[],categories:string[];
 if(demoMode()){
  const s=await readState();const all=publicCatalog(s,channel).filter(p=>section==="Todos"||section==="Inicio"||section==="Menudeo"||(section==="Más vendidos"?p.featured:p.category===section));
  brands=[...new Set(all.map(p=>p.brand))].sort();categories=[...new Set(all.map(p=>p.category))].sort();
  const filtered=all.filter(p=>(!brand||p.brand===brand)&&(!category||p.category===category)&&(!search||(p.name+" "+p.brand+" "+p.variants.map(v=>v.sku).join(" ")).toLowerCase().includes(search.toLowerCase())));
  total=filtered.length;state={...s,products:s.products.filter(p=>filtered.slice((page-1)*pageSize,page*pageSize).some(x=>x.id===p.id))};
 }else{
  const r=await rpc<{channels:Channel[];products:Product[];total:number;brands:string[];categories:string[]}>("read_catalog_page",{p_channel:channel,p_page:page,p_limit:pageSize,p_brand:brand,p_category:category,p_section:section,p_search:search});
  state={channels:r.channels,products:r.products,orders:[]};total=r.total;brands=r.brands;categories=r.categories;
 }
 const c=channelFor(state,channel);const channels=state.channels.filter(c=>c.active).map(c=>({id:c.id,name:c.name,minimum:c.minimum}));
 return {channels,channel:{id:c.id,name:c.name,minimum:c.minimum},products:publicCatalog(state,channel),total,page,pageSize,brands,categories};
}
export async function placeOrder(channel:unknown,lines:unknown,requestId?:unknown):Promise<Order>{
 const key=validRequestKey(requestId),normalized=normalizeLines(lines).sort((a,b)=>a.variantId.localeCompare(b.variantId));
 const hash=createHash("sha256").update(JSON.stringify({channel,lines:normalized})).digest("hex");
 await expireOrders();
 if(demoMode()){
  const state=localState(),previous=localRequests.get(key);
  if(previous){if(previous.hash!==hash)throw new BusinessError("Identificador ya utilizado con otro carrito.",409);const o=state.orders.find(o=>o.code===previous.code);if(o)return o}
  let c=code();while(state.orders.some(o=>o.code===c))c=code();
  const order=makeOrder(state,channel,normalized,c,new Date().toISOString());reserveStock(state,order);state.orders.unshift(order);save(state);localRequests.set(key,{hash,code:order.code});if(localRequests.size>10000)localRequests.delete(localRequests.keys().next().value!);return order;
 }
 const lookup=()=>rpc<Order|null>("find_catalog_request",{p_key:key,p_fingerprint:hash});
 const previous=await lookup();if(previous)return previous;
 for(let attempt=0;attempt<4;attempt++){
  try{
   const state=await rpc<State>("read_catalog_selection",{p_variants:normalized.map(l=>l.variantId)});
   const order=makeOrder(state,channel,normalized,code(),new Date().toISOString());
   const {data,error}=await service().rpc("place_catalog_order_once",{p_payload:order,p_key:key,p_fingerprint:hash});
   if(!error)return data as Order;
   const retry=await lookup();if(retry)return retry;
   if(error.code!=="23505")throw new BusinessError("El inventario o los precios cambiaron. Actualiza tu carrito e inténtalo de nuevo.");
  }catch(e){const retry=await lookup();if(retry)return retry;throw e}
 }
 throw new Error("No fue posible generar el código.");
}
export async function updateProduct(raw:unknown):Promise<Product>{
 const p=validateProduct(raw);
 const expectedStock=(raw as {expectedStock?:Record<string,number>}).expectedStock||{};
 if(demoMode()){
  const s=localState();const old=s.products.find(x=>x.id===p.id);
  if(s.products.some(x=>x.id!==p.id&&x.variants.some(v=>p.variants.some(y=>y.id===v.id||y.sku.toUpperCase()===v.sku.toUpperCase()))))throw new BusinessError("Ya existe el SKU o identificador.");
  if(old?.variants.some(v=>expectedStock[v.id]!==v.stock))throw new BusinessError("El inventario cambió mientras editabas. Cierra y actualiza el panel.",409);
  if(old?.variants.some(v=>!p.variants.some(x=>x.id===v.id)))throw new BusinessError("No puedes eliminar variantes existentes; deja su stock en cero.");
  s.products=s.products.filter(x=>x.id!==p.id);s.products.unshift(p);save(s);return p;
 }
 await rpc("save_catalog_product",{payload:{...p,expectedStock}});return p;
}
export async function updateChannel(raw:unknown):Promise<Channel>{
 const c=validateChannel(raw);
 if(demoMode()){const s=localState();s.channels=s.channels.map(x=>x.id===c.id?c:x);save(s);return c;}
 await rpc("save_catalog_channel",{payload:c});return c;
}
export async function modifyOrder(code:string,action:unknown,markup:unknown):Promise<Order>{
 await expireOrders();
 if(demoMode()){
  const state=localState();const order=state.orders.find(o=>o.code===code);
  if(!order)throw new BusinessError("Pedido no encontrado.",404);
  const updated=action==="quote"?quoteOrder(order,markup):action==="cancel"?cancelOrder(state,code):action==="confirm"&&order.status==="pendiente"?{...order,status:"confirmado" as const}:null;
  if(!updated)throw new BusinessError("Acción inválida.");
  state.orders=state.orders.map(x=>x.code===code?updated:x);save(state);return updated;
 }
 const o=await rpc<Order|null>("catalog_order_json",{p_code:code});
 if(!o)throw new BusinessError("Pedido no encontrado.",404);
 if(action==="confirm"){await rpc("confirm_catalog_order",{p_code:code});return {...o,status:"confirmado"}}
 if(action==="quote"){const updated=quoteOrder(o,markup);await rpc("quote_catalog_order",{payload:updated});return updated}
 if(action==="cancel"){await rpc("cancel_catalog_order",{order_code:code});return {...o,status:"cancelado"}}
 throw new BusinessError("Acción inválida.");
}

/** Prueba local: únicamente agrega borradores. No modifica registros previos ni inventario. */
export async function importProductDrafts(drafts:Product[]):Promise<{imported:number;skipped:number}>{
 if(!Array.isArray(drafts)||drafts.length>100)throw new BusinessError("Lote de importación no válido.");
 const products=drafts.map(p=>validateProduct({...p,active:false,featured:false,channels:["bajo-pedido","emprendedor","mayoreo"],variants:p.variants.map(v=>({...v,stock:0}))}));
 if(!demoMode())return rpc<{imported:number;skipped:number}>("import_catalog_drafts",{p_payload:products});
 const state=localState(),existingSkus=new Set(state.products.flatMap(p=>p.variants.map(v=>v.sku.toUpperCase()))),existingIds=new Set(state.products.map(p=>p.id)),added:Product[]=[];
 for(const product of products){
  const skus=product.variants.map(v=>v.sku.toUpperCase());
  if(existingIds.has(product.id)||skus.some(s=>existingSkus.has(s)))continue;
  existingIds.add(product.id);for(const sku of skus)existingSkus.add(sku);
  added.push(product);
 }
 if(added.length){state.products.unshift(...added);save(state);}
 return {imported:added.length,skipped:products.length-added.length};
}

export function selectedProductIds(raw:unknown):string[]{
 if(!Array.isArray(raw)||raw.length<1||raw.length>100||raw.some(x=>typeof x!=="string"||!x||x.length>100))throw new BusinessError("Selecciona entre 1 y 100 productos.");
 return [...new Set(raw as string[])];
}
export async function bulkActive(raw:unknown,active:unknown){
 const ids=selectedProductIds(raw);if(typeof active!=="boolean")throw new BusinessError("Estado no válido.");
 if(!demoMode())return rpc<number>("set_catalog_active",{p_ids:ids,p_active:active});
 const state=localState();let count=0;
 for(const p of state.products)if(ids.includes(p.id)&&p.active!==active){p.active=active;count++}
 if(count)save(state);return count;
}
export async function getWhatsappNumber(){
 const phone=(process.env.WHATSAPP_NUMBER||"").replace(/\D/g,"");if(phone||demoMode())return phone;
 const {data,error}=await service().from("catalog_settings").select("value").eq("key","whatsapp_number").maybeSingle();
 if(error)throw new Error("No se pudo consultar la configuración de WhatsApp.");
 return (data?.value||"").replace(/\D/g,"");
}
export async function missingPhotoSources(ids:string[]):Promise<{id:string;url:string}[]>{
 if(demoMode())return localState().products.flatMap(p=>ids.includes(p.id)&&!p.image&&p.sourcePhotoUrl?[{id:p.id,url:p.sourcePhotoUrl}]:[]);
 const s=service(),{data,error}=await s.from("products").select("id,supplier_photo_url,product_images(image)").in("id",ids);
 if(error)throw new Error("No se pudieron consultar las referencias de imagen.");
 return (data||[]).flatMap(p=>{const images=p.product_images as unknown;const image=Array.isArray(images)?images[0]?.image:(images as {image?:string}|null)?.image;return !image&&p.supplier_photo_url?[{id:p.id,url:p.supplier_photo_url}]:[]});
}
export async function setMissingPhoto(id:string,image:string):Promise<boolean>{
 if(demoMode()){const state=localState(),p=state.products.find(x=>x.id===id);if(!p||p.image)return false;p.image=image;save(state);return true}
 const {data,error}=await service().from("product_images").update({image}).eq("product_id",id).eq("image","").select("product_id");if(error)throw new Error("No se pudo guardar la fotografía.");return !!data?.length;
}
export async function allowRequest(bucket:string,limit:number,seconds:number):Promise<boolean>{
 if(demoMode())return true;return rpc<boolean>("allow_catalog_request",{p_bucket:bucket,p_limit:limit,p_seconds:seconds});
}
