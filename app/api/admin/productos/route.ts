import {requireAdmin} from "@/lib/server/auth";
import {updateProduct,bulkActive} from "@/lib/server/store";
import {handler,json,body} from "@/lib/server/http";
import {BusinessError} from "@/lib/server/domain";
export async function POST(req:Request){return handler(async()=>{
 await requireAdmin();const b=await body(req);
 if(b.action==="bulk-active"){if(b.active===true&&b.reviewed!==true)throw new BusinessError("Confirma que revisaste los productos y sus precios.");return json({updated:await bulkActive(b.ids,b.active)})}
 return json(await updateProduct(b));
})}
