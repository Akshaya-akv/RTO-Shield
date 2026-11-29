import {
  AddressData,
  CartItem,
  CustomerHistory,
  RiskEvaluationResult,
  RiskLevel,
  RuleBasedAnalysis,
} from "@/types";
import { analyzeAddressWithGemini, batchAnalyzeAddressesWithGemini } from "./gemini/client";
import { getCustomerHistoryByPhone, getActiveRiskThreshold } from "./supabase/server";

export interface UniversalOrderInput {
  orderId?: string;
  customerName: string;
  phone: string;
  email?: string;
  houseFlat?: string;
  streetArea: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  paymentMethod: "COD" | "UPI" | "PREPAID" | string;
  cartItems?: CartItem[];
  cartValue: number;
  currency?: string;
  storeId?: string;
  organizationId?: string;
  isSandbox?: boolean;
}

export interface StandardizedRiskResponse {
  order_id: string;
  risk_score: number;
  risk_level: RiskLevel;
  risk_flags: string[];
  recommendation: "ALLOW_COD" | "PREPAID_VERIFICATION" | "DISABLE_COD";
  explanation: string;
  intervention_required: boolean;
  threshold_used: number;
  evaluated_at: string;
  scoring_mode: "gemini_ai" | "edge_fallback";
  telemetry: {
    rule_score: number;
    ai_score: number;
    address_quality: "GOOD" | "MODERATE" | "POOR";
    rule_reasons: string[];
    is_ai_fallback: boolean;
    scoring_mode: "gemini_ai" | "edge_fallback";
    customer_history?: {
      delivered_count: number;
      rto_count: number;
      rto_rate_pct: number;
    };
  };
}

/**
 * Calculates rule-based deterministic risk score (0 to 40 points).
 */
export function calculateRuleBasedScore(
  data: {
    phone: string;
    houseFlat?: string;
    streetArea: string;
    pincode: string;
    paymentMethod: string;
  },
  cartItems: CartItem[] = [],
  cartValue: number,
  history: CustomerHistory | null
): RuleBasedAnalysis {
  let score = 0;
  const flags: string[] = [];
  const reasons: string[] = [];

  // 1. Customer RTO History check (0 to 40 pts)
  if (history) {
    if (history.rto_count >= 4) {
      score += 40;
      flags.push("REPEAT_RTO_HISTORY");
      reasons.push(
        `Critical customer delivery record: ${history.rto_count} prior RTO returns recorded out of ${
          history.delivered_count + history.rto_count
        } lifetime orders (+40 pts).`
      );
    } else if (history.rto_count >= 2) {
      score += 35;
      flags.push("PRIOR_RTO_HISTORY");
      reasons.push(
        `History flag: Customer has ${history.rto_count} prior doorstep delivery rejections (+35 pts).`
      );
    } else if (history.delivered_count >= 5 && history.rto_count === 0) {
      reasons.push(
        `Trusted customer profile: ${history.delivered_count} successful deliveries with 0 RTOs recorded.`
      );
    }
  } else {
    reasons.push("New customer profile: No previous order returns on record.");
  }

  // 2. High-Value COD check (15 pts)
  const isCod = data.paymentMethod.toUpperCase() === "COD";
  if (isCod && cartValue > 2500) {
    score += 15;
    flags.push("HIGH_VALUE_COD");
    reasons.push(
      `High-Value COD order (₹${cartValue.toLocaleString(
        "en-IN"
      )}) exceeds recommended cash cutoff (+15 pts).`
    );
  }

  // 3. Indian Pincode validity check (20 pts)
  const cleanPincode = (data.pincode || "").replace(/\s+/g, "");
  const isValidIndianPincode = /^[1-9][0-9]{5}$/.test(cleanPincode);
  if (!isValidIndianPincode) {
    score += 20;
    flags.push("INVALID_PINCODE_FORMAT");
    reasons.push(`Pincode "${data.pincode}" is not a valid 6-digit Indian postal code (+20 pts).`);
  }

  // 4. Missing House/Flat number or Street area (10 pts)
  const hasHouse = data.houseFlat && data.houseFlat.trim().length > 0;
  const hasStreet = data.streetArea && data.streetArea.trim().length > 0;
  if (!hasHouse || !hasStreet) {
    score += 10;
    flags.push("INCOMPLETE_ADDRESS");
    reasons.push("Missing explicit house/flat number or street/area specification (+10 pts).");
  }

  const normalizedRuleScore = Math.min(score, 40);

  const historyDetails = history
    ? {
        delivered_count: history.delivered_count,
        rto_count: history.rto_count,
        rto_rate_pct: Math.round(
          (history.rto_count / Math.max(1, history.delivered_count + history.rto_count)) * 100
        ),
      }
    : undefined;

  return {
    score: normalizedRuleScore,
    flags,
    reasons,
    historyDetails,
  };
}

