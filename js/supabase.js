// DCG Player Development
// Supabase configuratie

const SUPABASE_URL = 'JOUW_SUPABASE_URL';
const SUPABASE_KEY = 'JOUW_SUPABASE_PUBLISHABLE_KEY';

// Supabase client initialiseren
const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);
