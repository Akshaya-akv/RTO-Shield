import { GoogleGenerativeAI } from "@google/generative-ai";
import { z } from "zod";
import { hashValue } from "./api-keys";
import { getAdminClient } from "./supabase/admin";
import { memoryStore } from "./supabase/store";
import {
  AddressData,
  CartItem,
  CustomerHistory,
  RiskEvaluationResult,
  RiskLevel,
} from "@/types";

export type RiskAction = "ALLOW" | "NUDGE" | "LOCK_COD";
export type ScoringMode = "hybrid_ai" | "edge_fallback";

export interface RiskEvaluationInput {
  merchant_id?: string;
  customer_name?: string;
  phone: string;
  address: string;
  house_flat?: string;
  street_area?: string;
  landmark?: string;
  city?: string;
  state?: string;
  pincode: string;
  cart_value: number;
  payment_method: "COD" | "UPI" | "PREPAID" | string;
  order_id?: string;
  source_app?: string;
  cart_items?: CartItem[];
  nudge_threshold?: number;
  lock_threshold?: number;
  upi_discount_amount?: number;
}

export interface RiskEvaluationOutput {
  order_id: string;
  risk_score: number; // 0 to 100
  risk_level: RiskLevel;
  action: RiskAction;
  recommendation: "ALLOW_COD" | "PREPAID_VERIFICATION" | "DISABLE_COD";
  reasons: string[];
  flags: string[];
  upi_discount: number;
  scoring_mode: ScoringMode;
  latency_ms: number;
  intervention_required: boolean;
  thresholds: {
    nudge: number;
    lock: number;
  };
  telemetry: {
    rule_score: number;
    semantic_risk: number;
    scoring_mode: ScoringMode;
    customer_history?: {
      delivered_count: number;
      rto_count: number;
    };
  };
}

const GeminiSemanticSchema = z.object({
  semantic_risk: z.number().min(0).max(60),
  flags: z.array(z.string()),
  summary: z.string(),
});

/**
 * Local deterministic edge fallback scorer (checking vowel ratios, token count,
 * repeated characters, QWERTY sequences, and missing premise details).
 */