/**
 * Universal centralized risk engine.
 * Serves the internal checkout simulator, Shopify webhooks, WooCommerce plugin, and the public REST API.
 * Hardened with fail-open edge fallback (2500ms timeout on Gemini).
 */
export async function evaluateUniversalRisk(
  input: UniversalOrderInput,
  options?: {
    customThreshold?: number;
    mediumThreshold?: number;
    failOpen?: boolean;
  }
): Promise<StandardizedRiskResponse> {
  const orderId = input.orderId || `order_${crypto.randomUUID().slice(0, 12)}`;
  const cleanPhone = (input.phone || "").replace(/[^0-9]/g, "");

  // 1. Fetch Customer History
  let history: CustomerHistory | null = null;
  try {
    history = await getCustomerHistoryByPhone(cleanPhone);
  } catch (err) {
    console.warn("Customer history lookup failed, proceeding without history:", err);
  }

  // 2. Fetch Active Risk Threshold
  const activeThreshold = options?.customThreshold ?? (await getActiveRiskThreshold());
  const mediumThreshold = options?.mediumThreshold ?? 40;

  // 3. Deterministic Rules (0 to 40)
  const ruleAnalysis = calculateRuleBasedScore(
    {
      phone: cleanPhone,
      houseFlat: input.houseFlat,
      streetArea: input.streetArea,
      pincode: input.pincode,
      paymentMethod: input.paymentMethod,
    },
    input.cartItems || [],
    input.cartValue,
    history
  );

  // 4. Gemini AI Address NLP (0 to 60) with 2500ms timeout & local JS gibberish edge fallback
  const fullAddressString = [input.houseFlat, input.streetArea, input.landmark]
    .filter(Boolean)
    .join(", ");

  let aiAnalysis = {
    address_score: 15,
    risk_flags: [] as string[],
    explanation: "Standard address deliverability evaluation applied.",
    address_quality: "GOOD" as "GOOD" | "MODERATE" | "POOR",
    is_fallback: true,
    scoring_mode: "edge_fallback" as "gemini_ai" | "edge_fallback",
  };

  try {
    aiAnalysis = await analyzeAddressWithGemini({
      customerName: input.customerName,
      address: fullAddressString,
      houseFlat: input.houseFlat,
      streetArea: input.streetArea,
      landmark: input.landmark,
      city: input.city,
      state: input.state,
      pincode: input.pincode,
      cartItems: input.cartItems,
    });
  } catch (aiErr) {
    console.warn("Gemini address analysis failed, falling back to deterministic baseline:", aiErr);
    if (!options?.failOpen) {
      aiAnalysis.risk_flags.push("AI_EVALUATION_FALLBACK");
    }
  }

  // 5. Final Combined Normalized Score (0 to 100)
  let combinedRawScore = ruleAnalysis.score + aiAnalysis.address_score;

  // Repeat high-risk history baseline
  if (history && history.rto_count >= 4 && input.paymentMethod.toUpperCase() === "COD") {
    combinedRawScore = Math.max(combinedRawScore, 85);
  }

  const final_score = Math.min(Math.max(combinedRawScore, 0), 100);

  // 6. Dynamic Recommendation & Risk Level
  let risk_level: RiskLevel = "LOW";
  let recommendation: "ALLOW_COD" | "PREPAID_VERIFICATION" | "DISABLE_COD" = "ALLOW_COD";
  let intervention_required = false;

  if (final_score >= activeThreshold) {
    risk_level = "HIGH";
    recommendation = "DISABLE_COD";
    intervention_required = true;
  } else if (final_score >= mediumThreshold) {
    risk_level = "MEDIUM";
    recommendation = "PREPAID_VERIFICATION";
    intervention_required = true;
  } else {
    risk_level = "LOW";
    recommendation = "ALLOW_COD";
    intervention_required = false;
  }

  const detected_flags = Array.from(new Set([...ruleAnalysis.flags, ...aiAnalysis.risk_flags]));
  const scoring_mode = (aiAnalysis.scoring_mode || (aiAnalysis.is_fallback ? "edge_fallback" : "gemini_ai")) as "gemini_ai" | "edge_fallback";

  return {
    order_id: orderId,
    risk_score: final_score,
    risk_level,
    risk_flags: detected_flags,
    recommendation,
    explanation: aiAnalysis.explanation,
    intervention_required,
    threshold_used: activeThreshold,
    evaluated_at: new Date().toISOString(),
    scoring_mode,
    telemetry: {
      rule_score: ruleAnalysis.score,
      ai_score: aiAnalysis.address_score,
      address_quality: aiAnalysis.address_quality,
      rule_reasons: ruleAnalysis.reasons,
      is_ai_fallback: Boolean(aiAnalysis.is_fallback),
      scoring_mode,
      customer_history: ruleAnalysis.historyDetails,
    },
  };
}

