(()=>{
'use strict'
const $=id=>document.getElementById(id),enc=new TextEncoder(),dec=new TextDecoder()
let key,items,frame,request,session
// Count the initial page load, including an invitation fragment, once per page.
Access.visit().catch(()=>{})

const progress=$('wait').querySelector('progress')
async function load(id,secret,size,signal){
 const res=await fetch('./'+id+'.bin?v=34',{signal,cache:'no-cache'})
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
  session=await Access.login($('pw').value.trim())
  const [k,content]=await load('catalog',session.key)
  items=JSON.parse(content);key=k
  $('pw').value='';$('pw').type='password'
  $('gate').hidden=true;$('exit').hidden=$('catalog').hidden=false
  $('catalog').innerHTML='<h1>Выберите жилой комплекс</h1><p>Начните прогулку по квартире или откройте макет.</p><div class="cards"></div>'
  items.forEach(({title,floor,info,photo},i)=>{
   const article=document.createElement('article')
   article.innerHTML=`<button class="cover" aria-label="Открыть ${title}"><img alt="" src="data:image/jpeg;base64,${photo}"><span>${floor} этаж</span></button><div class="details"><h2>${title}</h2><div class="meta">${info}</div><div class="actions"><button class="primary">Начать прогулку<svg viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></button><button class="secondary"><svg viewBox="0 0 24 24"><path d="m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5"/></svg>Макет</button></div></div>`
   article.querySelector('.primary').onclick=article.querySelector('.cover').onclick=()=>openTour(i,false)
   article.querySelector('.secondary').onclick=()=>openTour(i,true)
   const places=i===0
    ? [['michurina','Мичурина'],['sun','Солнце в № 306']]
    : [['rock','Дом рока'],['stop','Остановка'],['night','Зимний вечер'],['route','От лифтов до двери']]
   const shortcuts=document.createElement('div')
   shortcuts.className='shortcuts'
   for(const [start,label] of places){
    const button=document.createElement('button')
    button.textContent=label
    button.dataset.place=start
    button.onclick=()=>openTour(i,start==='rock'||start==='stop',start)
    shortcuts.append(button)
   }
   article.querySelector('.details').append(shortcuts)
   $('catalog').querySelector('.cards').append(article)
  })
  window.scrollTo(0,0)
 }catch(err){
  $('error').textContent=err.message==='denied'||err.name==='OperationError'?'Неверный пароль или доступ отключён.':err.message==='unsupported'?'Откройте сайт в актуальном Safari или Chrome по HTTPS.':'Не удалось загрузить данные. Повторите попытку.'
 }finally{$('submit').disabled=false;$('submit').firstChild.textContent='Войти'}
}
function back(){
 request?.abort();request=null
 frame?.remove();frame=null
 $('wait').hidden=true
 document.documentElement.classList.remove('tour-open')
 document.body.classList.remove('inside')
}
window.addEventListener('tour-close',back)
// The loading screen belongs to the outer document, before the iframe is visible.
window.addEventListener('touchstart',e=>{
 if(!request||!e.cancelable||e.touches.length!==1)return
 const x=e.touches[0].clientX
 if((x<=24||x>=innerWidth-24)&&!e.target.closest('button'))e.preventDefault()
},{capture:true,passive:false})
$('cancel').onclick=back
$('exit').onclick=()=>{back();session=key=items=null;$('catalog').replaceChildren();$('catalog').hidden=$('exit').hidden=true;$('gate').hidden=false;$('pw').focus()}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
async function openTour(i,model,start=model?(i===0?'towers':'model'):'walk'){
 if(request)return
 request=new AbortController()
 const signal=request.signal
 $('wait').hidden=false;progress.value=0
 $('wait').querySelector('h2').textContent=items[i].title
 $('wait').querySelector('p').textContent=model?'Загружаем макет…':'Загружаем квартиру…'
 document.documentElement.classList.add('tour-open')
 document.body.classList.add('inside')
 try{
  const [,html]=await load('tour'+i,key,items[i].bytes,signal)
  if(signal.aborted)return
  progress.value=96
  $('wait').querySelector('p').textContent='Готовим модель…'
  frame=document.createElement('iframe')
  frame.title=items[i].title;frame.allowFullscreen=true
  frame.srcdoc=html.replace('<body','<body data-start="'+start+'"')
  const current=frame
  frame.onload=async()=>{
   if(signal.aborted)return
   const body=current.contentDocument.body
   if(!body.classList.contains('ready'))await new Promise(resolve=>{
    const observer=new MutationObserver(()=>{if(body.classList.contains('ready'))finish()})
    const timer=setTimeout(finish,30000)
    function finish(){clearTimeout(timer);observer.disconnect();resolve()}
    observer.observe(body,{attributes:true,attributeFilter:['class']})
    signal.addEventListener('abort',finish,{once:true})
   })
   if(signal.aborted)return
   if(!body.classList.contains('ready')){current.remove();$('wait').querySelector('p').textContent='Не удалось запустить 3D. Проверьте поддержку WebGL 2.';return}
   try{
    await session.opened(i,model)
    if(!signal.aborted){current.style.visibility='visible';$('wait').hidden=true;current.focus()}
   }catch(err){
    if(signal.aborted)return
    current.remove()
    $('wait').querySelector('p').textContent=err.message==='denied'?'Доступ отключён или сеанс истёк. Войдите заново.':'Нет связи с сервисом доступа. Повторите попытку.'
   }
  }
  frame.style.visibility='hidden'
  document.body.append(frame)
 }catch(e){if(!signal.aborted)$('wait').querySelector('p').textContent='Не удалось открыть квартиру. Вернитесь к выбору ЖК и повторите вход.'}
}
if(location.hash)history.replaceState(null,'',location.pathname)
})()
