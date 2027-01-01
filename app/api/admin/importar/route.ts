import {requireAdmin} from "@/lib/server/auth";
import {importProductDrafts,readState} from "@/lib/server/store";
import {prepareSupplierImport,parseImportSelection,importTemplate} from "@/lib/server/import-supplier";
import {fetchChunchiBatch,saveChunchiBatch,readChunchiBatch,type ChunchiBatch} from "@/lib/server/chunchi";
import {BusinessError} from "@/lib/server/domain";
import {handler,json,body} from "@/lib/server/http";
import {demoMode} from "@/lib/supabase/server";
import {limitRequest} from "@/lib/server/rate-limit";
import type {SupplierImportPreview} from "@/lib/types";
export const dynamic="force-dynamic";
export const maxDuration=120;

async function requireImportAdmin(){await requireAdmin()}
function addProvider(preview:SupplierImportPreview,batch:ChunchiBatch,token:string):SupplierImportPreview{
 const {rows:_rows,...info}=batch;
 return {...preview,provider:{...info,token}};
}
export async function GET(){
 return handler(async()=>{await requireImportAdmin();return json(importTemplate())});
}
export async function POST(req:Request){
 return handler(async()=>{
  await requireImportAdmin();
  const b=await body(req);
  if(!b||typeof b!=="object")throw new BusinessError("Solicitud no válida.");
  if(b.source!=="sample"&&b.source!=="file"&&b.source!=="chunchi")throw new BusinessError("Origen de importación no válido.");
  if(b.source==="sample"&&!demoMode())throw new BusinessError("La muestra ficticia solo está disponible en modo demo.",403);
  if(b.action!=="preview"&&b.action!=="save")throw new BusinessError("Acción no válida.");
  if(b.source==="chunchi"){
   // La selección del administrador solo contiene índices y un token opaco. Los datos
   // originales y sus precios permanecen en la memoria del servidor.
   if(b.action==="preview"){
    await limitRequest(req,"chunchi",20,300);
    const batch=await fetchChunchiBatch(b.page??1,b.search??"");
    const token=await saveChunchiBatch(batch);
    return json(addProvider(prepareSupplierImport(await readState(),"chunchi",batch.rows).preview,batch,token));
   }
   if(b.authorized!==true)throw new BusinessError("Confirma que puedes comercializar estos productos y utilizar sus datos.");
   const batch=await readChunchiBatch(b.token);
   const {preview,drafts}=prepareSupplierImport(await readState(),"chunchi",batch.rows);
   const selection=parseImportSelection(b.selected,preview.rows.length);
   const selectedDrafts=selection.flatMap(index=>{const p=drafts.get(index);return p?[p]:[]});
   const result=await importProductDrafts(selectedDrafts);
   const updated=prepareSupplierImport(await readState(),"chunchi",batch.rows).preview;
   return json({...result,skipped:selection.length-selectedDrafts.length+result.skipped,preview:addProvider(updated,batch,b.token)},result.imported?201:200);
  }
  const {preview,drafts}=prepareSupplierImport(await readState(),b.source,b.payload);
  if(b.action==="preview")return json(preview);
  if(b.source==="file"&&b.authorized!==true)throw new BusinessError("Confirma que puedes utilizar los datos de los productos.");
  const selection=parseImportSelection(b.selected,preview.rows.length);
  const selectedDrafts=selection.flatMap(index=>{const p=drafts.get(index);return p?[p]:[]});
  const result=await importProductDrafts(selectedDrafts);
  const updated=prepareSupplierImport(await readState(),b.source,b.payload).preview;
  return json({...result,skipped:selection.length-selectedDrafts.length+result.skipped,preview:updated},result.imported?201:200);
 });
}
