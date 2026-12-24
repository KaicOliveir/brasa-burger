'use strict';
const config=window.BRASA_CONFIG;
let products=[
{id:1,name:'Brasa Classic',category:'Hambúrgueres',price:2290,description:'Pão brioche, burger de 150 g, cheddar, alface, tomate e molho da casa.',tag:'Mais pedido'},
{id:2,name:'Brasa Bacon',category:'Hambúrgueres',price:2890,description:'Burger de 150 g, cheddar cremoso, bacon crocante e molho especial.',tag:'Favorito'},
{id:3,name:'Brasa Duplo',category:'Hambúrgueres',price:3490,description:'Dois burgers smash, cheddar duplo, cebola caramelizada e molho da casa.'},
{id:4,name:'Brasa BBQ',category:'Hambúrgueres',price:3190,description:'Burger de 150 g, queijo, onion rings crocantes e molho barbecue.'},
{id:5,name:'Combo Classic',category:'Combos',price:3990,description:'Brasa Classic, batata frita individual e refrigerante de 350 ml.',tag:'Combo'},
{id:6,name:'Combo Duplo',category:'Combos',price:4690,description:'Brasa Duplo, batata frita individual e refrigerante de 350 ml.'},
{id:7,name:'Batata Frita',category:'Porções',price:1590,description:'Porção de 250 g de batatas douradas, crocantes e sequinhas.'},
{id:8,name:'Onion Rings',category:'Porções',price:1890,description:'Anéis de cebola empanados, crocantes e acompanhados de molho.'},
{id:9,name:'Refrigerante Cola',category:'Bebidas',price:690,description:'Refrigerante sabor cola, servido gelado. Lata de 350 ml.'}
];
let extras=[{name:'Cheddar extra',price:350},{name:'Bacon crocante',price:500},{name:'Carne extra',price:900},{name:'Molho da casa',price:200}];
const categories=['Todos','Hambúrgueres','Combos','Porções','Bebidas'];
const icons=['✦','🍔','🍟','🥔','🥤'];
const $=id=>document.getElementById(id);
const money=cents=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents/100);
const load=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const save=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}};
let cart=load('brasa-cart-v1',[]);if(!Array.isArray(cart))cart=[];
const savedCart=cart.filter(x=>x&&Number.isInteger(x.id)&&Number.isInteger(x.qty)&&x.qty>0&&x.qty<=99&&Array.isArray(x.extras)).map(x=>({...x,extras:[...new Set(x.extras.filter(Number.isInteger))],notes:String(x.notes||'').slice(0,300)}));
cart=savedCart.filter(x=>products.some(p=>p.id===x.id)).map(x=>({...x,extras:x.extras.filter(i=>extras[i])}));
let category='Todos',selected=null,qty=1,toastTimer;
const whatsapp=String(config.whatsapp||'').replace(/\D/g,'');
const pos=id=>{const photo=products.find(p=>p.id===id)?.photo_position||id;return ((photo-1)%3)*50+'% '+Math.floor((photo-1)/3)*50+'%'};
const esc=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2700)}
function renderTabs(){$('tabs').innerHTML=categories.map((c,i)=>'<button class="tab '+(c===category?'active':'')+'" data-category="'+c+'" aria-pressed="'+(c===category)+'">'+icons[i]+' '+c+'</button>').join('')}
function renderProducts(){const search=$('search').value.trim().toLocaleLowerCase('pt-BR');const list=products.filter(p=>(category==='Todos'||category===p.category)&&(p.name+' '+p.description).toLocaleLowerCase('pt-BR').includes(search));$('products').innerHTML=list.length?list.map(p=>'<article class="product"><div class="product-photo" style="--pos:'+pos(p.id)+'" role="img" aria-label="'+esc(p.name)+'">'+(p.tag?'<span class="tag">'+esc(p.tag)+'</span>':'')+'</div><div class="product-info"><h3>'+esc(p.name)+'</h3><p>'+esc(p.description)+'</p><div class="product-bottom"><span class="price">'+money(p.price)+'</span><button class="add" data-product="'+p.id+'">+ Adicionar</button></div></div></article>').join(''):'<div class="empty">Nenhum produto encontrado. Tente outra busca.</div>'}
$('tabs').addEventListener('click',e=>{const button=e.target.closest('[data-category]');if(button){category=button.dataset.category;renderTabs();renderProducts()}});
$('search').addEventListener('input',renderProducts);
$('products').addEventListener('click',e=>{const button=e.target.closest('[data-product]');if(button)openProduct(+button.dataset.product)});
function openProduct(id){if(loadingCatalog){toast('Carregando cardápio. Aguarde um instante.');return}selected=products.find(p=>p.id===id);qty=1;const addable=['Hambúrgueres','Combos'].includes(selected.category);$('productContent').innerHTML='<div class="product-photo" style="--pos:'+pos(id)+';border-radius:10px"></div><h2>'+esc(selected.name)+'</h2><p>'+esc(selected.description)+'</p><strong class="price">'+money(selected.price)+'</strong>'+(addable?'<h3>Adicionais</h3><div class="extras">'+extras.map((extra,i)=>'<label class="extra"><span><input type="checkbox" name="extra" value="'+i+'">'+esc(extra.name)+'</span><span>+'+money(extra.price)+'</span></label>').join('')+'</div>':'')+'<label class="field">Observações deste item<textarea id="itemNotes" maxlength="300" rows="2" placeholder="Ex.: sem cebola"></textarea></label><div class="qty"><button type="button" id="minus">−</button><strong id="itemQty">1</strong><button type="button" id="plus">+</button></div>';$('minus').onclick=()=>{qty=Math.max(1,qty-1);updateProduct()};$('plus').onclick=()=>{qty=Math.min(99,qty+1);updateProduct()};updateProduct();$('productDialog').showModal()}
const getSelectedExtras=()=>[...$('productForm').querySelectorAll('input[name=extra]:checked')].map(el=>Number(el.value)).filter(i=>extras[i]);
function updateProduct(){$('itemQty').textContent=qty;const total=(selected.price+getSelectedExtras().reduce((sum,i)=>sum+extras[i].price,0))*qty;$('addButton').textContent='Adicionar · '+money(total)}
$('productForm').addEventListener('change',updateProduct);
$('closeProduct').onclick=()=>$('productDialog').close();
$('productForm').addEventListener('submit',e=>{e.preventDefault();const ex=getSelectedExtras(),notes=$('itemNotes').value.trim();const existing=cart.find(x=>x.id===selected.id&&JSON.stringify(x.extras)===JSON.stringify(ex)&&x.notes===notes);if(existing)existing.qty=Math.min(99,existing.qty+qty);else cart.push({id:selected.id,qty,extras:ex,notes});persist();$('productDialog').close();toast(selected.name+' adicionado ao pedido!')});
function unit(x){return products.find(p=>p.id===x.id).price+x.extras.reduce((s,i)=>s+(extras[i]?.price||0),0)}
const subtotal=()=>cart.reduce((s,x)=>s+unit(x)*x.qty,0);
const count=()=>cart.reduce((s,x)=>s+x.qty,0);
const mode=()=>document.querySelector('input[name=mode]:checked').value;
const fee=()=>cart.length&&mode()==='delivery'?Math.round(config.deliveryFee*100):0;
function persist(){save('brasa-cart-v1',cart);renderCart()}
function renderCart(){$('cartCount').textContent=count();$('mobCount').textContent=count();$('mobTotal').textContent=money(subtotal());$('cartBody').innerHTML=cart.length?cart.map((x,i)=>'<div class="cart-item"><div><strong>'+esc(products.find(p=>p.id===x.id).name)+'</strong><small>'+x.extras.map(n=>esc(extras[n]?.name||'')).filter(Boolean).join(', ')+'</small>'+(x.notes?'<small>Obs.: '+esc(x.notes)+'</small>':'')+'<button type="button" class="remove" data-action="remove" data-index="'+i+'">Remover</button></div><div><div class="price">'+money(unit(x)*x.qty)+'</div><div class="qty"><button type="button" data-action="minus" data-index="'+i+'" aria-label="Diminuir quantidade">−</button><b>'+x.qty+'</b><button type="button" data-action="plus" data-index="'+i+'" aria-label="Aumentar quantidade">+</button></div></div></div>').join(''):'<div class="empty">Seu carrinho está vazio.<br><button id="browse" class="primary" type="button">Ver cardápio</button></div>';$('checkout').hidden=!cart.length;if($('browse'))$('browse').onclick=()=>$('cartDialog').close();renderSummary()}
function renderSummary(){const delivery=mode()==='delivery';$('addressField').hidden=!delivery;$('address').required=delivery;$('summary').innerHTML='<div><span>Subtotal</span><b>'+money(subtotal())+'</b></div><div><span>'+ (delivery?'Taxa de entrega':'Retirada')+'</span><b>'+money(fee())+'</b></div><div class="total"><span>Total</span><span>'+money(subtotal()+fee())+'</span></div>'}
$('cartBody').addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b)return;const i=+b.dataset.index;if(b.dataset.action==='remove'||(b.dataset.action==='minus'&&cart[i].qty===1))cart.splice(i,1);else cart[i].qty=Math.min(99,cart[i].qty+(b.dataset.action==='plus'?1:-1));persist()});
$('checkout').addEventListener('change',renderSummary);
const openCart=()=>{renderCart();$('cartDialog').showModal()};
$('cartNav').onclick=openCart;$('mobileCart').onclick=openCart;$('closeCart').onclick=()=>$('cartDialog').close();
const validPhone=phone=>/^55\d{10,11}$/.test(phone);
function orderMessage(){const lines=['Olá, Brasa Burger! Gostaria de fazer um pedido:','',...cart.flatMap(x=>[x.qty+'x '+products.find(p=>p.id===x.id).name+' — '+money(unit(x)*x.qty),...x.extras.map(i=>'  + '+extras[i].name+' ('+money(extras[i].price)+' cada)'),...(x.notes?['  Obs.: '+x.notes]:[])]),'','Subtotal: '+money(subtotal()),'Entrega/retirada: '+money(fee()),'TOTAL: '+money(subtotal()+fee()),'','Nome: '+$('customer').value.trim(),'Recebimento: '+(mode()==='delivery'?'Entrega':'Retirada'),...(mode()==='delivery'?['Endereço: '+$('address').value.trim()]:[]),'Pagamento: '+$('payment').value,...($('orderNotes').value.trim()?['Observações: '+$('orderNotes').value.trim()]:[])];return lines.join('\n')}
// O checkout registra o pedido no banco antes de abrir o WhatsApp.
const backend=window.supabase&&window.BRASA_BACKEND?window.supabase.createClient(window.BRASA_BACKEND.url,window.BRASA_BACKEND.publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}):null;
let backendAvailable=false, shopOpen=true, submitting=false, loadingCatalog=true;
async function fetchCatalog(initial=false){
  if(!backend){loadingCatalog=false;return false}
  loadingCatalog=true;
  try{
    const [p,x,settings]=await Promise.all([backend.from('products').select('id,name,category,price,description,tag,photo_position').eq('active',true).order('id'),backend.from('extras').select('id,name,price').eq('active',true).order('id'),backend.from('shop_settings').select('is_open,delivery_fee').eq('id',1).single()]);
    if(p.error||x.error||settings.error||!settings.data)throw new Error('catalog');
    products=p.data; const indexed=[];x.data.forEach(e=>{indexed[e.id]=e});extras=indexed;
    shopOpen=settings.data.is_open; config.deliveryFee=settings.data.delivery_fee/100;
    if(initial)cart=savedCart;
    const initialCount=count();
    cart=cart.filter(item=>products.some(p=>p.id===item.id)).map(item=>({...item,extras:item.extras.filter(id=>extras[id])}));
    if(initialCount!==count())toast('Alguns produtos ficaram indisponíveis e foram removidos do pedido.');
    $('shopStatus').hidden=shopOpen;$('shopStatus').textContent='Loja fechada no momento';
    backendAvailable=true;renderProducts();persist();return true;
  }catch{backendAvailable=false;return false}finally{loadingCatalog=false}
}
function fallbackWhatsApp(message){
  if(window.confirm('Não foi possível confirmar o registro no painel da loja. Deseja continuar somente pelo WhatsApp? O estabelecimento precisará conferir o pedido manualmente.'))window.location.assign('https://wa.me/'+whatsapp+'?text='+encodeURIComponent(message));
}
$('checkout').addEventListener('submit',async e=>{
  e.preventDefault();if(!cart.length||submitting)return;
  if(!validPhone(whatsapp)){toast('WhatsApp da loja indisponível.');return}
  if(!shopOpen){toast('A loja está fechada no momento.');return}
  if(loadingCatalog){toast('Carregando cardápio. Aguarde um instante.');return}
  const msg=orderMessage();
  if(!backendAvailable||!backend){fallbackWhatsApp(msg);return}
  submitting=true;const button=$('checkout').querySelector('button[type=submit],button:not([type])');if(button){button.disabled=true;button.textContent='Registrando pedido…'}
  const payload={customer:$('customer').value.trim(),delivery_mode:mode(),address:mode()==='delivery'?$('address').value.trim():'',payment:$('payment').value,notes:$('orderNotes').value.trim(),items:cart.map(x=>({id:x.id,qty:x.qty,extras:x.extras,notes:x.notes||''})),expected_total:subtotal()+fee()};
  try{
    const fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(payload)))),b=>b.toString(16).padStart(2,'0')).join('');
    const pending=load('brasa-pending-order',null);
    const id=pending?.fingerprint===fingerprint?pending.id:crypto.randomUUID();
    save('brasa-pending-order',{id,fingerprint});
    const {error}=await backend.from('orders').insert({id,...payload});
    if(error&&error.code!=='23505'){
      if(error.code==='P0001'||error.code==='23514'||error.code==='42501'){toast('Pedido não registrado. Confira os valores e a disponibilidade.');await fetchCatalog();return}
      throw error;
    }
    save('brasa-pending-order',null);cart=[];persist();
    window.location.assign('https://wa.me/'+whatsapp+'?text='+encodeURIComponent('Pedido #'+id.slice(0,8).toUpperCase()+'\n'+msg));
  }catch{fallbackWhatsApp(msg)}finally{submitting=false;if(button){button.disabled=false;button.textContent='Finalizar pelo WhatsApp'}}
});
fetchCatalog(true);
renderTabs();renderProducts();renderCart();
