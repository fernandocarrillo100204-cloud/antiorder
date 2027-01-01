import Storefront from "@/components/Storefront";
import {Suspense} from "react";
export default function Home(){return <Suspense fallback={<main className="loading">Cargando…</main>}><Storefront screen="home"/></Suspense>}
