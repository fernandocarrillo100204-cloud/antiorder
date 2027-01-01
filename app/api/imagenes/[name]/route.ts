import {demoMode} from "@/lib/supabase/server";
import {demoDir} from "@/lib/server/store";
import {readFileSync} from "node:fs";
import {join} from "node:path";
export async function GET(_:Request,{params}:{params:Promise<{name:string}>}){
 const {name}=await params;if(!demoMode()||!/^[-a-f0-9]{36}\.(jpg|png|webp)$/.test(name))return new Response(null,{status:404});
 try{const mime=name.endsWith(".jpg")?"jpeg":name.split(".").pop();return new Response(new Uint8Array(readFileSync(join(demoDir(),"uploads",name))),{headers:{"Content-Type":"image/"+mime,"Cache-Control":"public, max-age=86400","X-Content-Type-Options":"nosniff"}})}catch{return new Response(null,{status:404})}
}
