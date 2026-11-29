"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  RefreshCw,
  Calendar,
  Store,
  Layers,
  ExternalLink,
  Plus,
  ShieldCheck,
  ChevronDown,
} from "lucide-react";

interface HeaderProps {
  onRefresh: () => void;
  onOpenResetModal: () => void;
  isRefreshing: boolean;
  selectedStore?: string;
  onStoreChange?: (storeId: string) => void;
}

export const DashboardHeader: React.FC<HeaderProps> = ({
  onRefresh,
  onOpenResetModal,
  isRefreshing,
  selectedStore = "ALL",
  onStoreChange,
}) => {
  const [today, setToday] = useState("Today");

  useEffect(() => {
    setToday(
      new Intl.DateTimeFormat("en-IN", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date())
    );
  }, []);

  const STORES = [
    { id: "ALL", name: "All Connected Stores (3)", platform: "MULTI", isSandbox: false },
    { id: "10000000-0000-0000-0000-000000000001", name: "Apex Electronics Flagship", platform: "Shopify", isSandbox: false },
    { id: "10000000-0000-0000-0000-000000000002", name: "Apex Gear D2C", platform: "WooCommerce", isSandbox: false },
    { id: "10000000-0000-0000-0000-000000000003", name: "RTO-Shield Simulator", platform: "Sandbox", isSandbox: true },
  ];

  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-white/10 mb-8">
      <div>
        <div className="flex items-center flex-wrap gap-2 mb-2 font-mono text-[11px]">
          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-powder/25 text-white border border-powder/50 text-[10px] uppercase tracking-wider font-bold">
            <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
            LIVE TELEMETRY (3S SYNC)
          </span>

          {/* Multi-Store Selector Dropdown */}
          <div className="relative inline-flex items-center">
            <select
              value={selectedStore}
              onChange={(e) => onStoreChange && onStoreChange(e.target.value)}
              className="appearance-none bg-white/10 border border-white/20 text-white text-xs font-mono rounded-full pl-8 pr-8 py-1 focus:border-peach focus:outline-none cursor-pointer"
            >
              {STORES.map((s) => (
                <option key={s.id} value={s.id} className="bg-[#11142B] text-white">
                  {s.name} ({s.platform})
                </option>
              ))}
            </select>
            <Store className="w-3.5 h-3.5 text-peach absolute left-2.5 pointer-events-none" strokeWidth={2} />
            <ChevronDown className="w-3 h-3 text-twilight-muted absolute right-2.5 pointer-events-none" />
          </div>

          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
            PROD ENVIRONMENT
          </span>
        </div>

        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
          Merchant Command Center
        </h1>
        <p className="font-sans text-xs sm:text-sm text-twilight-muted mt-1 max-w-[65ch]">
          Multi-store delivery risk evaluation, COD-to-prepaid conversion telemetry, and avoided courier loss analytics.
        </p>
      </div>

      <div className="flex items-center flex-wrap gap-2.5 font-mono">
        <div className="flex items-center gap-1.5 text-xs text-lavender bg-white/10 px-3.5 py-2 rounded-full border border-white/15 tabular-nums">
          <Calendar className="w-3.5 h-3.5 text-powder" strokeWidth={2} />
          <span>{today}</span>
        </div>

        <button
          onClick={onRefresh}
          disabled={isRefreshing}
          className="flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-white/10 border border-white/20 text-white hover:bg-white/20 transition-all disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-powder ${isRefreshing ? "animate-spin" : ""}`} strokeWidth={2} />
          <span>Sync</span>
        </button>

        <Link
          href="/integrations"
          className="flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border border-white/20 bg-white/10 text-white hover:bg-white/20 transition-all"
        >
          <Layers className="w-3.5 h-3.5 text-powder" strokeWidth={2} />
          <span>Integrations</span>
        </Link>

        <button
          onClick={onOpenResetModal}
          className="flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border border-peach/50 bg-peach/15 text-peach hover:bg-peach/25 transition-all"
        >
          <span>Reset Demo</span>
        </button>

        <Link
          href="/storefront"
          className="flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-peach hover:bg-peach-light text-lavender-dark transition-all font-sans shadow-peach-sm"
        >
          <ShoppingBag className="w-3.5 h-3.5 text-lavender-dark" strokeWidth={2} />
          <span>Sandbox Simulator</span>
        </Link>
      </div>
    </div>
  );
};
