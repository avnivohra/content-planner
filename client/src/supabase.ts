import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

// Accounts are optional: without these settings the app runs in guest mode only
export const supabase = url && key ? createClient(url, key) : null;
export const accountsEnabled = supabase !== null;

// Supabase's free plan stores files up to 50 MB
export const CLOUD_FILE_LIMIT = 50 * 1024 * 1024;
