import {readState} from "@/lib/server/store";
import {preview} from "@/lib/server/domain";
import {handler,json,body} from "@/lib/server/http";
export async function POST(req:Request){return handler(async()=>{const b=await body(req);return json(preview(await readState(),b.channel,b.lines))})}
