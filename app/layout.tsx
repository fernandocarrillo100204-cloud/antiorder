import type {Metadata} from "next";
import "./globals.css";
export const metadata:Metadata={title:"MODO — Catálogo",description:"Selecciona tu canal de compra y construye tu pedido."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="es"><body>{children}</body></html>}
