import {login,activateInvitedAccount} from "@/lib/server/auth";
import {handler,body,json} from "@/lib/server/http";
import {limitRequest} from "@/lib/server/rate-limit";
export async function POST(req:Request){return handler(async()=>{
 const b=await body(req);await limitRequest(req,"login-ip",30,900);await limitRequest(req,"login-email",10,900,typeof b.email==="string"?b.email:"");
 if(b.action==="activate"){await limitRequest(req,"invite",3,900);await activateInvitedAccount(b.email,b.password);return json({ok:true,activation:true})}
 await login(b.email,b.password);return json({ok:true});
})}
