import {getAdmin} from "@/lib/server/auth";
import {demoMode} from "@/lib/supabase/server";
import Admin from "@/components/Admin";
import Login from "@/components/Login";
export const dynamic="force-dynamic";
export const metadata={title:"Admin | MODO",robots:{index:false,follow:false}};
export default async function AdminPage(){return await getAdmin()?<Admin demo={demoMode()}/>:<Login demo={demoMode()}/>}
