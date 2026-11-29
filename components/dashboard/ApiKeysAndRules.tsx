"use client";

import React, { useState, useEffect } from "react";
import {
  Key,
  Plus,
  Copy,
  Check,
  Trash2,
  Sliders,
  ShieldCheck,
  AlertTriangle,
  Lock,
  Loader2,
  RefreshCw,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";

interface ApiKeyItem {
  id: string;
  label: string;
  key_prefix: string;
  is_active: boolean;
  last_used_at: string | null;
  created_at: string;
}

interface MerchantSettings {
  store_name: string;
  nudge_threshold: number;
  lock_threshold: number;
  upi_discount_amount: number;
}

export const ApiKeysAndRules: React.FC = () => {
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [settings, setSettings] = useState<MerchantSettings>({
    store_name: "Apex Electronics Flagship",
    nudge_threshold: 40,
    lock_threshold: 75,
    upi_discount_amount: 50,
  });

  const [isLoadingKeys, setIsLoadingKeys] = useState(true);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isCreatingKey, setIsCreatingKey] = useState(false);
  const [newKeyLabel, setNewKeyLabel] = useState("");

  // Modal for one-time raw key display
  const [createdRawKey, setCreatedRawKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const fetchKeys = async () => {
    setIsLoadingKeys(true);
    try {
      const res = await fetch("/api/merchant/keys");
      if (res.ok) {
        const data = await res.json();
        setKeys(data.keys || []);
      }
    } catch {
      console.warn("Failed to load API keys");
    } finally {
      setIsLoadingKeys(false);
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await fetch("/api/merchant/settings");
      if (res.ok) {
        const data = await res.json();
        if (data.settings) setSettings(data.settings);
      }
    } catch {
      console.warn("Failed to load merchant settings");
    }
  };

  useEffect(() => {
    fetchKeys();
    fetchSettings();
  }, []);

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingKey(true);
    try {
      const res = await fetch("/api/merchant/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: newKeyLabel || "Production API Key" }),
      });

      const data = await res.json();
      if (res.ok && data.rawKey) {
        setCreatedRawKey(data.rawKey);
        setNewKeyLabel("");
        fetchKeys();
        toast.success("Production API key generated!");
      } else {
        toast.error(data.message || "Failed to generate key");
      }
    } catch (err: any) {
      toast.error("Error: " + err.message);
    } finally {
      setIsCreatingKey(false);
    }
  };

  const handleRevokeKey = async (keyId: string) => {
    if (!confirm("Are you sure you want to revoke this API key? Connected storefronts using it will immediately be rejected with 401.")) {
      return;
    }

    try {
      const res = await fetch(`/api/merchant/keys?id=${keyId}`, { method: "DELETE" });
      if (res.ok) {
        toast.success("API key revoked");
        fetchKeys();
      } else {
        toast.error("Failed to revoke key");
      }
    } catch {
      toast.error("Network error revoking key");
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    try {
      const res = await fetch("/api/merchant/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });

      const data = await res.json();
      if (res.ok) {
        toast.success("Risk thresholds & rules saved!");
      } else {
        toast.error(data.message || "Failed to save settings");
      }
    } catch (err: any) {
      toast.error("Failed to save rules: " + err.message);
    } finally {
      setIsSavingSettings(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(true);
    toast.success("Copied to clipboard!");
    setTimeout(() => setCopiedKey(false), 3000);
  };

  return (
    <div className="mt-12 pt-10 border-t border-white/10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 mb-2 font-mono text-xs">
            <Key className="w-4 h-4 text-peach" />
            <span className="text-peach font-bold uppercase tracking-wider">
              MULTI-TENANT CONTROL
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            API Keys &amp; Risk Interventions
          </h2>
          <p className="text-xs text-twilight-muted mt-1 font-medium">
            Manage hashed production credentials, customize decision thresholds, and configure UPI conversion discounts
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: API Keys Table (7 cols) */}
        <div className="lg:col-span-7 glass-twilight border border-white/15 rounded-3xl p-6 shadow-glass flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-5">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-powder" />
                <h3 className="text-sm font-bold text-white font-mono uppercase tracking-wider">
                  Active API Keys
                </h3>
              </div>

              <span className="text-[11px] font-mono text-twilight-muted">
                {keys.filter((k) => k.is_active).length} Active Credentials
              </span>
            </div>

            {/* Form to create new key */}
            <form onSubmit={handleCreateKey} className="flex gap-2.5 mb-6">
              <input
                type="text"
                value={newKeyLabel}
                onChange={(e) => setNewKeyLabel(e.target.value)}
                placeholder="Key label (e.g. Shopify Flagship, Mobile App)"
                className="flex-1 bg-black/40 border border-white/15 rounded-2xl px-4 py-2 text-xs text-white placeholder:text-twilight-muted/60 focus:border-peach focus:outline-none font-mono"
              />
              <button
                type="submit"
                disabled={isCreatingKey}
                className="py-2 px-4 rounded-2xl bg-peach hover:bg-peach-light text-lavender-dark font-bold text-xs transition-all shadow-peach-sm flex items-center gap-1.5 disabled:opacity-50 active:scale-[0.98] whitespace-nowrap"
              >
                {isCreatingKey ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>Generate Key</span>
              </button>
            </form>

            {/* Table */}
            {isLoadingKeys ? (
              <div className="py-12 flex justify-center items-center">
                <Loader2 className="w-6 h-6 text-powder animate-spin" />
              </div>
            ) : keys.length === 0 ? (
              <div className="py-10 text-center text-xs text-twilight-muted font-mono">
                No API keys generated yet. Click &quot;Generate Key&quot; above to create one.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead>
                    <tr className="border-b border-white/10 text-twilight-muted text-[10px] uppercase tracking-wider">
                      <th className="pb-3 font-semibold">Key Label</th>
                      <th className="pb-3 font-semibold">Key Prefix</th>
                      <th className="pb-3 font-semibold">Status</th>
                      <th className="pb-3 font-semibold">Last Used</th>
                      <th className="pb-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {keys.map((k) => (
                      <tr key={k.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-3 text-white font-medium">{k.label}</td>
                        <td className="py-3">
                          <code className="px-2 py-0.5 rounded bg-black/40 border border-white/10 text-powder text-[11px]">
                            {k.key_prefix}...
                          </code>
                        </td>
                        <td className="py-3">
                          {k.is_active ? (
                            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] text-rose-400">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                              Revoked
                            </span>
                          )}
                        </td>
                        <td className="py-3 text-twilight-muted text-[11px]">
                          {k.last_used_at
                            ? new Date(k.last_used_at).toLocaleDateString("en-IN", {
                                month: "short",
                                day: "numeric",
                              })
                            : "Never"}
                        </td>
                        <td className="py-3 text-right">
                          {k.is_active && (
                            <button
                              onClick={() => handleRevokeKey(k.id)}
                              className="text-rose-400/80 hover:text-rose-300 transition-colors p-1"
                              title="Revoke Key"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between text-[11px] font-mono text-twilight-muted">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-powder" />
              Keys are SHA-256 hashed at rest
            </span>
            <span>Rate Limit: 60 req / min</span>
          </div>
        </div>

        {/* Right Column: Saveable Rules & Thresholds (5 cols) */}
        <div className="lg:col-span-5 glass-twilight border border-white/15 rounded-3xl p-6 shadow-glass flex flex-col justify-between">
          <form onSubmit={handleSaveSettings}>
            <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-5">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-peach" />
                <h3 className="text-sm font-bold text-white font-mono uppercase tracking-wider">
                  Merchant Risk Rules
                </h3>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30">
                SAVED TO DB
              </span>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-mono text-twilight-muted uppercase tracking-wider mb-1.5 font-bold">
                  Store Display Name
                </label>
                <input
                  type="text"
                  value={settings.store_name}
                  onChange={(e) => setSettings({ ...settings, store_name: e.target.value })}
                  className="w-full bg-black/40 border border-white/15 rounded-2xl px-3.5 py-2 text-xs text-white font-mono focus:border-peach focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-mono text-twilight-muted uppercase tracking-wider font-bold">
                    Nudge Threshold (Medium Risk)
                  </label>
                  <span className="text-xs font-mono font-bold text-peach">
                    {settings.nudge_threshold} / 100
                  </span>
                </div>
                <input
                  type="range"
                  min="20"
                  max="60"
                  value={settings.nudge_threshold}
                  onChange={(e) =>
                    setSettings({ ...settings, nudge_threshold: parseInt(e.target.value, 10) })
                  }
                  className="w-full accent-peach cursor-pointer"
                />
                <p className="text-[10px] text-twilight-muted mt-1">
                  Orders scoring above this receive the ₹{settings.upi_discount_amount} UPI instant incentive nudge.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-mono text-twilight-muted uppercase tracking-wider font-bold">
                    Lock Threshold (High Risk)
                  </label>
                  <span className="text-xs font-mono font-bold text-rose-400">
                    {settings.lock_threshold} / 100
                  </span>
                </div>
                <input
                  type="range"
                  min="60"
                  max="90"
                  value={settings.lock_threshold}
                  onChange={(e) =>
                    setSettings({ ...settings, lock_threshold: parseInt(e.target.value, 10) })
                  }
                  className="w-full accent-rose-400 cursor-pointer"
                />
                <p className="text-[10px] text-twilight-muted mt-1">
                  Orders scoring above this have Cash on Delivery disabled entirely.
                </p>
              </div>

              <div>
                <label className="block text-xs font-mono text-twilight-muted uppercase tracking-wider mb-1.5 font-bold">
                  UPI Conversion Discount (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-twilight-muted">
                    ₹
                  </span>
                  <input
                    type="number"
                    min="10"
                    max="500"
                    step="5"
                    value={settings.upi_discount_amount}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        upi_discount_amount: parseInt(e.target.value, 10) || 50,
                      })
                    }
                    className="w-full bg-black/40 border border-white/15 rounded-2xl pl-8 pr-4 py-2 text-xs text-white font-mono focus:border-peach focus:outline-none"
                  />
                </div>
                <p className="text-[10px] text-twilight-muted mt-1">
                  Immediate discount offered to customers who switch from COD to UPI.
                </p>
              </div>
            </div>

            <div className="pt-5 mt-4 border-t border-white/10">
              <button
                type="submit"
                disabled={isSavingSettings}
                className="w-full py-2.5 px-4 rounded-full bg-peach hover:bg-peach-light text-lavender-dark font-bold text-xs transition-all shadow-peach-sm flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isSavingSettings ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving Rules...</span>
                  </>
                ) : (
                  <span>Save Merchant Rules</span>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* One-Time Key Display Modal */}
      {createdRawKey && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-lavender border border-white max-w-lg w-full rounded-3xl p-6 sm:p-8 shadow-2xl text-left animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-peach flex items-center justify-center text-lavender-dark">
                <Key className="w-5 h-5 text-lavender-dark" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-[#191A36]">
                  Production API Key Generated
                </h3>
                <span className="text-[10px] font-mono uppercase tracking-wider text-rose-600 font-bold">
                  COPY NOW — THIS KEY CANNOT BE VIEWED AGAIN
                </span>
              </div>
            </div>

            <p className="text-xs text-[#4A4B68] leading-relaxed mb-4">
              Store this secret key securely in your environment variables or storefront integration. We only store a cryptographic SHA-256 hash.
            </p>

            <div className="relative mb-5">
              <textarea
                readOnly
                rows={2}
                value={createdRawKey}
                className="w-full bg-white border border-[#D5D3EE] rounded-2xl p-3 font-mono text-xs text-[#191A36] select-all focus:outline-none"
              />
              <button
                onClick={() => copyToClipboard(createdRawKey)}
                className="absolute right-2.5 top-2.5 p-2 rounded-xl bg-[#E9E8F8] hover:bg-peach text-[#191A36] transition-colors"
                title="Copy to clipboard"
              >
                {copiedKey ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setCreatedRawKey(null)}
                className="py-2.5 px-6 rounded-full bg-[#191A36] hover:bg-[#2A2B4C] text-white font-bold text-xs transition-colors"
              >
                Done, I Have Saved It
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
