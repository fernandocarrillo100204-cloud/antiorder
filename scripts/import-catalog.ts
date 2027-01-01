/**
 * Importación de consulta (no publica ni altera inventario). Lee la API pública
 * de WooCommerce si el proveedor la tiene habilitada y permite el acceso.
 * El precio publicado no se interpreta como costo. No descarga fotografías.
 * Desde tu PC: npm run import:catalog -- --limit=20
 */
import {writeFileSync} from "node:fs";
const origin="https://chunchimayorista.com";
const limitArg=process.argv.find(x=>x.startsWith("--limit="))?.split("=")[1]??"20";
const limit=Number(limitArg);
if(!Number.isInteger(limit)||limit<1||limit>100)throw new Error("Límite válido: 1 a 100.");
type StoreProduct={id:number;name:string;sku:string;permalink:string;categories?:{name:string}[];brands?:{name:string}[];prices?:{price:string;currency_minor_unit:number;currency_code:string};images?:{src:string}[];attributes?:{name:string;terms:{name:string}[]}[]};
async function run(){
 const endpoint=new URL("/wp-json/wc/store/v1/products",origin);
 endpoint.searchParams.set("per_page",String(limit));
 const res=await fetch(endpoint,{headers:{Accept:"application/json","User-Agent":"ModoCatalogImport/0.1"},signal:AbortSignal.timeout(25000),redirect:"error"});
 if(!res.ok)throw new Error("El proveedor respondió "+res.status+". No se eludirán restricciones.");
 const data=await res.json();
 if(!Array.isArray(data))throw new Error("Respuesta no compatible con WooCommerce Store API.");
 const products=(data as StoreProduct[]).slice(0,limit).map(p=>({supplierId:p.id,supplierSku:p.sku,name:p.name,sourceUrl:p.permalink,category:p.categories?.map(c=>c.name)??[],brand:p.brands?.map(b=>b.name)??[],publishedPrice:p.prices?Number(p.prices.price)/10**p.prices.currency_minor_unit:null,currency:p.prices?.currency_code??null,attributes:p.attributes??[],photoReferences:p.images?.map(i=>i.src)??[],costMXN:null,stock:null}));
 writeFileSync("catalog-import.json",JSON.stringify({source:origin,importedAt:new Date().toISOString(),note:"Referencias públicas; validar costo, existencias y permisos de imágenes antes de publicar.",products},null,2));
 console.log("Guardadas "+products.length+" referencias en catalog-import.json. Revisa costos e inventario antes de cargar productos.");
}
run().catch(e=>{console.error("No se pudo consultar el catálogo:",e.message);process.exitCode=1});
