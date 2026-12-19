"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { sanitizeRedirectPath } from "@/lib/auth-org";
import { useWorkspace } from "@/lib/workspace-context";
import { Button, Input } from "@/components/ui/primitives";

function GoogleIcon() {
  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshWorkspace } = useWorkspace();
  const rawNext = searchParams.get("next");
  const nextPath = rawNext ? sanitizeRedirectPath(rawNext, "/dashboard") : "";
  const callbackError = searchParams.get("error");

  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>(callbackError || "");
  const [infoMsg, setInfoMsg] = useState<string>("");

  const handleGoogleSignIn = async () => {
    setErrorMsg("");
    setInfoMsg("");
    setGoogleLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        setErrorMsg(
          "Supabase authentication is not configured in this environment. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
        );
        setGoogleLoading(false);
        return;
      }

      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath || "/dashboard")}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo },
      });

      if (error) {
        setErrorMsg(error.message);
        setGoogleLoading(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to initiate Google sign-in");
      setGoogleLoading(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setInfoMsg("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
          next: nextPath || undefined,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || "Invalid email or password.");
        setLoading(false);
        return;
      }

      await refreshWorkspace();
      router.replace(data.redirectTo || nextPath || "/dashboard");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Sign-in failed");
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setInfoMsg("");
    if (!email.trim()) {
      setErrorMsg("Enter your account email to receive a password reset link.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        setErrorMsg("Supabase authentication is not configured in this environment.");
        setLoading(false);
        return;
      }

      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?next=/settings`,
      });

      if (error) {
        setErrorMsg(error.message);
      } else {
        setInfoMsg(
          "Password reset instructions sent. Check your inbox (and spam folder) to set a new password."
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not send reset email");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-5 bg-[#F5F7FB]">
      <div className="w-full max-w-[24.5rem] space-y-4">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <div className="h-11 w-11 rounded-2xl bg-white border border-[#DBEAFE] flex items-center justify-center shadow-[0_6px_18px_-4px_rgba(37,99,235,0.28)] p-2 mb-2.5">
            <img src="/velo-icon.png" alt="Velo AI" className="h-full w-full object-contain" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xl font-bold tracking-tight text-[#0F172A]">Velo AI</span>
            <span className="text-[0.65rem] font-bold tracking-wider uppercase px-2 py-0.5 rounded-md bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]">
              OMS
            </span>
          </div>
          <p className="text-xs text-[#64748B] mt-1">
            {mode === "signin"
              ? "Sign in to your merchant workspace"
              : "Reset your Velo AI account password"}
          </p>
        </div>

        {/* Auth Card */}
        <div className="velo-card p-5 sm:p-6 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#047857]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {mode === "signin" ? (
            <>
              {/* Google OAuth CTA */}
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={googleLoading || loading}
                className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-full bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-semibold text-[#0F172A] shadow-2xs transition-all cursor-pointer disabled:opacity-60"
              >
                {googleLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
                ) : (
                  <GoogleIcon />
                )}
                <span>Continue with Google</span>
              </button>

              <div className="relative flex items-center justify-center">
                <div className="w-full border-t border-[#E2E8F0]" />
                <span className="px-3 bg-white text-[11px] font-medium text-[#94A3B8] uppercase tracking-wider shrink-0">
                  or sign in with email
                </span>
                <div className="w-full border-t border-[#E2E8F0]" />
              </div>

              {/* Email & Password Form */}
              <form onSubmit={(e) => void handleEmailSignIn(e)} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Work Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <Input
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="owner@yourbusiness.lk"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-[#334155]">Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg("");
                        setInfoMsg("");
                        setMode("forgot");
                      }}
                      className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <Input
                      type="password"
                      required
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={loading || googleLoading}
                  className="w-full"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Signing in...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign in to Velo AI</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </Button>
              </form>
            </>
          ) : (
            <form onSubmit={(e) => void handleForgotPassword(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Account Email
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <Input
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="owner@yourbusiness.lk"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>

              <Button type="submit" variant="primary" size="lg" disabled={loading} className="w-full">
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending reset link...</span>
                  </>
                ) : (
                  <span>Send Password Reset Email</span>
                )}
              </Button>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg("");
                  setInfoMsg("");
                  setMode("signin");
                }}
                className="w-full text-center text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                Back to Sign In
              </button>
            </form>
          )}

          {/* Existing Velo.ai Customer Notice */}
          <div className="pt-3.5 border-t border-[#EEF2F7] flex items-start gap-2.5 text-xs text-[#475569] bg-[#F8FAFC] -mx-5 -mb-5 sm:-mx-6 sm:-mb-6 px-5 sm:px-6 py-3.5 rounded-b-[1.15rem]">
            <ShieldCheck className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="text-[#0F172A]">Already a Velo.ai WhatsApp customer?</strong> Sign
              in directly above with your existing Velo.ai email and password — your business
              workspace links automatically.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F5F7FB]">
          <Loader2 className="w-6 h-6 animate-spin text-[#2563EB]" />
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
