// DCG Player Development
// Supabase configuratie

const SUPABASE_URL = 'https://dajjpwmjhvfcbzbgnpuk.supabase.co';
const SUPABASE_KEY = 'sb_publishable_3hZ-9xrtQEcaIk8I88bxQg_kyO3pxl7';

// Supabase client initialiseren
const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);
