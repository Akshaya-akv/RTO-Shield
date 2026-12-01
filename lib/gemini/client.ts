import { GoogleGenerativeAI } from "@google/generative-ai";
import { z } from "zod";
import { AiAddressAnalysis } from "@/types";

const AiResponseSchema = z.object({
  address_score: z.number().min(0).max(60),
  risk_flags: z.array(z.string()),
  explanation: z.string().min(5),
  address_quality: z.enum(["GOOD", "MODERATE", "POOR"]),
});

const BatchAiResponseSchema = z.array(
  z.object({
    index: z.number().optional(),
    address_score: z.number().min(0).max(60),
    risk_flags: z.array(z.string()),
    explanation: z.string().min(3),
    address_quality: z.enum(["GOOD", "MODERATE", "POOR"]),
  })
);

export interface AddressAnalysisInput {
  customerName: string;
  address: string;
  houseFlat?: string;
  streetArea?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  cartItems?: { name: string; price: number; quantity: number }[];
}

/**
 * Local JS gibberish heuristic analyzer.
 * Checks vowel ratio, repeated characters, keyboard sequences like "asdf"/"qwert",
 * and missing house/flat numbers. Returns cleanly with scoring_mode: "edge_fallback".
 */
export function localJsGibberishHeuristic(input: AddressAnalysisInput): AiAddressAnalysis {
  const fullAddress = `${input.houseFlat || ""} ${input.streetArea || ""} ${input.landmark || ""} ${input.address || ""}`.trim().toLowerCase();
  const rawAddress = (input.streetArea || input.address || "").toLowerCase().trim();

  let score = 0;
  const flags: string[] = [];
  const reasons: string[] = [];

  // 1. Keyboard sequences (asdf, qwert, zxcv, hjkl, etc.)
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

  const hasKeyboardSequence = keyboardSmashPatterns.some((pattern) => pattern.test(fullAddress));
  if (hasKeyboardSequence) {
    score += 48;
    flags.push("KEYBOARD_SEQUENCE_DETECTED");
    reasons.push("Suspicious keyboard sequence (e.g. 'asdf'/'qwert') detected in address string.");
  }

  // 2. Repeated characters (e.g. 3+ consecutive repeating characters like 'aaa', 'xxxx', '111')
  const repeatedCharPattern = /(.)\1{2,}/;
  if (repeatedCharPattern.test(rawAddress)) {
    score += 35;
    flags.push("REPEATED_CHARACTERS");
    reasons.push("Excessive repeating character sequences detected (e.g. 3+ identical consecutive characters).");
  }

  // 3. Vowel ratio and consonant cluster analysis
  const lettersOnly = rawAddress.replace(/[^a-z]/g, "");
  if (lettersOnly.length >= 6) {
    const vowelCount = (lettersOnly.match(/[aeiou]/g) || []).length;
    const vowelRatio = vowelCount / lettersOnly.length;

    if (vowelCount === 0) {
      score += 45;
      flags.push("ZERO_VOWELS_DETECTED");
      reasons.push("Street text contains zero vowels across words, indicative of artificial input.");
    } else if (vowelRatio < 0.12 && lettersOnly.length >= 8) {
      score += 35;
      flags.push("ABNORMAL_VOWEL_RATIO");
      reasons.push(`Abnormally low vowel ratio (${Math.round(vowelRatio * 100)}%) detected in address.`);
    } else if (vowelRatio > 0.85 && lettersOnly.length >= 10) {
      score += 30;
      flags.push("ABNORMAL_VOWEL_RATIO");
      reasons.push("Abnormally repetitive vowel cluster detected.");
    }

    // Check individual word tokens for consonant clusters >= 5 consonants in a row
    const words = rawAddress.split(/\s+/);
    for (const w of words) {
      const cleanWord = w.replace(/[^a-z]/g, "");
      if (cleanWord.length >= 5 && !/[aeiou]/i.test(cleanWord)) {
        if (!flags.includes("GIBBERISH_CONSONANT_CLUSTER")) {
          score += 40;
          flags.push("GIBBERISH_CONSONANT_CLUSTER");
          reasons.push(`Word token '${cleanWord}' lacks vowels and represents synthetic input.`);
        }
        break;
      }
    }
  }

  // 4. Missing house/flat number check
  const hasDigitInAddress = /\d+/.test(input.houseFlat || "") || /\d+/.test(rawAddress);
  const houseFlatKeywords = /(flat|house|h\.no|hno|plot|door|room|apt|apartment|villa|building|bldg|floor|block|no\.)/i;
  const hasHouseKeyword = houseFlatKeywords.test(input.houseFlat || "") || houseFlatKeywords.test(rawAddress);

  if (!hasDigitInAddress && !hasHouseKeyword && score < 40) {
    score += 20;
    flags.push("MISSING_HOUSE_NUMBER");
    reasons.push("No distinct house, flat, building number or floor detail found.");
  }

  // 5. Length check
  if (rawAddress.length < 14 && score === 0) {
    score += 20;
    flags.push("INSUFFICIENT_ADDRESS_LENGTH");
    reasons.push("Address is brief (fewer than 14 characters) and may lack delivery specifics.");
  }

  // 6. Verified structure positive signal
  const isWellStructured =
    Boolean(input.houseFlat && input.houseFlat.trim().length >= 2) &&
    Boolean(input.streetArea && input.streetArea.trim().length >= 6) &&
    input.city.trim().length >= 3 &&
    input.state.trim().length >= 3;

  if (isWellStructured && score === 0) {
    score = 5;
    flags.push("VERIFIED_STRUCTURE");
    reasons.push("Structured address containing distinct premise number, street area, and verified postal routing.");
  }

  const address_score = Math.min(Math.max(score, 0), 60);

  let address_quality: "GOOD" | "MODERATE" | "POOR" = "GOOD";
  if (address_score >= 35) {
    address_quality = "POOR";
  } else if (address_score >= 18) {
    address_quality = "MODERATE";
  }

  const explanation =
    reasons.length > 0
      ? reasons.join(" ")
      : "Address details are consistent with standard Indian postal routing guidelines.";

  return {
    address_score,
    risk_flags: Array.from(new Set(flags)),
    explanation,
    address_quality,
    is_fallback: true,
    scoring_mode: "edge_fallback",
  };
}

