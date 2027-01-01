import {readChannels,readCatalogPage} from "@/lib/server/store";
import {BusinessError} from "@/lib/server/domain";
import {handler,json} from "@/lib/server/http";
export const dynamic="force-dynamic";
export async function GET(req:Request){return handler(async()=>{
 const params=new URL(req.url).searchParams,id=params.get("canal");
 if(!id){const channels=(await readChannels()).filter(c=>c.active).map(c=>({id:c.id,name:c.name,minimum:c.minimum}));return json({channels})}
 if(!["stock","bajo-pedido","emprendedor","mayoreo"].includes(id))throw new BusinessError("El canal no está disponible.");
 const page=Number(params.get("pagina")||1);if(!Number.isSafeInteger(page)||page<1||page>10000)throw new BusinessError("Página no válida.");
 const field=(key:string)=>{const s=params.get(key)||"";if(s.length>200)throw new BusinessError("Filtro no válido.");return s};
 return json(await readCatalogPage(id,page,field("marca"),field("categoria"),field("seccion")||"Todos",field("buscar").trim()));
})}
