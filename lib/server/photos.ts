import "server-only";
import {randomUUID} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {BusinessError,normalizePhotoReference} from "./domain";
import {demoMode,service} from "../supabase/server";
import {demoDir,selectedProductIds,missingPhotoSources,setMissingPhoto} from "./store";
const MAX=4_000_000;
export async function storePhoto(b:Buffer){
 if(b.length<12||b.length>MAX)throw new BusinessError("Selecciona una imagen de hasta 4 MB.");
 const ext=b[0]===255&&b[1]===216&&b[2]===255?"jpg":b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?"png":b.subarray(0,4).toString()==="RIFF"&&b.subarray(8,12).toString()==="WEBP"?"webp":null;
 if(!ext)throw new BusinessError("Solo se permiten imágenes JPG, PNG y WEBP.");
 const name=randomUUID()+"."+ext;
 if(demoMode()){const dir=join(demoDir(),"uploads");mkdirSync(dir,{recursive:true});writeFileSync(join(dir,name),b);return "/api/imagenes/"+name}
 const s=service(),{error}=await s.storage.from("product-images").upload(name,b,{contentType:"image/"+(ext==="jpg"?"jpeg":ext),upsert:false});
 if(error)throw new Error("Error al guardar la imagen.");
 return s.storage.from("product-images").getPublicUrl(name).data.publicUrl;
}
async function downloadAuthorizedPhoto(raw:string){
 const url=normalizePhotoReference(raw);if(!url)throw new BusinessError("Referencia de fotografía no válida.");
 const r=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000),headers:{Accept:"image/jpeg,image/png,image/webp","User-Agent":"AntiorderCatalogImport/1.0"}});
 if(r.status===429||r.status===403)throw new BusinessError("El proveedor limitó el acceso a fotografías. Intenta otro día o súbelas manualmente.",429);
 if(!r.ok||Number(r.headers.get("content-length")||0)>MAX||!r.body)throw new BusinessError("La foto no está disponible o supera 4 MB.");
 const reader=r.body.getReader(),chunks:Uint8Array[]=[];let len=0;
 while(true){const {done,value}=await reader.read();if(done)break;len+=value.byteLength;if(len>MAX){await reader.cancel();throw new BusinessError("La fotografía supera 4 MB.")}chunks.push(value)}
 return storePhoto(Buffer.concat(chunks));
}
export async function importMissingPhotos(raw:unknown,authorized:unknown){
 if(authorized!==true)throw new BusinessError("Confirma que tienes permiso para utilizar las fotografías.");
 const ids=selectedProductIds(raw);if(ids.length>5)throw new BusinessError("Selecciona hasta 5 productos por lote de fotos.");
 const rows=await missingPhotoSources(ids);let imported=0,failed=0;const errors:string[]=[];
 for(const [i,row] of rows.entries()){
  if(i>0)await new Promise<void>(resolve=>setTimeout(resolve,1000));
  try{const image=await downloadAuthorizedPhoto(row.url);if(await setMissingPhoto(row.id,image))imported++}
  catch(e){failed++;errors.push(e instanceof Error?e.message:"No se pudo descargar la foto.");if(e instanceof BusinessError&&e.status===429){failed+=rows.length-i-1;break;}}
 }
 return {imported,failed,skipped:ids.length-rows.length,errors:[...new Set(errors)].slice(0,3)};
}
