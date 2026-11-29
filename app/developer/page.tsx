"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import {
  Code,
  Terminal,
  Play,
  Copy,
  Check,
  Zap,
  ShieldCheck,
  CheckCircle2,
  Lock,
  ArrowRight,
  ExternalLink,
  Loader2,
  Key,
} from "lucide-react";
import { toast } from "sonner";

const SAMPLE_PAYLOADS = {
  serial_returner: {
    order_id: "demo_ord_serial_01",
    customer_name: "Amit Verma",
    phone: "9999988888",
    house_flat: "Room 12, Chawl No 4",
    street_area: "Near Railway Crossing",
    landmark: "Opposite tea stall",
    city: "New Delhi",
    state: "Delhi",
    pincode: "110001",
    payment_method: "COD",
    cart_value: 3999,
    cart_items: [{ id: "item-1", name: "Premium Smartwatch", price: 3999, quantity: 1 }],
  },
  clean_buyer: {
    order_id: "demo_ord_clean_02",
    customer_name: "Rahul Sharma",
    phone: "9876543210",
    house_flat: "Flat 402, Green Glen Layout",
    street_area: "Bellandur Outer Ring Road",
    landmark: "Near EcoSpace Tech Park",
    city: "Bengaluru",
    state: "Karnataka",
    pincode: "560103",
    payment_method: "COD",
    cart_value: 1499,
    cart_items: [{ id: "item-2", name: "Wireless Earbuds", price: 1499, quantity: 1 }],
  },
  vague_address: {
    order_id: "demo_ord_vague_03",
    customer_name: "Sunil Kumar",
    phone: "9822334455",
    house_flat: "",
    street_area: "main road market",
    landmark: "behind tree",
    city: "Patna",
    state: "Bihar",
    pincode: "800001",
    payment_method: "COD",
    cart_value: 2899,
    cart_items: [{ id: "item-3", name: "Leather Jacket", price: 2899, quantity: 1 }],
  },
  bulk_csv_scanner: {
    csv: "customer_name,phone,street_area,city,state,pincode,payment_method,cart_value\nRahul Sharma,9876543210,Flat 402 Green Glen Layout,Bengaluru,Karnataka,560103,COD,1499\nAmit Verma,9999988888,Near Railway Crossing Chawl 4,New Delhi,Delhi,110001,COD,3999\nGibberish User,9822334455,asdfghjkl road road,Patna,Bihar,800001,COD,2899",
  },
};

