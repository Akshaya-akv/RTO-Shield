import { evaluateStorefrontSimulatorRisk, evaluateOrderRisk as evaluateNewRisk } from "../risk-engine";
import { AddressData, CartItem, RiskEvaluationResult } from "@/types";

export function evaluateOrderRisk(
  data: AddressData,
  cartItems: CartItem[],
  cartValue: number,
  customThreshold?: number
): Promise<RiskEvaluationResult> {
  return evaluateStorefrontSimulatorRisk(data, cartItems, cartValue, customThreshold);
}

export {
  evaluateUniversalRisk,
} from "../risk-engine";
export type { UniversalOrderInput, StandardizedRiskResponse } from "../risk-engine";
