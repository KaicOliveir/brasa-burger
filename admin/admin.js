'use strict';
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const money=cents=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(cents)/100);
const statusLabels={recebido:'Recebido',preparando:'Preparando',pronto:'Pronto',entrega:'Em entrega',finalizado:'Finalizado',cancelado:'Cancelado'};
const client=window.supabase?.createClient(window.BRASA_BACKEND.url,window.BRASA_BACKEND.publishableKey);
let orders=[],catalog=[],editing=null,channel=null,pollTimer=null,refreshTimer=null,authorized=false,loadingOrders=false,activeView='orders';
const today=()=>new Date().toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'});
const dateStr=value=>new Date(value).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});
function notice(msg,isError=false){$('notice').textContent=msg;$('notice').className=isError?'error':''}
function loginError(msg){$('loginError').textContent=msg}
function logoutUi(){authorized=false;clearInterval(pollTimer);clearTimeout(refreshTimer);if(channel&&client){client.removeChannel(channel);channel=null}$('dashboard').hidden=true;$('logout').hidden=true;$('login').hidden=false;orders=[];catalog=[];$('orderList').replaceChildren();$('catalogList').replaceChildren();$('password').value=''}
async function checkAdmin(){
  if(!client)return false;
  const {data:{user},error}=await client.auth.getUser();
  if(error||!user)return false;
  const {data,error:membershipError}=await client.from('admin_users').select('user_id').eq('user_id',user.id).maybeSingle();
  return !membershipError&&!!data;
}
async function startDashboard(){
  if(!(await checkAdmin())){logoutUi();return false}
  authorized=true;$('login').hidden=true;$('dashboard').hidden=false;$('logout').hidden=false;
  if(channel)await client.removeChannel(channel);
  channel=client.channel('brasa-admin-orders').on('postgres_changes',{event:'*',schema:'public',table:'orders'},()=>{clearTimeout(refreshTimer);refreshTimer=setTimeout(fetchOrders,300)}).subscribe(status=>{if(authorized)$('syncStatus').textContent=status==='SUBSCRIBED'?'● Atualização em tempo real ativa':'Sincronizando • atualização periódica de segurança'});
  clearInterval(pollTimer);pollTimer=setInterval(fetchOrders,15000);
  await fetchOrders();return true;
}
$('loginForm').addEventListener('submit',async e=>{
  e.preventDefault();if(!client){loginError('Não foi possível carregar a conexão. Atualize a página.');return}
  $('loginButton').disabled=true;loginError('');
  try{
    const {error}=await client.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});
    if(error){loginError('E-mail ou senha inválidos. Confira seus dados.');return}
    if(!(await startDashboard())){await client.auth.signOut();loginError('Esta conta não tem autorização administrativa.')}
  }catch{loginError('Não foi possível conectar. Tente novamente.')}finally{$('loginButton').disabled=false;$('password').value=''}
});
$('logout').onclick=async()=>{await client?.auth.signOut();logoutUi()};
function contactMarkup(o){
  const phone=String(o.customer_whatsapp||'');
  if(!/^55[1-9][0-9][0-9]{8,9}$/.test(phone))return '<div><b>WhatsApp:</b> Não informado (pedido anterior)</div>';
  const local=phone.slice(2),formatted='+55 ('+local.slice(0,2)+') '+local.slice(2,-4)+'-'+local.slice(-4);
  const message='Olá, '+o.customer+'! Aqui é da Brasa Burger, sobre seu pedido #'+o.id.slice(0,8).toUpperCase()+'.';
  return '<div class="order-contact"><span><b>WhatsApp:</b> '+esc(formatted)+'</span><a class="contact-button" href="https://wa.me/'+phone+'?text='+encodeURIComponent(message).replace(/'/g,'%27')+'" target="_blank" rel="noopener noreferrer">Conversar no WhatsApp</a></div>';
}
function renderOrders(){
  const day=today();const todayRows=orders.filter(o=>new Date(o.created_at).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'})===day);
  $('metricNew').textContent=orders.filter(o=>o.status==='recebido').length;
  $('metricPreparing').textContent=orders.filter(o=>o.status==='preparando').length;
  $('metricDone').textContent=todayRows.filter(o=>o.status==='finalizado').length;
  $('metricSales').textContent=money(todayRows.filter(o=>o.status==='finalizado').reduce((n,o)=>n+o.total,0));
  const filter=$('statusFilter').value;const visible=orders.filter(o=>filter==='all'||o.status===filter);
  $('orderList').innerHTML=visible.length?visible.map(o=>{
    const items=Array.isArray(o.items)?o.items:[];
    return '<article class="order"><div class="order-head"><div><h3>'+esc(o.customer)+'</h3><small>#'+esc(o.id.slice(0,8).toUpperCase())+' • '+esc(dateStr(o.created_at))+'</small></div><span class="status-label '+esc(o.status)+'">'+esc(statusLabels[o.status]||o.status)+'</span></div><ul class="order-items">'+items.map(i=>'<li><b>'+esc(i.qty)+'× '+esc(i.name)+'</b><small>'+esc(money(i.qty*i.unit_price))+'</small>'+((i.extras||[]).length?'<small>Adicionais: '+esc(i.extras.map(x=>x.name).join(', '))+'</small>':'')+(i.notes?'<small>Obs.: '+esc(i.notes)+'</small>':'')+'</li>').join('')+'</ul><div class="order-details">'+contactMarkup(o)+'<div><b>Recebimento:</b> '+(o.delivery_mode==='delivery'?'Entrega':'Retirada')+'</div>'+(o.delivery_mode==='delivery'?'<div><b>Endereço:</b> '+esc(o.address)+'</div>':'')+'<div><b>Pagamento:</b> '+esc(o.payment)+'</div>'+(o.notes?'<div><b>Observação:</b> '+esc(o.notes)+'</div>':'')+'<div><b>Taxa:</b> '+money(o.delivery_fee)+'</div></div><div class="order-total"><span>Total</span><span>'+money(o.total)+'</span></div><label class="field">Alterar status<select data-order-id="'+esc(o.id)+'">'+Object.entries(statusLabels).map(([value,label])=>'<option value="'+value+'" '+(value===o.status?'selected':'')+'>'+label+'</option>').join('')+'</select></label></article>'
  }).join(''):'<div class="empty">Nenhum pedido neste filtro.</div>';
}
async function fetchOrders(){
  if(!authorized||loadingOrders)return;
  loadingOrders=true;
  try{
    const {data,error}=await client.from('orders').select('*').order('created_at',{ascending:false}).limit(200);
    if(error)throw error;
    if(!authorized)return;
    orders=data||[];renderOrders();
  }catch{notice('Não foi possível atualizar os pedidos. Verifique a conexão.',true)}finally{loadingOrders=false}
}
$('statusFilter').addEventListener('change',renderOrders);
$('orderList').addEventListener('change',async e=>{
  const el=e.target.closest('[data-order-id]');if(!el||!authorized)return;
  el.disabled=true;
  try{const {data,error}=await client.from('orders').update({status:el.value}).eq('id',el.dataset.orderId).select('id');if(error||!data?.length)throw new Error();notice('Status atualizado.');await fetchOrders()}catch{notice('Não foi possível alterar o status.',true);renderOrders()}finally{el.disabled=false}
});
async function fetchProducts(){
  if(!authorized)return;
  const {data,error}=await client.from('products').select('*').order('id');
  if(error){notice('Não foi possível carregar os produtos.',true);return}
  if(!authorized)return;
  catalog=data||[];$('catalogList').innerHTML=catalog.map(p=>'<article class="catalog-entry"><div><strong>'+esc(p.name)+'</strong><p>'+esc(p.category)+' • '+(p.active?'Disponível':'Indisponível')+'</p></div><strong class="price">'+money(p.price)+'</strong><button class="secondary" data-product-id="'+p.id+'">Editar</button></article>').join('')||'<div class="empty">Nenhum produto cadastrado.</div>';
}
function editProduct(p){editing=p?.id??null;$('editTitle').textContent=p?'Editar produto':'Novo produto';$('productName').value=p?.name||'';$('productCategory').value=p?.category||'Hambúrgueres';$('productPrice').value=p?(p.price/100).toFixed(2):'';$('productDescription').value=p?.description||'';$('productPhoto').value=p?.photo_position||1;$('productActive').checked=p?.active??true;$('productEditor').showModal()}
$('newProduct').onclick=()=>editProduct(null);$('closeEditor').onclick=()=>$('productEditor').close();
$('catalogList').addEventListener('click',e=>{const b=e.target.closest('[data-product-id]');if(b)editProduct(catalog.find(p=>p.id===Number(b.dataset.productId)))});
$('editForm').addEventListener('submit',async e=>{
  e.preventDefault();if(!authorized)return;const b=e.submitter;b.disabled=true;
  const payload={name:$('productName').value.trim(),category:$('productCategory').value,price:Math.round(Number($('productPrice').value)*100),description:$('productDescription').value.trim(),photo_position:Number($('productPhoto').value),active:$('productActive').checked};
  try{
    const q=editing===null?client.from('products').insert(payload):client.from('products').update(payload).eq('id',editing);
    const {data,error}=await q.select('id');if(error||!data?.length)throw new Error();
    $('productEditor').close();notice('Produto salvo.');await fetchProducts();
  }catch{notice('Não foi possível salvar o produto.',true);$('productEditor').close()}finally{b.disabled=false}
});
async function fetchSettings(){if(!authorized)return;const {data,error}=await client.from('shop_settings').select('*').eq('id',1).single();if(error||!data){notice('Não foi possível carregar as configurações.',true);return}if(!authorized)return;$('shopOpen').checked=data.is_open;$('deliveryFee').value=(data.delivery_fee/100).toFixed(2)}
$('settingsForm').addEventListener('submit',async e=>{e.preventDefault();if(!authorized)return;const b=e.submitter;b.disabled=true;try{const {data,error}=await client.from('shop_settings').update({is_open:$('shopOpen').checked,delivery_fee:Math.round(Number($('deliveryFee').value)*100)}).eq('id',1).select('id');if(error||!data?.length)throw new Error();notice('Configurações salvas.')}catch{notice('Não foi possível salvar as configurações.',true)}finally{b.disabled=false}});
function changePage(value){activeView=value;document.querySelectorAll('.admin-tabs button').forEach(b=>{b.classList.toggle('active',b.dataset.page===value);b.setAttribute('aria-pressed',String(b.dataset.page===value))});['orders','catalog','settings'].forEach(v=>{$(v+'Page').hidden=v!==value});notice('');if(value==='catalog')fetchProducts();else if(value==='settings')fetchSettings();else fetchOrders()}
document.querySelector('.admin-tabs').addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b)changePage(b.dataset.page)});
$('refresh').onclick=()=>changePage(activeView);
if(client){client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')logoutUi()});startDashboard().catch(()=>loginError('Não foi possível conectar ao banco.'))}else loginError('A conexão não carregou. Atualize a página.');
