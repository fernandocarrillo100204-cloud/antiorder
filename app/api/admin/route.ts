import {requireAdmin} from "@/lib/server/auth";
import {readState} from "@/lib/server/store";
import {handler,json} from "@/lib/server/http";
export const dynamic="force-dynamic";
export async function GET(){return handler(async()=>{await requireAdmin();return json(await readState(true))})}
