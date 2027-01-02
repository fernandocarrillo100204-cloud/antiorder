"use client";
import Link from "next/link";
import {useEffect,useRef,useState} from "react";
import {useSearchParams} from "next/navigation";
import type {CartLine,CartPreview,ChannelId,PublicChannel,PublicProduct,PublicVariant,CatalogPage} from "@/lib/types";
import {money} from "@/lib/format";
import {Icon} from "./Icons";
const fallback:PublicChannel[]=[{id:"stock",name:"Stock",minimum:1},{id:"bajo-pedido",name:"Bajo pedido",minimum:3},{id:"mayoreo",name:"Mayoreo",minimum:30}];
const publicChannels=(channels:PublicChannel[])=>fallback.flatMap(c=>channels.filter(channel=>channel.id===c.id));
type Result={code:string;pieces:number;channel:ChannelId;whatsappUrl:string|null;totalCents?:number};
function href(channel:ChannelId,section?:string){return "/catalogo?canal="+channel+(section?"&seccion="+encodeURIComponent(section):"")}
async function request<T>(url:string,init?:RequestInit):Promise<T>{const r=await fetch(url,{...init,cache:"no-store"});const data=await r.json();if(!r.ok)throw new Error(data.error||"Inténtalo de nuevo.");return data}
function post<T>(url:string,data:unknown,signal?:AbortSignal){return request<T>(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),signal})}
function readCart(channel:ChannelId):CartLine[]{try{const parsed=JSON.parse(localStorage.getItem("modo:cart:"+channel)||"[]");return Array.isArray(parsed)?parsed.filter((x:CartLine)=>typeof x.variantId==="string"&&Number.isInteger(x.quantity)&&x.quantity>0):[]}catch{return []}}
const logoPath="/antiorder-logo.webp";
// Clockwise silhouette sampled directly from the provided 1080×1080 logo.
// Normalized to its own center; the original WebP remains untouched.
type Vec3=[number,number,number];
type Quat=[number,number,number,number];
type Point2=[number,number];
const logoOutline:Point2[]=[
 [-0.5,-0.37731],[-0.5,-0.39892],[-0.49383,-0.41435],[-0.4784,-0.42515],[-0.45525,-0.42515],[-0.17593,-0.26157],
 [-0.10185,-0.23843],[-0.04938,-0.23843],[-0.0216,-0.2554],[-0.00617,-0.28627],[0,-0.32176],[0.00463,-0.45448],
 [0.01698,-0.47145],[0.02623,-0.47608],[0.05247,-0.47762],[0.07099,-0.46682],[0.08025,-0.43904],[0.0787,-0.30324],
 [0.08488,-0.25849],[0.08951,-0.25077],[0.11574,-0.28009],[0.15432,-0.33565],[0.22685,-0.46065],[0.23611,-0.46991],
 [0.25,-0.47608],[0.27469,-0.47608],[0.28704,-0.46991],[0.29475,-0.46065],[0.29784,-0.43287],[0.22685,-0.30941],
 [0.2037,-0.25849],[0.19136,-0.21682],[0.18673,-0.18441],[0.18673,-0.16127],[0.1929,-0.13812],[0.21142,-0.11806],
 [0.23765,-0.10725],[0.26235,-0.10262],[0.47531,-0.09954],[0.49383,-0.08719],[0.5,-0.07176],[0.5,-0.05015],
 [0.49537,-0.03935],[0.48457,-0.02855],[0.47222,-0.02392],[0.24691,-0.02083],[0.2608,-0.0054],[0.31636,0.03318],
 [0.43056,0.09954],[0.44444,0.11497],[0.44907,0.13194],[0.44753,0.14892],[0.43827,0.1659],[0.42284,0.17361],
 [0.3966,0.17052],[0.27315,0.09491],[0.20062,0.06559],[0.16358,0.05787],[0.13426,0.05787],[0.1142,0.0625],
 [0.10031,0.07022],[0.08951,0.08256],[0.07562,0.12577],[0.07099,0.18441],[0.06944,0.34182],[0.06481,0.35417],
 [0.04784,0.36806],[0.02315,0.3696],[0.00772,0.36343],[-0.00463,0.34799],[-0.00772,0.33565],[-0.00617,0.12886],
 [-0.0108,0.12731],[-0.0679,0.20293],[-0.21759,0.46219],[-0.2392,0.47762],[-0.26235,0.47762],[-0.27469,0.47299],
 [-0.28858,0.45602],[-0.28704,0.42824],[-0.12654,0.14738],[-0.10802,0.0841],[-0.10648,0.03009],[-0.11265,0.01157],
 [-0.12809,-0.0054],[-0.16049,-0.01929],[-0.19753,-0.02392],[-0.31327,-0.02392],[-0.32562,-0.02701],[-0.33951,-0.03627],
 [-0.34722,-0.05015],[-0.34722,-0.07485],[-0.33796,-0.09028],[-0.32099,-0.09954],[-0.17593,-0.10108],[-0.13426,-0.10725],
 [-0.12346,-0.11034],[-0.12346,-0.11343],[-0.15741,-0.14738],[-0.21451,-0.19213],[-0.48302,-0.35262],[-0.49228,-0.36034]
];
const identity:Quat=[0,0,0,1];
const zero:Vec3=[0,0,0];
const dot=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=(v:Vec3):Vec3=>{const n=Math.hypot(...v)||1;return [v[0]/n,v[1]/n,v[2]/n]};
const normalizeQ=(q:Quat):Quat=>{const n=Math.hypot(...q)||1;return [q[0]/n,q[1]/n,q[2]/n,q[3]/n]};
function multiplyQ(a:Quat,b:Quat):Quat{
 const [x,y,z,w]=a,[i,j,k,l]=b;
 return normalizeQ([w*i+x*l+y*k-z*j,w*j-x*k+y*l+z*i,w*k+x*j-y*i+z*l,w*l-x*i-y*j-z*k]);
}
function axisAngle(axis:Vec3,angle:number):Quat{
 const [x,y,z]=unit(axis),s=Math.sin(angle/2);
 return [x*s,y*s,z*s,Math.cos(angle/2)];
}
function rotatePoint(v:Vec3,q:Quat):Vec3{
 const u:Vec3=[q[0],q[1],q[2]],t=cross(u,v),f=cross(u,t);
 return [v[0]+2*(q[3]*t[0]+f[0]),v[1]+2*(q[3]*t[1]+f[1]),v[2]+2*(q[3]*t[2]+f[2])];
}
function trackball(x:number,y:number,rect:DOMRect):Vec3{
 const radius=Math.min(rect.width,rect.height)*.48||1;
 const px=(x-rect.left-rect.width/2)/radius,py=(y-rect.top-rect.height/2)/radius;
 const d=px*px+py*py;
 return d<=1?[px,py,Math.sqrt(1-d)]:unit([px,py,0]);
}
type LogoSurface={points:Vec3[];normal:Vec3;face:boolean;center:Vec3};
const logoThickness=.105;
const front:Vec3[]=logoOutline.map(([x,y])=>[x,y,logoThickness/2]);
const back:Vec3[]=logoOutline.map(([x,y])=>[x,y,-logoThickness/2]);
function logoSurface(points:Vec3[],normal:Vec3,face=false):LogoSurface{
 const n=points.length,center=points.reduce<Vec3>((a,p)=>[a[0]+p[0]/n,a[1]+p[1]/n,a[2]+p[2]/n],[0,0,0]);
 return {points,normal,face,center};
}
const logoMesh:LogoSurface[]=[
 logoSurface(front,[0,0,1],true),logoSurface(back,[0,0,-1],true),
 ...logoOutline.map(([x,y],i)=>{
  const j=(i+1)%logoOutline.length,[nx,ny]=logoOutline[j];
  return logoSurface([front[i],back[i],back[j],front[j]],unit([ny-y,x-nx,0]));
 })
];
// Render the actual extruded silhouette. No image rectangle, SVG filters or layered bitmap planes.
function renderLogo(ctx:CanvasRenderingContext2D,width:number,height:number,q:Quat){
 ctx.clearRect(0,0,width,height);
 const camera=3.4,scale=Math.min(width,height)*.76,light=unit([-.48,-.66,.78]);
 const project=([x,y,z]:Vec3)=>{const p=scale*camera/(camera-z);return [width/2+x*p,height/2+y*p] as Point2};
 const visible=logoMesh.flatMap(surface=>{
  const center=rotatePoint(surface.center,q),normal=rotatePoint(surface.normal,q);
  if(dot(normal,[-center[0],-center[1],camera-center[2]])<=0)return [];
  const diffuse=Math.max(0,dot(normal,light));
  const shade=Math.round(surface.face?4+15*diffuse:14+40*diffuse);
  return [{center,face:surface.face,shade,points:surface.points.map(p=>project(rotatePoint(p,q)))}];
 });
 // Side quads are depth-sorted, then the camera-facing solid face covers their inner edges.
 visible.sort((a,b)=>Number(a.face)-Number(b.face)||a.center[2]-b.center[2]);
 for(const surface of visible){
  const {points,shade}=surface;ctx.beginPath();
  ctx.moveTo(points[0][0],points[0][1]);
  for(const [x,y] of points.slice(1))ctx.lineTo(x,y);
  ctx.closePath();ctx.fillStyle="rgb("+shade+","+shade+","+shade+")";ctx.fill();
  if(!surface.face){ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.45;ctx.stroke();}
 }
}
function InteractiveLogo(){
 const stageRef=useRef<HTMLDivElement>(null),canvasRef=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const stage=stageRef.current,canvas=canvasRef.current;
  if(!stage||!canvas)return;
  const ctx=canvas.getContext("2d",{alpha:true});
  if(!ctx)return;
  const media=window.matchMedia("(prefers-reduced-motion: reduce)");
  let reduced=media.matches,paused=false,orientation:Quat=reduced?identity:axisAngle([-.25,.75,.18],.28);
  let velocity:Vec3=zero,dragging:number|null=null,previous:Vec3|null=null,lastMove=0;
  let width=0,height=0,frame=0,lastFrame=performance.now(),keyboardPause=0;
  function draw(){if(width&&height)renderLogo(ctx!,width,height,orientation)}
  function resize(){
   const rect=stage!.getBoundingClientRect();width=rect.width;height=rect.height;
   const dpr=Math.min(window.devicePixelRatio||1,2);
   canvas!.width=Math.max(1,Math.round(width*dpr));canvas!.height=Math.max(1,Math.round(height*dpr));
   ctx!.setTransform(canvas!.width/(width||1),0,0,canvas!.height/(height||1),0,0);draw();
  }
  function tick(now:number){
   const dt=Math.min(.05,Math.max(0,(now-lastFrame)/1000));lastFrame=now;
   if(dragging===null){
    const t=now/1000;
    const auto:Vec3=reduced||paused||now<keyboardPause?zero:[.26+.16*Math.sin(t*.63),.70+.12*Math.cos(t*.41),.18+.15*Math.sin(t*.37)];
    const blend=1-Math.exp(-dt*2.4);
    velocity=reduced||paused?zero:velocity.map((v,i)=>v+(auto[i]-v)*blend) as Vec3;
    const speed=Math.hypot(...velocity);
    if(speed>.002){orientation=multiplyQ(axisAngle(velocity,speed*dt),orientation);draw()}
   }
   frame=requestAnimationFrame(tick);
  }
  function pointerDown(e:PointerEvent){
   if(dragging!==null||e.button!==0||!e.isPrimary)return;
   e.preventDefault();dragging=e.pointerId;velocity=zero;lastMove=performance.now();
   previous=trackball(e.clientX,e.clientY,stage!.getBoundingClientRect());
   stage!.setPointerCapture(e.pointerId);stage!.dataset.dragging="true";
  }
  function pointerMove(e:PointerEvent){
   if(e.pointerId!==dragging||!previous)return;
   const next=trackball(e.clientX,e.clientY,stage!.getBoundingClientRect()),axis=cross(previous,next);
   const length=Math.hypot(...axis),angle=Math.atan2(length,Math.max(-1,Math.min(1,dot(previous,next))));
   const now=performance.now(),dt=Math.max(.012,(now-lastMove)/1000);
   if(length>.00001){
    orientation=multiplyQ(axisAngle(axis,angle),orientation);
    const speed=Math.min(5,angle/dt);velocity=unit(axis).map(v=>v*speed) as Vec3;draw();
   }
   previous=next;lastMove=now;
  }
  function pointerEnd(e:PointerEvent){
   if(e.pointerId!==dragging)return;
   dragging=null;previous=null;delete stage!.dataset.dragging;
   if(e.type==="pointercancel"||performance.now()-lastMove>110||reduced||paused)velocity=zero;
   if(stage!.hasPointerCapture(e.pointerId))stage!.releasePointerCapture(e.pointerId);
  }
  function keyboard(e:KeyboardEvent){
   if(e.key===" "){e.preventDefault();paused=!paused;velocity=zero;return}
   if(e.key==="Home"){e.preventDefault();orientation=identity;velocity=zero;keyboardPause=performance.now()+1800;draw();return}
   const axes:Record<string,Vec3>={ArrowLeft:[0,-1,0],ArrowRight:[0,1,0],ArrowUp:[1,0,0],ArrowDown:[-1,0,0],q:[0,0,-1],e:[0,0,1]};
   const axis=axes[e.key];if(!axis)return;
   e.preventDefault();orientation=multiplyQ(axisAngle(axis,.23),orientation);
   velocity=zero;keyboardPause=performance.now()+1400;draw();
  }
  function motionChange(){reduced=media.matches;if(reduced)velocity=zero}
  resize();stage.dataset.ready="true";
  const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(resize):null;
  observer?.observe(stage);window.addEventListener("resize",resize);
  media.addEventListener("change",motionChange);
  stage.addEventListener("pointerdown",pointerDown);stage.addEventListener("pointermove",pointerMove);
  stage.addEventListener("pointerup",pointerEnd);stage.addEventListener("pointercancel",pointerEnd);stage.addEventListener("lostpointercapture",pointerEnd);
  stage.addEventListener("keydown",keyboard);frame=requestAnimationFrame(tick);
  return ()=>{
   cancelAnimationFrame(frame);observer?.disconnect();window.removeEventListener("resize",resize);media.removeEventListener("change",motionChange);
   stage.removeEventListener("pointerdown",pointerDown);stage.removeEventListener("pointermove",pointerMove);
   stage.removeEventListener("pointerup",pointerEnd);stage.removeEventListener("pointercancel",pointerEnd);stage.removeEventListener("lostpointercapture",pointerEnd);
   stage.removeEventListener("keydown",keyboard);delete stage.dataset.ready;delete stage.dataset.dragging;
  };
 },[]);
 return <div ref={stageRef} className="landing-brand logo-stage" role="group" tabIndex={0} aria-label="Logo interactivo de Antiorder. Arrastra para girar en cualquier dirección. Usa las flechas, Q y E para girar con el teclado, y espacio para pausar o continuar.">
  <img src={logoPath} className="logo-static" alt="Antiorder" width={1080} height={1080} draggable={false} fetchPriority="high"/>
  <canvas ref={canvasRef} className="logo-canvas" aria-hidden="true"/>
 </div>
}
function Brand({landing=false}:{landing?:boolean}){
 return landing?<InteractiveLogo/>:<Link href="/" className="store-brand" aria-label="Antiorder, inicio"><img src={logoPath} alt="Antiorder" width={1080} height={1080}/></Link>
}
function SocialIcons(){
 return <div className="landing-social" aria-label="Redes sociales pendientes de conectar">
  <span title="Instagram — pendiente de conectar" aria-label="Instagram (próximamente)" role="img"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.4" cy="6.7" r="1" fill="currentColor" stroke="none"/></svg></span>
  <span title="TikTok — pendiente de conectar" aria-label="TikTok (próximamente)" role="img"><svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 2h3c.3 3 2 5 5 5v3a8 8 0 0 1-5-1.6V16a6 6 0 1 1-6-6v3.1a3 3 0 1 0 3 2.9V2Z"/></svg></span>
 </div>
}
function ProductImage({product,className=""}:{product:{image:string;name:string};className?:string}){return product.image?<img className={className} src={product.image} alt={product.name} loading="lazy"/>:<div className={"no-photo "+className}><Icon name="box"/><span>Sin fotografía</span></div>}
function StoreHeader({channel,count,screen}:{channel:ChannelId;count:number;screen:"catalog"|"cart"}){
 return <header className="public-header">
  <div className="public-header-row">
   {screen==="cart"&&<Link className="public-back" href={href(channel)}><Icon name="back" width="18"/> Catálogo</Link>}
   <Brand/>
   <Link href={"/carrito?canal="+channel} className="bag-link public-bag" aria-label={"Carrito, "+count+" piezas"}><Icon name="bag" width="24" height="24"/><span>{count}</span></Link>
  </div>
 </header>
}
function BrandMenu({brands,value,onChange}:{brands:string[];value:string;onChange:(brand:string)=>void}){
 const options=[{value:"",label:"TODO"},...brands.filter(Boolean).map(brand=>({value:brand,label:brand}))];
 return <aside className="catalog-brands" aria-label="Marcas del catálogo">
  <h2 className="brands-heading">Marcas</h2>
  <div className="brand-list" role="group" aria-label="Filtrar por marca">
   {options.map(option=><button type="button" key={option.value} className="brand-option" aria-pressed={value===option.value} onClick={()=>onChange(option.value)}>{option.label}</button>)}
  </div>
 </aside>
}
export default function Storefront({screen}:{screen:"home"|"catalog"|"cart"}){
 const params=useSearchParams();
 const channel=(fallback.some(c=>c.id===params.get("canal"))?params.get("canal"):"stock") as ChannelId;
 const section=params.get("seccion")||"Todos";
 const [channels,setChannels]=useState<PublicChannel[]>(fallback);
 const [products,setProducts]=useState<PublicProduct[]>([]);
 const [catalogChannel,setCatalogChannel]=useState<ChannelId|null>(null);
 const [cart,setCart]=useState<CartLine[]>([]);
 const [loadedCart,setLoadedCart]=useState<ChannelId|null>(null);
 const [search,setSearch]=useState("");
 const [page,setPage]=useState(1),[total,setTotal]=useState(0),[pageSize,setPageSize]=useState(48),[brands,setBrands]=useState<string[]>([]),[categories,setCategories]=useState<string[]>([]);
 const requestKey=useRef<string|null>(null);
 const [brand,setBrand]=useState("");
 const [category,setCategory]=useState("Todas");
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [selected,setSelected]=useState<PublicProduct|null>(null);
 const [variant,setVariant]=useState("");
 const [qty,setQty]=useState(1);
 const [toast,setToast]=useState("");
 const [preview,setPreview]=useState<CartPreview|null>(null);
 const [quoting,setQuoting]=useState(false);
 const [submitting,setSubmitting]=useState(false);
 const [result,setResult]=useState<Result|null>(null);
 const [copied,setCopied]=useState(false);
 const current=channels.find(c=>c.id===channel)||fallback.find(c=>c.id===channel)!;
 const wholesale=channel==="mayoreo";
 const count=loadedCart===channel?cart.reduce((s,l)=>s+l.quantity,0):0;
 useEffect(()=>{setCart(readCart(channel));setLoadedCart(channel);setBrand("");setBrands([]);setCategories([]);setCategory("Todas");setSearch("");setPage(1);requestKey.current=null;setSelected(null);setResult(null);setPreview(null);setError("");},[channel,section]);
 useEffect(()=>{
  const abort=new AbortController();setLoading(true);setError("");setCatalogChannel(null);setProducts([]);
  const params=new URLSearchParams({canal:channel,pagina:String(page),seccion:section,buscar:search,marca:brand,categoria:category==="Todas"?"":category});
  const url="/api/catalogo"+(screen==="catalog"?"?"+params.toString():"");
  const timer=setTimeout(()=>{request<Partial<CatalogPage>&{channels:PublicChannel[]}>(url,{signal:abort.signal}).then(data=>{setChannels(publicChannels(data.channels));setProducts(data.products||[]);setTotal(data.total||0);setPageSize(data.pageSize||48);setBrands(data.brands||[]);setCategories(data.categories||[]);setCatalogChannel(channel);setLoading(false)}).catch(e=>{if(e.name!=="AbortError"){setError(e.message);setLoading(false)}})},screen==="catalog"?200:0);
  return ()=>{clearTimeout(timer);abort.abort()};
 },[channel,screen,page,section,search,brand,category]);
 function changeCart(next:CartLine[]){requestKey.current=null;setCart(next);setPreview(null);setError("");try{localStorage.setItem("modo:cart:"+channel,JSON.stringify(next))}catch{}}
 useEffect(()=>{
  if(screen!=="cart"||loadedCart!==channel||result)return;
  const a=new AbortController();
  setQuoting(true);setError("");setPreview(null);
  post<CartPreview>("/api/carrito",{channel,lines:cart},a.signal).then(data=>{setPreview(data);setQuoting(false)}).catch(e=>{if(e.name!=="AbortError"){setError(e.message);setQuoting(false)}});
  return ()=>a.abort();
 },[channel,cart,screen,loadedCart,result]);
 useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(""),2800);return()=>clearTimeout(timer)},[toast]);
 useEffect(()=>{if(!selected)return;const handler=(e:KeyboardEvent)=>{if(e.key==="Escape")setSelected(null)};document.addEventListener("keydown",handler);return()=>document.removeEventListener("keydown",handler)},[selected]);
 const visible=catalogChannel===channel?products:[];
 const filtered=visible;
 const maxPage=Math.max(1,Math.ceil(total/pageSize));
 const choice=selected?.variants.find(v=>v.id===variant);
 function openProduct(p:PublicProduct){setSelected(p);setVariant(p.variants[0].id);setQty(1)}
 function addProduct(v:PublicVariant){
  const existing=cart.find(l=>l.variantId===v.id),total=(existing?.quantity||0)+qty;
  if(total>1000||(channel==="stock"&&total>v.stock)){setToast("No hay suficientes piezas disponibles.");return}
  changeCart(existing?cart.map(l=>l.variantId===v.id?{...l,quantity:total}:l):[...cart,{variantId:v.id,quantity:qty}]);
  setSelected(null);setToast("Agregado a tu carrito.");
 }
 function editQuantity(id:string,n:number){if(n<1){changeCart(cart.filter(l=>l.variantId!==id));return}if(n>1000)return;changeCart(cart.map(l=>l.variantId===id?{...l,quantity:n}:l))}
 async function confirm(){if(!preview?.ready||submitting)return;setSubmitting(true);setError("");try{requestKey.current??=crypto.randomUUID();const r=await post<Result>("/api/pedidos",{channel,lines:cart,requestId:requestKey.current});setResult(r);changeCart([])}catch(e){setError((e as Error).message)}finally{setSubmitting(false)}}
 async function copyCode(){if(!result)return;try{await navigator.clipboard.writeText(result.code);setCopied(true)}catch{setCopied(false)}}
 return <div className={"site-shell antiorder-store "+(screen==="home"?"antiorder-home":"antiorder-"+screen)}>
 {screen==="home"?<main className="landing-minimal" aria-label="Selecciona tu canal de compra">
  <div className="landing-menu">
   <Brand landing/>
   <nav className="landing-channels" aria-label="Canales de compra">
    {channels.map(c=><Link key={c.id} href={href(c.id)} className="landing-channel" title={"Mínimo "+c.minimum+" "+(c.minimum===1?"pieza":"piezas")}>{c.name}</Link>)}
   </nav>
   <SocialIcons/>
   {error&&<p className="error" role="alert">{error}</p>}
  </div>
 </main>:<><StoreHeader channel={channel} count={count} screen={screen}/>
 {screen==="catalog"?<main className="container catalog">
  <h1 className="sr-only">{current.name}</h1>
  <nav className="channel-tabs" aria-label="Canales de compra">{channels.map(c=><Link key={c.id} className={channel===c.id?"active":""} aria-current={channel===c.id?"page":undefined} href={href(c.id,section==="Todos"?undefined:section)}>{c.name}</Link>)}</nav>
  <h2 className="catalog-brand-title">{brand||"TODO"}</h2>
  <div className="catalog-tools">
   <div className="results-line"><span aria-live="polite">{loading?"Cargando…":total+" productos"}</span>{section!=="Todos"&&<Link href={href(channel)}>{section} ×</Link>}<span className="result-right">{wholesale?"Cotización personalizada":"Precios en MXN"}</span></div>
   <div className="catalog-toolbar">
    <div className="search-field"><Icon name="search" width="18"/><input aria-label="Buscar productos" placeholder="Buscar productos" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></div>
    <label className="filter-select"><select aria-label="Filtrar categoría" value={category} onChange={e=>{setCategory(e.target.value);setPage(1)}}><option value="Todas">Todas las categorías</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
   </div>
  </div>
  <div className={"catalog-layout"+(!loading&&!filtered.length?" catalog-layout-empty":"")}>
   <BrandMenu brands={brands} value={brand} onChange={value=>{setBrand(value);setPage(1)}}/>
   <section className="catalog-content" aria-label="Productos">
  {error&&<div role="alert" className="error">{error}</div>}
  {loading?<div className="product-grid">{Array.from({length:10},(_,i)=><div className="skeleton" key={i}/>)}</div>:filtered.length?<div className="product-grid">{filtered.map(p=><article key={p.id} className="product-card"><button onClick={()=>openProduct(p)} className="product-photo" aria-label={"Ver "+p.name}><ProductImage product={p}/>{p.featured&&<span className="product-tag">Destacado</span>}<span className="quick-add"><Icon name="plus" width="18"/></span></button><div className="product-info"><span className="brand">{p.brand}</span><button onClick={()=>openProduct(p)} className="product-title">{p.name}</button><div className="product-meta"><strong>{!wholesale&&p.variants[0]?.priceCents!==undefined?(p.variants.some(v=>v.priceCents!==p.variants[0].priceCents)?"Desde ":"")+money(Math.min(...p.variants.map(v=>v.priceCents!))):"Solicitar cotización"}</strong><span>{p.variants.length>1?p.variants.length+" variantes":p.variants[0]?.color}</span></div></div></article>)}</div>:<div className="empty catalog-empty"><Icon name="search" width="28" height="28"/><h2>{search||brand!==""||category!=="Todas"?"No encontramos productos":"No hay productos disponibles"}</h2>{(search||brand!==""||category!=="Todas")&&<button className="secondary-button" onClick={()=>{setSearch("");setBrand("");setCategory("Todas");setPage(1)}}>Limpiar filtros</button>}{section!=="Todos"&&<Link className="secondary-button" href={href(channel)}>Ver todos los productos</Link>}</div>}
 {!loading&&maxPage>1&&<div className="catalog-pagination"><button className="secondary-button" disabled={page<=1} onClick={()=>{setPage(p=>p-1);window.scrollTo({top:0,behavior:"smooth"})}}>Anterior</button><span>Página {page} de {maxPage}</span><button className="secondary-button" disabled={page>=maxPage} onClick={()=>{setPage(p=>p+1);window.scrollTo({top:0,behavior:"smooth"})}}>Siguiente</button></div>}
   </section>
  </div>
 </main>:<main className="container cart-page">
  <Link className="back-link" href={href(channel)}><Icon name="back" width="18"/> Continuar comprando</Link>
  {result?<div className="confirmation"><div className="success-icon"><Icon name="check" width="32" height="32"/></div><h1>Pedido registrado</h1><p>Comparte este código para darle seguimiento a tu pedido.{result.channel==="stock"?" Tu reserva está disponible durante 24 horas hasta que confirmemos tu solicitud.":""}</p><div className="order-code">{result.code}</div><div className="confirm-details"><span>{result.pieces} piezas</span><span>{current.name}</span>{!wholesale&&result.totalCents!==undefined&&<strong>{money(result.totalCents)}</strong>}</div><button className="secondary-button full" onClick={copyCode}><Icon name={copied?"check":"copy"}/>{copied?"Código copiado":"Copiar código"}</button>{result.whatsappUrl?<a className="primary-button full whatsapp" href={result.whatsappUrl} target="_blank" rel="noreferrer"><Icon name="whatsapp"/> Enviar por WhatsApp</a>:<a className="primary-button full whatsapp" href={"https://wa.me/?text="+encodeURIComponent("Hola, mi código de pedido es "+result.code)} target="_blank" rel="noreferrer"><Icon name="whatsapp"/> Compartir por WhatsApp</a>}<Link href={href(channel)} className="text-link">Volver al catálogo</Link></div>:<>
  <div className="catalog-heading"><div><h1>Tu carrito</h1><p>{current.name} · {count} {count===1?"pieza":"piezas"}</p></div></div>
  {error&&<div className="error" role="alert">{error}</div>}
  {!count?<div className="empty"><Icon name="bag" width="45" height="45"/><h2>Tu carrito está vacío</h2><Link className="primary-button" href={href(channel)}>Explorar catálogo <Icon name="arrow"/></Link></div>:<div className="cart-layout"><div className="cart-items">{(preview?.lines||cart.map(l=>({variantId:l.variantId,quantity:l.quantity,name:"Producto "+l.variantId,sku:"",size:"",color:"",image:""}))).map(l=><article className="cart-item" key={l.variantId}><ProductImage product={l}/><div className="cart-item-main"><strong>{l.name}</strong><span>{l.sku} · {l.size} {l.color}</span>{!wholesale&&"unitPriceCents" in l&&typeof l.unitPriceCents==="number"&&<span>{money(l.unitPriceCents)} / pieza</span>}<div className="stepper"><button aria-label="Reducir cantidad" onClick={()=>editQuantity(l.variantId,l.quantity-1)}><Icon name="minus" width="16"/></button><input aria-label="Cantidad" type="number" min={1} max={1000} value={l.quantity} onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>0)editQuantity(l.variantId,n)}}/><button aria-label="Aumentar cantidad" onClick={()=>editQuantity(l.variantId,l.quantity+1)}><Icon name="plus" width="16"/></button></div></div><div className="cart-item-end">{!wholesale&&"subtotalCents" in l&&typeof l.subtotalCents==="number"&&<strong>{money(l.subtotalCents)}</strong>}<button aria-label="Eliminar producto" className="icon-button" onClick={()=>editQuantity(l.variantId,0)}><Icon name="trash" width="18"/></button></div></article>)}</div><aside className="order-summary"><h2>Resumen del pedido</h2><div className="summary-row"><span>Piezas</span><strong>{count}</strong></div><div className="summary-row"><span>Mínimo requerido</span><strong>{preview?.minimum??current.minimum}</strong></div><div className="progress-track"><div style={{width:Math.min(100,count/(preview?.minimum??current.minimum)*100)+"%"}}/></div><p className="summary-note">{count>=(preview?.minimum??current.minimum)?"¡Mínimo alcanzado!":"Agrega "+((preview?.minimum??current.minimum)-count)+" piezas más para continuar."}</p>{!wholesale&&<div className="summary-total"><span>Total</span><strong>{preview?.totalCents!==undefined?money(preview.totalCents):"—"}</strong></div>}{wholesale&&<p className="summary-note">Tu precio se calculará mediante una cotización personalizada.</p>}<button className="primary-button full" disabled={!preview?.ready||quoting||submitting} onClick={confirm}>{submitting?"Registrando…":quoting?"Validando…":"Confirmar pedido"}<Icon name="arrow"/></button><p className="summary-note center">No se realizará ningún cobro en línea.</p></aside></div>}
  </>}
 </main>}</>}
 {selected&&choice&&<div className="modal-backdrop" onClick={()=>setSelected(null)}><section className="product-modal" role="dialog" aria-modal="true" aria-label={selected.name} onClick={e=>e.stopPropagation()}><button className="modal-close icon-button" onClick={()=>setSelected(null)} aria-label="Cerrar"><Icon name="close"/></button><ProductImage product={selected}/><div className="modal-info"><span className="brand">{selected.brand}</span><h2>{selected.name}</h2><p>{selected.description}</p><div className="modal-price">{!wholesale&&choice.priceCents!==undefined?money(choice.priceCents):"Cotización personalizada"}</div><span className="field-label">Variante</span><div className="variant-options">{selected.variants.map(v=><button key={v.id} className={v.id===variant?"selected":""} onClick={()=>{setVariant(v.id);setQty(1)}}>{v.size||v.color}{v.size&&v.color?" · "+v.color:""}</button>)}</div>{channel==="stock"&&<p className="stock-label"><span className="green-dot"/>{choice.stock} disponibles</p>}<span className="field-label">Cantidad</span><div className="stepper"><button onClick={()=>setQty(Math.max(1,qty-1))} aria-label="Disminuir cantidad"><Icon name="minus" width="18"/></button><input type="number" aria-label="Cantidad" min={1} max={channel==="stock"?choice.stock:1000} value={qty} onChange={e=>setQty(Math.min(channel==="stock"?choice.stock:1000,Math.max(1,Math.floor(Number(e.target.value)||1))))}/><button onClick={()=>setQty(Math.min(channel==="stock"?choice.stock:1000,qty+1))} aria-label="Aumentar cantidad"><Icon name="plus" width="18"/></button></div><button className="primary-button full" onClick={()=>addProduct(choice)}>Agregar al carrito <Icon name="bag" width="20"/></button></div></section></div>}
 {toast&&<div className="toast" role="status"><Icon name="check" width="18"/>{toast}<Link href={"/carrito?canal="+channel}>Ver carrito</Link></div>}
 </div>
}
