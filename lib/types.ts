export type ChannelId = "stock" | "bajo-pedido" | "emprendedor" | "mayoreo";
export type Channel = {id:ChannelId; name:string; markup:number|null; minimum:number; active:boolean;};
export type Variant = {id:string; sku:string; size:string; color:string; stock:number; costCents:number};
export type Product = {id:string; name:string; brand:string; category:string; description:string; image:string; active:boolean; featured:boolean; channels:ChannelId[]; variants:Variant[]; supplierSku?:string; sourcePhotoUrl?:string;};
export type CartLine = {variantId:string; quantity:number};
export type OrderItem = {variantId:string; productId:string; sku:string; name:string; size:string; color:string; quantity:number; costCents:number; unitPriceCents:number|null; subtotalCents:number|null};
export type Order = {code:string; channel:ChannelId; channelName:string; createdAt:string; status:"pendiente"|"por-cotizar"|"cotizado"|"confirmado"|"cancelado"; pieces:number; markup:number|null; minimum:number; totalCents:number|null; items:OrderItem[]};
export type State = {products:Product[]; channels:Channel[]; orders:Order[]};
export type PublicVariant = Omit<Variant,"costCents"> & {priceCents?:number};
export type PublicProduct = Omit<Product,"variants"|"channels"|"supplierSku"|"sourcePhotoUrl"|"active"> & {variants:PublicVariant[]};
export type PublicChannel = Pick<Channel,"id"|"name"|"minimum">;
export type CartPreview = {pieces:number; minimum:number; ready:boolean; lines:{variantId:string; sku:string; name:string; size:string; color:string; image:string; quantity:number; available?:number; unitPriceCents?:number; subtotalCents?:number}[]; totalCents?:number};

/** Importación de prueba: datos aportados por el administrador, en MXN. */
export type SupplierImportSource = "sample" | "file" | "chunchi";
export type SupplierImportRow = {
 index:number; sku:string; name:string; brand:string; category:string;
 variantCount:number; costCents:number|null; costMaxCents?:number; channelPrices:Partial<Record<ChannelId,number>>; channelMaxPrices?:Partial<Record<ChannelId,number>>;
 status:"ready"|"duplicate"|"invalid"; message?:string;
};
export type SupplierImportPreview = {
 rows:SupplierImportRow[]; ready:number; duplicates:number; invalid:number;
 provider?:{token:string;page:number;total:number|null;totalPages:number|null;hasNext:boolean;search:string;fetchedAt:string};
};
export type SupplierImportResult = {
 imported:number; skipped:number; preview:SupplierImportPreview;
};

export type CatalogPage={channels:PublicChannel[];products:PublicProduct[];total:number;page:number;pageSize:number;brands:string[];categories:string[];channel?:PublicChannel};