export function scoreAddressHeuristic(address: string): {
  semantic_risk: number;
  flags: string[];
  summary: string;
  scoring_mode: "edge_fallback";
} {
  const raw = (address || "").toLowerCase().trim();
  let risk = 0;
  const flags: string[] = [];
  const reasons: string[] = [];

  // 1. Minimum token count
  const tokens = raw.split(/\s+/).filter(Boolean);
  if (tokens.length < 2) {
    risk += 25;
    flags.push("INSUFFICIENT_TOKEN_COUNT");
    reasons.push("Address contains fewer than 2 words.");
  }

  // 2. QWERTY keyboard-smash sequences
  const keyboardSmashPatterns = [
    /asdf/i,
    /sdfg/i,
    /dfgh/i,
    /fghj/i,
    /ghjk/i,
    /hjkl/i,
    /qwer/i,
    /werty/i,
    /ertyu/i,
    /rtyui/i,
    /tyuio/i,
    /zxcv/i,
    /xcvb/i,
    /cvbn/i,
    /vbnm/i,
    /12345/i,
    /test address/i,
  ];

  if (keyboardSmashPatterns.some((pattern) => pattern.test(raw))) {
    risk += 45;
    flags.push("KEYBOARD_SMASH_SEQUENCE");
    reasons.push("QWERTY keyboard smash sequence detected.");
  }

  // 3. Repeated character runs
  if (/(.)\1{2,}/.test(raw)) {
    risk += 35;
    flags.push("REPEATED_CHARACTERS");
    reasons.push("Excessive repeating character run detected.");
  }

  // 4. Vowel ratio anomalies & consonant clusters
  const lettersOnly = raw.replace(/[^a-z]/g, "");
  if (lettersOnly.length >= 6) {
    const vowelCount = (lettersOnly.match(/[aeiou]/g) || []).length;
    const vowelRatio = vowelCount / lettersOnly.length;

    if (vowelCount === 0) {
      risk += 45;
      flags.push("ZERO_VOWELS_GIBBERISH");
      reasons.push("Zero vowels detected across address text.");
    } else if (vowelRatio < 0.12 && lettersOnly.length >= 8) {
      risk += 30;
      flags.push("ABNORMAL_VOWEL_RATIO");
      reasons.push(`Abnormally low vowel ratio (${Math.round(vowelRatio * 100)}%).`);
    } else if (vowelRatio > 0.85 && lettersOnly.length >= 10) {
      risk += 25;
      flags.push("ABNORMAL_VOWEL_RATIO");
      reasons.push("Abnormally repetitive vowel clusters.");
    }

    // Check individual tokens for consonant clusters >= 5
    for (const token of tokens) {
      const cleanToken = token.replace(/[^a-z]/g, "");
      if (cleanToken.length >= 5 && !/[aeiou]/i.test(cleanToken)) {
        if (!flags.includes("CONSONANT_CLUSTER")) {
          risk += 40;
          flags.push("CONSONANT_CLUSTER");
          reasons.push(`Token '${cleanToken}' lacks vowels.`);
        }
        break;
      }
    }
  }

  // 5. Missing house/plot/flat digits
  const hasDigits = /\d+/.test(raw);
  const houseKeywords = /(flat|house|h\.no|hno|plot|door|room|apt|apartment|villa|building|bldg|floor|block|no\.)/i;
  const hasKeyword = houseKeywords.test(raw);

  if (!hasDigits && !hasKeyword && risk < 40) {
    risk += 20;
    flags.push("MISSING_HOUSE_NUMBER");
    reasons.push("No explicit house, flat, building number or floor detail found.");
  }

  // 6. Vague-only patterns
  if (/(^near\s+[\w\s]{2,20}$|^opp\s+[\w\s]{2,20}$|^test|^abc|^xyz)/i.test(raw)) {
    risk += 30;
    flags.push("VAGUE_LANDMARK_ONLY");
    reasons.push("Address solely contains a broad landmark or test string without residential details.");
  }

  const semantic_risk = Math.min(Math.max(risk, 0), 60);
  const summary = reasons.length > 0
    ? reasons.join(" ")
    : "Standard address deliverability evaluation applied via edge fallback.";

  return {
    semantic_risk,
    flags,
    summary,
    scoring_mode: "edge_fallback",
  };
}

/**
 * Gemini semantic address deliverability evaluation with strict 2500ms timeout.
 */
async function evaluateAddressSemanticGemini(
  address: string,
  city?: string,
  state?: string,
  pincode?: string
): Promise<{
  semantic_risk: number;
  flags: string[];
  summary: string;
  scoring_mode: ScoringMode;
}> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "your-gemini-api-key-here" || apiKey.trim().length === 0) {
    return scoreAddressHeuristic(address);
  }

  const modelName = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const controller = new AbortController();
  const timeoutMs = 2500;
  const timeoutId = setTimeout(() => {
    controller.abort(new Error(`Gemini timeout exceeded ${timeoutMs}ms`));
  }, timeoutMs);

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: modelName,
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.1,
      },
    });

    const prompt = `
You are the AI Risk Verification Engine for RTO-Shield, an enterprise logistics prevention system for Indian e-commerce merchants.

Inspect the physical deliverability, completeness, and fake/keyboard-smash patterns of this shipping address:
Address: "${address}"
City: "${city || "Unknown"}"
State: "${state || "Unknown"}"
Pincode: "${pincode || "Unknown"}"

CRITICAL ETHICAL INSTRUCTION:
Inspect ONLY physical deliverability, structure, and fake patterns. Never judge based on customer name, inferred gender, ethnicity, religion, or language. Standard Indian/Hinglish/rural landmark formats (e.g. "Near Mandir", "Behind Panchayat Bhawan") are completely valid if couriers can route to them.

Score semantic_risk (0 to 60 points):
- 0 to 15: Valid, clear residential/commercial address with premise details.
- 16 to 35: Missing house number or vague, but recognizable colony/area.
- 36 to 60: Blatant keyboard smash, random letters, test string, non-deliverable.

Return strictly a valid JSON object matching this schema:
{
  "semantic_risk": number (0 to 60),
  "flags": string[] (e.g. "KEYBOARD_SMASH", "MISSING_HOUSE_NUMBER", "VAGUE_LANDMARK"),
  "summary": "Concise 1-2 sentence merchant audit"
}
`;

    const apiPromise = model.generateContent(prompt);
    const timeoutPromise = new Promise<never>((_, reject) => {
      controller.signal.addEventListener("abort", () => {
        reject(new Error(`Gemini API request timed out after ${timeoutMs}ms`));
      });
    });

    const result = await Promise.race([apiPromise, timeoutPromise]);
    clearTimeout(timeoutId);

    const parsed = JSON.parse(result.response.text());
    const validated = GeminiSemanticSchema.parse(parsed);

    return {
      semantic_risk: validated.semantic_risk,
      flags: validated.flags,
      summary: validated.summary,
      scoring_mode: "hybrid_ai",
    };
  } catch (error: any) {
    clearTimeout(timeoutId);
    console.warn("Gemini semantic analysis fallback invoked (2500ms limit/error):", error?.message || error);
    return scoreAddressHeuristic(address);
  }
}

