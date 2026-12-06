-- PulseGrid VTF — Supabase PostgreSQL Schema & Row-Level Security
-- Run once in the Supabase SQL Editor (₹0 Free Tier compatible).
-- Strictly isolates saved deterministic seeds per authenticated user.

CREATE TABLE IF NOT EXISTS public.saved_seeds (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    seed int NOT NULL CHECK (seed >= 0 AND seed <= 999999999),
    difficulty text NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
    task_type text NOT NULL CHECK (
        task_type IN ('curve_crossings', 'threshold_breach', 'counterfactual_peak')
    ),
    theme text NOT NULL CHECK (theme IN ('clinical_light', 'icu_dark')),
    image_sha256 text NOT NULL,
    question text NOT NULL,
    exact_answer text NOT NULL,
    user_guess text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_saved_seeds_user_created
    ON public.saved_seeds (user_id, created_at DESC);

ALTER TABLE public.saved_seeds ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.saved_seeds FROM anon;
REVOKE ALL ON public.saved_seeds FROM authenticated;
GRANT SELECT, INSERT, DELETE ON public.saved_seeds TO authenticated;

DROP POLICY IF EXISTS "saved_seeds_select_own" ON public.saved_seeds;
CREATE POLICY "saved_seeds_select_own"
    ON public.saved_seeds
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "saved_seeds_insert_own" ON public.saved_seeds;
CREATE POLICY "saved_seeds_insert_own"
    ON public.saved_seeds
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "saved_seeds_delete_own" ON public.saved_seeds;
CREATE POLICY "saved_seeds_delete_own"
    ON public.saved_seeds
    FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);
