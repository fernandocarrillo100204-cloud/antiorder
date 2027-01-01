import {requireAdmin} from "@/lib/server/auth";
import {handler,json,checkOrigin} from "@/lib/server/http";
import {BusinessError} from "@/lib/server/domain";
import {demoMode,service} from "@/lib/supabase/server";
import {demoDir} from "@/lib/server/store";
import {randomUUID} from "node:crypto";
import {join} from "node:path";
import {mkdirSync,writeFileSync} from "node:fs";
export async function POST(req:Request){return handler(async()=>{
 await requireAdmin();checkOrigin(req);if(Number(req.headers.get("content-length")||0)>4500000)throw new BusinessError("La imagen pesa demasiado.",413);
 const f=(await req.formData()).get("file");
 if(!(f instanceof File)||f.size>4000000||f.size<12)throw new BusinessError("Selecciona una imagen de hasta 4 MB.");
 const b=Buffer.from(await f.arrayBuffer());
 const ext=b[0]===255&&b[1]===216&&b[2]===255?"jpg":b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?"png":b.subarray(0,4).toString()==="RIFF"&&b.subarray(8,12).toString()==="WEBP"?"webp":null;
 if(!ext)throw new BusinessError("Solo se permiten imágenes JPG, PNG y WEBP.");
 const name=randomUUID()+"."+ext;
 if(demoMode()){const dir=join(demoDir(),"uploads");mkdirSync(dir,{recursive:true});writeFileSync(join(dir,name),b);return json({image:"/api/imagenes/"+name})}
 const s=service(),{error}=await s.storage.from("product-images").upload(name,b,{contentType:"image/"+(ext==="jpg"?"jpeg":ext),upsert:false});
 if(error)throw new Error("Error al guardar la imagen.");
 return json({image:s.storage.from("product-images").getPublicUrl(name).data.publicUrl});
})}
