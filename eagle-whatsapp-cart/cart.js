(function($){'use strict';
if(typeof EagleCart==='undefined')return;
const labels=EagleCart.labels||{};
function moneyText(value){return String(value||'').trim();}
function status(message,isError){$('.sonix-product-order-status').text(message||'').toggleClass('is-error',!!isError);}
function buildMessage(data){
    const p=data.product||{},lines=['السلام عليكم، أرغب بإتمام الطلب التالي من متجر SONIX:',''];
    lines.push('المنتج: '+(p.name||''));
    if(p.category)lines.push('الفئة: '+p.category);
    if(p.duration)lines.push('مدة الاشتراك: '+p.duration);
    if(p.server)lines.push('السيرفر: '+p.server);
    if(p.tagline)lines.push('التفاصيل: '+p.tagline);
    const variation=Object.entries(data.variation||{}).map(([key,value])=>key.replace(/^attribute_/,'').replace(/^pa_/,'').replace(/[-_]/g,' ')+': '+value).join('، ');
    if(variation)lines.push('الخيارات: '+variation);
    lines.push('الكمية: '+data.quantity);
    lines.push('المجموع الفرعي: '+moneyText(data.subtotal));
    if(parseFloat(data.discount)>0)lines.push('الخصم'+(data.coupon?' ('+data.coupon+')':'')+': -'+moneyText(data.discount));
    else if(data.coupon)lines.push('كود الخصم: '+data.coupon);
    lines.push('الإجمالي النهائي: '+moneyText(data.total));
    lines.push('رابط المنتج: '+window.location.href);
    lines.push('أرجو تأكيد الطلب. شكراً لكم.');
    return lines.join('\\n');
}
function getVariation(form){
    const values={};
    $(form).find('[name^="attribute_"]').each(function(){const value=$(this).val();if(value)values[$(this).attr('name')]=value;});
    return values;
}
function sendOrder($form){
    if(!$form||!$form.length){status(labels.error,true);return;}
    const form=$form[0];
    if(form.checkValidity&&!form.checkValidity()){if(form.reportValidity)form.reportValidity();return;}
    const $button=$form.find('.single_add_to_cart_button,button[name="add-to-cart"],button[type="submit"]').first();
    const productId=parseInt($form.find('[name="add-to-cart"]').val()||$form.find('[name="product_id"]').val()||$form.data('product_id')||$button.data('product_id')||$button.val()||0,10);
    const variationId=parseInt($form.find('[name="variation_id"]').val()||0,10);
    const isVariable=$form.hasClass('variations_form')||$form.find('[name^="attribute_"]').length>0;
    if(!productId){status(labels.error,true);return;}
    if(isVariable&&(!variationId||Object.keys(getVariation(form)).length===0)){status(labels.chooseVariation,true);return;}
    if($button.prop('disabled')||$button.hasClass('disabled')){status(labels.unavailable,true);return;}
    const payload={action:'eagle_product_quote',nonce:EagleCart.nonce,product_id:productId,variation_id:variationId,quantity:$form.find('input.qty').val()||1,coupon:$('#sonix-product-coupon').val()||'',variation:getVariation(form)};
    $button.prop('disabled',true).addClass('loading');
    status(labels.working,false);
    $.ajax({url:EagleCart.ajaxUrl,method:'POST',data:payload,dataType:'json'})
    .done(function(response){
        if(!response||!response.success){status(response&&response.data&&response.data.message||labels.error,true);return;}
        const url='https://wa.me/'+encodeURIComponent(EagleCart.phone)+'?text='+encodeURIComponent(buildMessage(response.data));
        window.location.assign(url);
    })
    .fail(function(xhr){const response=xhr.responseJSON;status(response&&response.data&&response.data.message||labels.error,true);})
    .always(function(){$button.prop('disabled',false).removeClass('loading');});
}
function productFormFrom(node){return $(node).closest('form.cart').length?$(node).closest('form.cart'): $('body.single-product form.cart').first();}
function convertLoopButtons(root){
    const scope=root&&root.querySelectorAll?root:document;
    scope.querySelectorAll('a.add_to_cart_button,a.ajax_add_to_cart,a[href*="add-to-cart="]').forEach(function(link){
        if(link.closest('.single-product form.cart'))return;
        const card=link.closest('li.product,.product,.wc-block-grid__product,.elementor-widget-woocommerce-products .product');
        if(!card)return;
        const productLink=card.querySelector('a.woocommerce-LoopProduct-link,a.woocommerce-loop-product__link,a[href*="?product="],a[href*="/product/"]');
        if(!productLink||productLink===link)return;
        link.href=productLink.href;
        link.textContent='إتمام الطلب';
        link.classList.remove('add_to_cart_button','ajax_add_to_cart','product_type_simple','product_type_variable');
        link.classList.add('sonix-product-order-link');
        link.removeAttribute('data-product_id');
        link.removeAttribute('data-quantity');
        link.removeAttribute('rel');
        link.setAttribute('aria-label','إتمام الطلب');
    });
}
function prepareSingleButton(){
    document.querySelectorAll('body.single-product .single_add_to_cart_button,body.single-product form.cart button[name="add-to-cart"]').forEach(function(button){
        if(button.dataset.sonixLabelDone==='1')return;
        button.textContent='الطلب عبر واتساب';
        button.dataset.sonixLabelDone='1';
    });
}
function interceptClick(event){
    const loopLink=event.target.closest&&event.target.closest('a.sonix-product-order-link');
    if(loopLink&&!document.body.classList.contains('single-product')){
        event.preventDefault();event.stopPropagation();if(event.stopImmediatePropagation)event.stopImmediatePropagation();
        window.location.assign(loopLink.href);return;
    }
    const button=event.target.closest&&event.target.closest('body.single-product .single_add_to_cart_button,body.single-product form.cart button[name="add-to-cart"],body.single-product form.cart button[type="submit"]');
    if(button){
        event.preventDefault();event.stopPropagation();if(event.stopImmediatePropagation)event.stopImmediatePropagation();
        sendOrder(productFormFrom(button));
    }
}
function interceptSubmit(event){
    if(!event.target.matches||!event.target.matches('body.single-product form.cart'))return;
    event.preventDefault();event.stopPropagation();if(event.stopImmediatePropagation)event.stopImmediatePropagation();
    sendOrder($(event.target));
}
// Capture phase runs before WooCommerce's delegated AJAX add-to-cart handlers.
document.addEventListener('click',interceptClick,true);
document.addEventListener('submit',interceptSubmit,true);
$(function(){
    prepareSingleButton();convertLoopButtons(document);
    if(window.MutationObserver){
        const observer=new MutationObserver(function(records){
            records.forEach(function(record){record.addedNodes.forEach(function(node){if(node.nodeType===1){convertLoopButtons(node);prepareSingleButton();}});});
        });
        observer.observe(document.body,{childList:true,subtree:true});
    }
});
})(jQuery);
