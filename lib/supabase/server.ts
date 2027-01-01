import "server-only";
import {createClient} from "@supabase/supabase-js";
export function publishableKey(){return process.env.SUPABASE_PUBLISHABLE_KEY||process.env.SUPABASE_ANON_KEY}
export function secretKey(){return process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY}
export function hasSupabase(){return Boolean(process.env.SUPABASE_URL&&publishableKey()&&secretKey())}
export function demoMode(){return !process.env.SUPABASE_URL&&!publishableKey()&&!secretKey()&&!process.env.VERCEL&&(process.env.NODE_ENV==="development"||process.env.DEMO_MODE==="1")}
export function service(){if(!hasSupabase())throw new Error("Configura Supabase.");return createClient(process.env.SUPABASE_URL!,secretKey()!,{auth:{persistSession:false,autoRefreshToken:false}})}
export function authClient(){if(!hasSupabase())throw new Error("Configura Supabase.");return createClient(process.env.SUPABASE_URL!,publishableKey()!,{auth:{persistSession:false,autoRefreshToken:false}})}
