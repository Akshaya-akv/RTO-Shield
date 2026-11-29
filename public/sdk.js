/**
 * RTO-Shield Client-side JavaScript SDK v1.1.0
 * Embeddable e-commerce return prevention & Shadow DOM checkout intervention widget
 * Closed-Loop Outcome Tracking & Local CORS-safe integration
 * https://rto-shield.live
 */
(function (window, document) {
  'use strict';

  var RTOShield = {
    version: '1.1.0',
    storeId: null,
    publicKey: null,
    apiUrl: 'https://rto-shield.live/api/v1',
    initialized: false,
    callbacks: {},

    init: function (config) {
      if (!config || !config.storeId) {
        console.error('RTO-Shield SDK: storeId is required in RTOShield.init()');
        return;
      }
      this.storeId = config.storeId;
      this.publicKey = config.publicKey || null;
      if (config.apiUrl) {
        this.apiUrl = config.apiUrl.replace(/\/+$/, '');
      }
      this.callbacks = {
        onRiskEvaluated: config.onRiskEvaluated || null,
        onPrepaidSelected: config.onPrepaidSelected || null,
        onCodAllowed: config.onCodAllowed || null,
      };
      this.initialized = true;
      console.log('🛡️ RTO-Shield SDK initialized for store:', this.storeId);
    },

    evaluateOrder: function (orderData) {
      var self = this;
      if (!this.initialized) {
        return Promise.reject(new Error('RTO-Shield SDK is not initialized. Call RTOShield.init() first.'));
      }

      var payload = {
        store_id: this.storeId,
        public_key: this.publicKey,
        customer_name: orderData.customerName || orderData.name,
        phone: orderData.phone,
        house_flat: orderData.houseFlat || '',
        street_area: orderData.streetArea || orderData.address,
        landmark: orderData.landmark || '',
        city: orderData.city,
        state: orderData.state,
        pincode: orderData.pincode,
        payment_method: orderData.paymentMethod || 'COD',
        cart_value: orderData.cartValue || orderData.amount || 0,
        cart_items: orderData.items || [],
        order_id: orderData.orderId,
      };

      // Calls /score or /public/evaluate
      var endpoint = this.apiUrl.indexOf('/v1') !== -1 ? this.apiUrl + '/score' : this.apiUrl + '/api/v1/score';

      return fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-rto-public-key': this.publicKey || '',
        },
        body: JSON.stringify(payload),
      })
        .then(function (res) {
          return res.json();
        })
        .then(function (result) {
          if (self.callbacks.onRiskEvaluated) {
            self.callbacks.onRiskEvaluated(result);
          }
          return result;
        });
    },

    /**
     * Renders high-converting intervention modal inside an isolated Shadow DOM container.
     * Prevents host site CSS clashes and guarantees closed-loop outcome tracking.
     */
    showInterventionModal: function (assessment, options) {
      var self = this;
      options = options || {};
      var hostId = 'rto-shield-shadow-host';
      var existing = document.getElementById(hostId);
      if (existing) {
        existing.remove();
      }

      var host = document.createElement('div');
      host.id = hostId;
      document.body.appendChild(host);

      var shadow = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;

      var isHighRisk = assessment.risk_level === 'HIGH';
      var isMediumRisk = assessment.risk_level === 'MEDIUM';

      var title = isHighRisk ? 'Cash on Delivery Restricted' : 'Prepaid Incentive: ₹50 Discount';
      var desc = isHighRisk
        ? 'Cash on delivery is disabled for this address due to past return signals. Complete upfront with instant UPI to confirm dispatch.'
        : 'Switch to UPI instant payment to receive an immediate ₹50 discount and priority courier transit.';

      var styleTag = document.createElement('style');
      styleTag.textContent = 
        '* { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }\n' +
        '.rto-overlay { position: fixed; inset: 0; z-index: 999999; background: rgba(17, 20, 43, 0.75); backdrop-filter: blur(8px); display: flex; align-items: center; justify-content: center; padding: 16px; }\n' +
        '.rto-modal { background: #E9E8F8; border: 1px solid rgba(255, 255, 255, 0.9); box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.35); border-radius: 24px; max-width: 440px; width: 100%; padding: 26px; color: #191A36; text-align: center; animation: rtoFadeIn 0.2s ease-out; }\n' +
        '@keyframes rtoFadeIn { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: scale(1); } }\n' +
        '.rto-icon { width: 52px; height: 52px; border-radius: 50%; background: ' + (isHighRisk ? 'rgba(239, 68, 68, 0.15)' : 'rgba(245, 182, 158, 0.35)') + '; display: flex; align-items: center; justify-content: center; margin: 0 auto 12px; font-size: 26px; }\n' +
        '.rto-tag { font-size: 10px; font-family: monospace; letter-spacing: 1.5px; text-transform: uppercase; color: #626687; font-weight: 700; margin-bottom: 6px; }\n' +
        '.rto-title { font-size: 19px; font-weight: 800; color: #191A36; margin: 0 0 8px; letter-spacing: -0.02em; }\n' +
        '.rto-desc { font-size: 12.5px; color: #626687; line-height: 1.55; margin: 0 0 22px; }\n' +
        '.rto-actions { display: flex; flex-direction: column; gap: 10px; }\n' +
        '.rto-btn-primary { padding: 13px 20px; border-radius: 9999px; border: none; background: #F5B69E; color: #191A36; font-weight: 700; font-size: 13.5px; cursor: pointer; box-shadow: 0 4px 15px rgba(245, 182, 158, 0.45); transition: transform 0.15s ease; }\n' +
        '.rto-btn-primary:hover { transform: translateY(-1px); filter: brightness(1.03); }\n' +
        '.rto-btn-sec { padding: 10px; border-radius: 9999px; font-size: 12px; cursor: pointer; transition: all 0.15s ease; }\n';

      var modalContainer = document.createElement('div');
      modalContainer.className = 'rto-overlay';
      modalContainer.innerHTML =
        '<div class="rto-modal">' +
        '  <div class="rto-icon">' + (isHighRisk ? '🛡️' : '⚡') + '</div>' +
        '  <div class="rto-tag">RTO-SHIELD RISK DEFENSE</div>' +
        '  <h3 class="rto-title">' + title + '</h3>' +
        '  <p class="rto-desc">' + desc + '</p>' +
        '  <div class="rto-actions">' +
        '    <button class="rto-btn-primary" id="rto-btn-upi">Switch to UPI (₹50 off)</button>' +
        (isHighRisk
          ? '    <button class="rto-btn-sec" id="rto-btn-dismiss" style="border:1px solid rgba(239,68,68,0.3);background:rgba(239,68,68,0.08);color:#B91C1C;">Cancel Order</button>'
          : '    <button class="rto-btn-sec" id="rto-btn-dismiss" style="border:1px solid #D5D3EE;background:#fff;color:#626687;">Confirm Address &amp; Continue COD</button>') +
        '  </div>' +
        '</div>';

      shadow.appendChild(styleTag);
      shadow.appendChild(modalContainer);

      // Event listener for UPI conversion
      shadow.getElementById('rto-btn-upi').addEventListener('click', function () {
        // Report outcome back to central engine
        self.reportOutcome(assessment.order_id, 'SWITCH_TO_UPI', 'PREPAID_CONVERTED');
        host.remove();
        if (options.onSwitchToUpi) options.onSwitchToUpi();
        if (self.callbacks.onPrepaidSelected) self.callbacks.onPrepaidSelected();
      });

      // Event listener for dismissal / address confirmation
      shadow.getElementById('rto-btn-dismiss').addEventListener('click', function () {
        var outcome = isHighRisk ? 'CANCELLED' : 'ADDRESS_CONFIRMED';
        self.reportOutcome(assessment.order_id, outcome, isHighRisk ? 'BLOCKED' : 'COD');
        host.remove();
        if (options.onDismiss) options.onDismiss();
        if (!isHighRisk && self.callbacks.onCodAllowed) self.callbacks.onCodAllowed();
      });
    },

    /**
     * Reports customer checkout decisions to POST /api/v1/outcome
     */
    reportOutcome: function (orderId, outcome, paymentMethod) {
      var endpoint = this.apiUrl.indexOf('/v1') !== -1 ? this.apiUrl + '/outcome' : this.apiUrl + '/api/v1/outcome';
      return fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: orderId,
          outcome: outcome,
          final_payment_method: paymentMethod || (outcome === 'SWITCH_TO_UPI' ? 'PREPAID_CONVERTED' : 'COD'),
          store_id: this.storeId,
        }),
      }).catch(function (err) {
        console.warn('RTO-Shield outcome reporting failed:', err);
      });
    },
  };

  window.RTOShield = RTOShield;
})(window, document);
