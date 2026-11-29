import crypto from "crypto";
import {
  CustomerHistory,
  OrderRecord,
  Organization,
  Store,
  ApiKeyRecord,
  WebhookEndpoint,
  WebhookDelivery,
  UsageRecord,
  RiskEvent,
} from "@/types";

export const INITIAL_ORGANIZATION: Organization = {
  id: "00000000-0000-0000-0000-000000000001",
  name: "Apex Commerce Group",
  slug: "apex-commerce",
  billing_tier: "GROWTH",
  created_at: new Date(Date.now() - 90 * 86400000).toISOString(),
};

export const INITIAL_STORES: Store[] = [
  {
    id: "10000000-0000-0000-0000-000000000001",
    organization_id: "00000000-0000-0000-0000-000000000001",
    name: "Apex Electronics Flagship (Shopify)",
    url: "https://apex-electronics.myshopify.com",
    platform: "SHOPIFY",
    currency: "INR",
    country: "IN",
    status: "ACTIVE",
    is_sandbox: false,
    created_at: new Date(Date.now() - 60 * 86400000).toISOString(),
  },
  {
    id: "10000000-0000-0000-0000-000000000002",
    organization_id: "00000000-0000-0000-0000-000000000001",
    name: "Apex Gear D2C (WooCommerce)",
    url: "https://store.apexgear.in",
    platform: "WOOCOMMERCE",
    currency: "INR",
    country: "IN",
    status: "ACTIVE",
    is_sandbox: false,
    created_at: new Date(Date.now() - 45 * 86400000).toISOString(),
  },
  {
    id: "10000000-0000-0000-0000-000000000003",
    organization_id: "00000000-0000-0000-0000-000000000001",
    name: "RTO-Shield Simulator (Sandbox)",
    url: "https://rto-shield.live/storefront",
    platform: "CUSTOM_JS",
    currency: "INR",
    country: "IN",
    status: "ACTIVE",
    is_sandbox: true,
    created_at: new Date(Date.now() - 30 * 86400000).toISOString(),
  },
];

const DEMO_LIVE_KEY = "rto_live_demo_key_8888";
const DEMO_TEST_KEY = "rto_test_sandbox_demo_key_9999";

export const INITIAL_API_KEYS: ApiKeyRecord[] = [
  {
    id: "key-1",
    organization_id: "00000000-0000-0000-0000-000000000001",
    store_id: "10000000-0000-0000-0000-000000000001",
    name: "Shopify Live Webhook Key",
    key_prefix: "rto_live_demo_",
    key_hash: crypto.createHash("sha256").update(DEMO_LIVE_KEY).digest("hex"),
    environment: "live",
    is_active: true,
    last_used_at: new Date().toISOString(),
    created_at: new Date(Date.now() - 30 * 86400000).toISOString(),
  },
  {
    id: "key-2",
    organization_id: "00000000-0000-0000-0000-000000000001",
    store_id: "10000000-0000-0000-0000-000000000003",
    name: "Sandbox Testing Key",
    key_prefix: "rto_test_sandb",
    key_hash: crypto.createHash("sha256").update(DEMO_TEST_KEY).digest("hex"),
    environment: "sandbox",
    is_active: true,
    last_used_at: new Date().toISOString(),
    created_at: new Date(Date.now() - 30 * 86400000).toISOString(),
  },
];

// Seed data definitions matching supabase/seed.sql
export const INITIAL_CUSTOMER_HISTORY: CustomerHistory[] = [
  {
    id: "a1111111-1111-4111-8111-111111111111",
    phone: "9876543210",
    customer_name: "Rahul Sharma",
    delivered_count: 12,
    rto_count: 0,
    created_at: new Date(Date.now() - 45 * 86400000).toISOString(),
  },
  {
    id: "b2222222-2222-4222-8222-222222222222",
    phone: "9811122334",
    customer_name: "Vikram Malhotra",
    delivered_count: 5,
    rto_count: 2,
    created_at: new Date(Date.now() - 30 * 86400000).toISOString(),
  },
  {
    id: "c3333333-3333-4333-8333-333333333333",
    phone: "9999988888",
    customer_name: "Amit Verma",
    delivered_count: 2,
    rto_count: 5,
    created_at: new Date(Date.now() - 60 * 86400000).toISOString(),
  },
];

