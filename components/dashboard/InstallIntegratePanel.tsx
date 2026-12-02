"use client";

import React, { useState, useEffect } from "react";
import {
  Code,
  Download,
  Copy,
  Check,
  FileCode2,
  ShieldCheck,
  Globe,
  Terminal,
  Sparkles,
  Key,
} from "lucide-react";
import { toast } from "sonner";

interface InstallIntegratePanelProps {
  onGoToKeys?: () => void;
}

export const InstallIntegratePanel: React.FC<InstallIntegratePanelProps> = ({
  onGoToKeys,
}) => {
  const [origin, setOrigin] = useState("https://your-rto-shield-domain.vercel.app");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location?.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  const copySnippet = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success("Snippet copied to clipboard");
    setTimeout(() => setCopiedId(null), 2500);
  };

  const autoHookSnippet = `<script src="${origin}/rto-shield.js"></script>
<script>
  RTOShield.init({
    apiKey: "YOUR_RTOS_LIVE_API_KEY",
    apiUrl: "${origin}",
    formSelector: "#checkout-form",
    fields: {
      customerName: "#customer-name",
      address: "#shipping-address",
      pincode: "#pincode",
      phone: "#phone",
      cartValue: "#cart-total",
      paymentMethod: "select[name='payment_method']"
    },
    onAllow: function (res) { console.log("Order allowed:", res); },
    onConvertUPI: function (res) { console.log("Converted to UPI:", res); },
    onConfirmCOD: function (res) { console.log("Address confirmed for COD:", res); },
    onAbandon: function (res) { console.log("Checkout paused/abandoned:", res); }
  });
</script>`;

  const programmaticSnippet = `const result = await RTOShield.evaluate({
  apiKey: "YOUR_RTOS_LIVE_API_KEY",
  apiUrl: "${origin}",
  address: "Flat 402, Green Glen Layout, Bellandur",
  pincode: "560103",
  phone: "9876543210",
  cartValue: 2499,
  paymentMethod: "COD",
  orderId: "ORD-90124",
  sourceApp: "custom_web_checkout"
});
// result.action -> "ALLOW" | "NUDGE" | "LOCK_COD"
// Fail-open (3500ms timeout) -> { action: "ALLOW", scoring_mode: "client_fail_open" }`;

  const demoDownloadUrl = `/api/sdk/demo-html?origin=${encodeURIComponent(origin)}`;

  return (
    <div className="space-y-8">
      {/* Hero Banner: Downloadable External Test Store + SDK Files */}
      <div className="glass-twilight border border-white/15 rounded-3xl p-6 sm:p-8 shadow-glass">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2 mb-2 font-mono text-xs">
              <Code className="w-4 h-4 text-peach" />
              <span className="text-peach font-bold uppercase tracking-wider">
                ZERO-DEPENDENCY SHADOW DOM SDK (v2.0)
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Install &amp; Integrate RTO-Shield
            </h2>
            <p className="text-xs text-twilight-muted mt-1 max-w-[68ch] leading-relaxed">
              Drop one script tag into any external storefront (Shopify, WooCommerce, Webflow, or plain HTML). Renders an isolated Shadow DOM intervention modal with automatic <code className="text-powder">Idempotency-Key</code> deduplication and 3500ms client fail-open protection.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={demoDownloadUrl}
              download="rto-shield-external-demo.html"
              className="px-5 py-2.5 rounded-full bg-peach hover:bg-peach-light text-lavender-dark font-bold text-xs shadow-peach-sm transition-all active:scale-[0.98] flex items-center gap-2"
            >
              <Download className="w-4 h-4 text-lavender-dark" strokeWidth={2.2} />
              <span>Download External Store Test File (.html)</span>
            </a>

            <a
              href="/api/sdk/download"
              download="rto-shield-sdk.js"
              className="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-xs transition-all flex items-center gap-2"
            >
              <FileCode2 className="w-3.5 h-3.5 text-powder" />
              <span>Download JS SDK (.js)</span>
            </a>

            <a
              href="/api/sdk/types"
              download="rto-shield.d.ts"
              className="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-xs transition-all flex items-center gap-2"
            >
              <Download className="w-3.5 h-3.5 text-lavender" />
              <span>Types (.d.ts)</span>
            </a>
          </div>
        </div>

        {/* Highlights row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6">
          <div className="rounded-2xl bg-black/30 border border-white/10 p-4">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-powder mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span>Shadow DOM Isolation</span>
            </div>
            <p className="text-[11px] text-twilight-muted leading-relaxed">
              Mounts inside <code className="text-white">attachShadow({`{ mode: "open" }`})</code> so host CSS never breaks the modal and SDK styles never leak.
            </p>
          </div>

          <div className="rounded-2xl bg-black/30 border border-white/10 p-4">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-peach mb-1">
              <Globe className="w-4 h-4" />
              <span>file:// &amp; CORS Ready</span>
            </div>
            <p className="text-[11px] text-twilight-muted leading-relaxed">
              Open <code className="text-white">rto-shield-external-demo.html</code> directly from disk, paste your <code className="text-white">rtos_live_...</code> key, and watch this dashboard update live in 3s.
            </p>
          </div>

          <div className="rounded-2xl bg-black/30 border border-white/10 p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-emerald-400 mb-1">
                <Sparkles className="w-4 h-4" />
                <span>3500ms Fail-Open Safety</span>
              </div>
              <p className="text-[11px] text-twilight-muted leading-relaxed">
                If your network drops, checkout automatically receives <code className="text-white">ALLOW</code> so real shoppers are never blocked.
              </p>
            </div>
            {onGoToKeys && (
              <button
                onClick={onGoToKeys}
                className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-peach hover:underline text-left"
              >
                <Key className="w-3 h-3" />
                <span>Manage x-api-key credentials →</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Code Snippets Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Auto-Hook Snippet */}
        <div className="glass-twilight border border-white/15 rounded-3xl p-6 shadow-glass flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-4">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-peach" />
              <h3 className="text-sm font-bold text-white font-mono uppercase tracking-wider">
                1. Auto-Hook Checkout Form
              </h3>
            </div>
            <button
              onClick={() => copySnippet(autoHookSnippet, "auto-hook")}
              className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs font-mono text-white flex items-center gap-1.5 transition-colors"
            >
              {copiedId === "auto-hook" ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-peach" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <p className="text-xs text-twilight-muted mb-3">
            Intercepts COD form submissions automatically and mounts the Shadow DOM intervention modal for Medium/High risk orders.
          </p>
          <pre className="flex-1 bg-black/50 border border-white/10 rounded-2xl p-4 text-[11px] font-mono text-lavender overflow-x-auto leading-relaxed">
            {autoHookSnippet}
          </pre>
        </div>

        {/* Programmatic Snippet */}
        <div className="glass-twilight border border-white/15 rounded-3xl p-6 shadow-glass flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-4">
            <div className="flex items-center gap-2">
              <Code className="w-4 h-4 text-powder" />
              <h3 className="text-sm font-bold text-white font-mono uppercase tracking-wider">
                2. Programmatic JS / TS API
              </h3>
            </div>
            <button
              onClick={() => copySnippet(programmaticSnippet, "prog-api")}
              className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs font-mono text-white flex items-center gap-1.5 transition-colors"
            >
              {copiedId === "prog-api" ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-powder" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <p className="text-xs text-twilight-muted mb-3">
            Call <code className="text-powder">RTOShield.evaluate(...)</code> inside React/Next.js checkout handlers with automatic <code className="text-powder">Idempotency-Key</code> protection.
          </p>
          <pre className="flex-1 bg-black/50 border border-white/10 rounded-2xl p-4 text-[11px] font-mono text-lavender overflow-x-auto leading-relaxed">
            {programmaticSnippet}
          </pre>
        </div>
      </div>
    </div>
  );
};
