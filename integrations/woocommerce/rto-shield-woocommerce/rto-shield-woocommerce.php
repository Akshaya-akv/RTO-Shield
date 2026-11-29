<?php
/**
 * Plugin Name: RTO-Shield for WooCommerce
 * Plugin URI: https://rto-shield.live
 * Description: Autonomous AI-Powered Return-to-Origin (RTO) and COD Fraud Prevention for WooCommerce. Real-time address deliverability parsing and customer fulfillment auditing.
 * Version: 1.0.0
 * Author: RTO-Shield AI Team
 * Author URI: https://rto-shield.live
 * Text Domain: rto-shield-woocommerce
 * Domain Path: /languages
 * Requires at least: 5.8
 * Tested up to: 6.7
 * WC requires at least: 5.0
 * WC tested up to: 9.3
 * License: GPLv2 or later
 */

if (!defined('ABSPATH')) {
    exit; // Exit if accessed directly
}

/**
 * Check if WooCommerce is active
 */
if (!in_array('woocommerce/woocommerce.php', apply_filters('active_plugins', get_option('active_plugins')))) {
    return;
}

class WC_RTO_Shield {
    private static $instance = null;
    const API_ENDPOINT = 'https://rto-shield.live/api/v1';

    public static function get_instance() {
        if (self::$instance == null) {
            self::$instance = new self();
        }
        return self::$instance;
    }

    private function __construct() {
        // Settings page
        add_filter('woocommerce_get_sections_integration', array($this, 'add_settings_section'));
        add_filter('woocommerce_get_settings_integration', array($this, 'get_settings'));

        // Checkout Hook for Risk Evaluation
        add_action('woocommerce_checkout_order_processed', array($this, 'evaluate_order_risk'), 10, 3);

        // Lifecycle outcome hooks
        add_action('woocommerce_order_status_completed', array($this, 'report_order_delivered'));
        add_action('woocommerce_order_status_cancelled', array($this, 'report_order_cancelled'));
        add_action('woocommerce_order_status_failed', array($this, 'report_order_rto'));
        add_action('woocommerce_order_status_refunded', array($this, 'report_order_rto'));

        // Admin Order List Column & Meta Box
        add_filter('manage_edit-shop_order_columns', array($this, 'add_order_risk_column'));
        add_action('manage_shop_order_posts_custom_column', array($this, 'render_order_risk_column'), 10, 2);
        add_action('add_meta_boxes', array($this, 'add_order_risk_meta_box'));

        // Dynamic COD Restrictions at Checkout
        add_filter('woocommerce_available_payment_gateways', array($this, 'conditionally_restrict_cod'));
    }

    public function add_settings_section($sections) {
        $sections['rto_shield'] = __('RTO-Shield Defense', 'rto-shield-woocommerce');
        return $sections;
    }

    public function get_settings($settings, $current_section) {
        if ($current_section === 'rto_shield') {
            return array(
                array(
                    'title' => __('RTO-Shield API Configuration', 'rto-shield-woocommerce'),
                    'type'  => 'title',
                    'desc'  => __('Configure your RTO-Shield live credentials to enable automated return prevention.', 'rto-shield-woocommerce'),
                    'id'    => 'rto_shield_settings'
                ),
                array(
                    'title'    => __('Enable RTO-Shield', 'rto-shield-woocommerce'),
                    'id'       => 'rto_shield_enabled',
                    'type'     => 'checkbox',
                    'default'  => 'yes',
                    'desc'     => __('Enable automated AI risk evaluation on checkout submission.', 'rto-shield-woocommerce')
                ),
                array(
                    'title'    => __('API Key', 'rto-shield-woocommerce'),
                    'id'       => 'rto_shield_api_key',
                    'type'     => 'password',
                    'desc'     => __('Enter your RTO-Shield API Key (rto_live_... or rto_test_...).', 'rto-shield-woocommerce'),
                    'default'  => ''
                ),
                array(
                    'title'    => __('Store ID', 'rto-shield-woocommerce'),
                    'id'       => 'rto_shield_store_id',
                    'type'     => 'text',
                    'desc'     => __('Your unique Store ID generated in the RTO-Shield Merchant Console.', 'rto-shield-woocommerce'),
                    'default'  => ''
                ),
                array(
                    'title'    => __('Auto-Restrict COD on High Risk', 'rto-shield-woocommerce'),
                    'id'       => 'rto_shield_restrict_cod',
                    'type'     => 'checkbox',
                    'default'  => 'yes',
                    'desc'     => __('Automatically disable Cash on Delivery when an order risk score is 75 or higher.', 'rto-shield-woocommerce')
                ),
                array(
                    'title'    => __('Prepaid Discount Incentive (INR)', 'rto-shield-woocommerce'),
                    'id'       => 'rto_shield_prepaid_discount',
                    'type'     => 'number',
                    'default'  => '50',
                    'desc'     => __('Discount offered to medium-risk COD buyers to switch to instant UPI.', 'rto-shield-woocommerce')
                ),
                array(
                    'type' => 'sectionend',
                    'id'   => 'rto_shield_settings'
                )
            );
        }
        return $settings;
    }