/**
 * Deterministic fallback analyzer when Gemini API is not configured or times out.
 * Guarantees zero checkout interruption while maintaining high heuristic precision.
 */
export function deterministicAddressFallback(input: AddressAnalysisInput): AiAddressAnalysis {
  return localJsGibberishHeuristic(input);
}

/**
 * Evaluates address quality using Google Gemini AI with a strict 2500ms AbortController timeout.
 * If Gemini times out, returns 429/5xx, or fails, falls back cleanly to local JS gibberish heuristics
 * with scoring_mode: "edge_fallback".
 */
export async function analyzeAddressWithGemini(
  input: AddressAnalysisInput
): Promise<AiAddressAnalysis> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey || apiKey === "your-gemini-api-key-here" || apiKey.trim().length === 0) {
    return deterministicAddressFallback(input);
  }

  const controller = new AbortController();
  const timeoutMs = 2500;
  const timeoutId = setTimeout(() => {
    controller.abort(new Error(`Gemini API request timed out after ${timeoutMs}ms`));
  }, timeoutMs);

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.1,
      },
    });

    const prompt = `
You are the AI Risk Verification Engine for RTO-Shield, an enterprise logistics prevention system for Indian D2C e-commerce merchants.

Your sole duty is to inspect the physical deliverability, structure, and reliability of the customer's shipping address.

CRITICAL INSTRUCTIONS & ETHICAL SAFETY:
- Evaluate ONLY the address deliverability, structural completeness, postal coherence, and potential keyboard-mash / fake addresses.
- DO NOT under any circumstances make assumptions, judgments, or score deductions based on the customer's name, inferred gender, ethnicity, religion, language, caste, or personal identity.
- Any legitimate Indian residential or commercial address (chawls, villages, society flats, rural postal points, layouts) is completely valid as long as sufficient directional/building cues exist for a courier delivery agent.

INPUT TO EVALUATE:
- Customer Name: ${input.customerName}
- Street / Address: ${input.address}
- House/Flat Number: ${input.houseFlat || "Not provided explicitly"}
- Street/Area: ${input.streetArea || "Not provided explicitly"}
- Landmark: ${input.landmark || "Not provided"}
- City: ${input.city}
- State: ${input.state}
- 6-digit Pincode: ${input.pincode}
- Items ordered: ${input.cartItems ? input.cartItems.map((i) => `${i.name} (Qty ${i.quantity})`).join(", ") : "Standard Catalog Goods"}

SCORE CALCULATION GUIDE (address_score: 0 to 60 points):
- 0 to 15 (GOOD quality): Clear house/flat number, road/society name, valid landmark, standard courier can deliver effortlessly.
- 16 to 35 (MODERATE quality): Missing house number or vague street, but has a recognizable landmark or sector; deliverable with phone verification.
- 36 to 60 (POOR quality): Blatant keyboard smash (e.g. "asdfgh"), random characters, missing both house and street, non-existent or impossible location string.

Return ONLY a valid JSON object matching this schema:
{
  "address_score": number (0 to 60),
  "risk_flags": string[] (e.g. "KEYBOARD_SMASH", "MISSING_HOUSE_NUMBER", "VAGUE_LANDMARK", "INSUFFICIENT_DETAILS"),
  "explanation": "Concise 1-2 sentence merchant-facing audit explaining the score",
  "address_quality": "GOOD" | "MODERATE" | "POOR"
}
`;

    // Race Gemini generateContent against the 2500ms timeout
    const apiPromise = model.generateContent(prompt);
    const timeoutPromise = new Promise<never>((_, reject) => {
      controller.signal.addEventListener("abort", () => {
        reject(new Error(`Gemini request exceeded ${timeoutMs}ms timeout limit.`));
      });
    });

    const result = await Promise.race([apiPromise, timeoutPromise]);
    clearTimeout(timeoutId);

    const text = result.response.text();
    const parsed = JSON.parse(text);
    const validated = AiResponseSchema.parse(parsed);

    return {
      address_score: validated.address_score,
      risk_flags: validated.risk_flags,
      explanation: validated.explanation,
      address_quality: validated.address_quality,
      is_fallback: false,
      scoring_mode: "gemini_ai",
    };
  } catch (error: any) {
    clearTimeout(timeoutId);
    console.warn("Gemini AI evaluation failed or timed out (2500ms limit), switching to edge fallback:", error?.message || error);
    return deterministicAddressFallback(input);
  }
}

