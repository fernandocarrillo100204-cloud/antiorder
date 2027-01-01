import {requireAdmin} from "@/lib/server/auth";
import {handler,json,checkOrigin,body} from "@/lib/server/http";
import {BusinessError} from "@/lib/server/domain";
import {storePhoto,importMissingPhotos} from "@/lib/server/photos";
import {limitRequest} from "@/lib/server/rate-limit";
export const maxDuration=60;
export async function POST(req:Request){return handler(async()=>{
 await requireAdmin();checkOrigin(req);
 if(req.headers.get("content-type")?.includes("application/json")){
  const b=await body(req);await limitRequest(req,"provider-photos",10,300);return json(await importMissingPhotos(b.ids,b.authorized));
 }
 if(Number(req.headers.get("content-length")||0)>4500000)throw new BusinessError("La imagen pesa demasiado.",413);
 const f=(await req.formData()).get("file");
 if(!(f instanceof File)||f.size>4000000||f.size<12)throw new BusinessError("Selecciona una imagen de hasta 4 MB.");
 return json({image:await storePhoto(Buffer.from(await f.arrayBuffer()))});
})}
