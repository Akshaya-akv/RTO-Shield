# 🛡️ RTO-Shield: Comprehensive Platform Overview & Architecture Guide

> **An Autonomous AI-Powered Software Platform for E-Commerce Return-to-Origin (RTO) Prevention and Cash-on-Delivery (COD) Loss Mitigation.**

---

## 📋 Table of Contents
1. [What is RTO-Shield?](#1-what-is-rto-shield)
2. [The Core Problem: Why E-Commerce Businesses Need It](#2-the-core-problem-why-e-commerce-businesses-need-it)
3. [How RTO-Shield Helps Merchants](#3-how-rto-shield-helps-merchants)
4. [Software Architecture & Core Components](#4-software-architecture--core-components)
5. [The Hybrid AI Risk Engine (How It Scores)](#5-the-hybrid-ai-risk-engine-how-it-scores)
6. [Supported Integration Methods](#6-supported-integration-methods)
   - [A. WooCommerce Downloadable Plugin](#a-woocommerce-downloadable-plugin)
   - [B. Shopify Webhooks & App Integration](#b-shopify-webhooks--app-integration)
   - [C. Embeddable JavaScript SDK Widget](#c-embeddable-javascript-sdk-widget)
   - [D. Node.js & TypeScript SDK (@rto-shield/node)](#d-nodejs--typescript-sdk-rto-shieldnode)
   - [E. Versioned REST API v1](#e-versioned-rest-api-v1)
7. [Merchant Command Center & Multi-Store Management](#7-merchant-command-center--multi-store-management)
8. [Multi-Tenant Database Architecture](#8-multi-tenant-database-architecture)
9. [Webhooks & Real-Time Feedback Loop](#9-webhooks--real-time-feedback-loop)
10. [Step-by-Step Quickstart & Testing Guide](#10-step-by-step-quickstart--testing-guide)

---

## 1. What is RTO-Shield?

**RTO-Shield** is an installable, multi-tenant software platform designed to protect e-commerce brands from **Return-to-Origin (RTO)** and Cash-on-Delivery (COD) delivery failures. 

Rather than requiring merchants to rebuild their websites or replace their shopping carts, RTO-Shield acts as an **autonomous intelligence layer** that integrates with existing stores (Shopify, WooCommerce, custom JavaScript websites, and mobile applications). It intercepts checkout submissions in under **60 milliseconds**, audits address deliverability and customer return histories using Google Gemini NLP and deterministic heuristics, and triggers automated interventions (such as restricting COD or offering instant ₹50 UPI prepaid discounts).

---

## 2. The Core Problem: Why E-Commerce Businesses Need It

In high-volume e-commerce markets—especially India—over **60% to 70% of online shopping orders are placed via Cash on Delivery (COD)**. However, COD carries severe financial vulnerabilities:

1. **High Return Rates:** Between **30% and 45% of COD shipments fail at the doorstep** because buyers refuse payment, provide incomplete or fake addresses, or place impulse orders they regret upon arrival.
2. **Double Logistics Loss:** Every RTO incurs non-recoverable **forward shipping fees (₹70–₹110)** plus **reverse logistics fees (₹70–₹110)**, packaging destruction, and operational overhead. Merchants lose approximately **₹140 to ₹220+ per returned parcel**.
3. **Dead Inventory Capital:** Inventory remains trapped in courier transit for 7 to 18 days, preventing legitimate buyers from purchasing out-of-stock items.
4. **Manual Verification Friction:** Calling every customer by phone to verify COD orders is slow, expensive, and leads to order cancellations.

---

## 3. How RTO-Shield Helps Merchants

| Benefit | How RTO-Shield Delivers It |
| :--- | :--- |
| **Prevents Courier Losses** | Blocks or converts high-risk deliveries before courier handover, saving an average of **₹180 per prevented return**. |
| **Recovers Abandoned Revenue** | Converts high-risk COD orders into guaranteed prepaid sales using an automated **₹50 instant UPI discount nudge**. |
| **Eliminates Manual Verification** | Audits postal code validity, historical refusal records, and physical premise deliverability in **under 60ms**. |
| **Zero Demographic Bias** | Algorithms strictly evaluate address syntax and past order fulfillment records; never personal demographics. |
| **Multi-Store Centralization** | Monitor Shopify, WooCommerce, and custom mobile apps in one unified merchant command center. |
| **Continuous AI Learning** | Delivery lifecycle events (`delivered`, `rto`, `cancelled`) feed back into customer logs, making the engine smarter over time. |

---

## 4. Software Architecture & Core Components

RTO-Shield is structured into three interconnected components:

```
┌────────────────────────────────────────────────────────────────────────┐
│                      RTO-SHIELD CLOUD PLATFORM                         │
│  Central SaaS engine, API key hashing, multi-tenant DB, AI brain        │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ Secure API / Webhooks
        ┌───────────────────────────┼───────────────────────────┐
        ▼                           ▼                           ▼
┌──────────────────┐    ┌──────────────────┐    ┌──────────────────┐
│  WOOCOMMERCE     │    │  SHOPIFY         │    │  CUSTOM APPS     │
│  Native WP Plugin│    │  Webhooks & App  │    │  JS Widget / SDK │
│  (1-Click .ZIP)  │    │  (HMAC Verified) │    │  (@rto-shield)   │
└──────────────────┘    └──────────────────┘    └──────────────────┘
```

1. **Central SaaS Platform:** Multi-tenant organization and store management, SHA-256 hashed API keys, customer fulfillment history, and outbound webhook dispatchers.
2. **Integration Software:** Installable connectors (WooCommerce Plugin, Node.js SDK, embeddable JS widget, Shopify connector, REST API).
3. **Merchant Command Center (`/dashboard`):** Real-time analytics, store switcher, live telemetry feed, KPI metrics, and risk threshold configuration.

---

## 5. The Hybrid AI Risk Engine (How It Scores)

The central scoring brain located at `lib/risk-engine.ts` evaluates orders across two rigorous tiers:

### Tier 1: Deterministic Rules (0 to 40 Points)
- **Customer Return History:**
  - `0 prior RTOs & ≥5 delivered`: Verified trusted customer.
  - `2 to 3 prior RTOs`: Flagged as `PRIOR_RTO_HISTORY` (+35 pts).
  - `4+ prior RTOs`: Flagged as `REPEAT_RTO_HISTORY` (+40 pts; sets baseline to 85 pts if attempting COD).
- **High-Value COD Threshold:** Orders exceeding ₹2,500 placed via COD add +15 pts.
- **Indian Postal Code Validity:** Verifies 6-digit structure and valid state postal zones. Invalid format adds +20 pts.
- **Structural Address Completeness:** Missing house/flat number or street identity adds +10 pts.

### Tier 2: Google Gemini 2.5 NLP (0 to 60 Points)
- Physical deliverability inspection using Gemini 2.5 Flash:
  - Detects keyboard smash / gibberish text (e.g., `"asdfghjkl"`, `"near road road road"`).
  - Validates landmark plausibility and colony/premise structure.
  - Returns structured deliverability classification (`GOOD`, `MODERATE`, `POOR`) and plain-English reasoning.
  - **Automated Fallback:** If offline or API key missing, heuristic rules take over seamlessly with zero checkout slowdown.

### Tier 3: Autonomous Interventions
```
   0 ─────────── 39 ──────────────── 74 ──────────── 100
      LOW RISK           MEDIUM RISK          HIGH RISK
      (Allow COD)     (Offer ₹50 UPI Save)   (Disable COD)
```
- **Score 0–39 (LOW):** Order is approved. Full Cash on Delivery allowed.
- **Score 40–74 (MEDIUM):** COD permitted, but customer is prompted with a ₹50 UPI discount incentive for instant prepaid checkout.
- **Score 75–100 (HIGH):** COD is disabled. Customer must complete order upfront via UPI/online payment to ensure transit delivery.

---

## 6. Supported Integration Methods

### A. WooCommerce Downloadable Plugin
- **File Location:** `public/downloads/rto-shield-woocommerce.zip`
- **Direct API Download:** `GET /api/integrations/download/woocommerce`
- **Installation:**
  1. Download the `.zip` file from the Integration Center (`/integrations`).
  2. Open WordPress Admin > **Plugins** > **Add New** > **Upload Plugin**.
  3. Activate the plugin and go to **WooCommerce** > **Settings** > **Integration** > **RTO-Shield Defense**.
  4. Paste your API Key and Store ID.
  5. The plugin automatically checks delivery risk on checkout, flags high-risk orders in the WooCommerce admin table, and adds an AI risk telemetry box to order detail screens.

### B. Shopify Webhooks & App Integration
- **Webhook Target Endpoint:** `POST /api/webhooks/shopify`
- **Security:** Verifies Shopify's HMAC-SHA256 signature (`x-shopify-hmac-sha256`).
- **Functionality:** Ingests Shopify `orders/create` events, normalizes line items and addresses, calculates risk, and writes order metadata.

### C. Embeddable JavaScript SDK Widget
- **Asset Location:** `public/sdk.js`
- **Installation:** Add this single tag before the closing `</body>` tag on any custom checkout, Webflow, or headless site:
  ```html
  <script src="https://rto-shield.live/sdk.js"></script>
  <script>
    RTOShield.init({ storeId: "YOUR_STORE_ID" });

    // Evaluate order on checkout click
    RTOShield.evaluateOrder(checkoutData).then(assessment => {
      if (assessment.intervention_required) {
        RTOShield.showInterventionModal(assessment, {
          onSwitchToUpi: () => selectUpiGateway(),
          onDismiss: () => allowCodSubmission()
        });
      }
    });
  </script>
  ```

### D. Node.js & TypeScript SDK (`@rto-shield/node`)
- **Package Directory:** `sdk/node/`
- **Installation:** `npm install @rto-shield/node`
- **Usage Example:**
  ```typescript
  import { RTOShield } from "@rto-shield/node";

  const rto = new RTOShield({
    apiKey: process.env.RTO_SHIELD_API_KEY!,
    storeId: "YOUR_STORE_ID",
  });

  const assessment = await rto.evaluateOrder({
    customer: { name: "Rahul Sharma", phone: "9876543210" },
    address: { streetArea: "Bellandur Outer Ring Road", city: "Bengaluru", state: "Karnataka", pincode: "560103" },
    cartValue: 1499,
    paymentMethod: "COD"
  });

  console.log(assessment.risk_score); // 15
  console.log(assessment.recommendation); // ALLOW_COD
  ```

### E. Versioned REST API v1
All endpoints authenticate via `Authorization: Bearer <API_KEY>` or `x-api-key: <API_KEY>`:

- `POST /api/v1/orders/evaluate`: Real-time order risk evaluation.
- `POST /api/v1/orders/events`: Report order lifecycle updates (`delivered`, `rto`, `shipped`, `cancelled`).
- `GET /api/v1/orders`: List store orders with risk level filtering.
- `GET /api/v1/orders/:id`: Detailed audit history for a single order.
- `GET /api/v1/integrations/status`: Store connection health and engine latency.
- `GET /api/v1/usage`: Monthly quota and avoided RTO financial metrics.

---

## 7. Merchant Command Center & Multi-Store Management

The dashboard at `/dashboard` allows merchants to manage multiple stores from a single account:
- **Store Switcher:** Toggle between **All Connected Stores**, individual Shopify stores, WooCommerce outlets, and the **Sandbox Simulator**.
- **Interactive Risk Feed:** Real-time table of evaluated orders showing customer names, cities, risk score gauges, and decision reasons.
- **Dynamic Policy Slider:** Merchants can adjust the high-risk intervention cutoff (e.g. from 75 to 60 or 85) to adapt to peak festive seasons.
- **Avoided Losses Calculator:** Tracks cumulative shipping expenditure saved from blocked or prepaid-converted orders (`orders_saved * ₹180`).

---

## 8. Multi-Tenant Database Architecture

The schema at `supabase/migrations/20261129_saas_multi_tenant.sql` introduces 13 entities with strict tenant isolation:
- `organizations`: Merchant company boundary.
- `stores`: Individual connected stores with platform identifiers.
- `api_keys`: SHA-256 hashed secret keys (`rto_live_...` and `rto_test_...`).
- `orders`: Order records partitioned by `store_id` and `organization_id`.
- `customer_history`: Recipient phone fulfillment logs.
- `risk_assessments`: Permanent telemetry audit trail.
- `risk_events`: Order lifecycle events for outcome tracking.
- `webhook_endpoints` & `webhook_deliveries`: Webhook delivery logs and retry records.
- `usage_records`: Monthly quota and API request accounting.

---

## 9. Webhooks & Real-Time Feedback Loop

When an order outcome occurs, the integration software reports it back to RTO-Shield:
```
1. Customer rejects parcel at doorstep
2. Courier marks order as RTO in WooCommerce / Shopify
3. Connector calls POST /api/v1/orders/events (event: order.rto)
4. RTO-Shield increments customer's rto_count in database
5. Future orders from this phone number are automatically audited as high-risk!
```

---

## 10. Step-by-Step Quickstart & Testing Guide

### 1. Launch the Local Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 2. Test the Live API Playground
Navigate to [http://localhost:3000/developer](http://localhost:3000/developer):
- Select the **Serial Returner COD** scenario.
- Click **Send Real Test Request**.
- Observe the live JSON response returned in ~40ms with `85/100 (HIGH)` risk.

### 3. Download the WooCommerce Plugin
Navigate to [http://localhost:3000/integrations](http://localhost:3000/integrations):
- Click **Download Plugin (ZIP)** under WooCommerce.
- Upload the resulting `rto-shield-woocommerce.zip` into any WordPress WooCommerce store.

### 4. Test via Terminal (cURL)
```bash
curl -X POST "http://localhost:3000/api/v1/orders/evaluate" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer rto_live_demo_key_8888" \
  -d '{
    "order_id": "curl_test_01",
    "customer_name": "Amit Verma",
    "phone": "9999988888",
    "street_area": "Railway Crossing",
    "city": "New Delhi",
    "state": "Delhi",
    "pincode": "110001",
    "payment_method": "COD",
    "cart_value": 3999
  }'
```

---

## 📜 License & Support
Built and maintained by the RTO-Shield Engineering Team.  
For technical support or commercial inquiries, visit [https://rto-shield.live](https://rto-shield.live).
