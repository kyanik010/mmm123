<?php
/**
 * Plugin Name: Eagle WhatsApp Cart
 * Description: Direct WooCommerce product orders through WhatsApp for SONIX Store.
 * Version: 1.1.0
 * Author: SONIX
 */
if (!defined('ABSPATH')) exit;

final class Eagle_WhatsApp_Cart {
    const PHONE = '966553632113';
    const VERSION = '1.1.0';

    public function __construct() {
        add_action('wp_enqueue_scripts', [$this, 'assets']);
        add_action('wp_ajax_eagle_product_quote', [$this, 'product_quote']);
        add_action('wp_ajax_nopriv_eagle_product_quote', [$this, 'product_quote']);
        add_filter('woocommerce_product_single_add_to_cart_text', [$this, 'single_button_text']);
        add_filter('woocommerce_product_add_to_cart_text', [$this, 'loop_button_text']);
        add_filter('woocommerce_loop_add_to_cart_link', [$this, 'loop_product_link'], 20, 3);
        add_action('woocommerce_after_add_to_cart_form', [$this, 'product_coupon_field']);
        add_action('template_redirect', [$this, 'disable_cart_checkout'], 1);
    }

    public function assets() {
        if (is_admin() || !class_exists('WooCommerce')) return;
        wp_enqueue_script('eagle-whatsapp-cart', plugin_dir_url(__FILE__) . 'cart.js', ['jquery', 'wc-add-to-cart-variation'], self::VERSION, true);
        wp_enqueue_style('eagle-whatsapp-cart', plugin_dir_url(__FILE__) . 'cart.css', [], self::VERSION);
        wp_localize_script('eagle-whatsapp-cart', 'EagleCart', [
            'ajaxUrl' => admin_url('admin-ajax.php'),
            'nonce' => wp_create_nonce('eagle_product_quote'),
            'phone' => self::PHONE,
            'labels' => [
                'working' => 'جارٍ التحقق من السعر والخصم…',
                'couponInvalid' => 'كود الخصم غير صالح لهذا المنتج أو لا تنطبق عليه شروطه.',
                'error' => 'تعذر التحقق من الطلب. حاول مرة أخرى.',
                'chooseVariation' => 'يرجى اختيار جميع خيارات المنتج أولاً.',
                'unavailable' => 'هذا المنتج غير متاح للطلب حالياً.'
            ]
        ]);
    }

    public function single_button_text($text) {
        return 'الطلب عبر واتساب';
    }

    public function loop_button_text($text) {
        return 'إتمام الطلب';
    }

    public function loop_product_link($html, $product, $args) {
        if (!$product instanceof WC_Product) return $html;
        $label = 'إتمام الطلب';
        return sprintf(
            '<a href="%1$s" class="button sonix-product-order-link" aria-label="%2$s">%3$s</a>',
            esc_url($product->get_permalink()),
            esc_attr(sprintf('إتمام الطلب: %s', $product->get_name())),
            esc_html($label)
        );
    }

    public function product_coupon_field() {
        if (!is_product()) return;
        echo '<div class="sonix-product-coupon" dir="rtl"><label for="sonix-product-coupon">كود الخصم (اختياري)</label><input id="sonix-product-coupon" type="text" inputmode="text" autocomplete="off" placeholder="أدخل كود الخصم إن وجد"><small>سيتم التحقق من صلاحية الكود واحتساب السعر النهائي قبل فتح واتساب.</small><p class="sonix-product-order-status" role="status" aria-live="polite"></p></div>';
    }

    private function product_meta_value($product, $key) {
        $value = $product ? $product->get_meta($key, true) : '';
        if (($value === '' || $value === null) && $product && $product->is_type('variation')) {
            $parent = wc_get_product($product->get_parent_id());
            if ($parent) $value = $parent->get_meta($key, true);
        }
        return is_scalar($value) ? trim(wp_strip_all_tags((string) $value)) : '';
    }

    private function product_details($product) {
        $parent_id = $product->is_type('variation') ? $product->get_parent_id() : $product->get_id();
        $terms = get_the_terms($parent_id, 'product_cat');
        $categories = (!is_wp_error($terms) && $terms) ? implode('، ', wp_list_pluck($terms, 'name')) : '';
        $duration = $this->product_meta_value($product, '_sonix_duration');
        $server = $this->product_meta_value($product, '_sonix_server_key');
        $tagline = $this->product_meta_value($product, '_sonix_tagline');
        if (!$duration) $duration = $this->product_meta_value(wc_get_product($parent_id), '_sonix_duration');
        if (!$server) $server = $this->product_meta_value(wc_get_product($parent_id), '_sonix_server_key');
        return [
            'name' => $product->get_name(),
            'category' => $categories,
            'duration' => $duration,
            'server' => $server,
            'tagline' => $tagline,
        ];
    }

