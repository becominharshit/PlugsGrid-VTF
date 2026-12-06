"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { PulseGridLogo } from "@/components/PulseGridLogo";
import { NeonInputBox } from "@/components/NeonInputBox";
import { PulseMatrixLoader } from "@/components/PulseMatrixLoader";

type AuthMode = "signin" | "signup";

export default function LoginPage() {
  const router = useRouter();
  const {
    user,
    configured,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    signOut,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (!email.trim() || password.length < 6) {
      setError("Enter a valid email address and a password of at least 6 characters.");
      return;
    }

    setSubmitting(true);
    if (mode === "signin") {
      const { error: signInErr } = await signInWithEmail(email, password);
      setSubmitting(false);
      if (signInErr) {
        setError(signInErr);
      } else {
        router.push("/workspace");
      }
    } else {
      const { error: signUpErr, requiresEmailConfirmation } =
        await signUpWithEmail(email, password);
      setSubmitting(false);
      if (signUpErr) {
        setError(signUpErr);
      } else if (requiresEmailConfirmation) {
        setNotice(
          "Account created. Check your inbox for the Supabase confirmation link before signing in."
        );
      } else {
        router.push("/workspace");
      }
    }
  }

  async function handleGoogleOAuth() {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    const { error: oauthErr } = await signInWithGoogle();
    if (oauthErr) {
      setError(oauthErr);
      setSubmitting(false);
    }
  }

  return (
    <div className="relative min-h-[calc(100vh-110px)] flex items-center justify-center px-4 py-12 overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[440px] hero-solar-glow"
      />

      <div className="relative z-10 w-full max-w-[440px]">
        <div className="shining-border-card rounded-2xl p-7 sm:p-8 space-y-6">
          <div className="space-y-3 text-center">
            <div className="flex justify-center">
              <PulseGridLogo />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#FAFAFA]">
              {mode === "signin" ? "Sign in to Workspace" : "Create Account"}
            </h1>
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              Save deterministic seeds, Human-vs-VLM challenge scores, and RLVR
              JSONL export packs under private Supabase RLS isolation.
            </p>
          </div>

          {user ? (
            <div className="space-y-4 pt-2 text-center">
              <div className="bg-[#00E599]/[0.07] border border-[#00E599]/30 rounded-xl p-4 space-y-1">
                <p className="text-xs text-[#00E599] font-medium">
                  Signed in
                </p>
                <p className="text-sm font-mono text-[#FAFAFA] break-all">
                  {user.email}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <Link
                  href="/workspace"
                  className="flex-1 py-2.5 text-center text-xs font-semibold text-[#000000] bg-gradient-to-r from-[#FF6B00] to-[#FFB84D] rounded-xl"
                >
                  Open My Saved Runs
                </Link>
                <button
                  type="button"
                  onClick={() => signOut()}
                  className="flex-1 py-2.5 text-xs font-semibold text-[#FAFAFA] bg-[#141417] hover:bg-[#1F1F22] border border-[#2E2E33] rounded-xl transition-colors"
                >
                  Sign Out
                </button>
              </div>
            </div>
          ) : (
            <>
              {!configured && (
                <div className="bg-[#FFB84D]/[0.08] border border-[#FFB84D]/30 rounded-xl p-3.5 text-xs text-[#FFB84D] leading-relaxed">
                  Supabase Auth requires{" "}
                  <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                  <code className="font-mono">
                    NEXT_PUBLIC_SUPABASE_ANON_KEY
                  </code>{" "}
                  in your environment. Public benchmark routes work without sign-in.
                </div>
              )}

              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#0A0A0A] border border-[#1F1F22] rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMode("signin");
                    setError(null);
                    setNotice(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                    mode === "signin"
                      ? "bg-[#18120C] text-[#FFF3C4] border border-[#FF6B00]/40"
                      : "text-[#A1A1AA] hover:text-[#FAFAFA] border border-transparent"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setError(null);
                    setNotice(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                    mode === "signup"
                      ? "bg-[#18120C] text-[#FFF3C4] border border-[#FF6B00]/40"
                      : "text-[#A1A1AA] hover:text-[#FAFAFA] border border-transparent"
                  }`}
                >
                  Sign Up
                </button>
              </div>

              <button
                type="button"
                onClick={handleGoogleOAuth}
                disabled={submitting}
                className="w-full h-11 px-4 inline-flex items-center justify-center gap-2.5 text-sm font-medium text-[#FAFAFA] bg-[#0D0D0F] hover:bg-[#141417] border border-[#2E2E33] hover:border-[#FF6B00]/45 rounded-xl transition-colors disabled:opacity-60"
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="#FAFAFA"
                    d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.74 4.35-5.27 4.35-3.17 0-5.76-2.62-5.76-5.85s2.59-5.85 5.76-5.85c1.81 0 3.02.77 3.71 1.44l2.53-2.44C16.78 4.2 14.68 3.25 12.17 3.25 7.21 3.25 3.2 7.26 3.2 12.22s4.01 8.97 8.97 8.97c5.18 0 8.61-3.64 8.61-8.77 0-.59-.06-1.04-.14-1.32z"
                  />
                </svg>
                Continue with Google
              </button>

              <div className="flex items-center gap-3 text-[11px] text-[#52525B]">
                <span className="h-px flex-1 bg-[#1F1F22]" />
                <span>or continue with email</span>
                <span className="h-px flex-1 bg-[#1F1F22]" />
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-medium text-[#A1A1AA] mb-1.5"
                  >
                    Email Address
                  </label>
                  <NeonInputBox active={submitting}>
                    <input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="researcher@lab.org"
                      required
                      className="w-full bg-transparent text-sm text-[#FAFAFA] placeholder:text-[#52525B] focus:outline-none"
                    />
                  </NeonInputBox>
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium text-[#A1A1AA] mb-1.5"
                  >
                    Password
                  </label>
                  <NeonInputBox active={submitting}>
                    <input
                      id="auth-password"
                      type="password"
                      autoComplete={
                        mode === "signin" ? "current-password" : "new-password"
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      minLength={6}
                      required
                      className="w-full bg-transparent text-sm text-[#FAFAFA] placeholder:text-[#52525B] focus:outline-none"
                    />
                  </NeonInputBox>
                </div>

                {error && (
                  <div className="bg-[#FF2E54]/[0.08] border border-[#FF2E54]/30 rounded-xl p-3 flex items-start gap-2 text-xs text-[#FFB4C2]">
                    <AlertCircle className="w-4 h-4 text-[#FF2E54] shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {notice && (
                  <div className="bg-[#00E599]/[0.08] border border-[#00E599]/30 rounded-xl p-3 flex items-start gap-2 text-xs text-[#00E599]">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{notice}</span>
                  </div>
                )}

                {submitting ? (
                  <div className="flex justify-center py-1">
                    <PulseMatrixLoader label="Authenticating..." compact />
                  </div>
                ) : (
                  <button
                    type="submit"
                    className="w-full h-11 text-sm font-semibold text-[#000000] bg-gradient-to-r from-[#FF6B00] via-[#FF9500] to-[#FFB84D] hover:brightness-110 rounded-xl transition-all"
                  >
                    {mode === "signin" ? "Sign In" : "Create Account"}
                  </button>
                )}
              </form>

              <p className="text-[11px] text-center text-[#71717A]">
                By continuing you agree to our{" "}
                <Link
                  href="/terms"
                  className="text-[#A1A1AA] hover:text-[#FFB84D] underline"
                >
                  Terms
                </Link>{" "}
                and{" "}
                <Link
                  href="/privacy"
                  className="text-[#A1A1AA] hover:text-[#FFB84D] underline"
                >
                  Privacy Policy
                </Link>
                .
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
