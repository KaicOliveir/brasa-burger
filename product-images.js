// Fotos de produto: arquivos públicos exclusivos do bucket Brasa Burger.
(() => {
  'use strict';
  const validPath=path=>typeof path==='string'&&/^products\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/.test(path);
  function url(path){
    return validPath(path)?window.BRASA_BACKEND.url.replace(/\/$/,'')+'/storage/v1/object/public/product-images/'+path:'';
  }
  function position(p){
    const n=Number(p?.photo_position||p?.id);
    const photo=Number.isInteger(n)&&n>=1&&n<=9?n:1;
    return ((photo-1)%3)*50+'% '+Math.floor((photo-1)/3)*50+'%';
  }
  function markup(p){
    const src=url(p?.image_path);
    return src?'<img class="uploaded-product-image" src="'+src+'" alt="" loading="lazy" decoding="async">':'';
  }
  // Se uma imagem personalizada falhar, a foto ilustrativa fica visível.
  document.addEventListener('error',e=>{if(e.target?.classList?.contains('uploaded-product-image'))e.target.hidden=true},true);
  window.BRASA_IMAGES={validPath,url,position,markup};
})();
