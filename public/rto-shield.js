/**
 * RTO-Shield Client JavaScript SDK v2.0.0
 * Zero-dependency Shadow DOM checkout risk defense & closed-loop conversion widget.
 * Compatible with static HTML, Shopify, WooCommerce, React, Next.js, and custom storefronts.
 */
(function (global, doc) {
  "use strict";

  var DEFAULT_TIMEOUT_MS = 3500;
  var HOST_ID = "rto-shield-shadow-host";
  var _state = {
    config: null,
    form: null,
    submitHandler: null,
    bypassNextSubmit: false,
  };

  function generateIdempotencyKey() {
    try {
      if (global.crypto && typeof global.crypto.randomUUID === "function") {
        return global.crypto.randomUUID();
      }
    } catch (_) {}
    return (
      "rtos_" +
      Date.now().toString(36) +
      "_" +
      Math.random().toString(36).slice(2, 11) +
      "_" +
      Math.random().toString(36).slice(2, 7)
    );
  }

  function normalizeBaseUrl(apiUrl) {
    var raw = apiUrl;
    if (!raw) {
      if (global.location && /^https?:/i.test(global.location.protocol)) {
        raw = global.location.origin;
      } else {
        raw = "http://localhost:3000";
      }
    }
    return String(raw)
      .trim()
      .replace(/\/+$/, "")
      .replace(/\/api\/v1$/i, "");
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function parseCurrencyNumber(val) {
    if (typeof val === "number" && !isNaN(val)) return val;
    var cleaned = String(val == null ? "" : val).replace(/[^0-9.]/g, "");
    var parsed = parseFloat(cleaned);
    return isNaN(parsed) ? 0 : parsed;
  }

  function resolveFieldValue(form, spec) {
    if (spec == null) return "";
    if (typeof spec === "function") {
      try {
        return spec(form);
      } catch (_) {
        return "";
      }
    }
    if (typeof spec === "number") return spec;

    var str = String(spec).trim();
    if (!str) return "";

    // Look up inside the hooked form first, then document
    var el = null;
    try {
      if (form && typeof form.querySelector === "function") {
        el = form.querySelector(str);
      }
      if (!el && doc && typeof doc.querySelector === "function") {
        el = doc.querySelector(str);
      }
    } catch (_) {
      el = null;
    }

    if (!el) {
      // Treat as literal string value if it does not match a selector
      return /^[#.\[\s>]/.test(str) ? "" : str;
    }

    if (el.type === "radio") {
      var name = el.getAttribute("name");
      if (name) {
        var root = form || doc;
        var checked = root.querySelector('input[name="' + name.replace(/"/g, '\\"') + '"]:checked');
        return checked ? checked.value : "";
      }
      return el.checked ? el.value : "";
    }

    if (el.type === "checkbox") {
      return el.checked ? el.value || "true" : "";
    }

    if (typeof el.value !== "undefined" && el.tagName !== "DIV" && el.tagName !== "SPAN") {
      return String(el.value || "").trim();
    }

    return String(el.textContent || "").trim();
  }

  function failOpenResult(reason) {
    return {
      order_record_id: null,
      order_id: null,
      risk_score: 0,
      risk_level: "LOW",
      action: "ALLOW",
      recommendation: "ALLOW_COD",
      reasons: [reason || "Client fail-open fallback applied; checkout allowed."],
      flags: [],
      upi_discount: 50,
      scoring_mode: "client_fail_open",
      latency_ms: 0,
      intervention_required: false,
    };
  }

  /**
   * Programmatic risk evaluation against POST /api/v1/score.
   * Enforces a 3500ms AbortController timeout and fails open on network/server failure.
   */
  async function evaluate(options) {
    var opts = options || {};
    var activeCfg = _state.config || {};
    var apiKey = opts.apiKey || activeCfg.apiKey || "";
    var baseUrl = normalizeBaseUrl(opts.apiUrl || activeCfg.apiUrl);
    var endpoint = baseUrl + "/api/v1/score";
    var idempotencyKey = opts.idempotencyKey || generateIdempotencyKey();

    var payload = {
      address: String(opts.address || "").trim(),
      pincode: String(opts.pincode || "").trim(),
      phone: String(opts.phone || "").trim(),
      cart_value: parseCurrencyNumber(opts.cartValue),
      payment_method: String(opts.paymentMethod || "COD").toUpperCase(),
      customer_name: opts.customerName ? String(opts.customerName).trim() : "Customer",
      order_id: opts.orderId ? String(opts.orderId).trim() : undefined,
      source_app: opts.sourceApp ? String(opts.sourceApp).trim() : "js_sdk",
      house_flat: opts.houseFlat ? String(opts.houseFlat).trim() : undefined,
      street_area: opts.streetArea ? String(opts.streetArea).trim() : undefined,
      landmark: opts.landmark ? String(opts.landmark).trim() : undefined,
      city: opts.city ? String(opts.city).trim() : undefined,
      state: opts.state ? String(opts.state).trim() : undefined,
    };

    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timeoutId = controller
      ? setTimeout(function () {
          try {
            controller.abort();
          } catch (_) {}
        }, opts.timeoutMs || DEFAULT_TIMEOUT_MS)
      : null;

    try {
      var response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(payload),
        signal: controller ? controller.signal : undefined,
      });

      if (timeoutId) clearTimeout(timeoutId);

      if (!response.ok) {
        console.warn("[RTOShield] Non-OK response (" + response.status + "). Failing open.");
        return failOpenResult("API returned HTTP " + response.status + "; failing open.");
      }

      var data = await response.json();
      if (!data || !data.action) {
        return failOpenResult("Malformed response from scoring API; failing open.");
      }
      return data;
    } catch (err) {
      if (timeoutId) clearTimeout(timeoutId);
      console.warn("[RTOShield] Evaluation timeout/network error. Failing open:", err && err.message ? err.message : err);
      return failOpenResult("Network timeout or unreachable API; failing open.");
    }
  }

  /**
   * Reports closed-loop checkout intervention outcome to POST /api/v1/outcome.
   */
  async function reportOutcome(options) {
    var opts = options || {};
    var activeCfg = _state.config || {};
    var apiKey = opts.apiKey || activeCfg.apiKey || "";
    var baseUrl = normalizeBaseUrl(opts.apiUrl || activeCfg.apiUrl);

    if (!opts.orderRecordId) {
      return { success: false, skipped: true };
    }

    try {
      var res = await fetch(baseUrl + "/api/v1/outcome", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
        },
        body: JSON.stringify({
          order_record_id: opts.orderRecordId,
          final_payment_method: opts.finalPaymentMethod || "PREPAID_CONVERTED",
          address_confirmed: Boolean(opts.addressConfirmed),
        }),
      });
      return await res.json().catch(function () {
        return { success: res.ok };
      });
    } catch (err) {
      console.warn("[RTOShield] Outcome report failed (non-blocking):", err && err.message ? err.message : err);
      return { success: false };
    }
  }

  function removeModal() {
    var existing = doc.getElementById(HOST_ID);
    if (existing) existing.remove();
  }

  /**
   * Renders an isolated Shadow DOM intervention modal for NUDGE (MEDIUM) and LOCK_COD (HIGH).
   */
  function showInterventionModal(assessment, config) {
    removeModal();

    var host = doc.createElement("div");
    host.id = HOST_ID;
    doc.body.appendChild(host);

    var shadow = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
    var isLock = assessment.action === "LOCK_COD" || assessment.risk_level === "HIGH";
    var discount = typeof assessment.upi_discount === "number" ? assessment.upi_discount : 50;
    var flags = Array.isArray(assessment.flags) ? assessment.flags : [];
    var reasons = Array.isArray(assessment.reasons) ? assessment.reasons : [];

    var badgeText = isLock
      ? "HIGH RISK (" + (assessment.risk_score || 0) + "/100) • COD LOCKED"
      : "MEDIUM RISK (" + (assessment.risk_score || 0) + "/100) • VERIFICATION RECOMMENDED";

    var title = isLock
      ? "Cash on Delivery Unavailable"
      : "Save ₹" + discount + " with Instant UPI";

    var subtitle = isLock
      ? "COD has been restricted for this order due to automated deliverability and return risk signals. Pay via UPI to ship immediately."
      : "Verify your delivery details or switch to instant UPI now for an immediate ₹" + discount + " discount and priority dispatch.";

    var flagsHtml = flags
      .slice(0, 5)
      .map(function (f) {
        return '<span class="rto-pill">' + escapeHtml(f) + "</span>";
      })
      .join("");

    var reasonsHtml = reasons
      .slice(0, 4)
      .map(function (r) {
        return "<li>" + escapeHtml(r) + "</li>";
      })
      .join("");

    var styleEl = doc.createElement("style");
    styleEl.textContent =
      ":host { all: initial; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif; }\n" +
      "* { box-sizing: border-box; }\n" +
      ".rto-backdrop { position: fixed; inset: 0; z-index: 2147483647; background: rgba(14, 17, 38, 0.78); backdrop-filter: blur(8px); display: flex; align-items: center; justify-content: center; padding: 16px; }\n" +
      ".rto-card { width: 100%; max-width: 460px; background: #E9E8F8; color: #191A36; border-radius: 24px; border: 1px solid rgba(255, 255, 255, 0.92); box-shadow: 0 25px 60px rgba(14, 17, 38, 0.45); padding: 26px; animation: rtoPop 0.18s ease-out; }\n" +
      "@keyframes rtoPop { from { opacity: 0; transform: translateY(8px) scale(0.97); } to { opacity: 1; transform: translateY(0) scale(1); } }\n" +
      ".rto-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 14px; }\n" +
      ".rto-badge { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 9999px; font-size: 10px; font-weight: 700; letter-spacing: 0.06em; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; background: " +
      (isLock ? "rgba(225, 29, 72, 0.12)" : "rgba(245, 182, 158, 0.45)") +
      "; color: " +
      (isLock ? "#9F1239" : "#7C2D12") +
      "; border: 1px solid " +
      (isLock ? "rgba(225, 29, 72, 0.3)" : "rgba(234, 88, 12, 0.25)") +
      "; }\n" +
      ".rto-close { background: rgba(25, 26, 54, 0.08); border: none; width: 30px; height: 30px; border-radius: 9999px; color: #191A36; font-size: 16px; cursor: pointer; display: flex; align-items: center; justify-content: center; }\n" +
      ".rto-close:hover { background: rgba(25, 26, 54, 0.16); }\n" +
      ".rto-title { margin: 0 0 8px; font-size: 20px; font-weight: 800; letter-spacing: -0.02em; color: #191A36; }\n" +
      ".rto-sub { margin: 0 0 16px; font-size: 13px; line-height: 1.55; color: #4A4D6D; }\n" +
      ".rto-pills { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; }\n" +
      ".rto-pill { padding: 4px 9px; border-radius: 9999px; background: #FFFFFF; border: 1px solid #D5D3EE; font-size: 10px; font-weight: 700; font-family: ui-monospace, monospace; color: #191A36; }\n" +
      ".rto-reasons { margin: 0 0 18px; padding: 12px 14px 12px 28px; background: rgba(255, 255, 255, 0.72); border: 1px solid #D5D3EE; border-radius: 16px; font-size: 12px; color: #36395A; line-height: 1.5; }\n" +
      ".rto-reasons li + li { margin-top: 4px; }\n" +
      ".rto-actions { display: flex; flex-direction: column; gap: 10px; }\n" +
      ".rto-btn-upi { width: 100%; padding: 13px 18px; border-radius: 9999px; border: none; background: #F5B69E; color: #191A36; font-weight: 800; font-size: 13.5px; cursor: pointer; box-shadow: 0 6px 18px rgba(245, 182, 158, 0.5); transition: transform 0.12s ease, filter 0.12s ease; }\n" +
      ".rto-btn-upi:hover { transform: translateY(-1px); filter: brightness(1.03); }\n" +
      ".rto-btn-sec { width: 100%; padding: 11px 18px; border-radius: 9999px; font-weight: 700; font-size: 12.5px; cursor: pointer; transition: background 0.12s ease; background: #FFFFFF; color: #191A36; border: 1px solid #C8C6E4; }\n" +
      ".rto-btn-sec:hover { background: #F5F4FC; }\n" +
      ".rto-btn-danger { background: rgba(225, 29, 72, 0.08); color: #9F1239; border: 1px solid rgba(225, 29, 72, 0.28); }\n" +
      ".rto-btn-danger:hover { background: rgba(225, 29, 72, 0.14); }\n" +
      ".rto-foot { margin-top: 14px; text-align: center; font-size: 10.5px; color: #626687; font-family: ui-monospace, monospace; }\n";

    var primaryLabel = isLock
      ? "Pay via UPI (Save ₹" + discount + ")"
      : "Switch to UPI (Save ₹" + discount + ")";
    var secondaryLabel = isLock
      ? "Edit Address / Cancel"
      : "Confirm Address & Keep COD";

    var wrapper = doc.createElement("div");
    wrapper.className = "rto-backdrop";
    wrapper.innerHTML =
      '<div class="rto-card" role="dialog" aria-modal="true" aria-labelledby="rto-modal-title">' +
      '  <div class="rto-header">' +
      '    <span class="rto-badge">' + escapeHtml(badgeText) + "</span>" +
      '    <button type="button" class="rto-close" id="rto-esc-close" aria-label="Close modal">&times;</button>' +
      "  </div>" +
      '  <h3 class="rto-title" id="rto-modal-title">' + escapeHtml(title) + "</h3>" +
      '  <p class="rto-sub">' + escapeHtml(subtitle) + "</p>" +
      (flagsHtml ? '  <div class="rto-pills">' + flagsHtml + "</div>" : "") +
      (reasonsHtml ? '  <ul class="rto-reasons">' + reasonsHtml + "</ul>" : "") +
      '  <div class="rto-actions">' +
      '    <button type="button" class="rto-btn-upi" id="rto-btn-upi">' + escapeHtml(primaryLabel) + "</button>" +
      '    <button type="button" class="rto-btn-sec' + (isLock ? " rto-btn-danger" : "") + '" id="rto-btn-sec">' + escapeHtml(secondaryLabel) + "</button>" +
      "  </div>" +
      '  <div class="rto-foot">Protected by RTO-Shield Risk Engine • Press Esc to close</div>' +
      "</div>";

    shadow.appendChild(styleEl);
    shadow.appendChild(wrapper);

    function cleanup(escHandler) {
      doc.removeEventListener("keydown", escHandler);
      removeModal();
    }

    function handleAbandon() {
      cleanup(onKeyDown);
      reportOutcome({
        apiKey: config.apiKey,
        apiUrl: config.apiUrl,
        orderRecordId: assessment.order_record_id,
        finalPaymentMethod: "ABANDONED",
        addressConfirmed: false,
      });
      if (typeof config.onAbandon === "function") {
        config.onAbandon(assessment);
      }
    }

    function onKeyDown(e) {
      if (e.key === "Escape" || e.key === "Esc") {
        handleAbandon();
      }
    }

    doc.addEventListener("keydown", onKeyDown);

    var closeBtn = shadow.getElementById("rto-esc-close");
    var upiBtn = shadow.getElementById("rto-btn-upi");
    var secBtn = shadow.getElementById("rto-btn-sec");

    if (upiBtn) {
      upiBtn.focus();
      upiBtn.addEventListener("click", function () {
        cleanup(onKeyDown);
        reportOutcome({
          apiKey: config.apiKey,
          apiUrl: config.apiUrl,
          orderRecordId: assessment.order_record_id,
          finalPaymentMethod: "PREPAID_CONVERTED",
          addressConfirmed: true,
        });
        if (typeof config.onConvertUPI === "function") {
          config.onConvertUPI(assessment);
        }
      });
    }

    if (secBtn) {
      secBtn.addEventListener("click", function () {
        if (isLock) {
          handleAbandon();
          return;
        }
        cleanup(onKeyDown);
        reportOutcome({
          apiKey: config.apiKey,
          apiUrl: config.apiUrl,
          orderRecordId: assessment.order_record_id,
          finalPaymentMethod: "COD",
          addressConfirmed: true,
        });
        if (typeof config.onConfirmCOD === "function") {
          config.onConfirmCOD(assessment);
        }
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener("click", handleAbandon);
    }

    wrapper.addEventListener("click", function (ev) {
      if (ev.target === wrapper) {
        handleAbandon();
      }
    });
  }

  /**
   * Auto-hooks a checkout form submit event when COD is selected.
   */
  function init(config) {
    if (!config || !config.apiKey) {
      console.error("[RTOShield] init() requires apiKey.");
      return;
    }

    // Detach previous listener if re-initialized
    if (_state.form && _state.submitHandler) {
      _state.form.removeEventListener("submit", _state.submitHandler);
    }

    _state.config = config;
    var form = config.formSelector ? doc.querySelector(config.formSelector) : null;
    if (!form) {
      console.warn("[RTOShield] Form not found for selector:", config.formSelector);
      return;
    }

    _state.form = form;
    _state.submitHandler = async function (event) {
      if (_state.bypassNextSubmit) {
        _state.bypassNextSubmit = false;
        return;
      }

      var fields = config.fields || {};
      var paymentMethod = String(resolveFieldValue(form, fields.paymentMethod) || "COD").toUpperCase();

      // Intercept ONLY when Cash on Delivery is selected
      if (paymentMethod !== "COD") {
        if (typeof config.onAllow === "function") {
          config.onAllow({
            action: "ALLOW",
            risk_score: 0,
            risk_level: "LOW",
            scoring_mode: "prepaid_passthrough",
          });
        }
        return;
      }

      event.preventDefault();

      var address = resolveFieldValue(form, fields.address);
      var pincode = resolveFieldValue(form, fields.pincode);
      var phone = resolveFieldValue(form, fields.phone);
      var cartValue = resolveFieldValue(form, fields.cartValue);
      var customerName = resolveFieldValue(form, fields.customerName) || "Customer";
      var city = resolveFieldValue(form, fields.city);
      var state = resolveFieldValue(form, fields.state);

      var result = await evaluate({
        apiKey: config.apiKey,
        apiUrl: config.apiUrl,
        address: address,
        pincode: pincode,
        phone: phone,
        cartValue: cartValue,
        paymentMethod: paymentMethod,
        customerName: customerName,
        city: city,
        state: state,
        sourceApp: config.sourceApp || "external_checkout_sdk",
      });

      if (result.action === "ALLOW") {
        if (typeof config.onAllow === "function") {
          config.onAllow(result);
        } else {
          _state.bypassNextSubmit = true;
          form.submit();
        }
        return;
      }

      // MEDIUM (NUDGE) or HIGH (LOCK_COD) -> show Shadow DOM modal
      showInterventionModal(result, config);
    };

    form.addEventListener("submit", _state.submitHandler);
  }

  var RTOShieldAPI = {
    version: "2.0.0",
    evaluate: evaluate,
    reportOutcome: reportOutcome,
    showInterventionModal: showInterventionModal,
    init: init,
  };

  global.RTOShield = RTOShieldAPI;
})(typeof window !== "undefined" ? window : globalThis, typeof document !== "undefined" ? document : {});
