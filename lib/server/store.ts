import "server-only";
import {randomBytes,randomInt} from "node:crypto";
import {mkdirSync,readFileSync,writeFileSync,renameSync,existsSync} from "node:fs";
import {join} from "node:path";
import type {State,Product,Channel,Order} from "../types";
import {demoMode,service} from "../supabase/server";
import {seed} from "./seed";
import {BusinessError,makeOrder,reserveStock,quoteOrder,cancelOrder,validateProduct,validateChannel} from "./domain";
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
 if(demoMode()){const state=localState();return includeOrders?state:{...state,orders:[]}}
 return rpc<State>("read_catalog_state",{include_orders:includeOrders});
}
function code(){const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";return "MZ-"+Array.from({length:5},()=>alphabet[randomInt(alphabet.length)]).join("")}
export async function placeOrder(channel:unknown,lines:unknown):Promise<Order>{
 if(demoMode()){
  const state=localState();let c=code();while(state.orders.some(o=>o.code===c))c=code();
  const order=makeOrder(state,channel,lines,c,new Date().toISOString());reserveStock(state,order);state.orders.unshift(order);save(state);return order;
 }
 const state=await readState();
 for(let attempt=0;attempt<4;attempt++){
  const order=makeOrder(state,channel,lines,code(),new Date().toISOString());
  const {error}=await service().rpc("place_catalog_order",{payload:order});
  if(!error)return order;
  if(error.code!=="23505"){console.error("[place order]",error.code);throw new BusinessError("El inventario o los precios cambiaron. Actualiza tu carrito e inténtalo de nuevo.");}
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
 if(demoMode()){
  const state=localState();const order=state.orders.find(o=>o.code===code);
  if(!order)throw new BusinessError("Pedido no encontrado.",404);
  const updated=action==="quote"?quoteOrder(order,markup):action==="cancel"?cancelOrder(state,code):null;
  if(!updated)throw new BusinessError("Acción inválida.");
  state.orders=state.orders.map(x=>x.code===code?updated:x);save(state);return updated;
 }
 const s=await readState(true),o=s.orders.find(o=>o.code===code);
 if(!o)throw new BusinessError("Pedido no encontrado.",404);
 if(action==="quote"){const updated=quoteOrder(o,markup);await rpc("quote_catalog_order",{payload:updated});return updated}
 if(action==="cancel"){await rpc("cancel_catalog_order",{order_code:code});return {...o,status:"cancelado"}}
 throw new BusinessError("Acción inválida.");
}

/** Prueba local: únicamente agrega borradores. No modifica registros previos ni inventario. */
export function importProductDrafts(drafts:Product[]):{imported:number;skipped:number}{
 if(!demoMode())throw new BusinessError("La importación de prueba está disponible únicamente en modo local.",403);
 if(!Array.isArray(drafts)||drafts.length>100)throw new BusinessError("Lote de importación no válido.");
 const products=drafts.map(p=>validateProduct({...p,active:false,featured:false,channels:["bajo-pedido","emprendedor","mayoreo"],variants:p.variants.map(v=>({...v,stock:0}))}));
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
