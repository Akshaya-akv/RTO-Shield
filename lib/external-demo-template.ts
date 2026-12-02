/**
 * Generates the standalone, CORS-safe external storefront sandbox HTML
 * (rto-shield-external-demo.html) that works both on file:// and hosted origins.
 * Never embeds any secret API key.
 */
export function buildExternalDemoHtml(apiOrigin: string): string {
  const cleanOrigin = (apiOrigin || "http://localhost:3000").replace(/\/+$/, "");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>External D2C Store Sandbox — Powered by RTO-Shield SDK</title>
  <style>
    :root {
      --bg: #0E1126;
      --card: rgba(25, 28, 56, 0.88);
      --border: rgba(255, 255, 255, 0.14);
      --peach: #F5B69E;
      --powder: #8DB9F0;
      --lavender: #E9E8F8;
      --muted: #A4A8C7;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      background: radial-gradient(circle at top right, #1D234D, var(--bg) 55%);
      color: #FFFFFF;
      min-height: 100vh;
      padding: 24px 16px 48px;
    }
    .container { max-width: 980px; margin: 0 auto; }
    .banner {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 20px;
      padding: 16px 20px;
      margin-bottom: 24px;
      display: grid;
      grid-template-columns: 1fr 1fr auto;
      gap: 12px;
      align-items: end;
    }
    @media (max-width: 768px) {
      .banner { grid-template-columns: 1fr; }
      .grid { grid-template-columns: 1fr !important; }
    }
    .label {
      display: block;
      font-size: 11px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--muted);
      margin-bottom: 6px;
      font-weight: 700;
    }
    .input, .select, .textarea {
      width: 100%;
      background: rgba(0, 0, 0, 0.35);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 10px 12px;
      color: #FFFFFF;
      font-size: 13px;
      outline: none;
    }
    .input:focus, .select:focus, .textarea:focus { border-color: var(--peach); }
    .btn {
      border: none;
      border-radius: 9999px;
      padding: 11px 18px;
      font-weight: 700;
      font-size: 13px;
      cursor: pointer;
      transition: transform 0.12s ease, filter 0.12s ease;
    }
    .btn:hover { transform: translateY(-1px); filter: brightness(1.04); }
    .btn-peach { background: var(--peach); color: #191A36; }
    .btn-ghost { background: rgba(255, 255, 255, 0.1); color: #FFFFFF; border: 1px solid var(--border); }
    .grid {
      display: grid;
      grid-template-columns: 1.35fr 1fr;
      gap: 24px;
    }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 24px;
      padding: 24px;
    }
    .presets { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; }
    .preset-btn {
      background: rgba(141, 185, 240, 0.14);
      border: 1px solid rgba(141, 185, 240, 0.35);
      color: var(--powder);
      border-radius: 9999px;
      padding: 7px 12px;
      font-size: 11.5px;
      font-weight: 700;
      cursor: pointer;
    }
    .preset-btn:hover { background: rgba(141, 185, 240, 0.25); }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .field { margin-bottom: 14px; }
    .log-box {
      background: rgba(0, 0, 0, 0.45);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 14px;
      font-family: ui-monospace, monospace;
      font-size: 11.5px;
      line-height: 1.6;
      max-height: 280px;
      overflow-y: auto;
      white-space: pre-wrap;
      color: #D7DAF5;
    }
    .status-pill {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 9999px;
      font-size: 11px;
      font-family: ui-monospace, monospace;
      font-weight: 700;
      background: rgba(16, 185, 129, 0.15);
      color: #34D399;
      border: 1px solid rgba(16, 185, 129, 0.35);
      margin-bottom: 10px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div style="margin-bottom: 18px;">
      <span class="status-pill">EXTERNAL STORE SANDBOX (FILE:// &amp; CROSS-ORIGIN SAFE)</span>
      <h1 style="margin: 0 0 6px; font-size: 28px; font-weight: 800;">Apex UrbanWear — External Checkout Demo</h1>
      <p style="margin: 0; font-size: 13px; color: var(--muted);">
        Simulates a third-party storefront integrating <code>rto-shield.js</code> via Shadow DOM. Zero secret keys are stored in this file.
      </p>
    </div>

    <!-- Merchant API Configuration Bar -->
    <div class="banner">
      <div>
        <label class="label" for="cfg-api-url">RTO-Shield Cloud URL</label>
        <input class="input" id="cfg-api-url" type="url" value="${cleanOrigin}" />
      </div>
      <div>
        <label class="label" for="cfg-api-key">Merchant API Key (x-api-key)</label>
        <input class="input" id="cfg-api-key" type="password" placeholder="Paste your rtos_live_... key from Dashboard" />
      </div>
      <button class="btn btn-peach" type="button" id="btn-apply-sdk">Connect SDK</button>
    </div>

    <div class="grid">
      <!-- Checkout Form -->
      <div class="card">
        <h2 style="margin: 0 0 8px; font-size: 18px;">Shipping &amp; Payment</h2>
        <p style="margin: 0 0 14px; font-size: 12px; color: var(--muted);">
          Pick a 1-click test persona or edit fields manually, then click <strong>Complete Order</strong>:
        </p>

        <div class="presets">
          <button type="button" class="preset-btn" onclick="fillPreset('low')">1. Legit Buyer (ALLOW)</button>
          <button type="button" class="preset-btn" onclick="fillPreset('medium')">2. High-Value Vague (NUDGE)</button>
          <button type="button" class="preset-btn" onclick="fillPreset('high')">3. Keyboard Smash (LOCK_COD)</button>
        </div>

        <form id="external-checkout-form">
          <div class="row">
            <div class="field">
              <label class="label" for="f-name">Customer Name</label>
              <input class="input" id="f-name" value="Aarav Mehta" required />
            </div>
            <div class="field">
              <label class="label" for="f-phone">Phone (10-digit)</label>
              <input class="input" id="f-phone" value="9876543210" required />
            </div>
          </div>

          <div class="field">
            <label class="label" for="f-address">Street Address</label>
            <textarea class="textarea" id="f-address" rows="2" required>Flat 402, Green Glen Layout, Bellandur Outer Ring Road</textarea>
          </div>

          <div class="row">
            <div class="field">
              <label class="label" for="f-city">City</label>
              <input class="input" id="f-city" value="Bengaluru" required />
            </div>
            <div class="field">
              <label class="label" for="f-pincode">Pincode</label>
              <input class="input" id="f-pincode" value="560103" required />
            </div>
          </div>

          <div class="row">
            <div class="field">
              <label class="label" for="f-cart">Cart Total (INR)</label>
              <input class="input" id="f-cart" type="number" value="1899" required />
            </div>
            <div class="field">
              <label class="label" for="f-payment">Payment Method</label>
              <select class="select" id="f-payment">
                <option value="COD" selected>Cash on Delivery (COD)</option>
                <option value="UPI">Instant UPI (Prepaid)</option>
              </select>
            </div>
          </div>

          <button type="submit" class="btn btn-peach" style="width: 100%; margin-top: 6px; padding: 13px;">
            Complete Order
          </button>
        </form>
      </div>

      <!-- Event Telemetry Console -->
      <div class="card">
        <h2 style="margin: 0 0 8px; font-size: 18px;">Closed-Loop SDK Events</h2>
        <p style="margin: 0 0 14px; font-size: 12px; color: var(--muted);">
          Watch real-time Shadow DOM interventions and <code>/api/v1/outcome</code> conversions sync to your Merchant Dashboard.
        </p>

        <div class="log-box" id="sdk-log">[Ready] Paste your rtos_live_... API key above and click "Connect SDK".</div>

        <button type="button" class="btn btn-ghost" style="width: 100%; margin-top: 12px;" onclick="document.getElementById('sdk-log').textContent='[Log cleared]'">
          Clear Event Log
        </button>
      </div>
    </div>
  </div>

  <script src="${cleanOrigin}/rto-shield.js"></script>
  <script>
    function appendLog(msg, payload) {
      var box = document.getElementById("sdk-log");
      var line = "[" + new Date().toLocaleTimeString() + "] " + msg;
      if (payload) line += "\\n" + JSON.stringify(payload, null, 2);
      box.textContent = line + "\\n\\n" + box.textContent;
    }

    function fillPreset(level) {
      if (level === "low") {
        document.getElementById("f-name").value = "Aarav Mehta";
        document.getElementById("f-phone").value = "9876543210";
        document.getElementById("f-address").value = "Flat 402, Green Glen Layout, Bellandur Outer Ring Road";
        document.getElementById("f-city").value = "Bengaluru";
        document.getElementById("f-pincode").value = "560103";
        document.getElementById("f-cart").value = "1499";
        document.getElementById("f-payment").value = "COD";
      } else if (level === "medium") {
        document.getElementById("f-name").value = "Rohan Das";
        document.getElementById("f-phone").value = "9811223344";
        document.getElementById("f-address").value = "Near Main Market Chowk";
        document.getElementById("f-city").value = "Jaipur";
        document.getElementById("f-pincode").value = "302001";
        document.getElementById("f-cart").value = "3499";
        document.getElementById("f-payment").value = "COD";
      } else {
        document.getElementById("f-name").value = "Test Buyer";
        document.getElementById("f-phone").value = "9900001111";
        document.getElementById("f-address").value = "asdfg qwert zxcvb test address";
        document.getElementById("f-city").value = "Delhi";
        document.getElementById("f-pincode").value = "000000";
        document.getElementById("f-cart").value = "4299";
        document.getElementById("f-payment").value = "COD";
      }
      appendLog("Loaded preset: " + level.toUpperCase());
    }

    function hookRtoShield() {
      var apiKey = document.getElementById("cfg-api-key").value.trim();
      var apiUrl = document.getElementById("cfg-api-url").value.trim();
      if (!window.RTOShield) {
        appendLog("ERROR: rto-shield.js failed to load from " + apiUrl);
        return;
      }
      if (!apiKey) {
        appendLog("WARNING: Paste an rtos_live_... API key first before submitting.");
        return;
      }
      window.RTOShield.init({
        apiKey: apiKey,
        apiUrl: apiUrl,
        formSelector: "#external-checkout-form",
        sourceApp: "external_html_demo",
        fields: {
          customerName: "#f-name",
          phone: "#f-phone",
          address: "#f-address",
          city: "#f-city",
          pincode: "#f-pincode",
          cartValue: "#f-cart",
          paymentMethod: "#f-payment"
        },
        onAllow: function (res) {
          appendLog("onAllow fired (Proceeding silently)", res);
          alert("Order placed! Mode: " + res.scoring_mode + " | Score: " + res.risk_score);
        },
        onConvertUPI: function (res) {
          document.getElementById("f-payment").value = "UPI";
          appendLog("onConvertUPI fired -> Reported PREPAID_CONVERTED to /api/v1/outcome", res);
          alert("Converted to UPI! Saved ₹" + (res.upi_discount || 50) + ". Check Merchant Dashboard!");
        },
        onConfirmCOD: function (res) {
          appendLog("onConfirmCOD fired -> Reported COD confirmed to /api/v1/outcome", res);
          alert("Address confirmed. Order placed with COD.");
        },
        onAbandon: function (res) {
          appendLog("onAbandon fired -> Reported ABANDONED to /api/v1/outcome", res);
        }
      });
      appendLog("Connected RTOShield SDK v" + window.RTOShield.version + " to " + apiUrl);
    }

    document.getElementById("btn-apply-sdk").addEventListener("click", hookRtoShield);
  </script>
</body>
</html>
`;
}
