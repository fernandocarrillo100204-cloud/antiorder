import "server-only";
import {createClient} from "@supabase/supabase-js";
export function hasSupabase(){return Boolean(process.env.SUPABASE_URL&&process.env.SUPABASE_ANON_KEY&&process.env.SUPABASE_SERVICE_ROLE_KEY)}
export function demoMode(){return !hasSupabase()&&!process.env.VERCEL&&(process.env.NODE_ENV==="development"||process.env.DEMO_MODE==="1")}
export function service(){if(!hasSupabase())throw new Error("Configura Supabase.");return createClient(process.env.SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}})}
export function authClient(){return createClient(process.env.SUPABASE_URL!,process.env.SUPABASE_ANON_KEY!,{auth:{persistSession:false,autoRefreshToken:false}})}
