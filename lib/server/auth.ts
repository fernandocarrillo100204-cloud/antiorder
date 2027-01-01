import "server-only";
import {cookies} from "next/headers";
import {createHmac,randomBytes,timingSafeEqual} from "node:crypto";
import {existsSync,readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {demoMode,authClient,service} from "../supabase/server";
import {demoDir} from "./store";
import {BusinessError} from "./domain";
const COOKIE="modo_admin";
function equal(a:string,b:string){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
function localSecret(){const file=join(demoDir(),"session-secret");if(!existsSync(file))try{writeFileSync(file,randomBytes(32).toString("hex"),{flag:"wx",mode:0o600})}catch{}return readFileSync(file,"utf8")}
function sign(s:string){return createHmac("sha256",localSecret()).update(s).digest("hex")}
async function isAdmin(id:string){const {data,error}=await service().from("admins").select("user_id").eq("user_id",id).maybeSingle();return !error&&!!data}
export async function getAdmin(){
 const token=(await cookies()).get(COOKIE)?.value;
 if(!token)return false;
 if(demoMode()){
  const [expiry,signature]=token.split(".");
  return !!expiry&&!!signature&&Number(expiry)>Date.now()&&equal(signature,sign(expiry));
 }
 try{const {data,error}=await authClient().auth.getUser(token);return !error&&!!data.user&&await isAdmin(data.user.id)}catch{return false}
}
export async function requireAdmin(){if(!await getAdmin())throw new BusinessError("Inicia sesión para continuar.",401)}
export async function login(email:unknown,password:unknown){
 if(typeof email!=="string"||typeof password!=="string"||email.length>300||password.length>300)throw new BusinessError("Datos inválidos.");
 let token:string,maxAge=3600;
 if(demoMode()){
  const pass=process.env.DEMO_ADMIN_PASSWORD||"modo-demo-2027";
  if(email!=="admin@demo.local"||!equal(password,pass))throw new BusinessError("Credenciales incorrectas.",401);
  const expiry=String(Date.now()+3600000);token=expiry+"."+sign(expiry);
 }else{
  const {data,error}=await authClient().auth.signInWithPassword({email,password});
  if(error||!data.session||!data.user||!await isAdmin(data.user.id))throw new BusinessError("Credenciales incorrectas o usuario no autorizado.",401);
  token=data.session.access_token;maxAge=Math.min(3600,data.session.expires_in);
 }
 (await cookies()).set(COOKIE,token,{httpOnly:true,secure:!demoMode(),sameSite:"strict",path:"/",maxAge});
}
export async function logout(){(await cookies()).delete(COOKIE)}
