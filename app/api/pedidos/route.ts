import {placeOrder,getWhatsappNumber} from "@/lib/server/store";
import {handler,json,body} from "@/lib/server/http";
import {limitRequest} from "@/lib/server/rate-limit";
export async function POST(req:Request){return handler(async()=>{
 const b=await body(req);await limitRequest(req,"pedido",10,600);const o=await placeOrder(b.channel,b.lines,b.requestId);
 const phone=await getWhatsappNumber().catch(()=>"");
 const msg=encodeURIComponent("Hola, quiero dar seguimiento a mi pedido "+o.code+".");
 return json({code:o.code,channel:o.channel,pieces:o.pieces,whatsappUrl:phone?"https://wa.me/"+phone+"?text="+msg:null,...(o.channel==="mayoreo"?{}:{totalCents:o.totalCents})},201);
})}
