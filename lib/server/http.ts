import "server-only";
import {BusinessError} from "./domain";
export const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
export function handler(fn:()=>Promise<Response>){return fn().catch(e=>{if(e instanceof BusinessError)return json({error:e.message},e.status);console.error(e instanceof Error?e.message:"Error inesperado");return json({error:"No se pudo completar la operación. Inténtalo de nuevo."},500)})}
export function checkOrigin(req:Request){
 const origin=req.headers.get("origin"),host=req.headers.get("host");
 if(origin){try{if(new URL(origin).host!==host)throw new Error()}catch{throw new BusinessError("Solicitud no autorizada.",403)}}
 if(req.headers.get("sec-fetch-site")==="cross-site")throw new BusinessError("Solicitud no autorizada.",403);
}
export async function body(req:Request){checkOrigin(req);if(Number(req.headers.get("content-length")||0)>1000000)throw new BusinessError("Solicitud demasiado grande.",413);try{
 const reader=req.body?.getReader();if(!reader)throw new Error("empty");const chunks:Uint8Array[]=[];let n=0;
 while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>1000000){await reader.cancel();throw new BusinessError("Solicitud demasiado grande.",413)}chunks.push(value)}
 const payload=JSON.parse(Buffer.concat(chunks).toString("utf8"));if(!payload||typeof payload!=="object"||Array.isArray(payload))throw new Error("invalid");return payload;
 }catch(e){if(e instanceof BusinessError)throw e;throw new BusinessError("Solicitud no válida.")}}
