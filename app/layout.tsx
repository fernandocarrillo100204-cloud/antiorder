import type {Metadata} from "next";
import "./globals.css";
export const metadata:Metadata={title:"Antiorder — Catálogo",description:"Selecciona tu canal de compra y construye tu pedido.",icons:{icon:"/antiorder-logo.webp"}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="es"><body>{children}</body></html>}