    /**
     * Evaluate Order Risk upon checkout submission
     */
    public function evaluate_order_risk($order_id, $posted_data, $order) {
        $enabled = get_option('rto_shield_enabled', 'yes');
        $api_key = get_option('rto_shield_api_key', '');

        if ($enabled !== 'yes' || empty($api_key)) {
            return;
        }

        $phone = $order->get_billing_phone();
        $payload = array(
            'order_id'       => (string)$order_id,
            'customer_name'  => $order->get_formatted_billing_full_name(),
            'phone'          => $phone,
            'house_flat'     => $order->get_shipping_address_2() ? $order->get_shipping_address_2() : $order->get_billing_address_2(),
            'street_area'    => $order->get_shipping_address_1() ? $order->get_shipping_address_1() : $order->get_billing_address_1(),
            'city'           => $order->get_shipping_city() ? $order->get_shipping_city() : $order->get_billing_city(),
            'state'          => $order->get_shipping_state() ? $order->get_shipping_state() : $order->get_billing_state(),
            'pincode'        => $order->get_shipping_postcode() ? $order->get_shipping_postcode() : $order->get_billing_postcode(),
            'payment_method' => $order->get_payment_method() === 'cod' ? 'COD' : 'PREPAID',
            'cart_value'     => (float)$order->get_total(),
            'currency'       => $order->get_currency(),
            'items'          => array()
        );

        foreach ($order->get_items() as $item_id => $item) {
            $payload['items'][] = array(
                'id'       => (string)$item->get_product_id(),
                'name'     => $item->get_name(),
                'price'    => (float)$item->get_total(),
                'quantity' => (int)$item->get_quantity()
            );
        }

        $response = wp_remote_post(self::API_ENDPOINT . '/orders/evaluate', array(
            'headers' => array(
                'Content-Type'  => 'application/json',
                'Authorization' => 'Bearer ' . $api_key,
                'x-api-key'     => $api_key
            ),
            'body'    => wp_json_encode($payload),
            'timeout' => 5
        ));

        if (!is_wp_error($response)) {
            $body = json_decode(wp_remote_retrieve_body($response), true);
            if (isset($body['risk_score'])) {
                $order->update_meta_data('_rto_shield_score', (int)$body['risk_score']);
                $order->update_meta_data('_rto_shield_level', sanitize_text_field($body['risk_level']));
                $order->update_meta_data('_rto_shield_recommendation', sanitize_text_field($body['recommendation']));
                $order->update_meta_data('_rto_shield_flags', implode(', ', (array)$body['risk_flags']));
                $order->update_meta_data('_rto_shield_explanation', sanitize_text_field($body['explanation']));
                
                if ($body['risk_level'] === 'HIGH') {
                    $order->add_order_note('⚠️ RTO-Shield Flagged Order: Risk Score ' . $body['risk_score'] . '/100 (' . $body['risk_level'] . '). Reason: ' . $body['explanation']);
                }
                $order->save();
            }
        }
    }

    /**
     * Report Delivered outcome
     */
    public function report_order_delivered($order_id) {
        $this->report_lifecycle_event($order_id, 'order.delivered');
    }

    /**
     * Report Cancelled outcome
     */
    public function report_order_cancelled($order_id) {
        $this->report_lifecycle_event($order_id, 'order.cancelled');
    }

    /**
     * Report RTO outcome
     */
    public function report_order_rto($order_id) {
        $this->report_lifecycle_event($order_id, 'order.rto');
    }

    private function report_lifecycle_event($order_id, $event_type) {
        $api_key = get_option('rto_shield_api_key', '');
        if (empty($api_key)) return;

        wp_remote_post(self::API_ENDPOINT . '/orders/events', array(
            'headers' => array(
                'Content-Type'  => 'application/json',
                'Authorization' => 'Bearer ' . $api_key
            ),
            'body'    => wp_json_encode(array(
                'order_id'   => (string)$order_id,
                'event_type' => $event_type
            )),
            'timeout' => 4
        ));
    }