export const INITIAL_ORDERS: OrderRecord[] = [
  {
    id: "d4444444-4444-4444-8444-444444444444",
    customer_name: "Rahul Sharma",
    phone: "9876543210",
    address: "Flat 402, Green Glen Layout, Bellandur",
    pincode: "560103",
    city: "Bengaluru",
    state: "Karnataka",
    cart_items: [
      { id: "prod-1", name: "Wireless Earbuds", price: 1499, quantity: 1 },
    ],
    cart_value: 1499,
    initial_payment_method: "COD",
    risk_score: 15,
    risk_level: "LOW",
    ai_reasons: {
      address_quality: "GOOD",
      address_score: 5,
      explanation: "Complete and verified residential delivery address with clean customer history.",
      risk_flags: [],
      rule_reasons: ["Clean customer history (12 delivered, 0 RTO)"],
    },
    intervention_triggered: false,
    final_payment_method: "COD",
    order_status: "CONFIRMED",
    created_at: new Date(Date.now() - 5 * 3600000).toISOString(),
  },
  {
    id: "e5555555-5555-4555-8555-555555555555",
    customer_name: "Sneha Patel",
    phone: "9822334455",
    address: "B-12, Shanti Niketan, Near Navrangpura Post Office",
    pincode: "380009",
    city: "Ahmedabad",
    state: "Gujarat",
    cart_items: [
      { id: "prod-2", name: "Smart Watch", price: 2499, quantity: 1 },
    ],
    cart_value: 2499,
    initial_payment_method: "UPI",
    risk_score: 18,
    risk_level: "LOW",
    ai_reasons: {
      address_quality: "GOOD",
      address_score: 10,
      explanation: "Prepaid order with well-structured landmark and residential details.",
      risk_flags: [],
      rule_reasons: ["Direct UPI Prepaid order - zero financial risk"],
    },
    intervention_triggered: false,
    final_payment_method: "UPI",
    order_status: "CONFIRMED",
    created_at: new Date(Date.now() - 8 * 3600000).toISOString(),
  },
  {
    id: "f6666666-6666-4666-8666-666666666666",
    customer_name: "Karan Singh",
    phone: "9811122334",
    address: "H No 78, Sector 14 Urban Estate",
    pincode: "122001",
    city: "Gurugram",
    state: "Haryana",
    cart_items: [
      { id: "prod-2", name: "Smart Watch", price: 2499, quantity: 1 },
      { id: "prod-4", name: "Power Bank", price: 1299, quantity: 1 },
    ],
    cart_value: 3798,
    initial_payment_method: "COD",
    risk_score: 55,
    risk_level: "MEDIUM",
    ai_reasons: {
      address_quality: "MODERATE",
      address_score: 20,
      explanation: "Cart value exceeds ₹2,500 threshold with moderate customer return frequency.",
      risk_flags: ["HIGH_VALUE_COD", "HISTORY_MODERATE_RTO"],
      rule_reasons: [
        "Customer has 2 prior RTO orders (+35 pts)",
        "High-value COD order over ₹2,500 (+15 pts)",
      ],
    },
    intervention_triggered: true,
    final_payment_method: "PREPAID_CONVERTED",
    order_status: "CONFIRMED",
    created_at: new Date(Date.now() - 12 * 3600000).toISOString(),
  },
  {
    id: "17777777-7777-4777-8777-777777777777",
    customer_name: "Test Buyer 09",
    phone: "9765432199",
    address: "near tea stall opp temple main road",
    pincode: "110001",
    city: "New Delhi",
    state: "Delhi",
    cart_items: [
      { id: "prod-3", name: "Bluetooth Speaker", price: 1999, quantity: 1 },
    ],
    cart_value: 1999,
    initial_payment_method: "COD",
    risk_score: 82,
    risk_level: "HIGH",
    ai_reasons: {
      address_quality: "POOR",
      address_score: 52,
      explanation: "Vague unstructured landmark with missing house number and missing street identity.",
      risk_flags: ["MISSING_HOUSE_NUMBER", "VAGUE_LANDMARK", "POOR_ADDRESS_RELIABILITY"],
      rule_reasons: ["Missing house/flat number (+10 pts)"],
    },
    intervention_triggered: true,
    final_payment_method: "BLOCKED",
    order_status: "BLOCKED",
    created_at: new Date(Date.now() - 24 * 3600000).toISOString(),
  },
  {
    id: "28888888-8888-4888-8888-888888888888",
    customer_name: "Ananya Sen",
    phone: "9833445566",
    address: "Flat 3C, Lake View Enclave, Salt Lake Sector 2",
    pincode: "700091",
    city: "Kolkata",
    state: "West Bengal",
    cart_items: [
      { id: "prod-1", name: "Wireless Earbuds", price: 1499, quantity: 1 },
    ],
    cart_value: 1499,
    initial_payment_method: "COD",
    risk_score: 18,
    risk_level: "LOW",
    ai_reasons: {
      address_quality: "GOOD",
      address_score: 8,
      explanation: "Clear residential address with valid postal routing.",
      risk_flags: [],
      rule_reasons: [],
    },
    intervention_triggered: false,
    final_payment_method: "COD",
    order_status: "CONFIRMED",
    created_at: new Date(Date.now() - 28 * 3600000).toISOString(),
  },
  {
    id: "39999999-9999-4999-8999-999999999999",
    customer_name: "Rohan Gupta",
    phone: "9999988888",
    address: "Building 12, Cyber Hub Road",
    pincode: "122002",
    city: "Gurugram",
    state: "Haryana",
    cart_items: [
      { id: "prod-3", name: "Bluetooth Speaker", price: 1999, quantity: 1 },
      { id: "prod-4", name: "Power Bank", price: 1299, quantity: 1 },
    ],
    cart_value: 3298,
    initial_payment_method: "COD",
    risk_score: 88,
    risk_level: "HIGH",
    ai_reasons: {
      address_quality: "MODERATE",
      address_score: 25,
      explanation: "Serial returner with 5 prior RTOs attempting high-value cash on delivery.",
      risk_flags: ["SERIAL_RETURNER", "HIGH_VALUE_COD"],
      rule_reasons: [
        "Customer has 5 prior RTO orders (+35 pts, repeat high risk)",
        "High-value COD order over ₹2,500 (+15 pts)",
      ],
    },
    intervention_triggered: true,
    final_payment_method: "PREPAID_CONVERTED",
    order_status: "CONFIRMED",
    created_at: new Date(Date.now() - 48 * 3600000).toISOString(),
  },
];

