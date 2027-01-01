import type { CartLine, CartPreview, Channel, ChannelId, Order, Product, PublicProduct, State } from "../types.ts";
export const CHANNEL_IDS: ChannelId[] = ["stock","bajo-pedido","emprendedor","mayoreo"];
export class BusinessError extends Error { status:number; constructor(message:string,status=400){super(message);this.status=status} }
export function integer(x:unknown,min:number,max:number,label:string):number {
 if(typeof x!=="number"||!Number.isSafeInteger(x)||x<min||x>max) throw new BusinessError(label+" no válido.");
 return x;
}
export function channelFor(state:State,id:unknown):Channel {
 const c=state.channels.find(c=>c.id===id && c.active);
 if(!c) throw new BusinessError("El canal no está disponible.");
 return c;
}
export function price(cost:number,markup:number){return Math.round(cost*(100+markup)/100)}
export function publicCatalog(state:State,id:unknown):PublicProduct[]{
 const c=channelFor(state,id);
 return state.products.filter(p=>p.active&&p.channels.includes(c.id)).map(p=>({
  id:p.id,name:p.name,brand:p.brand,category:p.category,description:p.description,image:p.image,featured:p.featured,
  variants:p.variants.filter(v=>c.id!=="stock"||v.stock>0).map(v=>({
   id:v.id,sku:v.sku,size:v.size,color:v.color,stock:v.stock,
   ...(c.id==="mayoreo"?{}:{priceCents:price(v.costCents,c.markup!)})
  }))
 })).filter(p=>p.variants.length>0)
}
export function normalizeLines(raw:unknown):CartLine[]{
 if(!Array.isArray(raw)||raw.length>200)throw new BusinessError("Carrito no válido.");
 const map=new Map<string,number>();
 for(const l of raw){if(!l||typeof l.variantId!=="string"||l.variantId.length>100)throw new BusinessError("Variante no válida.");
  const qty=integer(l.quantity,1,1000,"Cantidad");
  map.set(l.variantId,integer((map.get(l.variantId)||0)+qty,1,1000,"Cantidad acumulada"));
 }
 return [...map].map(([variantId,quantity])=>({variantId,quantity}));
}
export function preview(state:State,id:unknown,raw:unknown):CartPreview {
 const c=channelFor(state,id), lines=normalizeLines(raw);
 const result:CartPreview["lines"]=lines.map(l=>{
  const p=state.products.find(p=>p.active&&p.channels.includes(c.id)&&p.variants.some(v=>v.id===l.variantId));
  const v=p?.variants.find(v=>v.id===l.variantId);
  if(!p||!v)throw new BusinessError("Un producto ya no está disponible. Actualiza tu carrito.");
  if(c.id==="stock"&&l.quantity>v.stock)throw new BusinessError("Existencias insuficientes para "+p.name+".");
  const monetary=c.id==="mayoreo"?{}:{unitPriceCents:price(v.costCents,c.markup!),subtotalCents:price(v.costCents,c.markup!)*l.quantity};
  return {variantId:v.id,sku:v.sku,name:p.name,size:v.size,color:v.color,image:p.image,quantity:l.quantity,...(c.id==="stock"?{available:v.stock}:{}),...monetary}
 });
 const pieces=result.reduce((a,l)=>a+l.quantity,0);
 return {pieces,minimum:c.minimum,ready:pieces>=c.minimum,lines:result,...(c.id==="mayoreo"?{}:{totalCents:result.reduce((a,l)=>a+l.subtotalCents!,0)})}
}
export function makeOrder(state:State,id:unknown,raw:unknown,code:string,createdAt:string):Order {
 const c=channelFor(state,id), p=preview(state,id,raw);
 if(!p.ready)throw new BusinessError("El pedido requiere al menos "+c.minimum+" piezas.");
 return {code,channel:c.id,channelName:c.name,createdAt,status:c.id==="mayoreo"?"por-cotizar":"pendiente",pieces:p.pieces,markup:c.id==="mayoreo"?null:c.markup,minimum:c.minimum,totalCents:p.totalCents??null,items:p.lines.map(l=>{
   const product=state.products.find(p=>p.variants.some(v=>v.id===l.variantId))!;
   const v=product.variants.find(v=>v.id===l.variantId)!;
   return {variantId:l.variantId,productId:product.id,sku:l.sku,name:l.name,size:l.size,color:l.color,quantity:l.quantity,costCents:v.costCents,unitPriceCents:l.unitPriceCents??null,subtotalCents:l.subtotalCents??null};
 })}
}
export function reserveStock(state:State,order:Order){
 if(order.channel!=="stock")return;
 for(const item of order.items){
  const v=state.products.find(p=>p.id===item.productId)?.variants.find(v=>v.id===item.variantId);
  if(!v||v.stock<item.quantity)throw new BusinessError("No quedan suficientes piezas.");
  v.stock-=item.quantity;
 }
}
export function quoteOrder(order:Order,markup:unknown):Order{
 if(order.channel!=="mayoreo"||order.status!=="por-cotizar")throw new BusinessError("Este pedido no admite una nueva cotización.");
 const m=integer(markup,0,10000,"Porcentaje");
 const items=order.items.map(l=>{const unitPriceCents=price(l.costCents,m);return {...l,unitPriceCents,subtotalCents:unitPriceCents*l.quantity}});
 return {...order,markup:m,items,totalCents:items.reduce((a,l)=>a+l.subtotalCents,0),status:"cotizado"};
}
export function cancelOrder(state:State,code:string):Order {
 const o=state.orders.find(x=>x.code===code);
 if(!o||o.status==="cancelado")throw new BusinessError("No se puede cancelar este pedido.");
 if(o.channel==="stock")for(const item of o.items){
  const v=state.products.find(p=>p.id===item.productId)?.variants.find(v=>v.id===item.variantId);
  if(v)v.stock+=item.quantity;
 }
 o.status="cancelado";return o;
}
export function normalizePhotoReference(value:unknown):string|undefined{
 if(typeof value!=="string"||value.length>2000)return;
 try{const u=new URL(value);if(u.hostname!=="chunchimayorista.com"||u.port||u.username||u.password||!["http:","https:"].includes(u.protocol)||!u.pathname.startsWith("/wp-content/uploads/"))return;u.protocol="https:";u.hash="";return u.href;}catch{return}
}
export function validateProduct(raw:unknown):Product {
 const p=raw as Product;
 if(!p||typeof p!=="object")throw new BusinessError("Producto no válido.");
 const str=(x:unknown,label:string,max=200,optional=false)=>{if(typeof x!=="string"||x.length>max||(!optional&&!x.trim()))throw new BusinessError(label+" no válido.");return x.trim()};
 const id=str(p.id,"ID",100),name=str(p.name,"Nombre"),brand=str(p.brand,"Marca"),category=str(p.category,"Categoría"),description=str(p.description,"Descripción",1000,true),image=str(p.image,"Foto",2000,true);
 if(image&&!image.startsWith("/api/imagenes/")&&!image.startsWith("/products/")&&!/^https:\/\/[^\s]+\/storage\/v1\/object\/public\/product-images\//.test(image))throw new BusinessError("Sube una fotografía desde el panel.");
 if(!Array.isArray(p.channels)||!p.channels.length||p.channels.some(c=>!CHANNEL_IDS.includes(c)))throw new BusinessError("Selecciona los canales.");
 if(!Array.isArray(p.variants)||!p.variants.length||p.variants.length>100)throw new BusinessError("Agrega al menos una variante.");
 const variants=p.variants.map(v=>({id:str(v.id,"ID variante",100),sku:str(v.sku,"SKU",100),size:str(v.size,"Talla",80,true),color:str(v.color,"Color",80,true),stock:integer(v.stock,0,100000,"Inventario"),costCents:integer(v.costCents,1,100000000,"Costo")}));
 if(new Set(variants.map(v=>v.id)).size!==variants.length||new Set(variants.map(v=>v.sku.toUpperCase())).size!==variants.length)throw new BusinessError("Las variantes tienen SKU o ID duplicado.");
 return {id,name,brand,category,description,image,active:p.active===true,featured:p.featured===true,channels:[...new Set(p.channels)],variants,...(normalizePhotoReference(p.sourcePhotoUrl)?{sourcePhotoUrl:normalizePhotoReference(p.sourcePhotoUrl)}:{})};
}
export function validateChannel(raw:unknown):Channel {
 const c=raw as Channel;
 if(!c||!CHANNEL_IDS.includes(c.id))throw new BusinessError("Canal no válido.");
 if(typeof c.name!=="string"||!c.name.trim()||c.name.length>80)throw new BusinessError("Nombre no válido.");
 return {id:c.id,name:c.name.trim(),minimum:integer(c.minimum,1,10000,"Mínimo"),markup:c.id==="mayoreo"?null:integer(c.markup,0,10000,"Porcentaje"),active:c.active===true};
}