    /**
     * Add RTO Risk Score Column in Orders Table
     */
    public function add_order_risk_column($columns) {
        $new_columns = array();
        foreach ($columns as $key => $column) {
            $new_columns[$key] = $column;
            if ($key === 'order_status') {
                $new_columns['rto_risk'] = __('RTO Risk', 'rto-shield-woocommerce');
            }
        }
        return $new_columns;
    }

    public function render_order_risk_column($column, $post_id) {
        if ($column === 'rto_risk') {
            $order = wc_get_order($post_id);
            if (!$order) return;
            $score = $order->get_meta('_rto_shield_score');
            $level = $order->get_meta('_rto_shield_level');

            if ($score !== '') {
                $color = $level === 'HIGH' ? '#EF4444' : ($level === 'MEDIUM' ? '#F59E0B' : '#10B981');
                echo '<span style="display:inline-block; padding:3px 8px; border-radius:12px; font-weight:bold; font-size:11px; color:#fff; background-color:' . esc_attr($color) . ';">' . esc_html($score) . ' / 100 (' . esc_html($level) . ')</span>';
            } else {
                echo '<span style="color:#9CA3AF; font-size:11px;">Not Audited</span>';
            }
        }
    }

    /**
     * Add Meta Box in Order Details View
     */
    public function add_order_risk_meta_box() {
        add_meta_box(
            'rto_shield_order_meta',
            __('RTO-Shield Autonomous Risk Analysis', 'rto-shield-woocommerce'),
            array($this, 'render_order_meta_box'),
            'shop_order',
            'side',
            'high'
        );
    }

    public function render_order_meta_box($post) {
        $order = wc_get_order($post->ID);
        if (!$order) return;

        $score = $order->get_meta('_rto_shield_score');
        $level = $order->get_meta('_rto_shield_level');
        $flags = $order->get_meta('_rto_shield_flags');
        $explanation = $order->get_meta('_rto_shield_explanation');
        $recommendation = $order->get_meta('_rto_shield_recommendation');

        if ($score === '') {
            echo '<p style="color:#6B7280; font-size:12px;">This order has not been evaluated by RTO-Shield yet.</p>';
            return;
        }

        $color = $level === 'HIGH' ? '#EF4444' : ($level === 'MEDIUM' ? '#F59E0B' : '#10B981');
        ?>
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size:12px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                <span style="font-weight:600; color:#374151;">Risk Score:</span>
                <span style="font-weight:bold; font-size:14px; color:<?php echo esc_attr($color); ?>;"><?php echo esc_html($score); ?> / 100</span>
            </div>
            <div style="margin-bottom:8px;">
                <span style="font-weight:600; color:#374151;">Classification:</span>
                <span style="padding:2px 6px; border-radius:4px; font-weight:bold; font-size:10px; color:#fff; background:<?php echo esc_attr($color); ?>;"><?php echo esc_html($level); ?></span>
            </div>
            <?php if (!empty($flags)): ?>
            <div style="margin-bottom:8px;">
                <span style="font-weight:600; color:#374151;">Telemetry Signals:</span>
                <div style="color:#DC2626; font-size:11px; margin-top:3px;"><?php echo esc_html($flags); ?></div>
            </div>
            <?php endif; ?>
            <div style="margin-bottom:8px;">
                <span style="font-weight:600; color:#374151;">Action:</span>
                <span style="font-weight:bold; color:#1F2937;"><?php echo esc_html($recommendation); ?></span>
            </div>
            <div style="background:#F3F4F6; padding:8px; border-radius:6px; color:#4B5563; font-size:11px; line-height:1.4;">
                <?php echo esc_html($explanation); ?>
            </div>
        </div>
        <?php
    }

    /**
     * Restrict COD conditionally if high risk
     */
    public function conditionally_restrict_cod($available_gateways) {
        if (is_admin() || !is_checkout()) return $available_gateways;

        $auto_restrict = get_option('rto_shield_restrict_cod', 'yes');
        if ($auto_restrict !== 'yes') return $available_gateways;

        // If customer has active high risk session flag, unset COD
        if (WC()->session && WC()->session->get('rto_shield_block_cod')) {
            unset($available_gateways['cod']);
        }

        return $available_gateways;
    }
}

add_action('plugins_loaded', array('WC_RTO_Shield', 'get_instance'));