/**
 * Batched Universal Risk Evaluator.
 * Evaluates up to 15 orders in a SINGLE structured JSON Gemini API call instead of looping 1 call per row.
 * Completes in <3 seconds and stays safely inside Gemini free-tier rate limits.
 */
export async function evaluateBatchOrders(
  orders: UniversalOrderInput[],
  options?: {
    customThreshold?: number;
    mediumThreshold?: number;
  }
): Promise<{
  orders: StandardizedRiskResponse[];
  scoring_mode: "gemini_ai" | "edge_fallback";
  processing_time_ms: number;
}> {
  const startTime = Date.now();
  const cappedOrders = orders.slice(0, 15);
  const activeThreshold = options?.customThreshold ?? (await getActiveRiskThreshold());
  const mediumThreshold = options?.mediumThreshold ?? 40;

  // 1. In parallel, fetch history & compute rule-based scores
  const rulePromises = cappedOrders.map(async (input) => {
    const cleanPhone = (input.phone || "").replace(/[^0-9]/g, "");
    let history: CustomerHistory | null = null;
    try {
      history = await getCustomerHistoryByPhone(cleanPhone);
    } catch {}

    const ruleAnalysis = calculateRuleBasedScore(
      {
        phone: cleanPhone,
        houseFlat: input.houseFlat,
        streetArea: input.streetArea,
        pincode: input.pincode,
        paymentMethod: input.paymentMethod,
      },
      input.cartItems || [],
      input.cartValue,
      history
    );

    return { input, history, ruleAnalysis };
  });

  const ruleResults = await Promise.all(rulePromises);

  // 2. Prepare batched Gemini address analysis in a SINGLE API call
  const addressInputs = cappedOrders.map((input) => ({
    customerName: input.customerName,
    address: [input.houseFlat, input.streetArea, input.landmark].filter(Boolean).join(", "),
    houseFlat: input.houseFlat,
    streetArea: input.streetArea,
    landmark: input.landmark,
    city: input.city,
    state: input.state,
    pincode: input.pincode,
    cartItems: input.cartItems,
  }));

  const aiAnalyses = await batchAnalyzeAddressesWithGemini(addressInputs);
  const batchScoringMode = aiAnalyses.some((a) => a.scoring_mode === "gemini_ai")
    ? "gemini_ai"
    : "edge_fallback";

  // 3. Combine deterministic + AI scores for each order
  const results: StandardizedRiskResponse[] = ruleResults.map(({ input, history, ruleAnalysis }, idx) => {
    const aiAnalysis = aiAnalyses[idx] || aiAnalyses[0];
    const orderId = input.orderId || `ord_${crypto.randomUUID().slice(0, 10)}`;

    let combinedRawScore = ruleAnalysis.score + aiAnalysis.address_score;
    if (history && history.rto_count >= 4 && input.paymentMethod.toUpperCase() === "COD") {
      combinedRawScore = Math.max(combinedRawScore, 85);
    }

    const final_score = Math.min(Math.max(combinedRawScore, 0), 100);

    let risk_level: RiskLevel = "LOW";
    let recommendation: "ALLOW_COD" | "PREPAID_VERIFICATION" | "DISABLE_COD" = "ALLOW_COD";
    let intervention_required = false;

    if (final_score >= activeThreshold) {
      risk_level = "HIGH";
      recommendation = "DISABLE_COD";
      intervention_required = true;
    } else if (final_score >= mediumThreshold) {
      risk_level = "MEDIUM";
      recommendation = "PREPAID_VERIFICATION";
      intervention_required = true;
    } else {
      risk_level = "LOW";
      recommendation = "ALLOW_COD";
      intervention_required = false;
    }

    const detected_flags = Array.from(new Set([...ruleAnalysis.flags, ...aiAnalysis.risk_flags]));
    const itemScoringMode = (aiAnalysis.scoring_mode || (aiAnalysis.is_fallback ? "edge_fallback" : "gemini_ai")) as "gemini_ai" | "edge_fallback";

    return {
      order_id: orderId,
      risk_score: final_score,
      risk_level,
      risk_flags: detected_flags,
      recommendation,
      explanation: aiAnalysis.explanation,
      intervention_required,
      threshold_used: activeThreshold,
      evaluated_at: new Date().toISOString(),
      scoring_mode: itemScoringMode,
      telemetry: {
        rule_score: ruleAnalysis.score,
        ai_score: aiAnalysis.address_score,
        address_quality: aiAnalysis.address_quality,
        rule_reasons: ruleAnalysis.reasons,
        is_ai_fallback: Boolean(aiAnalysis.is_fallback),
        scoring_mode: itemScoringMode,
        customer_history: ruleAnalysis.historyDetails,
      },
    };
  });

  return {
    orders: results,
    scoring_mode: batchScoringMode,
    processing_time_ms: Date.now() - startTime,
  };
}