    public function product_quote() {
        if (!check_ajax_referer('eagle_product_quote', 'nonce', false)) {
            wp_send_json_error(['message' => 'طلب غير صالح. حدّث الصفحة وحاول مرة أخرى.'], 403);
        }
        if (!class_exists('WooCommerce') || !WC()->cart) {
            wp_send_json_error(['message' => 'تعذر الوصول إلى نظام التسعير.'], 503);
        }

        $product_id = isset($_POST['product_id']) ? absint($_POST['product_id']) : 0;
        $variation_id = isset($_POST['variation_id']) ? absint($_POST['variation_id']) : 0;
        $quantity = isset($_POST['quantity']) ? wc_stock_amount(wp_unslash($_POST['quantity'])) : 1;
        $quantity = max(1, min(100, (int) $quantity));
        $coupon_code = isset($_POST['coupon']) ? wc_format_coupon_code(wp_unslash($_POST['coupon'])) : '';
        $product = wc_get_product($variation_id ?: $product_id);

        if (!$product || !$product->exists() || !$product->is_purchasable() || !$product->is_in_stock()) {
            wp_send_json_error(['message' => 'هذا المنتج غير متاح للطلب حالياً.'], 400);
        }
        if ($variation_id && (!$product->is_type('variation') || (int) $product->get_parent_id() !== $product_id)) {
            wp_send_json_error(['message' => 'خيارات المنتج غير صحيحة.'], 400);
        }
        if (!$variation_id && $product->is_type('variable')) {
            wp_send_json_error(['message' => 'يرجى اختيار خيارات المنتج أولاً.'], 400);
        }
        if ($product->is_sold_individually()) $quantity = 1;
        if ($product->managing_stock() && !$product->has_enough_stock($quantity)) {
            wp_send_json_error(['message' => 'الكمية المطلوبة غير متوفرة حالياً.'], 400);
        }

        $variation = [];
        if ($variation_id) {
            foreach ($product->get_variation_attributes() as $key => $value) {
                $posted = isset($_POST['variation'][$key]) ? wc_clean(wp_unslash($_POST['variation'][$key])) : '';
                if ($posted === '' || $posted !== $value) {
                    wp_send_json_error(['message' => 'يرجى إعادة اختيار خيارات المنتج.'], 400);
                }
                $variation[$key] = $posted;
            }
        }

        $cart = WC()->cart;
        $saved_contents = $cart->get_cart_contents();
        $saved_removed = $cart->get_removed_cart_contents();
        $saved_coupons = $cart->get_applied_coupons();
        $quote = null;
        $coupon_error = '';

        try {
            $cart->empty_cart(false);
            $cart->remove_coupons();
            $cart_item_key = $cart->add_to_cart($product_id, $quantity, $variation_id, $variation);
            if (!$cart_item_key) {
                throw new Exception('تعذر إضافة المنتج إلى معاينة الطلب.');
            }
            if ($coupon_code && !$cart->apply_coupon($coupon_code)) {
                $notices = wc_get_notices('error');
                $coupon_error = $notices ? wp_strip_all_tags($notices[0]['notice']) : 'كود الخصم غير صالح لهذا المنتج.';
                throw new Exception($coupon_error);
            }
            $cart->calculate_totals();
            $quote = [
                'subtotal' => (float) $cart->get_subtotal(),
                'discount' => (float) $cart->get_discount_total(),
                'total' => (float) $cart->get_total('edit'),
                'currency' => get_woocommerce_currency(),
                'coupon' => $coupon_code,
                'applied_coupons' => array_values($cart->get_applied_coupons()),
            ];
        } catch (Throwable $e) {
            $cart->set_cart_contents($saved_contents);
            $cart->set_removed_cart_contents($saved_removed);
            $cart->set_applied_coupons($saved_coupons);
            $cart->calculate_totals();
            wc_clear_notices();
            wp_send_json_error(['message' => $coupon_error ?: $e->getMessage()], 400);
        }

        // Restore the shopper's pre-existing WooCommerce cart without persisting the temporary quote.
        $cart->set_cart_contents($saved_contents);
        $cart->set_removed_cart_contents($saved_removed);
        $cart->set_applied_coupons($saved_coupons);
        $cart->calculate_totals();
        wc_clear_notices();

        $details = $this->product_details($product);
        $formatted = [
            'subtotal' => wp_strip_all_tags(wc_price($quote['subtotal'])),
            'discount' => wp_strip_all_tags(wc_price($quote['discount'])),
            'total' => wp_strip_all_tags(wc_price($quote['total'])),
            'quantity' => $quantity,
            'product' => $details,
            'variation' => $variation,
            'coupon' => $quote['coupon'],
        ];
        wp_send_json_success($formatted);
    }

    public function disable_cart_checkout() {
        if (is_admin() || !function_exists('is_cart') || is_order_received_page()) return;
        if (is_cart() || is_checkout()) {
            wp_safe_redirect(wc_get_page_permalink('shop') ?: home_url('/'), 302, 'SONIX WhatsApp Orders');
            exit;
        }
    }
}

new Eagle_WhatsApp_Cart();
