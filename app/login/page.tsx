"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldAlert, Lock, Mail, ArrowRight, Loader2, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error("Please enter your email and password");
      return;
    }

    setIsLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        toast.error(error.message);
      } else if (data.session) {
        toast.success("Signed in successfully!");
        router.push("/dashboard");
      }
    } catch (err: any) {
      toast.error("Sign in failed: " + (err.message || "Unknown error"));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen text-twilight-text flex flex-col justify-center items-center px-4 py-12">
      {/* Background brand glow */}
      <div className="absolute top-1/4 -translate-y-1/2 w-96 h-96 bg-powder/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative w-full max-w-md">
        {/* Logo / Header */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-2.5 group mb-4">
            <div className="w-10 h-10 rounded-full bg-peach shadow-peach-sm flex items-center justify-center text-lavender-dark group-hover:scale-105 transition-transform">
              <ShieldAlert className="w-5 h-5 text-lavender-dark" strokeWidth={2.3} />
            </div>
            <span className="font-display font-extrabold text-2xl tracking-tight text-white">
              rto-shield
            </span>
          </Link>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            Merchant Command Sign In
          </h1>
          <p className="text-xs text-twilight-muted mt-1.5 font-medium">
            Access your store telemetry, RTO prevention rules, and API keys
          </p>
        </div>

        {/* Form Card */}
        <div className="glass-twilight border border-white/15 rounded-3xl p-6 sm:p-8 shadow-glass">
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-mono text-twilight-muted uppercase tracking-wider mb-2 font-bold">
                Merchant Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-twilight-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="merchant@brand.com"
                  className="w-full bg-black/40 border border-white/15 rounded-2xl pl-10 pr-4 py-2.5 text-xs text-white placeholder:text-twilight-muted/60 focus:border-peach focus:outline-none transition-colors"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-mono text-twilight-muted uppercase tracking-wider mb-2 font-bold">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-twilight-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full bg-black/40 border border-white/15 rounded-2xl pl-10 pr-4 py-2.5 text-xs text-white placeholder:text-twilight-muted/60 focus:border-peach focus:outline-none transition-colors"
                  required
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 px-5 rounded-full bg-peach hover:bg-peach-light text-lavender-dark font-bold text-xs transition-all shadow-peach-sm flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.98]"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In to Dashboard</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Links */}
          <div className="mt-6 pt-5 border-t border-white/10 text-center text-xs text-twilight-muted">
            <span>Don&apos;t have a merchant account? </span>
            <Link href="/signup" className="text-peach hover:underline font-bold">
              Register store
            </Link>
          </div>

          <div className="mt-4 text-center">
            <Link
              href="/storefront"
              className="text-[11px] font-mono text-powder hover:text-white transition-colors flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-3 h-3 text-peach" />
              <span>Or test the live Storefront Simulator</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
