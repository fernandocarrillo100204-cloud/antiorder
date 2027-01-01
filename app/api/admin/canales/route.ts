import {requireAdmin} from "@/lib/server/auth";
import {updateChannel} from "@/lib/server/store";
import {handler,json,body} from "@/lib/server/http";
export async function POST(req:Request){return handler(async()=>{await requireAdmin();return json(await updateChannel(await body(req)))})}