export default function DeveloperPortalPage() {
  const [selectedScenario, setSelectedScenario] = useState<keyof typeof SAMPLE_PAYLOADS>("serial_returner");
  const [requestJson, setRequestJson] = useState(JSON.stringify(SAMPLE_PAYLOADS.serial_returner, null, 2));
  const [apiKey, setApiKey] = useState("rto_live_demo_key_8888");
  const [responseJson, setResponseJson] = useState<string | null>(null);
  const [responseStatus, setResponseStatus] = useState<number | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(id);
    toast.success("Copied to clipboard!");
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const handleScenarioChange = (scenario: keyof typeof SAMPLE_PAYLOADS) => {
    setSelectedScenario(scenario);
    setRequestJson(JSON.stringify(SAMPLE_PAYLOADS[scenario], null, 2));
    setResponseJson(null);
    setResponseStatus(null);
  };

  const handleSendTestRequest = async () => {
    setIsLoading(true);
    setResponseJson(null);
    const start = performance.now();

    try {
      const parsedBody = JSON.parse(requestJson);
      const targetEndpoint = selectedScenario === "bulk_csv_scanner"
        ? "/api/v1/orders/bulk-scan"
        : "/api/v1/score";

      const res = await fetch(targetEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey.trim()}`,
          "x-api-key": apiKey.trim(),
        },
        body: JSON.stringify(parsedBody),
      });

      const end = performance.now();
      setLatencyMs(Math.round(end - start));
      setResponseStatus(res.status);

      const data = await res.json();
      setResponseJson(JSON.stringify(data, null, 2));

      if (res.ok) {
        if (selectedScenario === "bulk_csv_scanner") {
          toast.success(`Batched CSV scored in ${Math.round(end - start)}ms! (${data.total_orders_scanned} orders, mode: ${data.scoring_mode})`);
        } else {
          toast.success(`Evaluated in ${Math.round(end - start)}ms! Risk: ${data.risk_score}/100 (${data.risk_level})`);
        }
      } else {
        toast.error(`Evaluation returned HTTP ${res.status}`);
      }
    } catch (err: any) {
      toast.error(`Request failed: ${err.message}`);
      setResponseJson(JSON.stringify({ error: err.message }, null, 2));
      setResponseStatus(500);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen text-twilight-text flex flex-col font-sans bg-[#0E1126]">
      <Navbar />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-white/10 mb-10">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <span className="w-2 h-2 rounded-full bg-powder animate-pulse" />
              <span className="text-xs font-mono uppercase tracking-[0.16em] text-powder font-bold">
                DEVELOPER PORTAL & API REFERENCE
              </span>
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
              API Documentation & Testing Playground
            </h1>
            <p className="font-sans text-xs sm:text-sm text-twilight-muted mt-2 max-w-[65ch] leading-relaxed">
              Integrate the autonomous RTO-Shield risk engine directly into your custom apps using authenticated REST endpoints, webhooks, or native SDKs.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/integrations"
              className="px-5 py-2.5 rounded-full bg-peach hover:bg-peach-light text-lavender-dark font-bold text-xs active:scale-[0.98] transition-all shadow-peach-sm flex items-center gap-2"
            >
              <span>Download Plugins & SDKs</span>
              <ArrowRight className="w-4 h-4 text-lavender-dark" />
            </Link>
          </div>
        </div>

        {/* Section 1: Interactive API Testing Playground */}
        <div className="mb-16">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 font-mono text-xs">
              <Terminal className="w-4 h-4 text-peach" />
              <span className="font-bold text-white uppercase tracking-wider">LIVE API TEST HARNESS</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-twilight-muted">
                {selectedScenario === "bulk_csv_scanner" ? "POST /api/v1/orders/bulk-scan" : "POST /api/v1/score"}
              </span>
            </div>

            {/* Scenario Pills */}
            <div className="flex items-center gap-1.5 font-mono text-xs flex-wrap">
              <span className="text-twilight-muted text-[11px] mr-1 hidden sm:inline">Scenario Preset:</span>
              {(
                [
                  { id: "serial_returner", label: "Serial Returner COD" },
                  { id: "clean_buyer", label: "Clean Buyer COD" },
                  { id: "vague_address", label: "Vague Address COD" },
                  { id: "bulk_csv_scanner", label: "Batched CSV Scanner (15 Rows)" },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => handleScenarioChange(preset.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all ${
                    selectedScenario === preset.id
                      ? "bg-peach text-lavender-dark shadow-peach-sm"
                      : "bg-white/5 hover:bg-white/10 text-twilight-muted hover:text-white"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Playground Grid: Request Editor + Response Inspector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Left: Request Parameters & Editor */}
            <div className="lg:col-span-6 rounded-3xl glass-twilight border border-white/15 p-5 sm:p-6 shadow-glass flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-4">
                  <span className="text-xs font-mono font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                    <Key className="w-3.5 h-3.5 text-powder" />
                    Authentication Key
                  </span>
                  <span className="text-[10px] font-mono text-emerald-400 font-bold">READY TO TEST</span>
                </div>

                <div className="mb-4">
                  <input
                    type="text"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="rto_live_... or rto_test_..."
                    className="w-full bg-black/50 border border-white/15 rounded-xl px-3.5 py-2 text-xs font-mono text-white focus:border-peach focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-between pb-2 mb-2 text-xs font-mono">
                  <span className="text-twilight-muted">JSON Request Body:</span>
                  <button
                    onClick={() => copyToClipboard(requestJson, "req-json")}
                    className="text-twilight-muted hover:text-white text-[11px] flex items-center gap-1"
                  >
                    {copiedKey === "req-json" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>Copy JSON</span>
                  </button>
                </div>

                <textarea
                  rows={13}
                  value={requestJson}
                  onChange={(e) => setRequestJson(e.target.value)}
                  className="w-full bg-[#080A1A] border border-white/15 rounded-2xl p-4 font-mono text-xs text-lavender leading-relaxed focus:border-peach focus:outline-none select-all"
                  spellCheck={false}
                />
              </div>

              <div className="pt-4 mt-2">
                <button
                  onClick={handleSendTestRequest}
                  disabled={isLoading}
                  className="w-full py-3 px-5 rounded-full bg-peach hover:bg-peach-light text-lavender-dark font-bold text-xs transition-all shadow-peach-sm flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.98]"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-lavender-dark" />
                      <span>Evaluating via Gemini & Deterministic Rules...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 text-lavender-dark fill-current" />
                      <span>Send Real Test Request</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Right: Live Response Output */}
            <div className="lg:col-span-6 rounded-3xl glass-twilight border border-white/15 p-5 sm:p-6 shadow-glass flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-4">
                  <div className="flex items-center gap-2 font-mono text-xs font-bold text-white">
                    <span>LIVE SERVER RESPONSE</span>
                    {responseStatus && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] ${
                          responseStatus === 200
                            ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                            : "bg-rose-500/20 text-rose-400 border border-rose-500/30"
                        }`}
                      >
                        HTTP {responseStatus}
                      </span>
                    )}
                  </div>

                  {latencyMs !== null && (
                    <span className="text-[11px] font-mono text-emerald-400 font-bold tabular-nums">
                      Latency: {latencyMs}ms
                    </span>
                  )}
                </div>

                {responseJson ? (
                  <pre className="w-full bg-[#080A1A] border border-white/15 rounded-2xl p-4 font-mono text-xs text-emerald-300 leading-relaxed overflow-x-auto max-h-[420px] overflow-y-auto">
                    {responseJson}
                  </pre>
                ) : (
                  <div className="py-24 text-center text-twilight-muted font-mono text-xs flex flex-col items-center justify-center">
                    <Terminal className="w-10 h-10 text-white/20 mb-3" />
                    <span>Click &quot;Send Real Test Request&quot; to inspect the live JSON response</span>
                  </div>
                )}
              </div>

              {responseJson && (
                <div className="pt-4 mt-2 flex justify-end">
                  <button
                    onClick={() => copyToClipboard(responseJson, "resp-json")}
                    className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-mono text-white transition-all flex items-center gap-1.5"
                  >
                    {copiedKey === "resp-json" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-powder" />}
                    <span>Copy Response JSON</span>
                  </button>
                </div>
              )}
            </div>

          </div>
        </div>

        {/* Section 2: REST API Endpoints Reference */}
        <div className="mb-16">
          <h2 className="font-display text-2xl font-bold text-white mb-6">REST API Endpoints (v1)</h2>

          <div className="space-y-4 font-mono text-xs">
            {[
              {
                method: "POST",
                path: "/api/v1/orders/evaluate",
                desc: "Evaluates an incoming order's physical deliverability, buyer return history, and computes risk score.",
                auth: "Bearer API Key",
              },
              {
                method: "POST",
                path: "/api/v1/orders/events",
                desc: "Reports lifecycle outcome events (order.shipped, order.delivered, order.rto, order.cancelled).",
                auth: "Bearer API Key",
              },
              {
                method: "GET",
                path: "/api/v1/orders",
                desc: "Lists evaluated orders for this store with filtering by risk_level and query search.",
                auth: "Bearer API Key",
              },
              {
                method: "GET",
                path: "/api/v1/orders/:id",
                desc: "Retrieves single order telemetry and full Gemini NLP explanation.",
                auth: "Bearer API Key",
              },
              {
                method: "GET",
                path: "/api/v1/integrations/status",
                desc: "Checks integration connection health, engine ping latency, and webhook deliverability.",
                auth: "Bearer API Key",
              },
              {
                method: "GET",
                path: "/api/v1/usage",
                desc: "Returns monthly order evaluation quota, remaining checks, and estimated avoided RTO losses.",
                auth: "Bearer API Key",
              },
            ].map((ep, idx) => (
              <div
                key={idx}
                className="p-4 sm:p-5 rounded-2xl glass-twilight border border-white/15 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`px-2.5 py-1 rounded-md text-[10px] font-bold ${
                      ep.method === "POST" ? "bg-peach text-lavender-dark" : "bg-powder text-lavender-dark"
                    }`}
                  >
                    {ep.method}
                  </span>
                  <span className="font-bold text-white text-xs sm:text-sm">{ep.path}</span>
                </div>

                <div className="flex flex-col md:flex-row md:items-center gap-3">
                  <span className="text-twilight-muted font-sans text-xs">{ep.desc}</span>
                  <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] text-lavender font-mono">
                    {ep.auth}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Section 3: Webhook HMAC Verification Guide */}
        <div className="rounded-3xl glass-twilight border border-white/15 p-6 sm:p-8 mb-16 shadow-glass">
          <div className="flex items-center gap-2 mb-3">
            <Lock className="w-4 h-4 text-peach" />
            <span className="text-xs font-mono font-bold text-peach uppercase tracking-wider">
              WEBHOOK SECURITY & SIGNATURE VERIFICATION
            </span>
          </div>

          <h3 className="font-display text-xl font-bold text-white mb-2">
            Verifying Inbound RTO-Shield Webhook Signatures
          </h3>
          <p className="text-xs text-twilight-muted font-sans max-w-[70ch] leading-relaxed mb-6">
            All outbound events dispatched by RTO-Shield (such as <code>order.high_risk</code> and <code>order.prepaid_converted</code>) include an <code>x-rto-signature</code> header containing the HMAC-SHA256 hash of the request body using your webhook secret.
          </p>

          <div className="p-4 rounded-2xl bg-[#080A1A] border border-white/15 font-mono text-xs text-lavender leading-relaxed overflow-x-auto">
            <pre>{`// Node.js / Express Webhook Signature Verification
import crypto from "crypto";

function verifyWebhook(reqBodyRaw, signatureHeader, webhookSecret) {
  const signature = signatureHeader.replace(/^sha256=/, "");
  const expected = crypto.createHmac("sha256", webhookSecret).update(reqBodyRaw).digest("hex");
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}`}</pre>
          </div>
        </div>
      </main>
    </div>
  );
}
