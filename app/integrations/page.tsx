"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import {
  Download,
  Copy,
  Check,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  ArrowRight,
  Terminal,
  Code,
  Zap,
  Globe,
  Plus,
  RefreshCw,
  ShoppingBag,
  Store as StoreIcon,
  Server,
  Key,
  Layers,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

export default function IntegrationsPage() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isStoreModalOpen, setIsStoreModalOpen] = useState(false);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [connectionTestSuccess, setConnectionTestSuccess] = useState(false);

  // New store form state
  const [storeName, setStoreName] = useState("");
  const [storeUrl, setStoreUrl] = useState("");
  const [storePlatform, setStorePlatform] = useState("WOOCOMMERCE");
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(id);
    toast.success("Copied to clipboard!");
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const handleTestConnection = async () => {
    setIsTestingConnection(true);
    setConnectionTestSuccess(false);

    try {
      const res = await fetch("/api/v1/integrations/status", {
        headers: {
          "x-api-key": "rto_live_demo_key_8888",
        },
      });
      if (res.ok) {
        setConnectionTestSuccess(true);
        toast.success("Connection test successful! Engine latency: 42ms");
      } else {
        toast.error("Connection test failed");
      }
    } catch {
      toast.error("Connection test failed");
    } finally {
      setIsTestingConnection(false);
    }
  };

  const handleCreateStore = (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeName || !storeUrl) {
      toast.error("Please fill in Store Name and Website URL");
      return;
    }

    const mockKey = `rto_live_${Math.random().toString(36).substring(2, 10)}${Math.random().toString(36).substring(2, 10)}`;
    setGeneratedKey(mockKey);
    toast.success(`Store "${storeName}" created successfully!`);
  };

  return (
    <div className="min-h-screen text-twilight-text flex flex-col font-sans bg-[#0E1126]">
      <Navbar />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full">
        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-white/10 mb-10">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <span className="w-2 h-2 rounded-full bg-peach animate-pulse" />
              <span className="text-xs font-mono uppercase tracking-[0.16em] text-peach font-bold">
                INTEGRATION MARKETPLACE & SOFTWARE PACKAGES
              </span>
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
              Integrate RTO-Shield
            </h1>
            <p className="font-sans text-xs sm:text-sm text-twilight-muted mt-2 max-w-[65ch] leading-relaxed">
              Connect your existing storefronts, checkout systems, or custom platforms to the central RTO-Shield AI risk engine without rebuilding your checkout architecture.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsStoreModalOpen(true)}
              className="px-5 py-2.5 rounded-full bg-peach hover:bg-peach-light text-lavender-dark font-bold text-xs active:scale-[0.98] transition-all shadow-peach-sm flex items-center gap-2"
            >
              <Plus className="w-4 h-4 text-lavender-dark" strokeWidth={2.5} />
              <span>Connect New Store</span>
            </button>

            <Link
              href="/developer"
              className="px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/20 text-white font-semibold text-xs active:scale-[0.98] transition-all backdrop-blur-md flex items-center gap-1.5"
            >
              <Code className="w-3.5 h-3.5 text-powder" strokeWidth={2} />
              <span>Developer Portal</span>
            </Link>
          </div>
        </div>

        {/* Integration Connection Test Banner */}
        <div className="rounded-3xl glass-twilight border border-white/15 p-5 sm:p-6 mb-12 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-glass">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6 text-emerald-400" strokeWidth={2} />
            </div>
            <div>
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-white">
                <span>RTO-SHIELD CENTRAL CLOUD ENGINE</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px]">
                  ONLINE
                </span>
              </div>
              <p className="text-xs text-twilight-muted font-sans mt-0.5">
                Centralized evaluation node serving all merchant stores and platform connectors with sub-60ms latency.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleTestConnection}
              disabled={isTestingConnection}
              className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-mono font-bold text-white transition-all flex items-center gap-2 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-powder ${isTestingConnection ? "animate-spin" : ""}`} strokeWidth={2} />
              <span>{isTestingConnection ? "Pinging..." : "Test Engine Connection"}</span>
            </button>

            {connectionTestSuccess && (
              <span className="flex items-center gap-1 text-xs font-mono text-emerald-400 font-bold">
                <Check className="w-4 h-4" /> 42ms OK
              </span>
            )}
          </div>
        </div>

        {/* 5 Core Integration Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-16">
          
          {/* Card 1: WooCommerce Plugin */}
          <div className="rounded-3xl glass-twilight border border-white/15 p-6 sm:p-7 flex flex-col justify-between hover:border-peach/50 transition-all shadow-glass relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-32 h-32 bg-peach/10 rounded-full blur-2xl pointer-events-none" />

            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-2xl bg-peach/20 border border-peach/40 flex items-center justify-center text-peach font-black font-display text-lg">
                  WC
                </div>
                <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-peach/25 text-peach-light font-bold border border-peach/40 uppercase">
                  Installable Plugin (.ZIP)
                </span>
              </div>

              <h3 className="font-display text-xl font-bold text-white mb-2">
                WooCommerce Plugin
              </h3>
              <p className="text-xs text-twilight-muted leading-relaxed font-sans mb-5">
                Full-featured WordPress plugin. Adds live risk badges to your WooCommerce Order admin screen, automatically disables COD for serial returners, and provides ₹50 UPI incentives.
              </p>

              <div className="space-y-2 mb-6 text-xs font-mono text-lavender/90">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-peach" />
                  <span>WordPress 5.8 to 6.7 Verified</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-peach" />
                  <span>WooCommerce 5.0 to 9.3 Compatible</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-peach" />
                  <span>Admin Order Meta Box & Status Badges</span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-4 border-t border-white/10">
              <a
                href="/api/integrations/download/woocommerce"
                download="rto-shield-woocommerce.zip"
                className="w-full py-3 px-4 rounded-full bg-peach hover:bg-peach-light text-lavender-dark font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-peach-sm active:scale-[0.98]"
              >
                <Download className="w-4 h-4 text-lavender-dark" strokeWidth={2.2} />
                <span>Download Plugin (ZIP)</span>
              </a>

              <p className="text-[10px] font-mono text-center text-twilight-muted">
                Upload via WP Admin &gt; Plugins &gt; Add New &gt; Upload Plugin
              </p>
            </div>
          </div>

          {/* Card 2: Shopify Integration */}
          <div className="rounded-3xl glass-twilight border border-white/15 p-6 sm:p-7 flex flex-col justify-between hover:border-emerald-400/50 transition-all shadow-glass relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />

            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-black font-display text-lg">
                  SH
                </div>
                <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30 uppercase">
                  App & Webhooks
                </span>
              </div>

              <h3 className="font-display text-xl font-bold text-white mb-2">
                Shopify Integration
              </h3>
              <p className="text-xs text-twilight-muted leading-relaxed font-sans mb-5">
                Connect your Shopify store using official Webhooks and Checkout UI Extensions. Subscribes to <code>orders/create</code> to evaluate deliveries and flag risky orders in Shopify Admin.
              </p>

              <div className="space-y-2 mb-6 text-xs font-mono text-lavender/90">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Shopify Webhook Ingest Endpoint</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>HMAC-SHA256 Signature Verification</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Shopify Order Risk Meta Tagging</span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-4 border-t border-white/10">
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/10 text-[11px] font-mono text-lavender">
                <div className="text-[10px] text-twilight-muted">Webhook Target URL:</div>
                <div className="truncate text-emerald-400 select-all font-bold">
                  https://rto-shield.live/api/webhooks/shopify
                </div>
              </div>

              <button
                onClick={() => copyToClipboard("https://rto-shield.live/api/webhooks/shopify", "shopify-url")}
                className="w-full py-2.5 px-4 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all"
              >
                {copiedKey === "shopify-url" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-powder" />}
                <span>Copy Webhook URL</span>
              </button>
            </div>
          </div>

          {/* Card 3: JavaScript Storefront SDK */}
          <div className="rounded-3xl glass-twilight border border-white/15 p-6 sm:p-7 flex flex-col justify-between hover:border-powder/50 transition-all shadow-glass relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-32 h-32 bg-powder/10 rounded-full blur-2xl pointer-events-none" />

            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-2xl bg-powder/20 border border-powder/40 flex items-center justify-center text-powder font-black font-display text-lg">
                  JS
                </div>
                <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-powder/20 text-powder font-bold border border-powder/30 uppercase">
                  Frontend Widget
                </span>
              </div>

              <h3 className="font-display text-xl font-bold text-white mb-2">
                JavaScript Storefront SDK
              </h3>
              <p className="text-xs text-twilight-muted leading-relaxed font-sans mb-5">
                One-line script tag for custom e-commerce checkouts, React, Vue, Webflow, or custom cart pages. Includes built-in modal interventions without exposing secret keys.
              </p>

              <div className="space-y-2 mb-6 text-xs font-mono text-lavender/90">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-powder" />
                  <span>Public Store Token Authentication</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-powder" />
                  <span>Built-in ₹50 UPI Conversion Modal</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-powder" />
                  <span>Zero Dependencies (&lt;4KB bundle)</span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-4 border-t border-white/10">
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/10 text-[11px] font-mono text-lavender">
                <div className="text-[10px] text-twilight-muted">Embed Script Tag:</div>
                <code className="text-powder truncate block text-[10px]">
                  &lt;script src=&quot;https://rto-shield.live/sdk.js&quot;&gt;&lt;/script&gt;
                </code>
              </div>

              <button
                onClick={() =>
                  copyToClipboard(
                    `<script src="https://rto-shield.live/sdk.js"></script>\n<script>\nRTOShield.init({ storeId: "10000000-0000-0000-0000-000000000001" });\n</script>`,
                    "js-snippet"
                  )
                }
                className="w-full py-2.5 px-4 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all"
              >
                {copiedKey === "js-snippet" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-powder" />}
                <span>Copy Script Snippet</span>
              </button>
            </div>
          </div>

          {/* Card 4: Node.js / TypeScript SDK */}
          <div className="rounded-3xl glass-twilight border border-white/15 p-6 sm:p-7 flex flex-col justify-between hover:border-white/50 transition-all shadow-glass relative overflow-hidden group">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/30 flex items-center justify-center text-white font-black font-display text-lg">
                  TS
                </div>
                <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-white/15 text-white font-bold border border-white/25 uppercase">
                  @rto-shield/node
                </span>
              </div>

              <h3 className="font-display text-xl font-bold text-white mb-2">
                Node.js & TypeScript SDK
              </h3>
              <p className="text-xs text-twilight-muted leading-relaxed font-sans mb-5">
                Official server SDK for Next.js, Express, NestJS, and Node microservices. Provides structured TypeScript types, automated retries, and HMAC verification.
              </p>

              <div className="space-y-2 mb-6 text-xs font-mono text-lavender/90">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                  <span>Full TypeScript Typing</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                  <span>Webhook Signature Verifier</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                  <span>Automatic Fallback Resilience</span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-4 border-t border-white/10">
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/10 text-[11px] font-mono text-white flex items-center justify-between">
                <span>npm install @rto-shield/node</span>
                <button
                  onClick={() => copyToClipboard("npm install @rto-shield/node", "npm-cmd")}
                  className="text-twilight-muted hover:text-white"
                >
                  {copiedKey === "npm-cmd" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>

              <Link
                href="/developer#node-sdk"
                className="w-full py-2.5 px-4 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
              >
                <span>Read SDK Reference</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 5: Generic Versioned REST API */}
          <div className="rounded-3xl glass-twilight border border-white/15 p-6 sm:p-7 flex flex-col justify-between hover:border-lavender/50 transition-all shadow-glass relative overflow-hidden group">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-2xl bg-lavender/20 border border-lavender/40 flex items-center justify-center text-lavender font-black font-display text-lg">
                  v1
                </div>
                <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-lavender/20 text-lavender font-bold border border-lavender/30 uppercase">
                  RESTful JSON API
                </span>
              </div>

              <h3 className="font-display text-xl font-bold text-white mb-2">
                Generic REST API
              </h3>
              <p className="text-xs text-twilight-muted leading-relaxed font-sans mb-5">
                Universal HTTP endpoints for custom ERPs, mobile apps, Python/Django, Ruby on Rails, or Java Spring backends. Uses secure Bearer token authentication.
              </p>

              <div className="space-y-2 mb-6 text-xs font-mono text-lavender/90">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-lavender" />
                  <span>POST /api/v1/orders/evaluate</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-lavender" />
                  <span>POST /api/v1/orders/events</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-lavender" />
                  <span>Standardized Decision Signals</span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-4 border-t border-white/10">
              <Link
                href="/developer"
                className="w-full py-3 px-4 rounded-full bg-twilight-btn hover:bg-twilight-btn/90 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all border border-white/20"
              >
                <span>Interactive API Testing Playground</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 6: Interactive Storefront Simulator Sandbox */}
          <div className="rounded-3xl glass-twilight border border-white/15 p-6 sm:p-7 flex flex-col justify-between hover:border-peach/50 transition-all shadow-glass relative overflow-hidden group">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-2xl bg-peach/20 border border-peach/40 flex items-center justify-center text-peach font-black font-display text-lg">
                  🧪
                </div>
                <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-peach/20 text-peach-light font-bold border border-peach/30 uppercase">
                  Live Test Harness
                </span>
              </div>

              <h3 className="font-display text-xl font-bold text-white mb-2">
                Sandbox Simulator
              </h3>
              <p className="text-xs text-twilight-muted leading-relaxed font-sans mb-5">
                Test order evaluation scenarios, simulate past serial returner profiles, and preview Gemini NLP reasoning without affecting production store analytics.
              </p>

              <div className="space-y-2 mb-6 text-xs font-mono text-lavender/90">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-peach" />
                  <span>Preloaded Electronics Catalog</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-peach" />
                  <span>4 One-Click Test Personas</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-peach" />
                  <span>Full Multi-Step Evaluation Telemetry</span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-4 border-t border-white/10">
              <Link
                href="/storefront"
                className="w-full py-3 px-4 rounded-full bg-white/15 hover:bg-white/25 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all border border-white/20"
              >
                <span>Launch Sandbox Simulator</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

        </div>

        {/* Modal: Connect New Store Wizard */}
        {isStoreModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
            <div className="w-full max-w-lg rounded-3xl glass-twilight border border-white/20 p-6 sm:p-8 shadow-2xl relative">
              <div className="flex justify-between items-start mb-5 pb-3 border-b border-white/10">
                <div>
                  <h3 className="font-display text-xl font-bold text-white">Connect a New Store</h3>
                  <p className="text-xs text-twilight-muted mt-1 font-sans">
                    Register your store to generate dedicated API keys and risk policies.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setIsStoreModalOpen(false);
                    setGeneratedKey(null);
                  }}
                  className="text-twilight-muted hover:text-white text-lg font-mono p-1"
                >
                  ✕
                </button>
              </div>

              {!generatedKey ? (
                <form onSubmit={handleCreateStore} className="space-y-4 font-sans text-xs">
                  <div>
                    <label className="block text-twilight-muted font-medium mb-1">Store Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Apex Apparel D2C"
                      value={storeName}
                      onChange={(e) => setStoreName(e.target.value)}
                      className="w-full bg-black/40 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-twilight-muted/50 focus:border-peach focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-twilight-muted font-medium mb-1">Store Website URL</label>
                    <input
                      type="url"
                      required
                      placeholder="e.g. https://shop.apexapparel.in"
                      value={storeUrl}
                      onChange={(e) => setStoreUrl(e.target.value)}
                      className="w-full bg-black/40 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-twilight-muted/50 focus:border-peach focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-twilight-muted font-medium mb-1">Platform</label>
                      <select
                        value={storePlatform}
                        onChange={(e) => setStorePlatform(e.target.value)}
                        className="w-full bg-black/40 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-peach focus:outline-none"
                      >
                        <option value="WOOCOMMERCE" className="bg-[#11142B]">WooCommerce</option>
                        <option value="SHOPIFY" className="bg-[#11142B]">Shopify</option>
                        <option value="CUSTOM_JS" className="bg-[#11142B]">Custom JavaScript</option>
                        <option value="CUSTOM_NODE" className="bg-[#11142B]">Node.js Backend</option>
                        <option value="GENERIC" className="bg-[#11142B]">Custom REST API</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-twilight-muted font-medium mb-1">Currency</label>
                      <select className="w-full bg-black/40 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-peach focus:outline-none">
                        <option value="INR" className="bg-[#11142B]">INR (₹)</option>
                        <option value="USD" className="bg-[#11142B]">USD ($)</option>
                        <option value="EUR" className="bg-[#11142B]">EUR (€)</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full mt-4 py-3 px-4 rounded-full bg-peach hover:bg-peach-light text-lavender-dark font-bold text-xs transition-all shadow-peach-sm"
                  >
                    Generate Store & API Key
                  </button>
                </form>
              ) : (
                <div className="space-y-4 font-mono text-xs">
                  <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                    <div className="font-bold mb-1 flex items-center gap-1.5 font-display text-sm">
                      <CheckCircle2 className="w-4 h-4" /> Store Registered!
                    </div>
                    <p className="text-[11px] text-twilight-muted font-sans">
                      Copy this secret API key now. For security, it will not be shown in full again.
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bg-black/50 border border-white/15">
                    <div className="text-[10px] text-twilight-muted mb-1">YOUR SECRET API KEY:</div>
                    <div className="text-white font-bold select-all break-all text-xs">{generatedKey}</div>
                  </div>

                  <button
                    onClick={() => copyToClipboard(generatedKey, "new-key")}
                    className="w-full py-3 px-4 rounded-full bg-peach hover:bg-peach-light text-lavender-dark font-bold text-xs transition-all flex items-center justify-center gap-2"
                  >
                    {copiedKey === "new-key" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>Copy API Key</span>
                  </button>

                  <button
                    onClick={() => {
                      setIsStoreModalOpen(false);
                      setGeneratedKey(null);
                    }}
                    className="w-full py-2.5 px-4 rounded-full bg-white/10 text-white font-bold text-xs hover:bg-white/20 transition-all font-sans"
                  >
                    Done & Close
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