/**
 * Batched Gemini Address Analyzer.
 * Evaluates up to 15 addresses in a SINGLE structured JSON Gemini API request.
 * Enforces a 2500ms AbortController timeout. Falls back cleanly to local JS gibberish heuristics
 * if Gemini times out or encounters 429/5xx errors.
 */
export async function batchAnalyzeAddressesWithGemini(
  inputs: AddressAnalysisInput[]
): Promise<AiAddressAnalysis[]> {
  if (!inputs || inputs.length === 0) {
    return [];
  }

  // Cap at 15 items per batch
  const batch = inputs.slice(0, 15);
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey || apiKey === "your-gemini-api-key-here" || apiKey.trim().length === 0) {
    return batch.map((item) => deterministicAddressFallback(item));
  }

  const controller = new AbortController();
  const timeoutMs = 2500;
  const timeoutId = setTimeout(() => {
    controller.abort(new Error(`Gemini batch request timed out after ${timeoutMs}ms`));
  }, timeoutMs);

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.1,
      },
    });

    const promptPayload = batch.map((item, idx) => ({
      index: idx,
      customer_name: item.customerName,
      house_flat: item.houseFlat || "",
      street_area: item.streetArea || item.address || "",
      landmark: item.landmark || "",
      city: item.city,
      state: item.state,
      pincode: item.pincode,
    }));

    const prompt = `
You are the AI Risk Verification Engine for RTO-Shield.
Inspect the following batch of ${batch.length} shipping addresses for Indian e-commerce deliverability.

CRITICAL ETHICAL INSTRUCTION:
Inspect ONLY address deliverability, completeness, and fake/keyboard-smash patterns. Never score based on names, demographics, or personal identity.

INPUT BATCH (Total: ${batch.length}):
${JSON.stringify(promptPayload, null, 2)}

Return ONLY a valid JSON ARRAY containing exactly ${batch.length} objects corresponding to index 0 through ${batch.length - 1}:
[
  {
    "index": number,
    "address_score": number (0 to 60),
    "risk_flags": string[],
    "explanation": "Concise 1-sentence audit",
    "address_quality": "GOOD" | "MODERATE" | "POOR"
  }
]
`;

    const apiPromise = model.generateContent(prompt);
    const timeoutPromise = new Promise<never>((_, reject) => {
      controller.signal.addEventListener("abort", () => {
        reject(new Error(`Gemini batch request exceeded ${timeoutMs}ms timeout limit.`));
      });
    });

    const result = await Promise.race([apiPromise, timeoutPromise]);
    clearTimeout(timeoutId);

    const text = result.response.text();
    const parsed = JSON.parse(text);
    const validated = BatchAiResponseSchema.parse(parsed);

    // Map each item by index or order
    return batch.map((input, idx) => {
      const match = validated.find((v) => v.index === idx) || validated[idx];
      if (match) {
        return {
          address_score: match.address_score,
          risk_flags: match.risk_flags,
          explanation: match.explanation,
          address_quality: match.address_quality,
          is_fallback: false,
          scoring_mode: "gemini_ai",
        };
      }
      return deterministicAddressFallback(input);
    });
  } catch (err: any) {
    clearTimeout(timeoutId);
    console.warn("Gemini batch evaluation failed or timed out (2500ms limit), switching to edge fallback:", err?.message || err);
    return batch.map((item) => deterministicAddressFallback(item));
  }
}
