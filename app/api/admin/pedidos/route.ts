import {requireAdmin} from "@/lib/server/auth";
import {modifyOrder} from "@/lib/server/store";
import {handler,json,body} from "@/lib/server/http";
export async function POST(req:Request){return handler(async()=>{await requireAdmin();const b=await body(req);return json(await modifyOrder(b.code,b.action,b.markup))})}
