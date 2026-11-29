export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export type PaymentMethod = 'COD' | 'UPI' | 'PREPAID_CONVERTED' | 'BLOCKED';

export type OrderStatus = 'CONFIRMED' | 'BLOCKED' | 'FLAGGED';

export interface Product {
  id: string;
  name: string;
  price: number;
  tagline: string;
  description: string;
  image: string;
  rating: number;
  reviewsCount: number;
}

export interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  image?: string;
}

export interface CustomerHistory {
  id: string;
  phone: string;
  customer_name?: string;
  delivered_count: number;
  rto_count: number;
  created_at: string;
}

export interface AddressData {
  customerName: string;
  phone: string;
  houseFlat: string;
  streetArea: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  paymentMethod: 'COD' | 'UPI';
}

export interface AiAddressAnalysis {
  address_score: number; // 0 to 60
  risk_flags: string[];
  explanation: string;
  address_quality: 'GOOD' | 'MODERATE' | 'POOR';
  is_fallback?: boolean;
  scoring_mode?: 'hybrid_ai' | 'gemini_ai' | 'edge_fallback';
}

export interface RuleBasedAnalysis {
  score: number; // 0 to 40
  flags: string[];
  reasons: string[];
  historyDetails?: {
    delivered_count: number;
    rto_count: number;
    rto_rate_pct: number;
  };
}

export interface RiskEvaluationResult {
  final_score: number; // 0 to 100
  risk_level: RiskLevel;
  rule_score: number;
  ai_score: number;
  detected_flags: string[];
  ai_explanation: string;
  address_quality: 'GOOD' | 'MODERATE' | 'POOR';
  rule_reasons: string[];
  intervention_required: boolean;
  recommended_action: 'ALLOW_COD' | 'OFFER_PREPAID_DISCOUNT' | 'DISABLE_COD';
  evaluated_at: string;
  is_ai_fallback?: boolean;
  scoring_mode?: 'hybrid_ai' | 'gemini_ai' | 'edge_fallback';
  threshold_used: number;
}

export interface OrderRecord {
  id: string;
  customer_name: string;
  phone: string;
  address: string;
  pincode: string;
  city: string;
  state: string;
  cart_items: CartItem[];
  cart_value: number;
  initial_payment_method: string;
  risk_score: number;
  risk_level: RiskLevel;
  ai_reasons: {
    address_quality: string;
    address_score: number;
    explanation: string;
    risk_flags: string[];
    rule_reasons: string[];
    is_fallback?: boolean;
  };
  intervention_triggered: boolean;
  final_payment_method: PaymentMethod;
  order_status: OrderStatus;
  created_at: string;
}

export interface MerchantAnalytics {
  kpi: {
    total_orders_analyzed: number;
    prepaid_conversions: number;
    high_risk_orders: number;
    medium_risk_orders: number;
    low_risk_orders: number;
    estimated_shipping_saved: number; // INR
    conversion_rate_pct: number;
    average_risk_score: number;
  };
  charts: {
    risk_distribution: {
      name: string;
      value: number;
      color: string;
    }[];
    payment_conversion: {
      name: string;
      count: number;
      fill: string;
    }[];
    activity_timeline: {
      date: string;
      orders: number;
      high_risk: number;
      conversions: number;
    }[];
  };
  recent_orders: OrderRecord[];
  active_threshold: number;
}

export interface TestPersona {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  badgeVariant: 'low' | 'medium' | 'high';
  customerName: string;
  phone: string;
  houseFlat: string;
  streetArea: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  paymentMethod: 'COD' | 'UPI';
  preselectedProductIndex?: number;
  expectedRisk: RiskLevel;
  scenarioDescription: string;
}

// Multi-Tenant SaaS Definitions

export type EcomPlatform = 'SHOPIFY' | 'WOOCOMMERCE' | 'CUSTOM_JS' | 'CUSTOM_NODE' | 'GENERIC';

export interface Organization {
  id: string;
  name: string;
  slug: string;
  billing_tier: 'FREE' | 'GROWTH' | 'ENTERPRISE';
  created_at: string;
}

export interface Store {
  id: string;
  organization_id: string;
  name: string;
  url: string;
  platform: EcomPlatform;
  currency: string;
  country: string;
  status: 'ACTIVE' | 'PAUSED' | 'PENDING_INSTALLATION';
  is_sandbox: boolean;
  created_at: string;
}

export interface IntegrationRecord {
  id: string;
  store_id: string;
  platform: EcomPlatform;
  status: 'CONNECTED' | 'DISCONNECTED' | 'ERROR';
  config: Record<string, any>;
  last_ping_at?: string;
  created_at: string;
}

export interface ApiKeyRecord {
  id: string;
  organization_id: string;
  store_id: string;
  name: string;
  key_prefix: string;
  key_hash: string;
  environment: 'live' | 'sandbox';
  is_active: boolean;
  last_used_at?: string;
  created_at: string;
}

export interface WebhookEndpoint {
  id: string;
  organization_id: string;
  store_id: string;
  url: string;
  secret_hash: string;
  secret_preview?: string;
  events: string[];
  is_active: boolean;
  created_at: string;
}

export interface WebhookDelivery {
  id: string;
  webhook_endpoint_id: string;
  event_type: string;
  response_status?: number;
  status: 'SUCCESS' | 'FAILED' | 'RETRYING';
  error_message?: string;
  attempts: number;
  created_at: string;
}

export interface UsageRecord {
  id: string;
  store_id: string;
  period_month: string;
  evaluations_count: number;
  blocked_count: number;
  converted_count: number;
  rto_prevented_amount: number;
  created_at: string;
}

export interface RiskEvent {
  id: string;
  order_id: string;
  store_id?: string;
  event_type: string;
  payload: Record<string, any>;
  created_at: string;
}