/**
 * Core Universal Risk Evaluation function.
 * Evaluates orders across Deterministic (0–40) + Gemini Semantic (0–60) layers.
 */
export async function evaluateOrderRisk(
  input: RiskEvaluationInput
): Promise<RiskEvaluationOutput> {
  const startTime = performance.now();
  const orderId = input.order_id || `ord_${crypto.randomUUID().slice(0, 10)}`;
  const cleanPhone = (input.phone || "").replace(/[^0-9]/g, "");
  const normalizedPhone = cleanPhone.slice(-10); // standard 10-digit Indian phone
  const phoneHash = hashValue(normalizedPhone);

  const reasons: string[] = [];
  const flags: string[] = [];

  // Thresholds from input or defaults
  const nudgeThreshold = input.nudge_threshold ?? 40;
  const lockThreshold = input.lock_threshold ?? 75;
  const upiDiscount = input.upi_discount_amount ?? 50;

  // ----------------------------------------------------
  // LAYER 1: DETERMINISTIC RULES (0 to 40 Points)
  // ----------------------------------------------------
  let ruleScore = 0;
  let customerHistoryData: { delivered_count: number; rto_count: number } | undefined = undefined;

  // 1a. Query Customer History by (merchant_id, phone_hash)
  let customerRecord: CustomerHistory | null = null;
  const adminClient = getAdminClient();

  if (adminClient && input.merchant_id) {
    try {
      const { data } = await adminClient
        .from("customer_history")
        .select("delivered_count, rto_count")
        .eq("merchant_id", input.merchant_id)
        .eq("phone_hash", phoneHash)
        .maybeSingle();

      if (data) {
        customerRecord = data as CustomerHistory;
      }
    } catch {}
  }

  // Fallback to memory store if no database record
  if (!customerRecord) {
    customerRecord = memoryStore.getCustomerByPhone(normalizedPhone);
  }

  if (customerRecord) {
    customerHistoryData = {
      delivered_count: customerRecord.delivered_count,
      rto_count: customerRecord.rto_count,
    };

    if (customerRecord.rto_count >= 2) {
      ruleScore += 30;
      flags.push("REPEAT_RTO_BUYER");
      reasons.push(`Customer delivery history: ${customerRecord.rto_count} prior doorstep rejections recorded (+30 pts).`);
    } else if (customerRecord.rto_count === 1) {
      ruleScore += 15;
      flags.push("PRIOR_RTO_BUYER");
      reasons.push("Customer delivery history: 1 prior delivery failure recorded (+15 pts).");
    } else if (customerRecord.delivered_count >= 3 && customerRecord.rto_count === 0) {
      ruleScore = Math.max(0, ruleScore - 15);
      reasons.push(`Trusted customer profile: ${customerRecord.delivered_count} successful deliveries with 0 returns (-15 pts).`);
    }
  }

  // 1b. Indian 6-digit Pincode Check
  const cleanPincode = (input.pincode || "").replace(/\s+/g, "");
  const isValidPincode = /^[1-9][0-9]{5}$/.test(cleanPincode);
  if (!isValidPincode) {
    ruleScore += 20;
    flags.push("INVALID_PINCODE");
    reasons.push(`Postal code "${input.pincode}" is not a valid 6-digit Indian PIN (+20 pts).`);
  }

  // 1c. High COD Cart Value Check
  const isCod = (input.payment_method || "COD").toUpperCase() === "COD";
  if (isCod && input.cart_value >= 2500) {
    ruleScore += 10;
    flags.push("HIGH_VALUE_COD");
    reasons.push(`High COD cart value (₹${input.cart_value.toLocaleString("en-IN")}) exceeds threshold (+10 pts).`);
  }

  const deterministicScore = Math.min(Math.max(ruleScore, 0), 40);

  // ----------------------------------------------------
  // LAYER 2: GEMINI SEMANTIC / EDGE FALLBACK (0 to 60 Points)
  // ----------------------------------------------------
  const fullAddressString = [
    input.house_flat,
    input.street_area,
    input.address,
    input.landmark,
  ]
    .filter(Boolean)
    .join(", ");

  const semanticResult = await evaluateAddressSemanticGemini(
    fullAddressString || input.address,
    input.city,
    input.state,
    input.pincode
  );

  flags.push(...semanticResult.flags);
  reasons.push(semanticResult.summary);

  // ----------------------------------------------------
  // LAYER 3: DECISION MAPPER
  // ----------------------------------------------------
  let combinedRaw = deterministicScore + semanticResult.semantic_risk;

  // Critical repeat returner protection
  if (customerRecord && customerRecord.rto_count >= 2 && isCod) {
    combinedRaw = Math.max(combinedRaw, lockThreshold);
  }

  const finalScore = Math.min(Math.max(combinedRaw, 0), 100);

  let riskLevel: RiskLevel = "LOW";
  let action: RiskAction = "ALLOW";
  let recommendation: "ALLOW_COD" | "PREPAID_VERIFICATION" | "DISABLE_COD" = "ALLOW_COD";
  let interventionRequired = false;

  if (finalScore >= lockThreshold) {
    riskLevel = "HIGH";
    action = "LOCK_COD";
    recommendation = "DISABLE_COD";
    interventionRequired = true;
  } else if (finalScore >= nudgeThreshold) {
    riskLevel = "MEDIUM";
    action = "NUDGE";
    recommendation = "PREPAID_VERIFICATION";
    interventionRequired = true;
  } else {
    riskLevel = "LOW";
    action = "ALLOW";
    recommendation = "ALLOW_COD";
    interventionRequired = false;
  }

  const latencyMs = Math.round(performance.now() - startTime);

  return {
    order_id: orderId,
    risk_score: finalScore,
    risk_level: riskLevel,
    action,
    recommendation,
    reasons: Array.from(new Set(reasons)),
    flags: Array.from(new Set(flags)),
    upi_discount: upiDiscount,
    scoring_mode: semanticResult.scoring_mode,
    latency_ms: latencyMs,
    intervention_required: interventionRequired,
    thresholds: {
      nudge: nudgeThreshold,
      lock: lockThreshold,
    },
    telemetry: {
      rule_score: deterministicScore,
      semantic_risk: semanticResult.semantic_risk,
      scoring_mode: semanticResult.scoring_mode,
      customer_history: customerHistoryData,
    },
  };
}

