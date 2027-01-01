import {login} from "@/lib/server/auth";
import {handler,body,json} from "@/lib/server/http";
export async function POST(req:Request){return handler(async()=>{const b=await body(req);await login(b.email,b.password);return json({ok:true})})}