/**
 * Adapter preserving backward-compatibility for existing Storefront Simulator.
 */
export async function evaluateOrderRisk(
  data: AddressData,
  cartItems: CartItem[],
  cartValue: number,
  customThreshold?: number
): Promise<RiskEvaluationResult> {
  const result = await evaluateUniversalRisk(
    {
      customerName: data.customerName,
      phone: data.phone,
      houseFlat: data.houseFlat,
      streetArea: data.streetArea,
      landmark: data.landmark,
      city: data.city,
      state: data.state,
      pincode: data.pincode,
      paymentMethod: data.paymentMethod,
      cartItems,
      cartValue,
    },
    { customThreshold }
  );

  return {
    final_score: result.risk_score,
    risk_level: result.risk_level,
    rule_score: result.telemetry.rule_score,
    ai_score: result.telemetry.ai_score,
    detected_flags: result.risk_flags,
    ai_explanation: result.explanation,
    address_quality: result.telemetry.address_quality,
    rule_reasons: result.telemetry.rule_reasons,
    intervention_required: result.intervention_required,
    recommended_action:
      result.recommendation === "PREPAID_VERIFICATION"
        ? "OFFER_PREPAID_DISCOUNT"
        : result.recommendation === "DISABLE_COD"
        ? "DISABLE_COD"
        : "ALLOW_COD",
    evaluated_at: result.evaluated_at,
    is_ai_fallback: result.telemetry.is_ai_fallback,
    scoring_mode: result.scoring_mode,
    threshold_used: result.threshold_used,
  };
}
