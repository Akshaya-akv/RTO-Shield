export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type Recommendation = 'ALLOW_COD' | 'PREPAID_VERIFICATION' | 'DISABLE_COD';

export interface RTOShieldConfig {
  apiKey: string;
  baseUrl?: string;
  storeId?: string;
  timeoutMs?: number;
}

export interface CustomerDetails {
  name: string;
  phone: string;
  email?: string;
}

export interface AddressDetails {
  houseFlat?: string;
  streetArea: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
}

export interface OrderItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

export interface EvaluateOrderParams {
  orderId?: string;
  customer: CustomerDetails;
  address: AddressDetails;
  items?: OrderItem[];
  cartValue: number;
  paymentMethod: 'COD' | 'UPI' | 'PREPAID' | string;
  currency?: string;
}

export interface StructuredAssessment {
  order_id: string;
  risk_score: number;
  risk_level: RiskLevel;
  risk_flags: string[];
  recommendation: Recommendation;
  explanation: string;
  intervention_required: boolean;
  threshold_used: number;
  evaluated_at: string;
  telemetry?: {
    rule_score: number;
    ai_score: number;
    address_quality: 'GOOD' | 'MODERATE' | 'POOR';
    rule_reasons: string[];
    is_ai_fallback: boolean;
  };
}

export interface LifecycleEventParams {
  orderId: string;
  eventType: 'order.created' | 'order.shipped' | 'order.delivered' | 'order.rto' | 'order.cancelled' | 'order.prepaid_converted' | string;
  metadata?: Record<string, any>;
}
