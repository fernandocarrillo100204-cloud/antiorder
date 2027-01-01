import "server-only";
import {randomUUID} from "node:crypto";
import type {Product,State,SupplierImportPreview,SupplierImportRow,SupplierImportSource} from "../types";
import {BusinessError,price,validateProduct} from "./domain";

const MAX_PRODUCTS=100;
const MAX_VARIANTS=40;

type ImportVariant={sku:string;size:string;color:string};
type ImportEntry={sku:string;name:string;brand:string;category:string;publishedPrice:number;currency:"MXN";variants?:ImportVariant[]};
type SampleEntry=ImportEntry&{image:string};

/** Datos ficticios para aprender el flujo; no corresponden a un catálogo externo. */
const SAMPLE:SampleEntry[]=[
 {sku:"PRUEBA-G01",name:"Gorra lisa · prueba",brand:"Demo",category:"Accesorios",publishedPrice:186,currency:"MXN",image:"/products/p5.webp"},
 {sku:"PRUEBA-C01",name:"Camiseta básica · prueba",brand:"Demo",category:"Ropa",publishedPrice:185,currency:"MXN",image:"/products/p1.webp",variants:[{sku:"PRUEBA-C01-S",size:"S",color:"Negro"},{sku:"PRUEBA-C01-M",size:"M",color:"Negro"},{sku:"PRUEBA-C01-L",size:"L",color:"Negro"}]},
 {sku:"PRUEBA-S01",name:"Sudadera lisa · prueba",brand:"Demo",category:"Ropa",publishedPrice:320,currency:"MXN",image:"/products/p2.webp",variants:[{sku:"PRUEBA-S01-M",size:"M",color:"Arena"},{sku:"PRUEBA-S01-L",size:"L",color:"Arena"}]},
 {sku:"PRUEBA-M01",name:"Mochila genérica · prueba",brand:"Demo",category:"Accesorios",publishedPrice:295,currency:"MXN",image:"/products/p6.webp"},
 {sku:"PRUEBA-P01",name:"Perfume genérico · prueba",brand:"Demo",category:"Perfumes",publishedPrice:210,currency:"MXN",image:"/products/p9.webp"},
 {sku:"PRUEBA-A01",name:"Calcetines básicos · prueba",brand:"Demo",category:"Paquetes de inicio",publishedPrice:45,currency:"MXN",image:"/products/p12.webp"}
];
function record(value:unknown):Record<string,unknown>{
 if(!value||typeof value!=="object"||Array.isArray(value))throw new BusinessError("El registro no es un objeto válido.");
 return value as Record<string,unknown>;
}
function field(value:unknown,label:string,max=200,optional=false){
 if(typeof value!=="string"||value.trim().length>max||(!optional&&!value.trim()))throw new BusinessError(label+" no válido.");
 return value.trim();
}
function inputRows(source:SupplierImportSource,payload:unknown):unknown[]{
 if(source==="sample")return SAMPLE;
 const rows=Array.isArray(payload)?payload:record(payload).products;
 if(!Array.isArray(rows)||rows.length<1||rows.length>MAX_PRODUCTS)throw new BusinessError("El archivo debe tener entre 1 y "+MAX_PRODUCTS+" productos.");
 return rows;
}
function draft(raw:unknown,source:SupplierImportSource):{product:Product;sku:string;cost:number}{
 const p=record(raw),sku=field(p.sku,"SKU",100),name=field(p.name,"Nombre"),brand=field(p.brand,"Marca"),category=field(p.category,"Categoría");
 if(p.currency!=="MXN")throw new BusinessError("La moneda debe ser MXN.");
 if(typeof p.publishedPrice!=="number"||!Number.isFinite(p.publishedPrice)||p.publishedPrice<0.01||p.publishedPrice>1000000)throw new BusinessError("Precio publicado no válido.");
 // Todos los importes de negocio se expresan en centavos exclusivamente en el servidor.
 const cost=Math.round(p.publishedPrice*100);
 const rawVariants=p.variants===undefined?[]:p.variants;
 if(!Array.isArray(rawVariants)||rawVariants.length>MAX_VARIANTS)throw new BusinessError("Máximo "+MAX_VARIANTS+" variantes por producto.");
 const variants:ImportVariant[]=rawVariants.length?rawVariants.map(v=>{
  const r=record(v);
  return {sku:field(r.sku,"SKU de variante",100),size:field(r.size??"Única","Talla",80,true),color:field(r.color??"","Color",80,true)};
 }):[{sku,size:"Única",color:""}];
 // Las fotos externas, stock, estados de publicación y precios calculados del archivo se ignoran.
 const product=validateProduct({
  id:randomUUID(),name,brand,category,description:source==="sample"?"Producto ficticio de demostración.":"Borrador importado. Revisa costo e inventario antes de publicar.",
  image:source==="sample"?field(p.image,"Foto de muestra",2000,true):"",
  active:false,featured:false,channels:["bajo-pedido","emprendedor","mayoreo"],
  variants:variants.map(v=>({...v,id:randomUUID(),stock:0,costCents:cost}))
 });
 return {product,sku,cost};
}

