import {logout} from "@/lib/server/auth";
import {checkOrigin,handler,json} from "@/lib/server/http";
export async function POST(req:Request){return handler(async()=>{checkOrigin(req);await logout();return json({ok:true})})}
