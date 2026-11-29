import crypto from "crypto";
import {
  RTOShieldConfig,
  EvaluateOrderParams,
  StructuredAssessment,
  LifecycleEventParams,
} from "./types";

export class RTOShield {
  private apiKey: string;
  private baseUrl: string;
  private storeId?: string;
  private timeoutMs: number;

  constructor(config: RTOShieldConfig) {
    if (!config.apiKey) {
      throw new Error("RTOShield Error: 'apiKey' is required (e.g. rto_live_... or rto_test_...)");
    }
    this.apiKey = config.apiKey.trim();
    this.baseUrl = (config.baseUrl || "https://rto-shield.live/api/v1").replace(/\/+$/, "");
    this.storeId = config.storeId;
    this.timeoutMs = config.timeoutMs || 8000;
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    const headers = {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${this.apiKey}`,
      "x-api-key": this.apiKey,
      ...(options.headers || {}),
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url, {
        ...options,
        headers,
        signal: controller.signal,
      });

      clearTimeout(timeout);

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || `RTOShield HTTP ${response.status}: ${JSON.stringify(data)}`);
      }

      return data as T;
    } catch (err: any) {
      clearTimeout(timeout);
      if (err.name === "AbortError") {
        throw new Error(`RTOShield Request Timeout after ${this.timeoutMs}ms: ${url}`);
      }
      throw err;
    }
  }

  /**
   * Evaluates an incoming order's delivery risk using central AI and deterministic rules.
   */
  public async evaluateOrder(params: EvaluateOrderParams): Promise<StructuredAssessment> {
    const body = {
      order_id: params.orderId,
      customer_name: params.customer.name,
      phone: params.customer.phone,
      house_flat: params.address.houseFlat,
      street_area: params.address.streetArea,
      landmark: params.address.landmark,
      city: params.address.city,
      state: params.address.state,
      pincode: params.address.pincode,
      payment_method: params.paymentMethod,
      cart_value: params.cartValue,
      cart_items: params.items || [],
      currency: params.currency || "INR",
      store_id: this.storeId,
    };

    return this.request<StructuredAssessment>("/orders/evaluate", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  /**
   * Reports an order lifecycle update (shipped, delivered, returned, cancelled, converted).
   */
  public async reportEvent(params: LifecycleEventParams): Promise<{ success: boolean; event_id: string }> {
    return this.request<{ success: boolean; event_id: string }>("/orders/events", {
      method: "POST",
      body: JSON.stringify({
        order_id: params.orderId,
        event_type: params.eventType,
        metadata: params.metadata,
      }),
    });
  }

  /**
   * Fetches risk assessment details for a previously analyzed order.
   */
  public async getOrder(orderId: string): Promise<any> {
    return this.request(`/orders/${encodeURIComponent(orderId)}`, {
      method: "GET",
    });
  }

  /**
   * Lists evaluated orders for this store.
   */
  public async listOrders(params?: { riskLevel?: string; search?: string; limit?: number }): Promise<any> {
    const query = new URLSearchParams();
    if (params?.riskLevel) query.set("risk_level", params.riskLevel);
    if (params?.search) query.set("search", params.search);
    if (params?.limit) query.set("limit", String(params.limit));

    const qs = query.toString() ? `?${query.toString()}` : "";
    return this.request(`/orders${qs}`, {
      method: "GET",
    });
  }

  /**
   * Checks API connection and store integration health.
   */
  public async getIntegrationStatus(): Promise<any> {
    return this.request("/integrations/status", {
      method: "GET",
    });
  }

  /**
   * Verifies an inbound webhook payload using HMAC-SHA256 signature.
   */
  public static verifyWebhookSignature(payload: string, signature: string, secret: string): boolean {
    try {
      const cleanSig = signature.replace(/^sha256=/, "");
      const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
      return crypto.timingSafeEqual(Buffer.from(cleanSig), Buffer.from(expected));
    } catch {
      return false;
    }
  }
}
