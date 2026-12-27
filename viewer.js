(()=>{
'use strict'
const $=id=>document.getElementById(id),enc=new TextEncoder(),dec=new TextDecoder()
let key,items,frame,request
const progress=$('wait').querySelector('progress')
async function load(id,secret,size,signal){
 const res=await fetch('./'+id+'.bin',{signal,cache:'no-cache'})
 if(!res.ok)throw Error('network')
 let bytes
 if(!size)bytes=new Uint8Array(await res.arrayBuffer())
 else{
  const reader=res.body.getReader()
  bytes=new Uint8Array(size)
  let pos=0
  while(true){
   const {done,value}=await reader.read()
   if(done)break
   bytes.set(value,pos);pos+=value.length
   progress.value=85*pos/size
   $('wait').querySelector('p').textContent=Math.round(100*pos/size)+' %'
  }
  if(pos!==size)throw Error('network')
 }
 if(typeof secret==='string'){
  const material=await crypto.subtle.importKey('raw',enc.encode(secret),'PBKDF2',false,['deriveKey'])
  secret=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:bytes.slice(0,16),iterations:600000},material,{name:'AES-GCM',length:256},false,['decrypt'])
 }
 const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(16,28),additionalData:enc.encode(id)},secret,bytes.subarray(28))
 const data=await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 return [secret,dec.decode(data)]
}
$('help').onclick=()=>$('manual').showModal()
$('close').onclick=()=>$('manual').close()
$('peek').onclick=()=>{
 const el=$('pw')
 el.type=el.type==='password'?'text':'password'
 $('peek').setAttribute('aria-label',el.type==='password'?'Показать пароль':'Скрыть пароль')
}
$('unlock').onsubmit=async e=>{
 e.preventDefault()
 $('error').textContent=''
 $('submit').disabled=true;$('submit').firstChild.textContent='Проверяем…'
 try{
  if(!window.crypto?.subtle||!window.DecompressionStream)throw Error('unsupported')
  const [k,content]=await load('catalog',$('pw').value.trim())
  items=JSON.parse(content);key=k
  $('pw').value='';$('pw').type='password'
  $('gate').hidden=true;$('exit').hidden=$('catalog').hidden=false
  $('catalog').innerHTML='<h1>Выберите жилой комплекс</h1><p>Начните прогулку по квартире или посмотрите макет сверху.</p><div class="cards"></div>'
  items.forEach(({title,floor,info,photo},i)=>{
   const article=document.createElement('article')
   article.innerHTML=`<button class="cover" aria-label="Открыть ${title}"><img alt="" src="data:image/jpeg;base64,${photo}"><span>${floor} этаж</span></button><div class="details"><h2>${title}</h2><div class="meta">${info}</div><div class="actions"><button class="primary">Начать прогулку<svg viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></button><button class="secondary"><svg viewBox="0 0 24 24"><path d="m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5"/></svg>Макет</button></div></div>`
   article.querySelector('.primary').onclick=article.querySelector('.cover').onclick=()=>openTour(i,false)
   article.querySelector('.secondary').onclick=()=>openTour(i,true)
   $('catalog').querySelector('.cards').append(article)
  })
  window.scrollTo(0,0)
 }catch(err){
  $('error').textContent=err.name==='OperationError'?'Неверный пароль. Попробуйте ещё раз.':err.message==='unsupported'?'Откройте сайт в актуальном Safari или Chrome по HTTPS.':'Не удалось загрузить данные. Повторите попытку.'
 }finally{$('submit').disabled=false;$('submit').firstChild.textContent='Войти'}
}
function back(){
 request?.abort();request=null
 frame?.remove();frame=null
 $('wait').hidden=true
 document.body.classList.remove('inside')
}
window.onpopstate=back
$('cancel').onclick=()=>history.back()
$('exit').onclick=()=>{back();key=items=null;$('catalog').replaceChildren();location.replace(location.pathname)}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
async function openTour(i,model){
 history.pushState({tour:i},'',location.pathname+'#tour')
 request=new AbortController()
 const signal=request.signal
 $('wait').hidden=false;progress.value=0
 $('wait').querySelector('h2').textContent=items[i].title
 $('wait').querySelector('p').textContent='Загружаем квартиру…'
 document.body.classList.add('inside')
 try{
  const [,html]=await load('tour'+i,key,items[i].bytes,signal)
  if(signal.aborted)return
  progress.value=96
  $('wait').querySelector('p').textContent='Готовим модель…'
  frame=document.createElement('iframe')
  frame.title=items[i].title;frame.allowFullscreen=true
  frame.srcdoc=html.replace('<body','<body data-start="'+(model?'model':'walk')+'"')
  frame.onload=()=>{if(!signal.aborted){$('wait').hidden=true;frame.focus()}}
  document.body.append(frame)
 }catch(e){if(!signal.aborted)$('wait').querySelector('p').textContent='Не удалось открыть квартиру. Вернитесь к выбору ЖК и повторите вход.'}
}
if(location.hash)history.replaceState(null,'',location.pathname)
})()