export function prepareSupplierImport(state:State,source:SupplierImportSource,payload?:unknown):{preview:SupplierImportPreview;drafts:Map<number,Product>}{
 if(source!=="sample"&&source!=="file")throw new BusinessError("Origen de importación no válido.");
 const existing=new Set(state.products.flatMap(p=>p.variants.map(v=>v.sku.toUpperCase())));
 const seen=new Set<string>();
 const rows:SupplierImportRow[]=[];
 const drafts=new Map<number,Product>();
 for(const [index,raw] of inputRows(source,payload).entries()){
  let row:SupplierImportRow={index,sku:"—",name:"Registro "+(index+1),brand:"—",category:"—",variantCount:0,costCents:null,channelPrices:{},status:"invalid"};
  try{
   const {product,sku,cost}=draft(raw,source);
   const skus=product.variants.map(v=>v.sku.toUpperCase());
   const duplicate=skus.some(x=>existing.has(x)||seen.has(x));
   const channelPrices:SupplierImportRow["channelPrices"]={};
   for(const channel of state.channels){
    if(channel.id==="mayoreo"||!channel.active||channel.markup===null)continue;
    channelPrices[channel.id]=price(cost,channel.markup);
   }
   row={index,sku,name:product.name,brand:product.brand,category:product.category,variantCount:product.variants.length,costCents:cost,channelPrices,
    status:duplicate?"duplicate":"ready",...(duplicate?{message:"El SKU ya existe en el catálogo o en el lote."}:{})};
   if(!duplicate){for(const s of skus)seen.add(s);drafts.set(index,product);}
  }catch(error){
   // Mostrar el nombre que ingresó el usuario, cuando exista, sin copiar datos no estructurados.
   if(raw&&typeof raw==="object"&&!Array.isArray(raw)){
    const bad=raw as Record<string,unknown>;
    if(typeof bad.sku==="string")row.sku=bad.sku.slice(0,100);
    if(typeof bad.name==="string")row.name=bad.name.slice(0,200);
   }
   row.message=error instanceof BusinessError?error.message:"El registro no es válido.";
  }
  rows.push(row);
 }
 return {preview:{rows,ready:rows.filter(r=>r.status==="ready").length,duplicates:rows.filter(r=>r.status==="duplicate").length,invalid:rows.filter(r=>r.status==="invalid").length},drafts};
}
export function parseImportSelection(value:unknown,count:number):number[]{
 if(!Array.isArray(value)||value.length<1||value.length>count||value.some(n=>typeof n!=="number"||!Number.isInteger(n)||n<0||n>=count))throw new BusinessError("Selecciona al menos un producto válido.");
 return [...new Set(value as number[])];
}
export function importTemplate(){
 return {products:SAMPLE.map(({image:_image,...p})=>p)};
}
