(function($){'use strict';
const $drawer=$('#eagle-cart-drawer'),$overlay=$('#eagle-cart-overlay'); if(!$drawer.length)return;
const endpoint=(name)=>EagleCart.ajax.replace('%%endpoint%%',name);
let cartSnapshot=null, busy=false;
function money(html){return html||'—'}
function open(){ $drawer.addClass('is-open').attr('aria-hidden','false');$overlay.addClass('is-open').attr('aria-hidden','false');$('body').addClass('eagle-cart-open');refresh(); }
function close(){ $drawer.removeClass('is-open').attr('aria-hidden','true');$overlay.removeClass('is-open').attr('aria-hidden','true');$('body').removeClass('eagle-cart-open'); }
function post(name,data={}){return $.post(endpoint(name),Object.assign({nonce:EagleCart.nonce},data));}
function refresh(){return post('eagle_cart_data').done(r=>{if(!r||!r.success)return;cartSnapshot=r.data;render(r.data);}).fail(()=>note(EagleCart.labels.error,true));}
function render(c){$('#eagle-cart-count').text('('+c.count+')');$('#eagle-cart-subtotal').html(money(c.subtotal));$('#eagle-cart-total').html(money(c.total));let html='';
if(!c.items.length)html='<p class="eagle-cart-empty">'+EagleCart.labels.empty+'</p>';
c.items.forEach(i=>{html+='<div class="eagle-cart-item" data-key="'+i.key+'"><img src="'+i.image+'" alt=""><div class="eagle-cart-product"><strong>'+esc(i.name)+'</strong><small>'+strip(i.variation||'')+'</small><b>'+i.line_total+'</b><div class="eagle-qty"><button data-step="-1" aria-label="تقليل">−</button><span>'+i.quantity+'</span><button data-step="1" aria-label="زيادة">+</button><button class="eagle-remove" data-remove="1">حذف</button></div></div></div>';});
$('#eagle-cart-items').html(html);let couponHtml='';if(c.coupons&&c.coupons.length)couponHtml+='<small>الكوبونات المطبقة: '+c.coupons.map(esc).join('، ')+'</small><br>';if(c.available_coupons&&c.available_coupons.length){couponHtml+='<small>كوبونات متاحة للاستخدام الفوري:</small><div class="eagle-coupon-list">';c.available_coupons.forEach(x=>{couponHtml+='<button type="button" class="eagle-coupon-chip" data-coupon="'+esc(x.code)+'"><b>'+esc(x.code)+'</b><small>'+esc(x.label)+'</small></button>';});couponHtml+='</div>'; }$('#eagle-cart-coupons').html(couponHtml);$('#eagle-whatsapp-checkout').prop('disabled',!c.items.length);
}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));}
function strip(s){let d=document.createElement('div');d.innerHTML=s;return d.textContent||d.innerText||'';}
function note(s,bad){$('#eagle-coupon-note').text(s).toggleClass('is-error',!!bad);}
function add(id,qty,variation){if(busy)return;busy=true;let data={product_id:id,quantity:qty||1};if(variation)Object.assign(data,variation);post('add_to_cart',data).done(r=>{if(r&&r.error){window.location.href=r.product_url||EagleCart.cartUrl;return;}open();}).fail(()=>{window.location.href=EagleCart.cartUrl;}).always(()=>busy=false);}
function sendProductToWhatsApp($form){
    if(!$form.length)return;
    const form=$form[0];
    if(form.checkValidity && !form.checkValidity()){if(form.reportValidity)form.reportValidity();return;}
    const productId=$form.find('[name="add-to-cart"]').val()||$form.find('[name="product_id"]').val();
    if(!productId)return;
    const isVariable=$form.hasClass('variations_form')||$form.find('[name="variation_id"]').length>0;
    const variationId=$form.find('[name="variation_id"]').val();
    if(isVariable&&!variationId){window.alert('يرجى اختيار خيارات المنتج أولاً.');return;}
    const productName=$('.product_title').first().text().trim()||document.title;
    const quantity=$form.find('input.qty').val()||1;
    const options=[];
    $form.find('select[name^="attribute_"],input[name^="attribute_"]').each(function(){
        const $field=$(this),value=$field.is('select')?$field.find('option:selected').text().trim():String($field.val()||'').trim();
        if(!value||value===($field.attr('data-placeholder')||''))return;
        let label=$form.find('label[for="'+$field.attr('id')+'"]').first().text().trim();
        if(!label)label=$field.attr('name').replace(/^attribute_/,'').replace(/^pa_/,'').replace(/[-_]/g,' ');
        options.push(label+': '+value);
    });
    let price=$('.woocommerce-variation-price .price:visible').first().text().trim();
    if(!price)price=$('.summary > .price, .summary .price').first().text().trim();
    const lines=[
        'السلام عليكم، أرغب بطلب المنتج التالي من متجر Eagle Store:',
        'المنتج: '+productName
    ];
    if(options.length)lines.push('خيارات المنتج: '+options.join('، '));
    lines.push('الكمية: '+quantity);
    if(price)lines.push('السعر: '+price);
    lines.push('رابط المنتج: '+window.location.href);
    lines.push('يرجى تأكيد الطلب.');
    const url='https://wa.me/'+EagleCart.phone+'?text='+encodeURIComponent(lines.join('\\n'));
    window.open(url,'_blank','noopener');
}
$(document).on('click','.add_to_cart_button:not(.product_type_variable), .single_add_to_cart_button',function(e){
    let $b=$(this),$form=$b.closest('form.cart');
    if($b.hasClass('single_add_to_cart_button')&&$('body').hasClass('single-product')){
        e.preventDefault();sendProductToWhatsApp($form);return;
    }
    let id=$form.length?($form.find('[name="add-to-cart"]').val()||$form.find('[name="product_id"]').val()):$b.data('product_id');
    if(!id)return;
    e.preventDefault();
    let qty=$form.length?($form.find('[name="quantity"]').val()||1):($b.data('quantity')||1),vars={};
    if($form.length){$form.find('select[name^="attribute_"],input[name^="attribute_"]').each(function(){vars[$(this).attr('name')]=$(this).val();});let vid=$form.find('[name="variation_id"]').val();if(vid)vars.variation_id=vid;}
    add(id,qty,vars);
});
$(document).on('submit','body.single-product form.cart',function(e){e.preventDefault();sendProductToWhatsApp($(this));});
$(document).on('click','.added_to_cart',function(e){e.preventDefault();open();});
$(document).on('click','a.cart-contents, a[href$="/cart/"], a[href*="?page_id="]',function(e){if($(this).hasClass('cart-contents')||/\/cart\/?(?:$|[?#])/.test(this.href)){e.preventDefault();open();}});
$(document).on('click','#eagle-cart-close,#eagle-cart-overlay',close);
$(document).on('click','#eagle-cart-items [data-step],#eagle-cart-items [data-remove]',function(){let $row=$(this).closest('.eagle-cart-item'),qty=parseInt($row.find('.eagle-qty span').text(),10)||1;let next=$(this).is('[data-remove]')?0:Math.max(0,qty+parseInt($(this).data('step'),10));post('eagle_set_quantity',{key:$row.data('key'),quantity:next}).done(refresh);});
$(document).on('click','.eagle-coupon-chip',function(){let code=$(this).data('coupon');$('#eagle-coupon-code').val(code);$('#eagle-coupon-form').trigger('submit');});
$('#eagle-coupon-form').on('submit',function(e){e.preventDefault();let code=$('#eagle-coupon-code').val().trim();if(!code){note('أدخل كود الخصم أولاً',true);return;}post('eagle_apply_coupon',{code}).done(r=>{note(r.data&&r.data.message||EagleCart.labels.invalid,!r.success);refresh();}).fail(()=>note(EagleCart.labels.error,true));});
$('#eagle-whatsapp-checkout').on('click',function(){if(!cartSnapshot||!cartSnapshot.items.length)return;let lines=['السلام عليكم، أرغب بإتمام الطلب التالي من متجر Eagle Store:'];cartSnapshot.items.forEach(i=>lines.push('• '+i.name+(i.variation?' ('+strip(i.variation)+')':'')+' × '+i.quantity+' = '+strip(i.line_total)));if(cartSnapshot.coupons&&cartSnapshot.coupons.length)lines.push('كود الخصم: '+cartSnapshot.coupons.join('، '));lines.push('المجموع الفرعي: '+strip(cartSnapshot.subtotal));lines.push('الإجمالي النهائي: '+strip(cartSnapshot.total));let url='https://wa.me/'+EagleCart.phone+'?text='+encodeURIComponent(lines.join('\n'));window.open(url,'_blank','noopener');});
$('#eagle-continue-shopping').on('click',close);
$(document).on('keydown',e=>{if(e.key==='Escape')close();});
// Open the drawer after standard WooCommerce AJAX add-to-cart events.
$(document.body).on('added_to_cart',function(){open();});
// Replace cart and checkout destinations with the same WhatsApp order flow.
if(EagleCart.isCart||EagleCart.isCheckout){$(function(){if(EagleCart.isCheckout){$('form.checkout, .woocommerce-checkout').hide();open();}else{$('.woocommerce-cart-form, .cart-collaterals').hide();open();}});}
})(jQuery);
