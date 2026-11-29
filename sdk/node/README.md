# @rto-shield/node

Official Node.js and TypeScript SDK for [RTO-Shield](https://rto-shield.live), the autonomous AI-powered Return-to-Origin (RTO) and Cash-on-Delivery (COD) fraud prevention engine.

## Installation

```bash
npm install @rto-shield/node
# or
yarn add @rto-shield/node
# or
pnpm add @rto-shield/node
```

## Quick Start

```typescript
import { RTOShield } from "@rto-shield/node";

const rtoShield = new RTOShield({
  apiKey: process.env.RTO_SHIELD_API_KEY!, // rto_live_... or rto_test_...
  storeId: "10000000-0000-0000-0000-000000000001",
});

async function evaluateCustomerCheckout() {
  const assessment = await rtoShield.evaluateOrder({
    orderId: "order_10023",
    customer: {
      name: "Rahul Sharma",
      phone: "9876543210",
      email: "rahul@example.com",
    },
    address: {
      houseFlat: "Flat 402, Green Glen Layout",
      streetArea: "Bellandur Outer Ring Road",
      landmark: "Near EcoSpace Tech Park",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560103",
    },
    cartValue: 2499,
    paymentMethod: "COD",
    items: [
      { id: "prod-1", name: "Wireless Earbuds", price: 2499, quantity: 1 }
    ],
  });

  console.log("Risk Score:", assessment.risk_score); // 0 to 100
  console.log("Risk Level:", assessment.risk_level); // LOW | MEDIUM | HIGH
  console.log("Action:", assessment.recommendation); // ALLOW_COD | PREPAID_VERIFICATION | DISABLE_COD

  if (assessment.recommendation === "DISABLE_COD") {
    // Restrict Cash on Delivery & request online payment
  }
}
```

## Reporting Order Outcomes (Feedback Loop)

```typescript
// When the order is confirmed as delivered
await rtoShield.reportEvent({
  orderId: "order_10023",
  eventType: "order.delivered"
});

// Or if customer rejected delivery at doorstep (RTO)
await rtoShield.reportEvent({
  orderId: "order_10023",
  eventType: "order.rto"
});
```

## Webhook Signature Verification

```typescript
import express from "express";
import { RTOShield } from "@rto-shield/node";

const app = express();

app.post("/webhooks/rto-shield", express.raw({ type: "application/json" }), (req, res) => {
  const signature = req.headers["x-rto-signature"] as string;
  const isValid = RTOShield.verifyWebhookSignature(
    req.body.toString(),
    signature,
    process.env.RTO_SHIELD_WEBHOOK_SECRET!
  );

  if (!isValid) {
    return res.status(401).send("Invalid signature");
  }

  const event = JSON.parse(req.body.toString());
  console.log("Verified RTO-Shield Event:", event.event, event.data);
  res.status(200).send("OK");
});
```

## License

MIT © RTO-Shield Core Engineering
