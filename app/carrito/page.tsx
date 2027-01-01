import Storefront from "@/components/Storefront";
import {Suspense} from "react";
export default function Cart(){return <Suspense fallback={<main className="loading">Cargando carrito…</main>}><Storefront screen="cart"/></Suspense>}
