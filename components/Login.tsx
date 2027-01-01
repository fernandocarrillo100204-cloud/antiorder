"use client";
import {useState,type FormEvent} from "react";
import Link from "next/link";
export default function Login({demo}:{demo:boolean}){
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[activate,setActivate]=useState(false),[notice,setNotice]=useState("");
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError("");setNotice("");
  try{const r=await fetch("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password,action:activate?"activate":"login"})});const b=await r.json();if(!r.ok)throw new Error(b.error);
   if(activate){setPassword("");setActivate(false);setNotice("Si tu correo tiene una invitación, recibirás un enlace de confirmación. Confírmalo y vuelve a iniciar sesión.");setBusy(false)}else window.location.reload();
  }catch(e){setError((e as Error).message);setBusy(false)}
 }
 return <main className="login-screen"><Link href="/" className="wordmark">MODO<span>✳</span><small>WHOLESALE</small></Link><form className="login-card" onSubmit={submit}><h1>{activate?"Activar cuenta":"Administración"}</h1><p>{activate?"Solo para un correo administrador previamente autorizado.":"Inicia sesión para acceder al panel."}</p><label>Correo<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="username"/></label><label>{activate?"Crea tu contraseña":"Contraseña"}<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={activate?12:undefined} maxLength={activate?72:300} autoComplete={activate?"new-password":"current-password"}/></label>{error&&<div className="error" role="alert">{error}</div>}{notice&&<div className="admin-notice" role="status">{notice}</div>}<button className="primary-button full" disabled={busy}>{busy?"Procesando…":activate?"Enviar confirmación":"Iniciar sesión"}</button>{demo?<p className="demo-note">Modo de prueba local. Consulta el README para las credenciales de demostración.</p>:<button type="button" className="secondary-button full" disabled={busy} onClick={()=>{setActivate(a=>!a);setPassword("");setError("");setNotice("")}}>{activate?"Volver a iniciar sesión":"Activar mi cuenta invitada"}</button>}</form><Link href="/" className="text-link">Volver a la tienda</Link></main>
}
