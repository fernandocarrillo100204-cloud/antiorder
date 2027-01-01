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
async function isAdmin(id:string,verifiedEmail?:string){
 const s=service(),{data,error}=await s.from("admins").select("user_id").eq("user_id",id).maybeSingle();if(!error&&data)return true;
 if(!verifiedEmail)return false;const claimed=await s.rpc("claim_catalog_admin",{p_user:id,p_verified_email:verifiedEmail});return !claimed.error&&claimed.data===true;
}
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
  if(error||!data.session||!data.user||!await isAdmin(data.user.id,data.user.email_confirmed_at&&data.user.confirmation_sent_at?data.user.email:undefined))throw new BusinessError("Credenciales incorrectas o usuario no autorizado.",401);
  token=data.session.access_token;maxAge=Math.min(3600,data.session.expires_in);
 }
 (await cookies()).set(COOKIE,token,{httpOnly:true,secure:!demoMode(),sameSite:"strict",path:"/",maxAge});
}
export async function logout(){(await cookies()).delete(COOKIE)}

/** Alta inicial únicamente para un correo autorizado por el propietario. */
export async function activateInvitedAccount(rawEmail:unknown,rawPassword:unknown){
 if(demoMode())throw new BusinessError("No está disponible en modo demo.",403);
 if(typeof rawEmail!=="string"||!rawEmail.includes("@")||rawEmail.length>300||typeof rawPassword!=="string"||rawPassword.length<12||rawPassword.length>72)throw new BusinessError("Usa un correo válido y una contraseña de 12 a 72 caracteres.");
 const email=rawEmail.trim().toLowerCase();
 const {data,error}=await service().from("catalog_admin_invites").select("email").eq("email",email).maybeSingle();
 // Respuesta genérica: no revelar si el correo está autorizado.
 if(error)throw new Error("No se pudo comprobar la invitación.");
 if(!data)return;
 const response=await authClient().auth.signUp({email,password:rawPassword});
 if(response.error){console.error("[admin invite]",response.error.code);throw new BusinessError("No se pudo enviar la confirmación. Intenta después o solicita el alta desde Supabase.");}
 if(response.data.session)throw new BusinessError("Auth no exigió confirmación por correo. Activa Confirm email en Supabase y solicita el alta segura.");
 // No se otorgan privilegios aquí. El login requiere el correo confirmado y consume la invitación.
}