// In-Memory store singleton for local server instances
class MemoryStore {
  private static instance: MemoryStore;
  private customerHistory: CustomerHistory[] = [];
  private orders: OrderRecord[] = [];
  private stores: Store[] = [];
  private apiKeys: ApiKeyRecord[] = [];
  private webhooks: WebhookEndpoint[] = [];
  private webhookDeliveries: WebhookDelivery[] = [];
  private events: RiskEvent[] = [];
  private highRiskThreshold: number = 75;

  private constructor() {
    this.reset();
  }

  public static getInstance(): MemoryStore {
    if (!MemoryStore.instance) {
      MemoryStore.instance = new MemoryStore();
    }
    return MemoryStore.instance;
  }

  public reset() {
    this.customerHistory = JSON.parse(JSON.stringify(INITIAL_CUSTOMER_HISTORY));
    this.orders = JSON.parse(JSON.stringify(INITIAL_ORDERS));
    this.stores = JSON.parse(JSON.stringify(INITIAL_STORES));
    this.apiKeys = JSON.parse(JSON.stringify(INITIAL_API_KEYS));
    this.webhooks = [
      {
        id: "wh-1",
        organization_id: "00000000-0000-0000-0000-000000000001",
        store_id: "10000000-0000-0000-0000-000000000001",
        url: "https://apex-electronics.myshopify.com/apps/rto-webhook",
        secret_hash: crypto.createHash("sha256").update("whsec_demo_secret_key_1234").digest("hex"),
        secret_preview: "whsec_demo_...",
        events: ["order.evaluated", "order.high_risk", "order.prepaid_converted"],
        is_active: true,
        created_at: new Date(Date.now() - 20 * 86400000).toISOString(),
      },
    ];
    this.webhookDeliveries = [
      {
        id: "del-1",
        webhook_endpoint_id: "wh-1",
        event_type: "order.high_risk",
        response_status: 200,
        status: "SUCCESS",
        attempts: 1,
        created_at: new Date(Date.now() - 15 * 60000).toISOString(),
      },
    ];
    this.events = [];
    this.highRiskThreshold = 75;
  }

  // --- STORES ---
  public getStores(): Store[] {
    return [...this.stores];
  }

  public getStoreById(id: string): Store | null {
    return this.stores.find((s) => s.id === id) || null;
  }

  public addStore(store: Store): Store {
    this.stores.push(store);
    return store;
  }

  // --- API KEYS ---
  public getApiKeys(storeId?: string): ApiKeyRecord[] {
    if (storeId) {
      return this.apiKeys.filter((k) => k.store_id === storeId);
    }
    return [...this.apiKeys];
  }

  public getApiKeyByHash(hash: string): ApiKeyRecord | null {
    return this.apiKeys.find((k) => k.key_hash === hash && k.is_active) || null;
  }

