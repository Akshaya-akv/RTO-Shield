"use client";

import React, { useState } from "react";
import {
  FileSpreadsheet,
  Upload,
  Play,
  Download,
  Loader2,
  ShieldAlert,
  CheckCircle2,
  Zap,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";

interface BulkScannedOrder {
  order_id: string;
  customer_name?: string;
  phone?: string;
  city?: string;
  pincode?: string;
  cart_value?: number;
  payment_method?: string;
  risk_score: number;
  risk_level: "LOW" | "MEDIUM" | "HIGH";
  recommendation: string;
  risk_flags: string[];
  explanation: string;
  scoring_mode: string;
}

interface BulkScanResponse {
  total_orders_scanned: number;
  processing_time_ms: number;
  scoring_mode: string;
  summary: {
    high_risk_count: number;
    medium_risk_count: number;
    low_risk_count: number;
    estimated_rto_losses_avoided: number;
  };
  orders: BulkScannedOrder[];
}

const SAMPLE_CSV = `customer_name,phone,street_area,city,state,pincode,payment_method,cart_value
Rahul Sharma,9876543210,"Flat 402 Green Glen Layout Bellandur",Bengaluru,Karnataka,560103,COD,1499
Rohan Das,9811223344,"Near Main Market",Jaipur,Rajasthan,302001,COD,3499
Test Buyer,9900001111,"asdfg qwert zxcvb test address",Delhi,Delhi,000000,COD,4500
Priya Nair,9845012345,"14B Marine Drive Apartments",Mumbai,Maharashtra,400002,UPI,2199
Vikram Singh,9988776655,"xyz",Lucknow,UP,226001,COD,2999
Ananya Iyer,9822334455,"No 27 4th Cross Indiranagar",Bengaluru,Karnataka,560038,COD,1250
Karan Patel,9711223344,"Opp Railway Crossing",Ahmedabad,Gujarat,380001,COD,3800
Meera Joshi,9899887766,"Plot 18B Sector 62 Noida",Noida,UP,201301,COD,1699`;

interface BulkCsvScannerProps {
  onScanComplete?: () => void;
}

export const BulkCsvScanner: React.FC<BulkCsvScannerProps> = ({
  onScanComplete,
}) => {
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<BulkScanResponse | null>(null);
  const [riskFilter, setRiskFilter] = useState<"ALL" | "HIGH" | "MEDIUM" | "LOW">("ALL");

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || "");
      setCsvText(content);
      toast.success(`Loaded ${file.name}`);
    };
    reader.readAsText(file);
  };

  const handleRunScan = async () => {
    if (!csvText.trim()) {
      toast.error("Please paste CSV data or upload a .csv file first.");
      return;
    }

    setIsScanning(true);
    try {
      const res = await fetch("/api/v1/bulk-score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv: csvText }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Bulk CSV scan failed");
        return;
      }

      setScanResult(data);
      toast.success(
        `Scanned ${data.total_orders_scanned} orders in ${data.processing_time_ms}ms (${data.scoring_mode})`
      );
      if (onScanComplete) onScanComplete();
    } catch (err: any) {
      toast.error("Network error during bulk scan: " + err.message);
    } finally {
      setIsScanning(false);
    }
  };

  const handleExportCsv = () => {
    if (!scanResult?.orders?.length) return;
    const headers = [
      "order_id",
      "customer_name",
      "phone",
      "pincode",
      "cart_value",
      "risk_score",
      "risk_level",
      "recommendation",
      "scoring_mode",
      "flags",
      "explanation",
    ];
    const rows = scanResult.orders.map((o) =>
      [
        o.order_id,
        o.customer_name || "",
        o.phone || "",
        o.pincode || "",
        o.cart_value ?? "",
        o.risk_score,
        o.risk_level,
        o.recommendation,
        o.scoring_mode,
        (o.risk_flags || []).join("|"),
        `"${(o.explanation || "").replace(/"/g, '""')}"`,
      ].join(",")
    );
    const blob = new Blob([[headers.join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rto-shield-bulk-report-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredOrders =
    scanResult?.orders.filter((o) =>
      riskFilter === "ALL" ? true : o.risk_level === riskFilter
    ) || [];

  return (
    <div className="space-y-8">
      {/* Scanner Input Card */}
      <div className="glass-twilight border border-white/15 rounded-3xl p-6 sm:p-8 shadow-glass">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-white/10 mb-6">
          <div>
            <div className="flex items-center gap-2 mb-2 font-mono text-xs">
              <FileSpreadsheet className="w-4 h-4 text-peach" />
              <span className="text-peach font-bold uppercase tracking-wider">
                SINGLE-REQUEST BATCH AI SCANNER
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Bulk Order CSV Scanner
            </h2>
            <p className="text-xs text-twilight-muted mt-1 max-w-[65ch]">
              Upload up to 15 pending COD orders at once. Evaluates deterministic rules + Gemini semantic deliverability in a single structured-JSON request (&lt;3s) to stay safely inside free-tier rate limits.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-xs cursor-pointer transition-all flex items-center gap-2">
              <Upload className="w-3.5 h-3.5 text-powder" />
              <span>Upload .CSV</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                setCsvText(SAMPLE_CSV);
                toast.info("Loaded 8 sample orders");
              }}
              className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-xs transition-all"
            >
              Load Sample 8-Row CSV
            </button>

            <button
              type="button"
              onClick={handleRunScan}
              disabled={isScanning}
              className="px-5 py-2.5 rounded-full bg-peach hover:bg-peach-light text-lavender-dark font-bold text-xs shadow-peach-sm transition-all flex items-center gap-2 disabled:opacity-50"
            >
              {isScanning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Scoring Batch...</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Scan Batch (Max 15 Rows)</span>
                </>
              )}
            </button>
          </div>
        </div>

        <label className="block text-[11px] font-mono uppercase tracking-wider text-twilight-muted mb-2 font-bold">
          CSV Payload Preview / Editor
        </label>
        <textarea
          rows={7}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder="customer_name,phone,street_area,city,state,pincode,payment_method,cart_value"
          className="w-full bg-black/45 border border-white/15 rounded-2xl p-4 text-xs font-mono text-lavender focus:border-peach focus:outline-none leading-relaxed"
        />
      </div>

      {/* Results Area */}
      {scanResult && (
        <div className="glass-twilight border border-white/15 rounded-3xl p-6 sm:p-8 shadow-glass">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-white/10 mb-6">
            <div className="flex flex-wrap items-center gap-3">
              <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-mono text-white font-bold">
                {scanResult.total_orders_scanned} Scanned
              </span>
              <span className="px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/30 text-xs font-mono text-rose-300 font-bold">
                {scanResult.summary.high_risk_count} High Risk
              </span>
              <span className="px-3 py-1 rounded-full bg-peach/20 border border-peach/40 text-xs font-mono text-peach font-bold">
                {scanResult.summary.medium_risk_count} Medium Risk
              </span>
              <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-xs font-mono text-emerald-300 font-bold">
                Est. ₹{scanResult.summary.estimated_rto_losses_avoided} Saved
              </span>
              <span className="px-3 py-1 rounded-full bg-powder/20 border border-powder/40 text-xs font-mono text-powder font-bold flex items-center gap-1.5">
                <Zap className="w-3 h-3" />
                {scanResult.scoring_mode} • {scanResult.processing_time_ms}ms
              </span>
            </div>

            <div className="flex items-center gap-2">
              {(["ALL", "HIGH", "MEDIUM", "LOW"] as const).map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => setRiskFilter(lvl)}
                  className={`px-3 py-1 rounded-full text-[11px] font-mono font-bold transition-colors ${
                    riskFilter === lvl
                      ? "bg-peach text-lavender-dark"
                      : "bg-white/10 text-twilight-muted hover:text-white"
                  }`}
                >
                  {lvl}
                </button>
              ))}

              <button
                onClick={handleExportCsv}
                className="ml-2 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-mono font-bold text-white flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-powder" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-twilight-muted">
                  <th className="pb-3 pr-4">Customer / Phone</th>
                  <th className="pb-3 pr-4">Location</th>
                  <th className="pb-3 pr-4">Score</th>
                  <th className="pb-3 pr-4">Recommendation</th>
                  <th className="pb-3">AI &amp; Rule Signals</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredOrders.map((row) => (
                  <tr key={row.order_id} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 pr-4">
                      <div className="font-bold text-white">{row.customer_name}</div>
                      <div className="text-[11px] text-twilight-muted">
                        {row.phone} • ₹{row.cart_value} ({row.payment_method})
                      </div>
                    </td>
                    <td className="py-3.5 pr-4 text-lavender">
                      <div>{row.city}</div>
                      <div className="text-[11px] text-twilight-muted">PIN: {row.pincode}</div>
                    </td>
                    <td className="py-3.5 pr-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          row.risk_level === "HIGH"
                            ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                            : row.risk_level === "MEDIUM"
                            ? "border-peach/40 bg-peach/20 text-peach"
                            : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                        }`}
                      >
                        {row.risk_level === "HIGH" ? (
                          <ShieldAlert className="w-3 h-3" />
                        ) : row.risk_level === "MEDIUM" ? (
                          <AlertTriangle className="w-3 h-3" />
                        ) : (
                          <CheckCircle2 className="w-3 h-3" />
                        )}
                        {row.risk_score} • {row.risk_level}
                      </span>
                    </td>
                    <td className="py-3.5 pr-4 text-powder font-semibold">
                      {row.recommendation}
                    </td>
                    <td className="py-3.5 text-[11px] text-twilight-muted max-w-md">
                      <div className="text-lavender/90 mb-1">{row.explanation}</div>
                      {row.risk_flags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {row.risk_flags.map((f) => (
                            <span
                              key={f}
                              className="px-1.5 py-0.5 rounded bg-black/40 border border-white/10 text-[10px] text-peach"
                            >
                              {f}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
