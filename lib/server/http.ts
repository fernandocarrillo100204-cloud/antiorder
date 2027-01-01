import "server-only";
import {BusinessError} from "./domain";
export const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
export function handler(fn:()=>Promise<Response>){return fn().catch(e=>{if(e instanceof BusinessError)return json({error:e.message},e.status);console.error(e instanceof Error?e.message:"Error inesperado");return json({error:"No se pudo completar la operación. Inténtalo de nuevo."},500)})}
export function checkOrigin(req:Request){
 const origin=req.headers.get("origin"),host=req.headers.get("host");
 if(origin){try{if(new URL(origin).host!==host)throw new Error()}catch{throw new BusinessError("Solicitud no autorizada.",403)}}
 if(req.headers.get("sec-fetch-site")==="cross-site")throw new BusinessError("Solicitud no autorizada.",403);
}
export async function body(req:Request){checkOrigin(req);if(Number(req.headers.get("content-length")||0)>1000000)throw new BusinessError("Solicitud demasiado grande.",413);try{return await req.json()}catch{throw new BusinessError("Solicitud no válida.")}}