  public addApiKey(apiKey: ApiKeyRecord): ApiKeyRecord {
    this.apiKeys.unshift(apiKey);
    return apiKey;
  }

  public revokeApiKey(id: string): boolean {
    const key = this.apiKeys.find((k) => k.id === id);
    if (key) {
      key.is_active = false;
      return true;
    }
    return false;
  }

  // --- WEBHOOKS ---
  public getWebhooks(storeId?: string): WebhookEndpoint[] {
    if (storeId) {
      return this.webhooks.filter((w) => w.store_id === storeId);
    }
    return [...this.webhooks];
  }

  public addWebhook(endpoint: WebhookEndpoint): WebhookEndpoint {
    this.webhooks.unshift(endpoint);
    return endpoint;
  }

  public addWebhookDelivery(delivery: WebhookDelivery): WebhookDelivery {
    this.webhookDeliveries.unshift(delivery);
    return delivery;
  }

  public getWebhookDeliveries(endpointId?: string): WebhookDelivery[] {
    if (endpointId) {
      return this.webhookDeliveries.filter((d) => d.webhook_endpoint_id === endpointId);
    }
    return [...this.webhookDeliveries].slice(0, 50);
  }

  // --- EVENTS ---
  public recordEvent(event: RiskEvent): RiskEvent {
    this.events.unshift(event);
    return event;
  }

  public getEvents(orderId?: string): RiskEvent[] {
    if (orderId) {
      return this.events.filter((e) => e.order_id === orderId);
    }
    return [...this.events].slice(0, 50);
  }

  // --- CUSTOMER HISTORY ---
  public getCustomerByPhone(phone: string): CustomerHistory | null {
    const cleanPhone = phone.replace(/[^0-9]/g, "");
    const match = this.customerHistory.find(
      (c) => c.phone.replace(/[^0-9]/g, "") === cleanPhone
    );
    return match || null;
  }

  public updateCustomerHistory(phone: string, outcome: "DELIVERED" | "RTO"): CustomerHistory {
    const cleanPhone = phone.replace(/[^0-9]/g, "");
    let match = this.customerHistory.find(
      (c) => c.phone.replace(/[^0-9]/g, "") === cleanPhone
    );
    if (!match) {
      match = {
        id: crypto.randomUUID(),
        phone: cleanPhone,
        customer_name: "Customer",
        delivered_count: outcome === "DELIVERED" ? 1 : 0,
        rto_count: outcome === "RTO" ? 1 : 0,
        created_at: new Date().toISOString(),
      };
      this.customerHistory.push(match);
    } else {
      if (outcome === "DELIVERED") match.delivered_count += 1;
      if (outcome === "RTO") match.rto_count += 1;
    }
    return match;
  }

  // --- ORDERS ---
  public getOrders(riskLevel?: string, search?: string, storeId?: string): OrderRecord[] {
    let result = [...this.orders].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    if (storeId && storeId !== "ALL") {
      result = result.filter((o) => (o as any).store_id === storeId || !((o as any).store_id));
    }

    if (riskLevel && riskLevel !== "ALL") {
      result = result.filter((o) => o.risk_level === riskLevel);
    }

    if (search) {
      const q = search.toLowerCase();
      result = result.filter(
        (o) =>
          o.customer_name.toLowerCase().includes(q) ||
          o.phone.includes(q) ||
          o.city.toLowerCase().includes(q)
      );
    }

    return result;
  }

  public addOrder(order: OrderRecord): OrderRecord {
    const existing = this.orders.find(
      (o) =>
        o.phone === order.phone &&
        Math.abs(new Date(o.created_at).getTime() - new Date(order.created_at).getTime()) < 3000
    );
    if (existing) {
      return existing;
    }
    this.orders.unshift(order);
    return order;
  }

  public updateOrderStatus(orderId: string, updates: { final_payment_method?: string; order_status?: string; lifecycle_status?: string }): OrderRecord | null {
    const order = this.orders.find((o) => o.id === orderId);
    if (order) {
      if (updates.final_payment_method) order.final_payment_method = updates.final_payment_method as any;
      if (updates.order_status) order.order_status = updates.order_status as any;
      if (updates.lifecycle_status) (order as any).lifecycle_status = updates.lifecycle_status;
    }
    return order || null;
  }

  public getHighRiskThreshold(): number {
    return this.highRiskThreshold;
  }

  public setHighRiskThreshold(threshold: number) {
    this.highRiskThreshold = threshold;
  }
}

export const memoryStore = MemoryStore.getInstance();
