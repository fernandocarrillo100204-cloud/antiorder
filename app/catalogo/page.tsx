import Storefront from "@/components/Storefront";
import {Suspense} from "react";
export default function Catalog(){return <Suspense fallback={<main className="loading">Cargando catálogo…</main>}><Storefront screen="catalog"/></Suspense>}
