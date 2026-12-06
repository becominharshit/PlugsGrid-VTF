"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookmarkCheck,
  Check,
  Copy,
  ExternalLink,
  FlaskConical,
  LogIn,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import {
  deleteSavedSeed,
  fetchSavedSeeds,
  type SavedSeed,
} from "@/lib/supabase";
import { PulseMatrixLoader } from "@/components/PulseMatrixLoader";
import { formatTaskTypeLabel } from "@/types/report";

export default function WorkspacePage() {
  const { user, loading: authLoading, configured } = useAuth();
  const [seeds, setSeeds] = useState<SavedSeed[]>([]);
  const [fetching, setFetching] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setSeeds([]);
      return;
    }

    let cancelled = false;
    setFetching(true);
    setError(null);

    fetchSavedSeeds(user.id).then(({ data, error: fetchErr }) => {
      if (cancelled) return;
      if (fetchErr) {
        setError(fetchErr);
      } else {
        setSeeds(data);
      }
      setFetching(false);
    });

    return () => {
      cancelled = true;
    };
  }, [user]);

  async function handleDelete(seedRowId: string) {
    if (!user) return;
    setDeletingId(seedRowId);
    const { error: delErr } = await deleteSavedSeed(seedRowId, user.id);
    if (delErr) {
      setError(delErr);
    } else {
      setSeeds((prev) => prev.filter((item) => item.id !== seedRowId));
    }
    setDeletingId(null);
  }

  async function handleCopyHash(id: string, hash: string) {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setCopiedId(null);
    }
  }

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#1F1F22]">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#FAFAFA]">
            My Saved Runs
          </h1>
          <p className="text-sm text-[#A1A1AA] max-w-2xl">
            Private deterministic seeds, Human-vs-VLM challenge history, and
            RLVR JSONL export logs scoped strictly to your account via Supabase
            Row-Level Security.
          </p>
        </div>

        <Link
          href="/studio"
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#000000] bg-gradient-to-r from-[#FF6B00] via-[#FF9500] to-[#FFB84D] hover:brightness-110 rounded-xl transition-all whitespace-nowrap shrink-0"
        >
          <FlaskConical className="w-4 h-4" />
          New Live Seed
        </Link>
      </div>

      {authLoading ? (
        <div className="py-12">
          <PulseMatrixLoader label="Checking session..." compact />
        </div>
      ) : !user ? (
        <section className="shining-border-card rounded-2xl p-8 max-w-xl space-y-5">
          <div className="space-y-2">
            <h2 className="text-lg font-semibold text-[#FAFAFA]">
              Sign in to access your private workspace
            </h2>
            <p className="text-sm text-[#A1A1AA] leading-relaxed">
              Your saved telemetry seeds, SHA-256 verification digests, and RLVR
              export history are isolated per account using Supabase RLS
              policies (<code className="font-mono text-[#FAFAFA]">auth.uid() = user_id</code>).
            </p>
            {!configured && (
              <p className="text-xs font-mono text-[#FFB84D] pt-1">
                Note: Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
                in your deployment environment to enable live cloud sync.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#000000] bg-gradient-to-r from-[#FF6B00] via-[#FF9500] to-[#FFB84D] hover:brightness-110 rounded-xl transition-all"
            >
              <LogIn className="w-4 h-4" />
              Sign In or Create Account
            </Link>
            <Link
              href="/lab"
              className="px-4 py-2.5 text-sm font-semibold text-[#FAFAFA] bg-[#0D0D0F] hover:bg-[#141417] border border-[#1F1F22] rounded-xl transition-colors"
            >
              Browse Public Benchmark Lab
            </Link>
          </div>
        </section>
      ) : fetching ? (
        <div className="py-12">
          <PulseMatrixLoader label="Loading saved runs..." compact />
        </div>
      ) : (
        <div className="space-y-4">
          {error && (
            <div className="bg-[#FF2E54]/[0.08] border border-[#FF2E54]/30 rounded-xl p-4 text-xs font-mono text-[#FFB4C2]">
              {error}
            </div>
          )}

          {seeds.length === 0 ? (
            <section className="bg-[#09090B] border border-[#1F1F22] rounded-2xl p-10 text-center space-y-4">
              <BookmarkCheck className="w-7 h-7 text-[#FF9500] mx-auto" />
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[#FAFAFA]">
                  No saved seeds yet
                </h2>
                <p className="text-xs text-[#A1A1AA] max-w-md mx-auto leading-relaxed">
                  Generate a chart in Live Seed Studio and click Save Seed to My
                  Workspace to persist deterministic seeds under your account.
                </p>
              </div>
              <div className="pt-1 flex justify-center gap-3">
                <Link
                  href="/studio"
                  className="px-4 py-2 text-xs font-semibold text-[#000000] bg-gradient-to-r from-[#FF6B00] to-[#FFB84D] rounded-xl"
                >
                  Open Live Seed Studio
                </Link>
                <Link
                  href="/lab"
                  className="px-4 py-2 text-xs font-semibold text-[#FAFAFA] bg-[#141417] border border-[#2E2E33] rounded-xl"
                >
                  Open Benchmark Lab
                </Link>
              </div>
            </section>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {seeds.map((item) => {
                const studioHref = `/studio?seed=${item.seed}&task_type=${encodeURIComponent(
                  item.task_type
                )}&difficulty=${encodeURIComponent(
                  item.difficulty
                )}&theme=${encodeURIComponent(item.theme)}`;
                const guessMatchesTruth =
                  item.user_guess !== null &&
                  item.user_guess.trim().toLowerCase() ===
                    item.exact_answer.trim().toLowerCase();

                return (
                  <article
                    key={item.id}
                    className="bg-[#09090B] border border-[#1F1F22] hover:border-[#2E2E33] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                        <span className="text-[#FFB84D] font-semibold">
                          Seed {item.seed}
                        </span>
                        <span aria-hidden="true" className="text-[#52525B]">
                          ·
                        </span>
                        <span className="text-[#FAFAFA]">
                          {formatTaskTypeLabel(item.task_type)}
                        </span>
                        <span aria-hidden="true" className="text-[#52525B]">
                          ·
                        </span>
                        <span className="capitalize text-[#A1A1AA]">
                          {item.difficulty}
                        </span>
                        <span aria-hidden="true" className="text-[#52525B]">
                          ·
                        </span>
                        <span className="text-[#71717A]">{item.theme}</span>
                      </div>

                      <p className="text-sm text-[#FAFAFA] leading-relaxed">
                        {item.question}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[#71717A]">
                        <span>
                          Truth:{" "}
                          <strong className="text-[#00E599]">
                            {item.exact_answer}
                          </strong>
                        </span>
                        {item.user_guess && (
                          <span>
                            Your guess:{" "}
                            <strong
                              className={
                                guessMatchesTruth
                                  ? "text-[#00E599]"
                                  : "text-[#FF2E54]"
                              }
                            >
                              {item.user_guess}
                            </strong>
                          </span>
                        )}
                        <span>
                          {new Date(item.created_at).toLocaleString()}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyHash(item.id, item.image_sha256)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono text-[#A1A1AA] hover:text-[#FAFAFA] bg-[#0D0D0F] border border-[#1F1F22] rounded-xl transition-colors"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#00E599]" />
                            SHA Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy SHA
                          </>
                        )}
                      </button>

                      <Link
                        href={studioHref}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#FFB84D] bg-[#14100C] hover:bg-[#1E160E] border border-[#FF6B00]/40 rounded-xl transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Re-open
                      </Link>

                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        disabled={deletingId === item.id}
                        aria-label={`Delete saved seed ${item.seed}`}
                        className="inline-flex items-center justify-center w-9 h-9 text-[#71717A] hover:text-[#FF2E54] bg-[#0D0D0F] border border-[#1F1F22] rounded-xl transition-colors disabled:opacity-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
