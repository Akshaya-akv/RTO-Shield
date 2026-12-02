"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { DashboardHeader } from "@/components/dashboard/Header";
import { KpiCards } from "@/components/dashboard/KpiCards";
import { ThresholdSlider } from "@/components/dashboard/ThresholdSlider";
import { AnalyticsCharts } from "@/components/dashboard/AnalyticsCharts";
import { LiveRiskFeed } from "@/components/dashboard/LiveRiskFeed";
import { ApiKeysAndRules } from "@/components/dashboard/ApiKeysAndRules";
import { InstallIntegratePanel } from "@/components/dashboard/InstallIntegratePanel";
import { BulkCsvScanner } from "@/components/dashboard/BulkCsvScanner";
import { ResetDemoModal } from "@/components/dashboard/ResetDemoModal";
import { MerchantAnalytics, OrderRecord } from "@/types";
import { toast } from "sonner";
import { Loader2, LayoutDashboard, Code, FileSpreadsheet } from "lucide-react";

type DashboardTab = "overview" | "install" | "scanner";

export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");
  const [analytics, setAnalytics] = useState<MerchantAnalytics | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState("ALL");
  const [selectedStore, setSelectedStore] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);

  // Fetch Analytics & Orders
  const loadDashboardData = useCallback(async (mode: boolean | "initial" | "refresh" | "silent" = "initial", storeIdOverride?: string) => {
    const isRefresh = mode === true || mode === "refresh";
    const isInitial = mode === "initial";

    if (isRefresh) setIsRefreshing(true);
    else if (isInitial) setIsLoading(true);

    const storeIdToUse = storeIdOverride !== undefined ? storeIdOverride : selectedStore;

    try {
      // 1. Fetch Analytics KPI and charts
      const analyticsRes = await fetch("/api/analytics");
      if (analyticsRes.ok) {
        const analyticsData: MerchantAnalytics = await analyticsRes.json();
        setAnalytics(analyticsData);
      }

      // 2. Fetch Orders with active filter, store, and search
      const queryParams = new URLSearchParams();
      if (activeFilter !== "ALL") queryParams.set("risk_level", activeFilter);
      if (searchQuery.trim()) queryParams.set("search", searchQuery.trim());
      if (storeIdToUse !== "ALL") queryParams.set("store_id", storeIdToUse);

      const ordersRes = await fetch(`/api/orders?${queryParams.toString()}`);
      if (ordersRes.ok) {
        const ordersData = await ordersRes.json();
        setOrders(ordersData.orders || []);
      }
    } catch (err) {
      if (mode !== "silent") {
        console.error("Dashboard data load error:", err);
        toast.error("Failed to load merchant telemetry");
      }
    } finally {
      if (mode === "initial") setIsLoading(false);
      if (mode === "refresh") setIsRefreshing(false);
    }
  }, [activeFilter, searchQuery, selectedStore]);

  // Initial load
  useEffect(() => {
    loadDashboardData("initial");
  }, [loadDashboardData]);

  // Requirement 3: 3-second lightweight polling for closed-loop real-time sync
  useEffect(() => {
    const pollTimer = setInterval(() => {
      // Poll silently if the tab is visible
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        loadDashboardData("silent");
      }
    }, 3000);

    return () => clearInterval(pollTimer);
  }, [loadDashboardData]);

  const handleFilterChange = (level: string) => {
    setActiveFilter(level);
  };

  const handleSearchChange = (query: string) => {
    setSearchQuery(query);
  };

  const handleThresholdChanged = (newThreshold: number) => {
    // Re-fetch analytics with updated threshold calculation
    loadDashboardData(true);
  };

  return (
    <div className="min-h-screen text-twilight-text flex flex-col font-sans">
      <Navbar onResetDemo={() => loadDashboardData(true)} />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
        {/* Header */}
        <DashboardHeader
          onRefresh={() => loadDashboardData(true)}
          onOpenResetModal={() => setIsResetModalOpen(true)}
          isRefreshing={isRefreshing}
          selectedStore={selectedStore}
          onStoreChange={(storeId) => {
            setSelectedStore(storeId);
            loadDashboardData(true, storeId);
          }}
        />

        {/* Dashboard Sub-Navigation Tabs */}
        <div className="flex items-center flex-wrap gap-2 mb-8">
          <button
            onClick={() => setActiveTab("overview")}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-mono font-bold transition-all ${
              activeTab === "overview"
                ? "bg-peach text-lavender-dark shadow-peach-sm"
                : "bg-white/10 text-lavender/80 hover:text-white border border-white/15"
            }`}
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>Overview &amp; Telemetry</span>
          </button>

          <button
            onClick={() => setActiveTab("install")}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-mono font-bold transition-all ${
              activeTab === "install"
                ? "bg-peach text-lavender-dark shadow-peach-sm"
                : "bg-white/10 text-lavender/80 hover:text-white border border-white/15"
            }`}
          >
            <Code className="w-3.5 h-3.5" />
            <span>Install &amp; Integrate</span>
          </button>

          <button
            onClick={() => setActiveTab("scanner")}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-mono font-bold transition-all ${
              activeTab === "scanner"
                ? "bg-peach text-lavender-dark shadow-peach-sm"
                : "bg-white/10 text-lavender/80 hover:text-white border border-white/15"
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Bulk CSV Scanner</span>
          </button>
        </div>

        {activeTab === "install" ? (
          <InstallIntegratePanel
            onGoToKeys={() => {
              setActiveTab("overview");
              setTimeout(() => {
                document.getElementById("api-keys-section")?.scrollIntoView({ behavior: "smooth" });
              }, 80);
            }}
          />
        ) : activeTab === "scanner" ? (
          <BulkCsvScanner onScanComplete={() => loadDashboardData("silent")} />
        ) : isLoading && !analytics ? (
          <div className="py-24 flex flex-col items-center justify-center">
            <Loader2 className="w-8 h-8 text-powder animate-spin mb-3" strokeWidth={2} />
            <p className="text-xs font-mono text-twilight-muted uppercase tracking-[0.1em] font-semibold">
              Connecting to Telemetry Engine...
            </p>
          </div>
        ) : analytics ? (
          <>
            {/* 4 Prominent KPI Cards */}
            <KpiCards kpis={analytics.kpi} />

            {/* Threshold Slider for Dynamic Policy Modulation */}
            <ThresholdSlider
              initialThreshold={analytics.active_threshold}
              onThresholdChanged={handleThresholdChanged}
            />

            {/* Recharts Analytics Charts */}
            <AnalyticsCharts
              riskDistribution={analytics.charts.risk_distribution}
              paymentConversion={analytics.charts.payment_conversion}
              activityTimeline={analytics.charts.activity_timeline}
            />

            {/* Live Risk Table */}
            <LiveRiskFeed
              orders={orders}
              onFilterChange={handleFilterChange}
              activeFilter={activeFilter}
              onSearchChange={handleSearchChange}
              searchQuery={searchQuery}
            />

            {/* Production Multi-Tenant API Keys & Risk Interventions */}
            <div id="api-keys-section">
              <ApiKeysAndRules />
            </div>
          </>
        ) : (
          <div className="py-12 text-center text-muted text-xs">
            Failed to connect to data service. Click Refresh to retry.
          </div>
        )}
      </main>

      {/* Reset Confirmation Modal */}
      <ResetDemoModal
        isOpen={isResetModalOpen}
        onClose={() => setIsResetModalOpen(false)}
        onResetComplete={() => loadDashboardData(true)}
      />
    </div>
  );
}
