import type {State,Product} from "../types";
const entries=[
 ["Camiseta Oversize","Studio 01","Ropa",18000,"Negro","BES-049"],
 ["Sudadera Essential","Studio 01","Ropa",30000,"Arena",""],
 ["Jeans Straight","Forma","Ropa",32500,"Negro",""],
 ["Tenis Urban","Forma","Calzado",50000,"Blanco",""],
 ["Gorra Classic","Northline","Accesorios",12000,"Grafito","go-1208-8"],
 ["Mochila Utility","Northline","Accesorios",26000,"Negro",""],
 ["Sudadera Studio","Studio 01","Ropa",24000,"Crema",""],
 ["Chamarra Transit","Forma","Ropa",38000,"Negro",""],
 ["Amber Eau de Parfum","Sillage","Perfumes",22000,"Ámbar",""],
 ["Musk Eau de Parfum","Sillage","Perfumes",20000,"Crema",""],
 ["Paleta Neutral","Marea","Lotes de maquillaje",9500,"Neutro",""],
 ["Calcetines Crew","Northline","Paquetes de inicio",4500,"Negro/blanco",""]
] as const;
export function seed():State {
 const products:Product[]=entries.map(([name,brand,category,cost,color,supplierSku],i)=>{
 const id="demo-"+(i+1),sizes=category==="Ropa"?["S","M","L","XL"]:category==="Calzado"?["25","26","27","28"]:["Única"];
 return {id,name,brand,category,description:"Producto de demostración. Fotografía y costo ilustrativos.",image:"/products/p"+(i+1)+".webp",active:true,featured:i<4,channels:["stock","bajo-pedido","emprendedor","mayoreo"],...(supplierSku?{supplierSku}:{}),variants:sizes.map((size,j)=>({id:id+"-"+j,sku:"MD-"+String(i+1).padStart(3,"0")+"-"+size,size,color,stock:12+j*4,costCents:cost}))}
 });
 return {products,orders:[],channels:[{id:"stock",name:"Stock",markup:150,minimum:1,active:true},{id:"bajo-pedido",name:"Bajo pedido",markup:125,minimum:3,active:true},{id:"emprendedor",name:"Paq. emprendedor",markup:110,minimum:10,active:true},{id:"mayoreo",name:"Mayoreo",markup:null,minimum:30,active:true}]};
}
