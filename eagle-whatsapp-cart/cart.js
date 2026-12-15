(function($){'use strict';
if(typeof EagleCart==='undefined')return;
const labels=EagleCart.labels||{};
function escapeHtml(value){return String(value||'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c];});}
function status(message,isError){$('.sonix-product-order-status').text(message||'').toggleClass('is-error',!!isError);}
function moneyText(value){return String(value||'').trim();}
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
    if(parseFloat(data.discount)>0){lines.push('الخصم'+(data.coupon?' ('+data.coupon+')':'')+': -'+moneyText(data.discount));}
    else if(data.coupon){lines.push('كود الخصم: '+data.coupon);}
    lines.push('الإجمالي النهائي: '+moneyText(data.total));
    lines.push('رابط المنتج: '+window.location.href);
    lines.push('أرجو تأكيد الطلب. شكراً لكم.');
    return lines.join('\n');
}
function getVariation(form){
    const values={};
    $(form).find('[name^="attribute_"]').each(function(){
        const value=$(this).val();
        if(value)values[$(this).attr('name')]=value;
    });
    return values;
}
function sendOrder($form){
    if(!$form.length)return;
    const form=$form[0];
    if(form.checkValidity&&!form.checkValidity()){if(form.reportValidity)form.reportValidity();return;}
    const productId=parseInt($form.find('[name="add-to-cart"]').val()||$form.find('[name="product_id"]').val()||$('.single_add_to_cart_button').val(),10);
    const variationId=parseInt($form.find('[name="variation_id"]').val()||0,10);
    const isVariable=$form.hasClass('variations_form')||$form.find('[name^="attribute_"]').length>0;
    if(!productId){status(labels.error,true);return;}
    if(isVariable&&(!variationId||Object.keys(getVariation(form)).length===0)){status(labels.chooseVariation,true);return;}
    const $button=$form.find('.single_add_to_cart_button');
    if($button.prop('disabled')||$button.hasClass('disabled')){status(labels.unavailable,true);return;}
    const payload={
        action:'eagle_product_quote',
        nonce:EagleCart.nonce,
        product_id:productId,
        variation_id:variationId,
        quantity:$form.find('input.qty').val()||1,
        coupon:$('#sonix-product-coupon').val()||'',
        variation:getVariation(form)
    };
    $button.prop('disabled',true).addClass('loading');
    status(labels.working,false);
    $.ajax({url:EagleCart.ajaxUrl,method:'POST',data:payload,dataType:'json'})
    .done(function(response){
        if(!response||!response.success){status(response&&response.data&&response.data.message||labels.error,true);return;}
        const message=buildMessage(response.data);
        const url='https://wa.me/'+encodeURIComponent(EagleCart.phone)+'?text='+encodeURIComponent(message);
        window.location.href=url;
        status('',false);
    })
    .fail(function(xhr){
        const response=xhr.responseJSON;
        status(response&&response.data&&response.data.message||labels.error,true);
    })
    .always(function(){$button.prop('disabled',false).removeClass('loading');});
}
$(document).on('click','body.single-product form.cart .single_add_to_cart_button',function(event){
    event.preventDefault();event.stopImmediatePropagation();sendOrder($(this).closest('form.cart'));
});
$(document).on('submit','body.single-product form.cart',function(event){
    event.preventDefault();event.stopImmediatePropagation();sendOrder($(this));
});
})(jQuery);
