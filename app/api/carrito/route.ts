import {readCartState} from "@/lib/server/store";
import {preview} from "@/lib/server/domain";
import {handler,json,body} from "@/lib/server/http";
export async function POST(req:Request){return handler(async()=>{const b=await body(req);return json(preview(await readCartState(b.lines),b.channel,b.lines))})}
