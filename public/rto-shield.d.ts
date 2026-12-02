/**
 * TypeScript declarations for RTO-Shield Client JavaScript SDK (window.RTOShield)
 */

export type RTOShieldAction = "ALLOW" | "NUDGE" | "LOCK_COD";
export type RTOShieldRiskLevel = "LOW" | "MEDIUM" | "HIGH";
export type RTOShieldScoringMode = "hybrid_ai" | "gemini_ai" | "edge_fallback" | "client_fail_open" | "prepaid_passthrough";

export interface RTOShieldEvaluateOptions {
  /** Merchant API key (rtos_live_...) */
  apiKey: string;
  /** Base URL of your RTO-Shield instance (e.g. https://your-app.vercel.app) */
  apiUrl?: string;
  /** Full shipping address string */
  address: string;
  /** 6-digit Indian postal pincode */
  pincode: string;
  /** 10-digit customer phone number */
  phone: string;
  /** Total cart value in INR */
  cartValue: number | string;
  /** Selected payment method ("COD" | "UPI" | "PREPAID") */
  paymentMethod?: string;
  /** Optional external order reference ID */
  orderId?: string;
  /** Optional storefront/platform identifier */
  sourceApp?: string;
  /** Optional customer full name */
  customerName?: string;
  /** Optional house/flat number */
  houseFlat?: string;
  /** Optional street/locality */
  streetArea?: string;
  /** Optional delivery landmark */
  landmark?: string;
  /** Optional city */
  city?: string;
  /** Optional state */
  state?: string;
  /** Optional explicit Idempotency-Key (auto-generated if omitted) */
  idempotencyKey?: string;
  /** Client-side fetch timeout in ms before failing open (default: 3500) */
  timeoutMs?: number;
}

export interface RTOShieldResult {
  order_record_id: string | null;
  order_id: string | null;
  risk_score: number;
  risk_level: RTOShieldRiskLevel;
  action: RTOShieldAction;
  recommendation: "ALLOW_COD" | "PREPAID_VERIFICATION" | "DISABLE_COD";
  reasons: string[];
  flags: string[];
  upi_discount: number;
  scoring_mode: RTOShieldScoringMode;
  latency_ms: number;
  intervention_required: boolean;
}

export type FieldSelectorOrFn = string | number | ((form: HTMLFormElement) => string | number);

export interface RTOShieldFieldMapping {
  address: FieldSelectorOrFn;
  pincode: FieldSelectorOrFn;
  phone: FieldSelectorOrFn;
  cartValue: FieldSelectorOrFn;
  paymentMethod: FieldSelectorOrFn;
  customerName?: FieldSelectorOrFn;
  city?: FieldSelectorOrFn;
  state?: FieldSelectorOrFn;
}

export interface RTOShieldInitConfig {
  /** Merchant API key (rtos_live_...) */
  apiKey: string;
  /** Base URL of your RTO-Shield instance */
  apiUrl?: string;
  /** CSS selector for the checkout <form> element */
  formSelector: string;
  /** Field selectors, getter functions, or literal values */
  fields: RTOShieldFieldMapping;
  /** Optional source application tag */
  sourceApp?: string;
  /** Fired when order is LOW risk or non-COD */
  onAllow?: (result: RTOShieldResult) => void;
  /** Fired when shopper switches to UPI inside the Shadow DOM modal */
  onConvertUPI?: (result: RTOShieldResult) => void;
  /** Fired when shopper confirms address & keeps COD on a NUDGE modal */
  onConfirmCOD?: (result: RTOShieldResult) => void;
  /** Fired when shopper cancels / dismisses via Esc or Edit Address */
  onAbandon?: (result: RTOShieldResult) => void;
}

export interface RTOShieldOutcomeOptions {
  apiKey?: string;
  apiUrl?: string;
  orderRecordId: string | null;
  finalPaymentMethod: "COD" | "PREPAID_CONVERTED" | "ABANDONED";
  addressConfirmed?: boolean;
}

export interface RTOShieldSDK {
  readonly version: string;
  evaluate(options: RTOShieldEvaluateOptions): Promise<RTOShieldResult>;
  reportOutcome(options: RTOShieldOutcomeOptions): Promise<{ success: boolean }>;
  showInterventionModal(assessment: RTOShieldResult, config: Partial<RTOShieldInitConfig>): void;
  init(config: RTOShieldInitConfig): void;
}

declare global {
  interface Window {
    RTOShield: RTOShieldSDK;
  }
}
