import "server-only";
import {randomUUID} from "node:crypto";
import {BusinessError,normalizePhotoReference} from "./domain";
import {demoMode,service} from "../supabase/server";

const ENDPOINT="https://chunchimayorista.com/wp-json/wc/store/v1/products";
const PAGE_SIZE=20, MAX_VARIATION_REQUESTS=3, TTL=15*60*1000;
type ObjectRow=Record<string,unknown>;
type Entry={supplierId:number;sku:string;name:string;brand:string;category:string;publishedPrice:number|null;currency:"MXN";sourcePhotoUrl?:string;variants?:{supplierId:number;sku:string;size:string;color:string;publishedPrice:number|null}[];importError?:string};
export type ChunchiBatch={rows:Entry[];page:number;total:number|null;totalPages:number|null;hasNext:boolean;search:string;fetchedAt:string};
const snapshots=new Map<string,{batch:ChunchiBatch;expires:number}>();
let running=false, nextRequestAt=0;
const object=(v:unknown):ObjectRow=>v&&typeof v==="object"&&!Array.isArray(v)?v as ObjectRow:{};
const list=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
const id=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0?v:0;
const clean=(v:unknown,max=200)=>typeof v==="string"?v.replace(/<[^>]*>/g,"").replace(/&amp;/g,"&").replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/&nbsp;/g," ").trim().slice(0,max):"";
const names=(v:unknown)=>list(v).map(x=>clean(object(x).name)).filter(Boolean);
function published(v:unknown):number|null{
 const p=object(v);
 // No convertir otras divisas ni interpretar un rango como un precio de variante.
 if(p.currency_code!=="MXN"||p.currency_minor_unit!==2||typeof p.price!=="string"||!/^\d{1,9}$/.test(p.price))return null;
 const cents=Number(p.price);return cents>=1&&cents<=100000000?cents/100:null;
}
function seconds(header:string|null){
 if(!header)return 60;
 if(/^\d+$/.test(header))return Math.max(60,Number(header));
 const date=Date.parse(header);return Number.isFinite(date)?Math.max(60,Math.ceil((date-Date.now())/1000)):60;
}
const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
async function query(params:Record<string,string>,fetcher:typeof fetch){
 // Todas las consultas van a un origen fijo. Sin credenciales, cookies, proxies adicionales ni redirects.
 const url=new URL(ENDPOINT);for(const [key,value] of Object.entries(params))url.searchParams.set(key,value);
 url.searchParams.set("_fields","id,name,sku,type,prices,brands,categories,attributes,variations,variation,is_password_protected,is_purchasable,is_in_stock,images");
 const remaining=nextRequestAt-Date.now();
 if(remaining>2000)throw new BusinessError("El proveedor ha limitado las consultas. Espera "+Math.ceil(remaining/1000)+" segundos antes de volver a intentar.",429);
 if(remaining>0)await delay(remaining);
 let response:Response;
 try{response=await fetcher(url,{headers:{Accept:"application/json","User-Agent":"AntiorderCatalogImport/1.0"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(20000)})}
 catch{nextRequestAt=Date.now()+3000;throw new BusinessError("No se pudo conectar con Chunchi. Revisa tu conexión o usa un archivo JSON.",502)}
 nextRequestAt=Date.now()+1200;
 if(response.status===429||response.status===403){
  const wait=response.status===429?seconds(response.headers.get("retry-after")):600;
  nextRequestAt=Date.now()+wait*1000;
  throw new BusinessError(response.status===429?"Chunchi limitó las consultas. Espera "+wait+" segundos y vuelve a intentar.":"Chunchi no permitió el acceso. No se intentará eludir el bloqueo. Usa un archivo autorizado o consulta al proveedor.",response.status);
 }
 if(!response.ok){
  throw new BusinessError("Chunchi devolvió un error ("+response.status+"). No se guardaron productos.",502);
 }
 if(!response.headers.get("content-type")?.toLowerCase().includes("json"))throw new BusinessError("Chunchi no devolvió datos de catálogo JSON.",502);
 // Límite de respuesta incluso cuando no se declara Content-Length.
 const reader=response.body?.getReader();if(!reader)throw new BusinessError("Respuesta vacía de Chunchi.",502);
 const chunks:Uint8Array[]=[];let bytes=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>2_000_000){await reader.cancel();throw new BusinessError("La respuesta del proveedor es demasiado grande.",502)}chunks.push(value)}}
 catch(e){if(e instanceof BusinessError)throw e;throw new BusinessError("No se pudo leer el catálogo del proveedor.",502)}
 let data:unknown;
 try{data=JSON.parse(Buffer.concat(chunks).toString("utf8"))}catch{throw new BusinessError("El proveedor devolvió datos inválidos.",502)}
 if(!Array.isArray(data)||data.length>PAGE_SIZE)throw new BusinessError("Respuesta de catálogo no compatible.",502);
 const header=(key:string)=>{const s=response.headers.get(key);return s&&/^\d+$/.test(s)&&Number.isSafeInteger(Number(s))?Number(s):null};
 return {rows:data.map(object),total:header("x-wp-total"),totalPages:header("x-wp-totalpages")};
}
function optionLabels(parent:ObjectRow,variation:ObjectRow){
 const attrs=list(parent.attributes).map(object);
 const selected=attrs.length?attrs:list(variation.attributes).map(object);
 let size="",color="";const other:string[]=[];
 for(const a of selected){
  const label=clean(a.name??a.attribute,80);const value=clean(a.value??a.option,80);
  if(!value)continue;
  const key=label.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  if(/talla|size|tamano|numero/.test(key))size=value;
  else if(/color|colour|tono/.test(key))color=value;
  else other.push(label?label+": "+value:value);
 }
 return {size:size||other.join(" / ").slice(0,80),color};
}
function plainEntry(p:ObjectRow):Entry{
 const supplierId=id(p.id),sku=clean(p.sku,100)||("CH-"+supplierId);
 const e:Entry={supplierId,sku,name:clean(p.name)||sku,brand:names(p.brands)[0]||"Sin marca indicada",category:names(p.categories)[0]||"Sin categoría indicada",publishedPrice:published(p.prices),currency:"MXN"};
 const photo=list(p.images).map(x=>normalizePhotoReference(object(x).src)).find(Boolean);if(photo)e.sourcePhotoUrl=photo;
 if(!supplierId)e.importError="Identificador del proveedor inválido.";
 else if(p.is_password_protected===true)e.importError="Producto protegido; no se importará.";
 else if(p.is_purchasable===false&&p.type!=="variable")e.importError="El proveedor no permite comprar este producto.";
 else if(p.type!=="simple"&&p.type!=="variable")e.importError="Tipo de producto no admitido.";
 else if(p.type==="simple"&&e.publishedPrice===null)e.importError="No hay un precio válido en MXN.";
 return e;
}
export async function fetchChunchiBatch(rawPage:unknown,rawSearch:unknown,fetcher:typeof fetch=fetch):Promise<ChunchiBatch>{
 if(typeof rawPage!=="number"||!Number.isSafeInteger(rawPage)||rawPage<1||rawPage>10000)throw new BusinessError("Página no válida.");
 if(typeof rawSearch!=="string"||rawSearch.length>100)throw new BusinessError("Búsqueda no válida.");
 if(running)throw new BusinessError("Ya hay una consulta a Chunchi en curso.",409);
 const page=rawPage,search=rawSearch.trim();running=true;
 try{
  const result=await query({page:String(page),per_page:String(PAGE_SIZE),orderby:"id",order:"desc",...(search?{search}:{})},fetcher);
  const entries=result.rows.map(plainEntry),pending=new Map<number,{entry:Entry;descriptors:ObjectRow[]}>();
  let budget=PAGE_SIZE*MAX_VARIATION_REQUESTS;
  for(let i=0;i<result.rows.length;i++){
   const p=result.rows[i],e=entries[i];
   if(p.type!=="variable"||e.importError)continue;
   const descriptors=list(p.variations).map(v=>typeof v==="number"?{id:v}:object(v));
   const ids=descriptors.map(v=>id(v.id));
   if(!ids.length||ids.some(x=>!x)||new Set(ids).size!==ids.length||ids.length>40){e.importError="Variantes incompletas o más de 40; revisa este producto manualmente.";continue;}
   if(ids.length>budget){e.importError="Muchas variantes en el lote. Busca este producto por su nombre para cargarlo por separado.";continue;}
   budget-=ids.length;pending.set(e.supplierId,{entry:e,descriptors});
  }
  const variationIds=[...new Set([...pending.values()].flatMap(p=>p.descriptors.map(v=>id(v.id))))],found=new Map<number,ObjectRow>();
  for(let i=0;i<variationIds.length;i+=PAGE_SIZE){
   const ids=variationIds.slice(i,i+PAGE_SIZE);
   const variations=await query({type:"variation",include:ids.join(","),per_page:String(ids.length)},fetcher);
   for(const v of variations.rows)if(ids.includes(id(v.id))&&v.type==="variation")found.set(id(v.id),v);
  }
  for(const {entry,descriptors} of pending.values()){
   const skuCounts=new Map<string,number>();
   for(const descriptor of descriptors){const sku=clean(found.get(id(descriptor.id))?.sku,100).toUpperCase();if(sku)skuCounts.set(sku,(skuCounts.get(sku)||0)+1)}
   const variants:NonNullable<Entry["variants"]>=[];
   for(const descriptor of descriptors){
    const supplierId=id(descriptor.id),v=found.get(supplierId),cost=published(v?.prices);
    if(!v||cost===null||v.is_password_protected===true){entry.importError="No se pudieron confirmar todas las variantes y sus precios en MXN.";break;}
    // No inferir combinaciones ni precios: solo IDs y atributos explícitos del proveedor.
    const labels=optionLabels(descriptor,v),realSku=clean(v.sku,100);
    const sku=realSku&&realSku.toUpperCase()!==entry.sku.toUpperCase()&&skuCounts.get(realSku.toUpperCase())===1?realSku:"CH-V-"+supplierId;
    const variationLabel=clean(v.variation,80);
    if(!labels.size&&!labels.color)labels.size=variationLabel||"Variante "+supplierId;
    variants.push({supplierId,sku,...labels,publishedPrice:cost});
   }
   if(!entry.importError){entry.variants=variants;entry.publishedPrice=Math.min(...variants.map(v=>v.publishedPrice!))}
  }
  const hasNext=result.totalPages!==null?page<result.totalPages:result.rows.length===PAGE_SIZE;
  return {rows:entries,page,total:result.total,totalPages:result.totalPages,hasNext,search,fetchedAt:new Date().toISOString()};
 }finally{running=false}
}
export async function saveChunchiBatch(batch:ChunchiBatch){
 if(!demoMode()){const token=randomUUID(),s=service();await s.from("catalog_import_batches").delete().lt("expires_at",new Date().toISOString());const {error}=await s.from("catalog_import_batches").insert({token,payload:batch,expires_at:new Date(Date.now()+TTL).toISOString()});if(error)throw new Error("No se pudo guardar la vista previa.");return token;}
 const now=Date.now();for(const [key,value] of snapshots)if(value.expires<=now)snapshots.delete(key);
 while(snapshots.size>=12)snapshots.delete(snapshots.keys().next().value!);
 const token=randomUUID();snapshots.set(token,{batch,expires:now+TTL});return token;
}
export async function readChunchiBatch(token:unknown){
 if(typeof token!=="string"||token.length!==36)throw new BusinessError("Carga primero el lote de Chunchi.",409);
 if(!demoMode()){const {data,error}=await service().from("catalog_import_batches").select("payload").eq("token",token).gt("expires_at",new Date().toISOString()).maybeSingle();if(error||!data)throw new BusinessError("La vista previa venció. Carga nuevamente la página antes de importar.",409);return data.payload as ChunchiBatch;}
 const snapshot=snapshots.get(token);
 if(!snapshot||snapshot.expires<=Date.now()){snapshots.delete(token);throw new BusinessError("La vista previa venció. Carga nuevamente la página antes de importar.",409)}
 return snapshot.batch;
}