// ----------------------------------------------------------------------
// BACKWARD-COMPATIBILITY ADAPTERS FOR EXISTING SIMULATOR & BATCH SCANNER
// ----------------------------------------------------------------------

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
  paymentMethod: string;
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
  scoring_mode: "hybrid_ai" | "edge_fallback";
  telemetry: {
    rule_score: number;
    ai_score: number;
    address_quality: "GOOD" | "MODERATE" | "POOR";
    rule_reasons: string[];
    is_ai_fallback: boolean;
    scoring_mode: "hybrid_ai" | "edge_fallback";
    customer_history?: {
      delivered_count: number;
      rto_count: number;
      rto_rate_pct: number;
    };
  };
}

export async function evaluateUniversalRisk(
  input: UniversalOrderInput,
  options?: {
    customThreshold?: number;
    mediumThreshold?: number;
    failOpen?: boolean;
  }
): Promise<StandardizedRiskResponse> {
  const result = await evaluateOrderRisk({
    customer_name: input.customerName,
    phone: input.phone,
    address: [input.houseFlat, input.streetArea, input.landmark].filter(Boolean).join(", "),
    house_flat: input.houseFlat,
    street_area: input.streetArea,
    landmark: input.landmark,
    city: input.city,
    state: input.state,
    pincode: input.pincode,
    cart_value: input.cartValue,
    payment_method: input.paymentMethod,
    order_id: input.orderId,
    lock_threshold: options?.customThreshold,
    nudge_threshold: options?.mediumThreshold,
  });

  return {
    order_id: result.order_id,
    risk_score: result.risk_score,
    risk_level: result.risk_level,
    risk_flags: result.flags,
    recommendation: result.recommendation,
    explanation: result.reasons.join(" "),
    intervention_required: result.intervention_required,
    threshold_used: result.thresholds.lock,
    evaluated_at: new Date().toISOString(),
    scoring_mode: result.scoring_mode,
    telemetry: {
      rule_score: result.telemetry.rule_score,
      ai_score: result.telemetry.semantic_risk,
      address_quality: result.risk_score >= 75 ? "POOR" : result.risk_score >= 40 ? "MODERATE" : "GOOD",
      rule_reasons: result.reasons,
      is_ai_fallback: result.scoring_mode === "edge_fallback",
      scoring_mode: result.scoring_mode,
      customer_history: result.telemetry.customer_history
        ? {
            delivered_count: result.telemetry.customer_history.delivered_count,
            rto_count: result.telemetry.customer_history.rto_count,
            rto_rate_pct: Math.round(
              (result.telemetry.customer_history.rto_count /
                Math.max(1, result.telemetry.customer_history.delivered_count + result.telemetry.customer_history.rto_count)) *
                100
            ),
          }
        : undefined,
    },
  };
}

