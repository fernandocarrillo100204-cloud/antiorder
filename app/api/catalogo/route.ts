import {readState} from "@/lib/server/store";
import {publicCatalog,channelFor} from "@/lib/server/domain";
import {handler,json} from "@/lib/server/http";
export const dynamic="force-dynamic";
export async function GET(req:Request){return handler(async()=>{
 const state=await readState(), id=new URL(req.url).searchParams.get("canal");
 const channels=state.channels.filter(c=>c.active).map(c=>({id:c.id,name:c.name,minimum:c.minimum}));
 if(!id)return json({channels});
 const c=channelFor(state,id);
 return json({channels,channel:{id:c.id,name:c.name,minimum:c.minimum},products:publicCatalog(state,id)});
})}
