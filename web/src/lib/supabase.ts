/** Graceful Supabase browser client and RLS-scoped saved_seeds helpers. */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";

export const isSupabaseConfigured: boolean =
  SUPABASE_URL.length > 0 && SUPABASE_ANON_KEY.length > 0;

let cachedClient: SupabaseClient | null = null;

/**
 * Returns a memoized browser Supabase client when public env vars are set,
 * or null when unconfigured so all public judge routes work without crashing.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured || typeof window === "undefined") {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}

export const supabase: SupabaseClient | null = getSupabaseClient();

export interface SavedSeed {
  id: string;
  user_id: string;
  seed: number;
  difficulty: string;
  task_type: string;
  theme: string;
  image_sha256: string;
  question: string;
  exact_answer: string;
  user_guess: string | null;
  created_at: string;
}

export interface NewSavedSeedInput {
  seed: number;
  difficulty: string;
  task_type: string;
  theme: string;
  image_sha256: string;
  question: string;
  exact_answer: string;
  user_guess?: string | null;
}

const TABLE_NAME = "saved_seeds";

const SAVED_SEED_COLUMNS =
  "id, user_id, seed, difficulty, task_type, theme, image_sha256, question, exact_answer, user_guess, created_at";

export async function fetchSavedSeeds(
  userId: string
): Promise<{ data: SavedSeed[]; error: string | null }> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      data: [],
      error: "Supabase environment variables are not configured.",
    };
  }

  const { data, error } = await client
    .from(TABLE_NAME)
    .select(SAVED_SEED_COLUMNS)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return { data: [], error: error.message };
  }
  return { data: (data ?? []) as SavedSeed[], error: null };
}

export async function insertSavedSeed(
  userId: string,
  input: NewSavedSeedInput
): Promise<{ data: SavedSeed | null; error: string | null }> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      data: null,
      error: "Supabase environment variables are not configured.",
    };
  }

  const clampedSeed = Math.max(0, Math.min(999_999_999, Math.trunc(input.seed)));
  const payload = {
    user_id: userId,
    seed: clampedSeed,
    difficulty: input.difficulty,
    task_type: input.task_type,
    theme: input.theme,
    image_sha256: input.image_sha256,
    question: input.question,
    exact_answer: input.exact_answer,
    user_guess: input.user_guess?.trim() ? input.user_guess.trim() : null,
  };

  const { data, error } = await client
    .from(TABLE_NAME)
    .insert(payload)
    .select(SAVED_SEED_COLUMNS)
    .single();

  if (error) {
    return { data: null, error: error.message };
  }
  return { data: data as SavedSeed, error: null };
}

export async function deleteSavedSeed(
  seedRowId: string,
  userId: string
): Promise<{ error: string | null }> {
  const client = getSupabaseClient();
  if (!client) {
    return { error: "Supabase environment variables are not configured." };
  }

  const { error } = await client
    .from(TABLE_NAME)
    .delete()
    .eq("id", seedRowId)
    .eq("user_id", userId);

  return { error: error ? error.message : null };
}
