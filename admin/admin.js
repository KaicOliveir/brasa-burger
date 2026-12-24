'use strict';
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const money=cents=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(cents)/100);
const statusLabels={recebido:'Recebido',preparando:'Preparando',pronto:'Pronto',entrega:'Em entrega',finalizado:'Finalizado',cancelado:'Cancelado'};
const client=window.supabase?.createClient(window.BRASA_BACKEND.url,window.BRASA_BACKEND.publishableKey);
let orders=[],catalog=[],editing=null,channel=null,pollTimer=null,refreshTimer=null,authorized=false,loadingOrders=false,activeView='orders',selectedOrderId=null,detailSignature='',listSignature='',statusSaving=false;
const today=()=>new Date().toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'});
const dateStr=value=>new Date(value).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});
function notice(msg,isError=false){$('notice').textContent=msg;$('notice').className=isError?'error':''}
function loginError(msg){$('loginError').textContent=msg}
function logoutUi(){authorized=false;if($('productEditor').open)$('productEditor').close();if($('deleteProductDialog').open)$('deleteProductDialog').close();clearInterval(pollTimer);clearTimeout(refreshTimer);if(channel&&client){client.removeChannel(channel);channel=null}$('dashboard').hidden=true;$('logout').hidden=true;$('login').hidden=false;orders=[];catalog=[];selectedOrderId=null;detailSignature='';listSignature='';$('orderDetail').hidden=true;$('ordersOverview').hidden=false;$('detailContent').replaceChildren();$('detailNotice').textContent='';$('orderList').replaceChildren();$('catalogList').replaceChildren();$('password').value=''}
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
const orderCode=o=>'#'+String(o.id).slice(0,8).toUpperCase();
const deliveryLabel=o=>o.delivery_mode==='delivery'?'Entrega':'Retirada';
const statusBadge=o=>'<span class="status-label '+esc(o.status)+'">'+esc(statusLabels[o.status]||o.status)+'</span>';
const orderItems=o=>Array.isArray(o.items)?o.items:[];
function detailNotice(msg='',isError=false){$('detailNotice').textContent=msg;$('detailNotice').classList.toggle('error',isError)}
function renderOrders(){
  const day=today();const todayRows=orders.filter(o=>new Date(o.created_at).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'})===day);
  $('metricNew').textContent=orders.filter(o=>o.status==='recebido').length;
  $('metricPreparing').textContent=orders.filter(o=>o.status==='preparando').length;
  $('metricDone').textContent=todayRows.filter(o=>o.status==='finalizado').length;
  $('metricSales').textContent=money(todayRows.filter(o=>o.status==='finalizado').reduce((n,o)=>n+o.total,0));
  const filter=$('statusFilter').value;const visible=orders.filter(o=>filter==='all'||o.status===filter);
  const signature=JSON.stringify(visible.map(o=>[o.id,o.customer,o.created_at,o.status,o.delivery_mode,o.total,orderItems(o).reduce((sum,i)=>sum+Number(i.qty||0),0)]));
  if(signature!==listSignature){
    listSignature=signature;
    $('orderList').innerHTML=visible.length?visible.map(o=>{
      const count=orderItems(o).reduce((sum,i)=>sum+Number(i.qty||0),0);
      return '<button type="button" class="order order-card" data-open-order="'+esc(o.id)+'" aria-label="Ver detalhes do pedido '+esc(orderCode(o))+' de '+esc(o.customer)+'"><span class="order-head"><span class="order-card-title"><strong>'+esc(o.customer)+'</strong><small>'+esc(orderCode(o))+' • '+esc(dateStr(o.created_at))+'</small></span>'+statusBadge(o)+'</span><span class="order-card-meta"><span>'+esc(deliveryLabel(o))+'</span><span class="meta-dot" aria-hidden="true">•</span><span>'+count+(count===1?' item':' itens')+'</span></span><span class="order-card-footer"><span class="card-total"><small>Total</small><strong>'+money(o.total)+'</strong></span><span class="detail-link">Ver detalhes <span aria-hidden="true">→</span></span></span></button>';
    }).join(''):'<div class="empty">Nenhum pedido neste filtro.</div>';
  }
  if(selectedOrderId&&!statusSaving)renderOrderDetail();
}
function renderOrderDetail(force=false){
  if(!selectedOrderId||!authorized)return;
  const o=orders.find(row=>row.id===selectedOrderId);
  if(!o){$('detailContent').innerHTML='<div class="empty">Este pedido não está mais na lista de pedidos recentes.</div>';return}
  const signature=JSON.stringify(o);
  if(signature===detailSignature&&!force)return;
  detailSignature=signature;
  const items=orderItems(o);
  const itemRows=items.map(i=>'<li><div class="detail-item-line"><span><b>'+esc(i.qty)+'× '+esc(i.name)+'</b><small>'+money(i.unit_price)+' por unidade</small></span><strong>'+money(i.qty*i.unit_price)+'</strong></div>'+((i.extras||[]).length?'<div class="item-note">Adicionais: '+esc(i.extras.map(x=>x.name).join(', '))+'</div>':'')+(i.notes?'<div class="item-note">Obs.: '+esc(i.notes)+'</div>':'')+'</li>').join('');
  $('detailContent').innerHTML='<div class="detail-header"><div><div class="eyebrow">PEDIDO '+esc(orderCode(o))+'</div><h2 id="detailTitle" tabindex="-1">'+esc(o.customer)+'</h2><p class="muted">'+esc(dateStr(o.created_at))+' · '+esc(deliveryLabel(o))+'</p></div>'+statusBadge(o)+'</div><div class="detail-grid"><article class="detail-panel"><h3>Itens do pedido</h3><ul class="detail-items">'+(itemRows||'<li>Nenhum item informado.</li>')+'</ul><dl class="detail-totals"><div><dt>Subtotal</dt><dd>'+money(o.subtotal)+'</dd></div><div><dt>Taxa de entrega</dt><dd>'+money(o.delivery_fee)+'</dd></div><div class="detail-grand-total"><dt>Total do pedido</dt><dd>'+money(o.total)+'</dd></div></dl></article><div class="detail-sidebar"><article class="detail-panel"><h3>Dados do cliente</h3><div class="detail-customer"><div><small>Nome</small><strong>'+esc(o.customer)+'</strong></div>'+contactMarkup(o)+'<div><small>Recebimento</small><strong>'+esc(deliveryLabel(o))+'</strong></div>'+(o.delivery_mode==='delivery'?'<div><small>Endereço</small><strong>'+esc(o.address)+'</strong></div>':'')+'<div><small>Pagamento</small><strong>'+esc(o.payment)+'</strong></div>'+(o.notes?'<div><small>Observações do pedido</small><strong>'+esc(o.notes)+'</strong></div>':'')+'</div></article><article class="detail-panel"><h3>Andamento</h3><label class="field">Alterar status<select id="detailStatus" data-order-id="'+esc(o.id)+'">'+Object.entries(statusLabels).map(([value,label])=>'<option value="'+value+'" '+(value===o.status?'selected':'')+'>'+label+'</option>').join('')+'</select></label></article></div></div>';
}
function openOrder(id){
  if(!authorized||!orders.some(o=>o.id===id))return;
  selectedOrderId=id;detailSignature='';detailNotice();$('ordersOverview').hidden=true;$('orderDetail').hidden=false;renderOrderDetail();
  $('detailTitle')?.focus({preventScroll:true});$('orderDetail').scrollIntoView({block:'start'});
}
function closeOrder(restoreFocus=true){
  const id=selectedOrderId;selectedOrderId=null;detailSignature='';$('orderDetail').hidden=true;$('detailContent').replaceChildren();detailNotice();$('ordersOverview').hidden=false;
  if(restoreFocus){const card=[...$('orderList').querySelectorAll('[data-open-order]')].find(el=>el.dataset.openOrder===id);if(card)card.focus();else $('statusFilter').focus()}
}
$('orderList').addEventListener('click',e=>{const b=e.target.closest('[data-open-order]');if(b)openOrder(b.dataset.openOrder)});
$('backToOrders').onclick=()=>closeOrder();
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
$('detailContent').addEventListener('change',async e=>{
  const el=e.target.closest('[data-order-id]');if(!el||!authorized||statusSaving||el.dataset.orderId!==selectedOrderId)return;
  const id=el.dataset.orderId,newStatus=el.value;if(!Object.hasOwn(statusLabels,newStatus))return;
  statusSaving=true;el.disabled=true;detailNotice('Salvando status…');
  try{
    const {data,error}=await client.from('orders').update({status:newStatus}).eq('id',id).select('id');if(error||!data?.length)throw new Error();
    const row=orders.find(o=>o.id===id);if(row)row.status=newStatus;
    if(selectedOrderId===id)detailNotice('Status atualizado com sucesso.');
  }catch{if(selectedOrderId===id)detailNotice('Não foi possível alterar o status. Tente novamente.',true)}
  finally{statusSaving=false;renderOrders();if(selectedOrderId===id)renderOrderDetail(true);el.disabled=false;await fetchOrders()}
});
const PHOTO_LIMIT=5*1024*1024;
const PHOTO_EXT={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
let draftPhotoPath=null,photoFile=null,photoObjectUrl=null,uploadedDraftPath=null,productSaving=false,deleteProductId=null,deletingProduct=false;
function photoFeedback(message='',error=false){$('photoFeedback').textContent=message;$('photoFeedback').classList.toggle('error',error)}
function productError(message=''){const el=$('editError');el.textContent=message;el.hidden=!message}
function releasePhotoUrl(){if(photoObjectUrl){URL.revokeObjectURL(photoObjectUrl);photoObjectUrl=null}}
function clearFileSelection(){releasePhotoUrl();photoFile=null;uploadedDraftPath=null;$('productPhotoFile').value='';$('productPhotoFile').setCustomValidity('')}
function updatePhotoPreview(){
  const images=window.BRASA_IMAGES;
  const preview=$('photoPreview'),img=$('previewImage');
  preview.style.setProperty('--pos',images.position({photo_position:Number($('productPhoto').value)}));
  const src=photoObjectUrl||images.url(draftPhotoPath);
  if(src){if(img.getAttribute('src')!==src){img.hidden=false;img.src=src}}
  else{img.removeAttribute('src');img.hidden=true}
}
async function fetchProducts(){
  if(!authorized)return;
  const {data,error}=await client.from('products').select('*').order('id');
  if(error){notice('Não foi possível carregar os produtos.',true);return}
  if(!authorized)return;
  catalog=data||[];$('catalogList').innerHTML=catalog.map(p=>'<article class="catalog-entry"><div class="catalog-product-info"><div class="catalog-thumb product-photo" style="--pos:'+window.BRASA_IMAGES.position(p)+'" aria-hidden="true">'+window.BRASA_IMAGES.markup(p)+'</div><div class="catalog-product-copy"><strong>'+esc(p.name)+'</strong><p>'+esc(p.category)+' • '+(p.active?'Disponível':'Indisponível')+'</p></div></div><strong class="price">'+money(p.price)+'</strong><div class="catalog-actions"><button type="button" class="secondary" data-product-id="'+p.id+'">Editar</button><button type="button" class="danger-outline" data-delete-product="'+p.id+'" aria-label="Excluir '+esc(p.name)+'">Excluir</button></div></article>').join('')||'<div class="empty">Nenhum produto cadastrado.</div>';
}
const standardCategories=['Hambúrgueres','Combos','Porções','Bebidas'];
const categoryKey=name=>String(name).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
function productCategories(){
  const all=[...new Set([...standardCategories,...catalog.map(p=>p.category).filter(Boolean)])];
  return [...standardCategories,...all.filter(c=>!standardCategories.includes(c)).sort((a,b)=>a.localeCompare(b,'pt-BR'))];
}
function refreshCategorySelect(selected){
  const list=[...new Set([...productCategories(),...(selected?[selected]:[])])];
  $('productCategory').innerHTML=list.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('')+'<option value="__new__">+ Nova categoria</option>';
  $('productCategory').value=selected||standardCategories[0];
  $('newCategoryName').value='';$('newCategoryName').setCustomValidity('');toggleNewCategory();
}
function toggleNewCategory(){
  const custom=$('productCategory').value==='__new__';
  $('newCategoryField').hidden=!custom;$('newCategoryName').required=custom;
  $('newCategoryName').setCustomValidity('');
  if(custom)$('newCategoryName').focus();
}
$('productCategory').addEventListener('change',toggleNewCategory);
$('newCategoryName').addEventListener('input',()=>{$('newCategoryName').setCustomValidity('');productError()});
function selectedProductCategory(){
  if($('productCategory').value!=='__new__')return $('productCategory').value;
  const input=$('newCategoryName'),value=input.value.trim().replace(/\s+/g,' ');
  if(value.length<2||value.length>40||!/[\p{L}\p{N}]/u.test(value)||['todos','__new__'].includes(categoryKey(value))||/[\x00-\x1f\x7f]/.test(value)){
    input.setCustomValidity('Informe um nome de categoria válido, de 2 a 40 caracteres, diferente de Todos.');input.reportValidity();return null;
  }
  return productCategories().find(c=>categoryKey(c)===categoryKey(value))||value;
}
function editProduct(p){
  if(!authorized||productSaving)return;
  editing=p?.id??null;clearFileSelection();draftPhotoPath=window.BRASA_IMAGES.validPath(p?.image_path)?p.image_path:null;
  $('editTitle').textContent=p?'Editar produto':'Novo produto';$('productName').value=p?.name||'';refreshCategorySelect(p?.category||standardCategories[0]);$('productPrice').value=p?(p.price/100).toFixed(2):'';$('productDescription').value=p?.description||'';$('productPhoto').value=p?.photo_position||1;$('productActive').checked=p?.active??true;
  productError();photoFeedback(draftPhotoPath?'Foto personalizada cadastrada.':'Foto ilustrativa selecionada.');updatePhotoPreview();$('productEditor').showModal();
}
$('newProduct').onclick=()=>editProduct(null);
$('closeEditor').onclick=()=>{if(!productSaving)$('productEditor').close()};
$('productEditor').addEventListener('cancel',e=>{if(productSaving)e.preventDefault()});
$('productEditor').addEventListener('close',()=>{clearFileSelection();draftPhotoPath=null;updatePhotoPreview()});
$('productPhoto').addEventListener('change',updatePhotoPreview);
$('productPhotoFile').addEventListener('change',()=>{
  const input=$('productPhotoFile'),file=input.files?.[0];
  releasePhotoUrl();photoFile=null;uploadedDraftPath=null;input.setCustomValidity('');productError();
  if(!file){photoFeedback();updatePhotoPreview();return}
  if(!Object.hasOwn(PHOTO_EXT,file.type)||file.size>PHOTO_LIMIT||file.size===0){
    const message='Selecione uma imagem JPG, PNG ou WebP de até 5 MB.';input.setCustomValidity(message);photoFeedback(message,true);updatePhotoPreview();return
  }
  photoFile=file;photoObjectUrl=URL.createObjectURL(file);photoFeedback('Foto selecionada. Será enviada ao salvar o produto.');updatePhotoPreview();
});
$('useIllustration').onclick=()=>{if(productSaving)return;clearFileSelection();draftPhotoPath=null;productError();photoFeedback('Será usada a foto ilustrativa selecionada.');updatePhotoPreview()};
function deleteProductError(message=''){const el=$('deleteProductError');el.textContent=message;el.hidden=!message}
function openDeleteProduct(product){
  if(!authorized||!product||productSaving||deletingProduct)return;
  deleteProductId=product.id;$('deleteProductName').textContent=product.name;deleteProductError();$('deleteProductDialog').showModal();
}
function cancelDeleteProduct(){if(!deletingProduct)$('deleteProductDialog').close()}
$('closeDeleteProduct').onclick=cancelDeleteProduct;
$('cancelDeleteProduct').onclick=cancelDeleteProduct;
$('deleteProductDialog').addEventListener('cancel',e=>{if(deletingProduct)e.preventDefault()});
$('deleteProductDialog').addEventListener('close',()=>{deleteProductId=null;deleteProductError()});
$('catalogList').addEventListener('click',e=>{
  const del=e.target.closest('[data-delete-product]');
  if(del){openDeleteProduct(catalog.find(p=>p.id===Number(del.dataset.deleteProduct)));return}
  const b=e.target.closest('[data-product-id]');if(b)editProduct(catalog.find(p=>p.id===Number(b.dataset.productId)));
});
$('deleteProductForm').addEventListener('submit',async e=>{
  e.preventDefault();if(!authorized||deletingProduct||deleteProductId===null)return;
  const id=deleteProductId,b=$('confirmDeleteProduct');deletingProduct=true;deleteProductError();b.disabled=true;b.textContent='Excluindo…';$('cancelDeleteProduct').disabled=true;$('closeDeleteProduct').disabled=true;
  try{
    const {data,error}=await client.from('products').delete().eq('id',id).select('id');
    if(error||!data?.some(p=>p.id===id))throw new Error();
    $('deleteProductDialog').close();notice('Produto excluído.');await fetchProducts();
  }catch{deleteProductError('Não foi possível excluir o produto. Atualize a lista e tente novamente.')}
  finally{deletingProduct=false;b.disabled=false;b.textContent='Excluir produto';$('cancelDeleteProduct').disabled=false;$('closeDeleteProduct').disabled=false}
});

$('editForm').addEventListener('submit',async e=>{
  e.preventDefault();if(!authorized||productSaving)return;
  const chosenCategory=selectedProductCategory();if(!chosenCategory)return;
  productSaving=true;const b=e.submitter||$('editForm').querySelector('button[type=submit]');b.disabled=true;b.textContent='Salvando produto…';productError();
  const controls=[...$('editForm').querySelectorAll('input,select,textarea,button')].filter(el=>el!==b);controls.forEach(el=>el.disabled=true);
  const payload={name:$('productName').value.trim(),category:chosenCategory,price:Math.round(Number($('productPrice').value)*100),description:$('productDescription').value.trim(),photo_position:Number($('productPhoto').value),active:$('productActive').checked,image_path:draftPhotoPath};
  try{
    if(photoFile){
      if(!uploadedDraftPath){
        b.textContent='Enviando foto…';
        const path='products/'+crypto.randomUUID()+'.'+PHOTO_EXT[photoFile.type];
        const {error}=await client.storage.from('product-images').upload(path,photoFile,{contentType:photoFile.type,cacheControl:'3600',upsert:false});
        if(error){productError('Não foi possível enviar a foto. Confira a conexão e tente novamente.');return}
        uploadedDraftPath=path;
      }
      payload.image_path=uploadedDraftPath;
    }
    if(!authorized)return;
    b.textContent='Salvando produto…';
    const q=editing===null?client.from('products').insert(payload):client.from('products').update(payload).eq('id',editing);
    const {data,error}=await q.select('id');if(error||!data?.length)throw new Error();
    $('productEditor').close();notice('Produto salvo.');await fetchProducts();
  }catch{productError('Não foi possível salvar o produto. Confira os dados e tente novamente.')}
  finally{productSaving=false;controls.forEach(el=>el.disabled=false);b.disabled=false;b.textContent='Salvar produto'}
});
async function fetchSettings(){if(!authorized)return;const {data,error}=await client.from('shop_settings').select('*').eq('id',1).single();if(error||!data){notice('Não foi possível carregar as configurações.',true);return}if(!authorized)return;$('shopOpen').checked=data.is_open;$('deliveryFee').value=(data.delivery_fee/100).toFixed(2)}
$('settingsForm').addEventListener('submit',async e=>{e.preventDefault();if(!authorized)return;const b=e.submitter;b.disabled=true;try{const {data,error}=await client.from('shop_settings').update({is_open:$('shopOpen').checked,delivery_fee:Math.round(Number($('deliveryFee').value)*100)}).eq('id',1).select('id');if(error||!data?.length)throw new Error();notice('Configurações salvas.')}catch{notice('Não foi possível salvar as configurações.',true)}finally{b.disabled=false}});
function changePage(value){if(value!=='orders'&&selectedOrderId)closeOrder(false);activeView=value;document.querySelectorAll('.admin-tabs button').forEach(b=>{b.classList.toggle('active',b.dataset.page===value);b.setAttribute('aria-pressed',String(b.dataset.page===value))});['orders','catalog','settings'].forEach(v=>{$(v+'Page').hidden=v!==value});notice('');if(value==='catalog')fetchProducts();else if(value==='settings')fetchSettings();else fetchOrders()}
document.querySelector('.admin-tabs').addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b){if(b.dataset.page==='orders'&&selectedOrderId)closeOrder(false);changePage(b.dataset.page)}});
$('refresh').onclick=()=>changePage(activeView);
if(client){client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')logoutUi()});startDashboard().catch(()=>loginError('Não foi possível conectar ao banco.'))}else loginError('A conexão não carregou. Atualize a página.');
