require("dotenv").config({ path: "../.env" });
const { createClient } = require("@supabase/supabase-js");

// Get environment variables
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_API_KEY = process.env.SUPABASE_API_KEY;

// Initialize Supabase client
const supabase = createClient(SUPABASE_URL, SUPABASE_API_KEY);

module.exports = supabase;
