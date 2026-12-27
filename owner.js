(()=>{
'use strict'
const $=id=>document.getElementById(id)
const node=(tag,text,cls='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=text;return el}
const time=t=>new Date(t).toLocaleString('ru-RU',{timeZone:'Europe/Samara',day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'})
const url=p=>new URL('./#invite='+p.link,location.href).href
const tours=['Самара-Сити','Галактика']
const failure='Не удалось обновить данные. Проверьте соединение или войдите заново.'
let user,raw,passes={},sessions={},visits={},log=[],size=30,selected
function btn(text,click,cls=''){
 const e=node('button',text,cls);e.onclick=()=>click(e);return e
}
async function copy(button,text){
 const old=button.textContent
 try{await navigator.clipboard.writeText(text);button.textContent='Скопировано';setTimeout(()=>button.textContent=old,1600)}
 catch{prompt('Скопируйте текст',text)}
}
function drawLog(){
 const out=$('history'),id=$('filter').value
 const list=log.filter(e=>!id||e.id===id)
 out.replaceChildren()
 for(const e of list.slice(0,size)){
  const el=node('div','','event')
  el.append(node('span',time(e.ts)),node('strong',passes[e.id]?.title||'Общая ссылка'),node('span',e.action),node('span',e.note))
  out.append(el)
 }
 if(!list.length)out.append(node('div','Пока нет событий','event'))
 $('more').hidden=list.length<=size
}
function draw(){
 const since=+$('period').value?Date.now()-86400000*+$('period').value:0
 const ids=Object.keys(passes).sort((a,b)=>passes[b].created-passes[a].created)
 const byLink=new Map(ids.map(id=>[passes[id].link,id]))
 const clicks=Object.values(visits).filter(v=>v.ts>=since)
 log=clicks.map(v=>({id:byLink.get(v.source),ts:v.ts,action:'Переход по ссылке',note:byLink.has(v.source)?'Персональная ссылка':'Общая ссылка'}))
 let total=0,opens=[0,0],flagged=0
 const filter=$('filter'),choice=filter.value
 filter.replaceChildren(new Option('Все пароли',''))
 $('passes').replaceChildren()
 for(const id of ids){
  const row=passes[id],all=Object.values(sessions[id]||{}).sort((a,b)=>a.ts-b.ts)
  const browsers=[...new Set(all.map(s=>s.browser))]
  const seen=new Set(),counts=[0,0]
  let logins=0,cross=false,last=0
  for(const s of all){
   const b='Браузер '+(1+browsers.indexOf(s.browser)),other=byLink.get(s.source)
   const mismatch=other&&other!==id
   if(s.ts>=since){
    seen.add(s.browser);logins++;total++;last=Math.max(last,s.ts)
    if(mismatch)cross=true
    const note=mismatch?' · Ссылка «'+passes[other].title+'»':other?' · Своя ссылка':' · Общая ссылка'
    log.push({id,ts:s.ts,action:'Вход',note:b+note})
   }
   for(const e of Object.values(s.opens||{}))if(e.ts>=since){
    seen.add(s.browser);counts[e.tour]++;opens[e.tour]++;last=Math.max(last,e.ts)
    log.push({id,ts:e.ts,action:tours[e.tour],note:b+(e.mode==='model'?' · Макет':' · Прогулка')})
   }
  }
  filter.add(new Option(row.title,id))
  const card=node('div','','pass'),title=node('div',''),name=node('div',row.title,'name')
  title.append(name,node('span',row.enabled?'Активен':'Отключён',row.enabled?'badge':'badge off'))
  if(seen.size>1||cross)flagged++
  if(seen.size>1)title.append(node('span','Несколько браузеров','badge warn'))
  if(cross)title.append(node('span','Чужая ссылка','badge warn'))
  title.append(node('div','Создан '+time(row.created),'last'))
  const details=node('div',''),stats=node('div','','stats')
  for(const [label,n] of [['Переходы',clicks.filter(c=>c.source===row.link).length],['Входы',logins],['Открытия',counts[0]+counts[1]],['Браузеры',seen.size]]){
   const d=node('div','');d.append(node('strong',n),node('span',label));stats.append(d)
  }
  details.append(stats,node('div','Самара-Сити · '+counts[0]+'　Галактика · '+counts[1],'last'),node('div',last?'Последний доступ '+time(last):'Нет входов за период','last'))
  const actions=node('div','','actions')
  actions.append(btn('Ссылка',e=>copy(e,url(row))),btn('История',()=>{filter.value=id;size=30;drawLog();filter.scrollIntoView({block:'center',behavior:'smooth'})}),
    btn(row.enabled?'Отключить':'Включить',()=>{
     if(!row.enabled)return toggle(id,true)
     selected=id;$('question').textContent='Пароль «'+row.title+'» перестанет открывать новые туры. История сохранится.'
     $('confirm').showModal()
    },row.enabled?'':'resume'))
  card.append(title,details,actions);$('passes').append(card)
 }
 $('metrics').replaceChildren()
 for(const [label,n,note] of [['Переходы',clicks.length,'Все загрузки страницы'],['Входы',total,'По паролям'],['Открытия',opens[0]+opens[1],'Прогулки и макеты'],['Стоит проверить',flagged,'Пароли с отметками']]){
  const el=node('div',label,'metric');el.append(node('strong',n),node('small',note));$('metrics').append(el)
 }
 if(passes[choice])filter.value=choice
 log.sort((a,b)=>b.ts-a.ts);drawLog()
}
async function refresh(){
 $('refresh').disabled=true;$('message').textContent=''
 try{
  const data=await Access.db('',user)
  passes=data.passes||{};sessions=data.sessions||{};visits=data.visits||{}
  $('updated').textContent='Обновлено '+time(Date.now())
  draw()
 }catch{$('message').textContent=failure}finally{$('refresh').disabled=false}
}
$('signin').onsubmit=async e=>{
 e.preventDefault();$('submit').disabled=true;$('error').textContent=''
 try{
  const pw=$('password').value.trim()
  const u=await Access.auth(pw)
  const box=await Access.db('vault',u)
  raw=await Access.unwrap(pw,box,'owner')
  user=u;$('password').value=''
  $('gate').hidden=true;$('dashboard').hidden=$('leave').hidden=false
  await refresh()
 }catch(err){$('error').textContent=err.message==='password'||err.message==='denied'?'Неверный пароль владельца.':failure}
 finally{$('submit').disabled=false}
}
async function toggle(id,enabled){
 try{
  await Access.db('passes/'+id+'/enabled',user,'PUT',enabled)
  passes[id].enabled=enabled;draw();$('message').textContent=''
 }catch{$('message').textContent=failure}
}
$('disable').onclick=()=>{$('confirm').close();toggle(selected,false)}
$('period').onchange=()=>{size=30;draw()}
$('filter').onchange=()=>{size=30;drawLog()}
$('more').onclick=()=>{size+=30;drawLog()}
$('refresh').onclick=refresh
$('new').onclick=()=>{
 $('create').reset();$('bad').textContent='';$('result').hidden=true
 $('create').hidden=false;$('issue').showModal();$('title').focus()
}
$('create').onsubmit=async e=>{
 e.preventDefault();const title=$('title').value.trim()
 if(!title||Object.values(passes).some(p=>p.title.toLowerCase()===title.toLowerCase())){$('bad').textContent='Выберите другую метку.';return}
 const submit=$('create').querySelector('button');submit.disabled=true
 try{
  const {pw,id,row}=await Access.create(raw,title,user)
  passes[id]=row
  $('code').value=pw;$('url').value=url(row);$('create').hidden=true;$('result').hidden=false;draw()
 }catch{$('bad').textContent=failure}
 finally{submit.disabled=false}
}
$('issue').onclose=()=>{$('code').value='';$('url').value=''}
for(const b of document.querySelectorAll('.close'))b.onclick=()=>b.closest('dialog').close()
for(const b of document.querySelectorAll('[data-copy]'))b.onclick=()=>copy(b,$(b.dataset.copy).value)
$('both').onclick=()=>copy($('both'),'Квартиры в 3D\n'+$('url').value+'\nПароль для входа — '+$('code').value)
$('leave').onclick=()=>{user=raw=null;location.reload()}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
})()
