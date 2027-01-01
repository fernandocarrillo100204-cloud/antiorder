"use client";
import {useState,type FormEvent} from "react";
import Link from "next/link";
export default function Login({demo}:{demo:boolean}){
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError("");try{const r=await fetch("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password})});const b=await r.json();if(!r.ok)throw new Error(b.error);window.location.reload()}catch(e){setError((e as Error).message);setBusy(false)}}
 return <main className="login-screen"><Link href="/" className="wordmark">MODO<span>✳</span><small>WHOLESALE</small></Link><form className="login-card" onSubmit={submit}><h1>Administración</h1><p>Inicia sesión para acceder al panel.</p><label>Correo<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="username"/></label><label>Contraseña<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="current-password"/></label>{error&&<div className="error">{error}</div>}<button className="primary-button full" disabled={busy}>{busy?"Accediendo…":"Iniciar sesión"}</button>{demo&&<p className="demo-note">Modo de prueba local. Consulta el README para las credenciales de demostración.</p>}</form><Link href="/" className="text-link">Volver a la tienda</Link></main>
}
