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
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 xl:px-12 py-8 sm:py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-line">
        <div className="space-y-1.5">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-ink">
            Saved runs
          </h1>
          <p className="text-sm text-secondary max-w-2xl">
            Reopen saved seeds and review your challenge results.
          </p>
        </div>

        <Link
          href="/studio"
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold primary-action rounded-xl transition-all whitespace-nowrap shrink-0"
        >
          <FlaskConical className="w-4 h-4" />
          New seed
        </Link>
      </div>

      {authLoading ? (
        <div className="py-12">
          <PulseMatrixLoader label="Checking session..." compact />
        </div>
      ) : !user ? (
        <section className="shining-border-card rounded-2xl p-8 max-w-xl space-y-5">
          <div className="space-y-2">
            <h2 className="text-lg font-semibold text-ink">
              Sign in to view saved runs
            </h2>
            {!configured && (
              <p className="text-xs font-mono text-accent pt-1">
                Workspace sign-in is unavailable.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold primary-action rounded-xl transition-all"
            >
              <LogIn className="w-4 h-4" />
              Sign in
            </Link>
            <Link
              href="/lab"
              className="secondary-action px-4 py-2.5 text-sm font-semibold rounded-xl"
            >
              View benchmark
            </Link>
          </div>
        </section>
      ) : fetching ? (
        <div className="py-12">
          <PulseMatrixLoader label="Loading saved runs…" compact />
        </div>
      ) : (
        <div className="space-y-4">
          {error && (
            <div className="bg-danger/[0.08] border border-danger/30 rounded-xl p-4 text-xs font-mono text-[#FFB4C2]">
              {error}
            </div>
          )}

          {seeds.length === 0 ? (
            <section className="bg-surface border border-line rounded-2xl p-10 text-center space-y-4">
              <BookmarkCheck className="w-7 h-7 text-accent mx-auto" />
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-ink">
                  No saved seeds yet
                </h2>
                <p className="text-xs text-secondary max-w-md mx-auto leading-relaxed">
                  Generate a chart in Studio and choose Save seed.
                </p>
              </div>
              <div className="pt-1 flex justify-center gap-3">
                <Link
                  href="/studio"
                  className="px-4 py-2 text-xs font-semibold primary-action rounded-xl"
                >
                  Open Studio
                </Link>
                <Link
                  href="/lab"
                  className="px-4 py-2 text-xs font-semibold text-ink bg-raised border border-line-strong rounded-xl"
                >
                  View benchmark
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
                    className="bg-surface border border-line hover:border-line-strong rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                        <span className="text-accent font-semibold">
                          Seed {item.seed}
                        </span>
                        <span aria-hidden="true" className="text-muted">
                          ·
                        </span>
                        <span className="text-ink">
                          {formatTaskTypeLabel(item.task_type)}
                        </span>
                        <span aria-hidden="true" className="text-muted">
                          ·
                        </span>
                        <span className="capitalize text-secondary">
                          {item.difficulty}
                        </span>
                        <span aria-hidden="true" className="text-muted">
                          ·
                        </span>
                        <span className="text-muted">{item.theme}</span>
                      </div>

                      <p className="text-sm text-ink leading-relaxed">
                        {item.question}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-muted">
                        <span>
                          Truth:{" "}
                          <strong className="text-success">
                            {item.exact_answer}
                          </strong>
                        </span>
                        {item.user_guess && (
                          <span>
                            Your guess:{" "}
                            <strong
                              className={
                                guessMatchesTruth
                                  ? "text-success"
                                  : "text-danger"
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
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono text-secondary hover:text-ink bg-raised border border-line rounded-xl transition-colors"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-success" />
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
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-accent bg-accent-soft hover:bg-accent-soft border border-accent-strong/40 rounded-xl transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Re-open
                      </Link>

                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        disabled={deletingId === item.id}
                        aria-label={`Delete saved seed ${item.seed}`}
                        className="inline-flex items-center justify-center w-9 h-9 text-muted hover:text-danger bg-raised border border-line rounded-xl transition-colors disabled:opacity-50"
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
