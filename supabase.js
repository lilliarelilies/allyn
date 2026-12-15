
// =========================================
// CONEXÃO COM SUPABASE
// =========================================

const SUPABASE_URL = "https://pdzxumpnlbeysdckidok.supabase.co";

const SUPABASE_KEY = "sb_publishable_Opu3k2uvtt1IlpLpT9EzAA_iH87_B2a";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

console.log("Allyn conectado ao Supabase!");