export async function evaluateBatchOrders(
  orders: UniversalOrderInput[],
  options?: {
    customThreshold?: number;
    mediumThreshold?: number;
  }
): Promise<{
  orders: StandardizedRiskResponse[];
  scoring_mode: "hybrid_ai" | "edge_fallback";
  processing_time_ms: number;
}> {
  const startTime = Date.now();
  const results = await Promise.all(
    orders.slice(0, 15).map((o) => evaluateUniversalRisk(o, options))
  );

  const scoringMode = results.some((r) => r.scoring_mode === "hybrid_ai") ? "hybrid_ai" : "edge_fallback";

  return {
    orders: results,
    scoring_mode: scoringMode,
    processing_time_ms: Date.now() - startTime,
  };
}

export async function evaluateStorefrontSimulatorRisk(
  data: AddressData,
  cartItems: CartItem[],
  cartValue: number,
  customThreshold?: number
): Promise<RiskEvaluationResult> {
  const res = await evaluateOrderRisk({
    customer_name: data.customerName,
    phone: data.phone,
    house_flat: data.houseFlat,
    street_area: data.streetArea,
    landmark: data.landmark,
    address: [data.houseFlat, data.streetArea, data.landmark].filter(Boolean).join(", "),
    city: data.city,
    state: data.state,
    pincode: data.pincode,
    payment_method: data.paymentMethod,
    cart_value: cartValue,
    lock_threshold: customThreshold,
  });

  return {
    final_score: res.risk_score,
    risk_level: res.risk_level,
    rule_score: res.telemetry.rule_score,
    ai_score: res.telemetry.semantic_risk,
    detected_flags: res.flags,
    ai_explanation: res.reasons.join(" "),
    address_quality: res.risk_score >= 75 ? "POOR" : res.risk_score >= 40 ? "MODERATE" : "GOOD",
    rule_reasons: res.reasons,
    intervention_required: res.intervention_required,
    recommended_action:
      res.action === "LOCK_COD"
        ? "DISABLE_COD"
        : res.action === "NUDGE"
        ? "OFFER_PREPAID_DISCOUNT"
        : "ALLOW_COD",
    evaluated_at: new Date().toISOString(),
    is_ai_fallback: res.scoring_mode === "edge_fallback",
    scoring_mode: res.scoring_mode,
    threshold_used: res.thresholds.lock,
  };
}
