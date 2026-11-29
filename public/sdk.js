/**
 * RTO-Shield Client-side JavaScript SDK v1.0.0
 * Embeddable e-commerce return prevention & checkout intervention widget
 * https://rto-shield.live
 */
(function (window, document) {
  'use strict';

  var RTOShield = {
    version: '1.0.0',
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

      return fetch(this.apiUrl + '/public/evaluate', {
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

    showInterventionModal: function (assessment, options) {
      options = options || {};
      var modalId = 'rto-shield-intervention-modal';
      var existing = document.getElementById(modalId);
      if (existing) {
        existing.remove();
      }

      var isHighRisk = assessment.risk_level === 'HIGH';
      var isMediumRisk = assessment.risk_level === 'MEDIUM';

      var title = isHighRisk ? 'Cash on Delivery Restricted' : 'Prepaid Incentive: ₹50 Discount';
      var desc = isHighRisk
        ? 'Cash on delivery is disabled for this address due to past return signals. Complete upfront with instant UPI to confirm dispatch.'
        : 'Switch to UPI instant payment to receive an immediate ₹50 discount and priority courier transit.';

      var modalHtml =
        '<div id="' + modalId + '" style="position:fixed;inset:0;z-index:99999;background:rgba(17,20,43,0.75);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:sans-serif;">' +
        '  <div style="background:#E9E8F8;border:1px solid rgba(255,255,255,0.85);box-shadow:0 20px 40px rgba(0,0,0,0.25);border-radius:24px;max-width:440px;width:100%;padding:24px;color:#191A36;text-align:center;">' +
        '    <div style="width:48px;height:48px;border-radius:50%;background:' + (isHighRisk ? 'rgba(239,68,68,0.15)' : 'rgba(245,182,158,0.3)') + ';display:flex;align-items:center;justify-content:center;margin:0 auto 12px;font-size:24px;">' +
        (isHighRisk ? '🛡️' : '⚡') +
        '    </div>' +
        '    <div style="font-size:10px;font-family:monospace;letter-spacing:1px;text-transform:uppercase;color:#626687;font-weight:700;margin-bottom:4px;">RTO-SHIELD RISK ENGINE</div>' +
        '    <h3 style="font-size:18px;font-weight:800;color:#191A36;margin:0 0 8px;">' + title + '</h3>' +
        '    <p style="font-size:12px;color:#626687;line-height:1.5;margin:0 0 20px;">' + desc + '</p>' +
        '    <div style="display:flex;flex-direction:column;gap:10px;">' +
        '      <button id="rto-shield-pay-upi" style="padding:12px 20px;border-radius:9999px;border:none;background:#F5B69E;color:#191A36;font-weight:700;font-size:13px;cursor:pointer;box-shadow:0 4px 12px rgba(245,182,158,0.4);">' +
        '        Pay via UPI (Save ₹50)' +
        '      </button>' +
        (isHighRisk
          ? '      <button id="rto-shield-dismiss" style="padding:10px;border-radius:9999px;border:1px solid rgba(239,68,68,0.3);background:rgba(239,68,68,0.1);color:#B91C1C;font-size:12px;cursor:pointer;">Cancel Order</button>'
          : '      <button id="rto-shield-dismiss" style="padding:10px;border-radius:9999px;border:1px solid #D5D3EE;background:#fff;color:#626687;font-size:12px;cursor:pointer;">Continue with COD</button>') +
        '    </div>' +
        '  </div>' +
        '</div>';

      var wrapper = document.createElement('div');
      wrapper.innerHTML = modalHtml;
      document.body.appendChild(wrapper.firstChild);

      var modalElem = document.getElementById(modalId);
      document.getElementById('rto-shield-pay-upi').addEventListener('click', function () {
        modalElem.remove();
        if (options.onSwitchToUpi) options.onSwitchToUpi();
      });

      document.getElementById('rto-shield-dismiss').addEventListener('click', function () {
        modalElem.remove();
        if (options.onDismiss) options.onDismiss();
      });
    },

    reportOutcome: function (orderId, eventType) {
      return fetch(this.apiUrl + '/orders/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: orderId,
          event_type: eventType,
          store_id: this.storeId,
        }),
      });
    },
  };

  window.RTOShield = RTOShield;
})(window, document);
