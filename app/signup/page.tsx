"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldAlert, Lock, Mail, Store, ArrowRight, Loader2, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";

export default function SignupPage() {
  const router = useRouter();
  const [storeName, setStoreName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeName || !email || !password) {
      toast.error("Please fill in all fields");
      return;
    }

    if (password.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }

    setIsLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            store_name: storeName,
          },
        },
      });

      if (error) {
        toast.error(error.message);
      } else if (data.session) {
        toast.success("Merchant account created successfully!");
        router.push("/dashboard");
      } else {
        toast.success("Registration successful! Check your email to confirm your account.");
        router.push("/login");
      }
    } catch (err: any) {
      toast.error("Registration failed: " + (err.message || "Unknown error"));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen text-twilight-text flex flex-col justify-center items-center px-4 py-12">
      {/* Background glow */}
      <div className="absolute top-1/4 -translate-y-1/2 w-96 h-96 bg-peach/10 rounded-full blur-3xl pointer-events-none" />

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
            Register Your Merchant Store
          </h1>
          <p className="text-xs text-twilight-muted mt-1.5 font-medium">
            Activate autonomous RTO prevention & generate production API keys
          </p>
        </div>

        {/* Form Card */}
        <div className="glass-twilight border border-white/15 rounded-3xl p-6 sm:p-8 shadow-glass">
          <form onSubmit={handleSignup} className="space-y-4">
            <div>
              <label className="block text-xs font-mono text-twilight-muted uppercase tracking-wider mb-2 font-bold">
                Store / Brand Name
              </label>
              <div className="relative">
                <Store className="w-4 h-4 text-twilight-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="Apex Gear D2C"
                  className="w-full bg-black/40 border border-white/15 rounded-2xl pl-10 pr-4 py-2.5 text-xs text-white placeholder:text-twilight-muted/60 focus:border-peach focus:outline-none transition-colors"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-mono text-twilight-muted uppercase tracking-wider mb-2 font-bold">
                Work Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-twilight-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="founder@brand.in"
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
                  placeholder="At least 6 characters"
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
                    <span>Creating merchant account...</span>
                  </>
                ) : (
                  <>
                    <span>Create Merchant Account</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Links */}
          <div className="mt-6 pt-5 border-t border-white/10 text-center text-xs text-twilight-muted">
            <span>Already have an account? </span>
            <Link href="/login" className="text-peach hover:underline font-bold">
              Sign In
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
