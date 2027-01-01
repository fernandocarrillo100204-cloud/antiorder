import "server-only";
import {createHmac} from "node:crypto";
import {secretKey} from "../supabase/server";
import {allowRequest} from "./store";
import {BusinessError} from "./domain";
export async function limitRequest(req:Request,scope:string,limit:number,seconds:number,extra=""){
 // En Vercel se usa el encabezado establecido por la plataforma; no se almacena IP ni correo en claro.
 const ip=process.env.VERCEL?(req.headers.get("x-vercel-forwarded-for")||req.headers.get("x-forwarded-for")||"unknown").split(",")[0].trim():"local";
 const hash=createHmac("sha256",secretKey()||"demo-local").update(ip+"|"+extra.toLowerCase().slice(0,300)).digest("hex");
 if(!await allowRequest(scope+":"+hash,limit,seconds))throw new BusinessError("Demasiadas solicitudes. Espera unos minutos antes de volver a intentar.",429);
}
