import {placeOrder} from "@/lib/server/store";
import {handler,json,body} from "@/lib/server/http";
export async function POST(req:Request){return handler(async()=>{
 const b=await body(req);const o=await placeOrder(b.channel,b.lines);
 const phone=(process.env.WHATSAPP_NUMBER||"").replace(/\D/g,"");
 const msg=encodeURIComponent("Hola, quiero dar seguimiento a mi pedido "+o.code+".");
 return json({code:o.code,channel:o.channel,pieces:o.pieces,whatsappUrl:phone?"https://wa.me/"+phone+"?text="+msg:null,...(o.channel==="mayoreo"?{}:{totalCents:o.totalCents})},201);
})}
