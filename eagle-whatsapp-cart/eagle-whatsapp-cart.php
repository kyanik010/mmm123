<?php
/**
 * Plugin Name: Eagle WhatsApp Cart
 * Description: SONIX-style side cart and WhatsApp checkout for Eagle Store.
 * Version: 1.0.3
 * Author: Eagle Store
 */
if (!defined('ABSPATH')) exit;

final class Eagle_WhatsApp_Cart {
    const PHONE = '966553632113';
    public function __construct() {
        add_action('wp_enqueue_scripts', [$this, 'assets']);
        add_action('wp_footer', [$this, 'markup'], 99);
        add_action('wc_ajax_eagle_cart_data', [$this, 'cart_data']);
        add_action('wc_ajax_nopriv_eagle_cart_data', [$this, 'cart_data']);
        add_action('wc_ajax_eagle_apply_coupon', [$this, 'apply_coupon']);
        add_action('wc_ajax_nopriv_eagle_apply_coupon', [$this, 'apply_coupon']);
        add_action('wc_ajax_eagle_set_quantity', [$this, 'set_quantity']);
        add_action('wc_ajax_nopriv_eagle_set_quantity', [$this, 'set_quantity']);
        add_filter('woocommerce_get_checkout_url', [$this, 'checkout_url']);
        add_action('template_redirect', [$this, 'redirect_legacy_checkout'], 1);
        add_filter('woocommerce_product_single_add_to_cart_text', [$this, 'single_product_button_text']);
    }
    public function assets() {
        if (is_admin() || !class_exists('WooCommerce')) return;
        wp_enqueue_script('eagle-whatsapp-cart', plugin_dir_url(__FILE__) . 'cart.js', ['jquery'], '1.0.3', true);
        wp_enqueue_style('eagle-whatsapp-cart', plugin_dir_url(__FILE__) . 'cart.css', [], '1.0.3');
        wp_localize_script('eagle-whatsapp-cart', 'EagleCart', [
            'ajax' => WC_AJAX::get_endpoint('%%endpoint%%'),
            'nonce' => wp_create_nonce('eagle_cart_nonce'),
            'phone' => self::PHONE,
            'currency' => get_woocommerce_currency_symbol(),
            'checkoutUrl' => wc_get_checkout_url(),
            'cartUrl' => wc_get_cart_url(),
            'isCart' => is_cart(), 'isCheckout' => is_checkout(),
            'labels' => ['title'=>'محتويات السلة','empty'=>'سلتك فارغة حالياً','subtotal'=>'المجموع الفرعي','total'=>'الإجمالي','coupon'=>'أدخل كود الخصم','apply'=>'تطبيق','checkout'=>'إتمام الطلب عبر واتساب','continue'=>'إضافة باقات أخرى','remove'=>'حذف','success'=>'تم تطبيق الخصم','invalid'=>'كود الخصم غير صالح أو لا ينطبق على السلة','error'=>'تعذر تحديث السلة، حاول مرة أخرى.']
        ]);
    }
    public function markup() {
        if (is_admin() || !class_exists('WooCommerce')) return;
        echo '<div id="eagle-cart-overlay" aria-hidden="true"></div><aside id="eagle-cart-drawer" dir="rtl" aria-label="محتويات السلة" aria-hidden="true"><div class="eagle-cart-head"><strong>محتويات السلة <span id="eagle-cart-count">(0)</span></strong><button type="button" id="eagle-cart-close" aria-label="إغلاق">×</button></div><div id="eagle-cart-items"></div><div class="eagle-cart-bottom"><form id="eagle-coupon-form"><input id="eagle-coupon-code" type="text" placeholder="أدخل كود الخصم (مثال: IPTV10)" autocomplete="off"><button type="submit">تطبيق</button></form><div id="eagle-coupon-note" aria-live="polite"></div><div id="eagle-cart-coupons"></div><div class="eagle-cart-line"><span>المجموع الفرعي</span><strong id="eagle-cart-subtotal">—</strong></div><div class="eagle-cart-line eagle-cart-total"><span>الإجمالي</span><strong id="eagle-cart-total">—</strong></div><button id="eagle-whatsapp-checkout" type="button">إتمام الطلب عبر واتساب</button><a id="eagle-continue-shopping" href="'.esc_url(wc_get_page_permalink('shop')).'">إضافة باقات أخرى</a></div></aside>';
    }
    private function require_nonce() {
        if (!isset($_REQUEST['nonce']) || !wp_verify_nonce(sanitize_text_field(wp_unslash($_REQUEST['nonce'])), 'eagle_cart_nonce')) wp_send_json_error(['message'=>'Invalid request'], 403);
    }
    public function cart_data() {
        if (!WC()->cart) wc_load_cart();
        $items=[];
        foreach (WC()->cart->get_cart() as $key=>$item) {
            $p=$item['data']; if (!$p || !$p->exists()) continue;
            $items[]=['key'=>$key,'name'=>$p->get_name(),'variation'=>wc_get_formatted_cart_item_data($item, true),'quantity'=>(int)$item['quantity'],'price'=>wc_price($p->get_price()),'line_total'=>wc_price($item['line_total']),'image'=>wp_get_attachment_image_url($p->get_image_id(),'woocommerce_thumbnail') ?: wc_placeholder_img_src()];
        }
        wp_send_json_success(['items'=>$items,'count'=>WC()->cart->get_cart_contents_count(),'subtotal'=>WC()->cart->get_cart_subtotal(),'total'=>WC()->cart->get_total(),'coupons'=>array_values(WC()->cart->get_applied_coupons()),'available_coupons'=>$this->available_coupons(),'discount'=>WC()->cart->get_discount_total()]);
    }
    private function available_coupons() {
        $posts = get_posts(['post_type'=>'shop_coupon','post_status'=>'publish','numberposts'=>50,'orderby'=>'date','order'=>'DESC']);
        $out=[]; $now=current_time('timestamp');
        foreach ($posts as $post) {
            $coupon = new WC_Coupon($post->ID);
            $expires = $coupon->get_date_expires();
            if ($expires && $expires->getTimestamp() < $now) continue;
            $type = $coupon->get_discount_type();
            $amount = $coupon->get_amount();
            $label = $type === 'percent' ? 'خصم ' . rtrim(rtrim((string)$amount,'0'),'.') . '%' : 'خصم ' . wc_price($amount);
            $out[]=['code'=>$coupon->get_code(),'label'=>wp_strip_all_tags($label)];
        }
        return $out;
    }
    public function apply_coupon() {
        $this->require_nonce(); if (!WC()->cart) wc_load_cart();
        $code=isset($_POST['code']) ? wc_format_coupon_code(wp_unslash($_POST['code'])) : '';
        if (!$code) wp_send_json_error(['message'=>'أدخل كود الخصم أولاً']);
        wc_clear_notices(); $ok=WC()->cart->apply_coupon($code); WC()->cart->calculate_totals();
        if (!$ok) { $messages=wc_get_notices('error'); wc_clear_notices(); wp_send_json_error(['message'=>$messages ? wp_strip_all_tags($messages[0]['notice']) : 'كود الخصم غير صالح أو لا ينطبق على السلة']); }
        wp_send_json_success(['message'=>'تم تطبيق الخصم']);
    }
    public function set_quantity() {
        $this->require_nonce(); if (!WC()->cart) wc_load_cart();
        $key=isset($_POST['key']) ? wc_clean(wp_unslash($_POST['key'])) : '';
        $qty=isset($_POST['quantity']) ? max(0, absint($_POST['quantity'])) : 0;
        if (!$key || !isset(WC()->cart->get_cart()[$key])) wp_send_json_error(['message'=>'المنتج غير موجود في السلة']);
        WC()->cart->set_quantity($key,$qty,true); wp_send_json_success();
    }
    public function single_product_button_text($text) { return 'الطلب عبر واتساب'; }
    public function checkout_url($url) { return wc_get_cart_url(); }
    public function redirect_legacy_checkout() {
        if (is_admin() || !isset($_GET['page_id']) || absint(wp_unslash($_GET['page_id'])) !== 9) return;
        wp_safe_redirect(wc_get_cart_url(), 302, 'Eagle WhatsApp Cart');
        exit;
    }
}
new Eagle_WhatsApp_Cart();
