"use client";
import Link from "next/link";
import {useEffect,useRef,useState} from "react";
import {useSearchParams} from "next/navigation";
import type {CartLine,CartPreview,ChannelId,PublicChannel,PublicProduct,PublicVariant,CatalogPage} from "@/lib/types";
import {money} from "@/lib/format";
import {Icon} from "./Icons";
const nav=["Inicio","Paquetes de inicio","Lotes de maquillaje","Más vendidos","Menudeo","Perfumes"];
const fallback:PublicChannel[]=[{id:"stock",name:"Stock",minimum:1},{id:"bajo-pedido",name:"Bajo pedido",minimum:3},{id:"mayoreo",name:"Mayoreo",minimum:30}];
const publicChannels=(channels:PublicChannel[])=>fallback.flatMap(c=>channels.filter(channel=>channel.id===c.id));
type Result={code:string;pieces:number;channel:ChannelId;whatsappUrl:string|null;totalCents?:number};
function href(channel:ChannelId,section?:string){return "/catalogo?canal="+channel+(section?"&seccion="+encodeURIComponent(section):"")}
async function request<T>(url:string,init?:RequestInit):Promise<T>{const r=await fetch(url,{...init,cache:"no-store"});const data=await r.json();if(!r.ok)throw new Error(data.error||"Inténtalo de nuevo.");return data}
function post<T>(url:string,data:unknown,signal?:AbortSignal){return request<T>(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),signal})}
function readCart(channel:ChannelId):CartLine[]{try{const parsed=JSON.parse(localStorage.getItem("modo:cart:"+channel)||"[]");return Array.isArray(parsed)?parsed.filter((x:CartLine)=>typeof x.variantId==="string"&&Number.isInteger(x.quantity)&&x.quantity>0):[]}catch{return []}}
const logoPath="/antiorder-logo.webp";
const logoDepths=Array.from({length:15},(_,i)=>i-7);
function Brand({landing=false}:{landing?:boolean}){
 return <Link href="/" className={landing?"landing-brand":"store-brand"} aria-label="Antiorder, inicio">
  {landing?<><svg className="logo-filters" width="0" height="0" aria-hidden="true" focusable="false">
   <defs>
    <filter id="antiorder-face" colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 0.006  0 0 0 0 0.006  0 0 0 0 0.006  -0.2126 -0.7152 -0.0722 0 0.995"/></filter>
    <filter id="antiorder-edge" colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 0.14  0 0 0 0 0.14  0 0 0 0 0.14  -0.2126 -0.7152 -0.0722 0 0.995"/></filter>
   </defs>
  </svg><span className="logo-spinner" aria-hidden="true">{logoDepths.map(depth=><img key={depth} src={logoPath} alt="" width={1080} height={1080} draggable={false} fetchPriority={depth===7?"high":"auto"} className={"logo-layer "+(Math.abs(depth)===7?"logo-face":"logo-edge")+(depth===7?" logo-front":"")} style={{transform:"translateZ("+depth+"px)"}}/>)}</span></>:<img src={logoPath} alt="Antiorder" width={1080} height={1080}/>}
 </Link>
}
function SocialIcons(){
 return <div className="landing-social" aria-label="Redes sociales pendientes de conectar">
  <span title="Instagram — pendiente de conectar" aria-label="Instagram (próximamente)" role="img"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.4" cy="6.7" r="1" fill="currentColor" stroke="none"/></svg></span>
  <span title="TikTok — pendiente de conectar" aria-label="TikTok (próximamente)" role="img"><svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 2h3c.3 3 2 5 5 5v3a8 8 0 0 1-5-1.6V16a6 6 0 1 1-6-6v3.1a3 3 0 1 0 3 2.9V2Z"/></svg></span>
 </div>
}
function ProductImage({product,className=""}:{product:{image:string;name:string};className?:string}){return product.image?<img className={className} src={product.image} alt={product.name} loading="lazy"/>:<div className={"no-photo "+className}><Icon name="box"/><span>Sin fotografía</span></div>}
function StoreHeader({channel,count,current,screen,section}:{channel:ChannelId;count:number;current:PublicChannel;screen:"catalog"|"cart";section:string}){
 return <header className="public-header">
  <div className="public-header-row">
   {screen==="catalog"?<div className="public-title"><h1>{current.name}</h1><p>Mínimo {current.minimum} {current.minimum===1?"pieza":"piezas"}</p></div>:<Link className="public-back" href={href(channel)}><Icon name="back" width="18"/> Catálogo</Link>}
   <Brand/>
   <Link href={"/carrito?canal="+channel} className="bag-link public-bag" aria-label={"Carrito, "+count+" piezas"}><Icon name="bag" width="24" height="24"/><span>{count}</span></Link>
  </div>
  <nav className="public-nav" aria-label="Secciones del catálogo">{nav.map(n=><Link key={n} aria-current={screen==="catalog"&&section===n?"page":undefined} href={n==="Inicio"?"/":href(channel,n)}>{n}</Link>)}</nav>
 </header>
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
 const [brand,setBrand]=useState("Todas");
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
 useEffect(()=>{setCart(readCart(channel));setLoadedCart(channel);setBrand("Todas");setCategory("Todas");setSearch("");setPage(1);requestKey.current=null;setSelected(null);setResult(null);setPreview(null);setError("");},[channel,section]);
 useEffect(()=>{
  const abort=new AbortController();setLoading(true);setError("");setCatalogChannel(null);setProducts([]);
  const params=new URLSearchParams({canal:channel,pagina:String(page),seccion:section,buscar:search,marca:brand==="Todas"?"":brand,categoria:category==="Todas"?"":category});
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
 </main>:<><StoreHeader channel={channel} count={count} current={current} screen={screen} section={section}/>
 {screen==="catalog"?<main className="container catalog">
  <div className="channel-tabs">{channels.map(c=><Link key={c.id} className={channel===c.id?"active":""} href={href(c.id,section==="Todos"?undefined:section)}>{c.name}</Link>)}</div>
  <div className="catalog-toolbar"><label className="filter-select brand-filter"><Icon name="filter" width="20"/><select aria-label="Filtrar por marca" value={brand} onChange={e=>{setBrand(e.target.value);setPage(1)}}><option value="Todas">Todas las marcas</option>{brands.map(b=><option key={b}>{b}</option>)}</select></label><div className="search-field"><Icon name="search" width="20"/><input aria-label="Buscar productos" placeholder="Buscar producto, marca o SKU" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></div><label className="filter-select"><select aria-label="Filtrar categoría" value={category} onChange={e=>{setCategory(e.target.value);setPage(1)}}><option value="Todas">Todas las categorías</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label></div>
  <div className="results-line"><span>{loading?"Cargando…":total+" productos"}</span>{section!=="Todos"&&<Link href={href(channel)}>{section} ×</Link>}<span className="result-right">{wholesale?"Cotización personalizada":"Precios en MXN"}</span></div>
  {error&&<div role="alert" className="error">{error}</div>}
  {loading?<div className="product-grid">{Array.from({length:8},(_,i)=><div className="skeleton" key={i}/>)}</div>:filtered.length?<div className="product-grid">{filtered.map(p=><article key={p.id} className="product-card"><button onClick={()=>openProduct(p)} className="product-photo" aria-label={"Ver "+p.name}><ProductImage product={p}/>{p.featured&&<span className="product-tag">Destacado</span>}<span className="quick-add"><Icon name="plus" width="18"/></span></button><div className="product-info"><span className="brand">{p.brand}</span><button onClick={()=>openProduct(p)} className="product-title">{p.name}</button><div className="product-meta"><strong>{!wholesale&&p.variants[0]?.priceCents!==undefined?(p.variants.some(v=>v.priceCents!==p.variants[0].priceCents)?"Desde ":"")+money(Math.min(...p.variants.map(v=>v.priceCents!))):"Solicitar cotización"}</strong><span>{p.variants.length>1?p.variants.length+" variantes":p.variants[0]?.color}</span></div></div></article>)}</div>:<div className="empty"><Icon name="search" width="36"/><h2>{search||brand!=="Todas"||category!=="Todas"?"No encontramos productos":"No hay productos disponibles"}</h2>{(search||brand!=="Todas"||category!=="Todas")&&<button className="secondary-button" onClick={()=>{setSearch("");setBrand("Todas");setCategory("Todas");setPage(1)}}>Limpiar filtros</button>}{section!=="Todos"&&<Link className="secondary-button" href={href(channel)}>Ver todos los productos</Link>}</div>}
 {!loading&&maxPage>1&&<div className="catalog-pagination"><button className="secondary-button" disabled={page<=1} onClick={()=>{setPage(p=>p-1);window.scrollTo({top:0,behavior:"smooth"})}}>Anterior</button><span>Página {page} de {maxPage}</span><button className="secondary-button" disabled={page>=maxPage} onClick={()=>{setPage(p=>p+1);window.scrollTo({top:0,behavior:"smooth"})}}>Siguiente</button></div>}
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
