import {requireAdmin} from "@/lib/server/auth";
import {importProductDrafts,readState} from "@/lib/server/store";
import {prepareSupplierImport,parseImportSelection,importTemplate} from "@/lib/server/import-supplier";
import {BusinessError} from "@/lib/server/domain";
import {handler,json,body} from "@/lib/server/http";
import {demoMode} from "@/lib/supabase/server";
export const dynamic="force-dynamic";

async function requireLocalDemo(){
 await requireAdmin();
 if(!demoMode())throw new BusinessError("Importación de prueba disponible únicamente en modo local.",403);
}
export async function GET(){
 return handler(async()=>{await requireLocalDemo();return json(importTemplate())});
}
export async function POST(req:Request){
 return handler(async()=>{
  await requireLocalDemo();
  const b=await body(req);
  if(!b||typeof b!=="object")throw new BusinessError("Solicitud no válida.");
  if(b.source!=="sample"&&b.source!=="file")throw new BusinessError("Origen de importación no válido.");
  if(b.action!=="preview"&&b.action!=="save")throw new BusinessError("Acción no válida.");
  const {preview,drafts}=prepareSupplierImport(await readState(),b.source,b.payload);
  if(b.action==="preview")return json(preview);
  if(b.source==="file"&&b.authorized!==true)throw new BusinessError("Confirma que puedes utilizar los datos de los productos.");
  const selection=parseImportSelection(b.selected,preview.rows.length);
  // Se revalida contra los datos actuales y los precios de venta nunca llegan del navegador.
  const selectedDrafts=selection.flatMap(index=>{const p=drafts.get(index);return p?[p]:[]});
  const result=importProductDrafts(selectedDrafts);
  const updated=prepareSupplierImport(await readState(),b.source,b.payload).preview;
  return json({...result,skipped:selection.length-selectedDrafts.length+result.skipped,preview:updated},result.imported?201:200);
 });
}
