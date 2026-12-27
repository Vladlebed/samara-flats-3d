const Access=(()=>{
 const text=s=>new TextEncoder().encode(s)
 const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
 const random=n=>crypto.getRandomValues(new Uint8Array(n))
 const token=n=>hex(random(n))
 const digest=async s=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',text(s))))
 const stamp={'.sv':'timestamp'}
 async function auth(password){
  const method=password?'signInWithPassword':'signUp'
  const body={returnSecureToken:true}
  if(password)Object.assign(body,{email:backend.email,password:await digest('owner:'+password)})
  const res=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:'+method+'?key='+backend.apiKey,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  const result=await res.json()
  if(!res.ok)throw Error(['INVALID_LOGIN_CREDENTIALS','INVALID_PASSWORD','EMAIL_NOT_FOUND'].includes(result.error?.message)?'password':'auth')
  return result
 }
 async function db(path,user,method='GET',data){
  const query=user?'?auth='+encodeURIComponent(user.idToken):''
  const res=await fetch(backend.databaseURL+'/'+path+'.json'+query,{method,body:data===undefined?undefined:JSON.stringify(data),cache:'no-store',referrerPolicy:'no-referrer',keepalive:method==='PUT'})
  if(!res.ok)throw Error(res.status===401||res.status===403?'denied':'network')
  return res.json()
 }
 async function derive(pw,salt){
  const material=await crypto.subtle.importKey('raw',text(pw),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,hash:'SHA-256',iterations:600000},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 }
 async function unwrap(pw,box,id){
  const data=Uint8Array.from(atob(box),c=>c.charCodeAt(0))
  const key=await derive(pw,data.slice(0,16))
  return crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(16,28),additionalData:text(id)},key,data.slice(28))
 }
 async function create(raw,title,user){
  const pw=btoa(String.fromCharCode(...random(15))).replaceAll('/','_').replaceAll('+','-').match(/.{5}/g).join('-')
  const id=await digest('pass:'+pw)
  const salt=random(16),iv=random(12)
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:text(id)},await derive(pw,salt),raw)
  const box=btoa(String.fromCharCode(...salt,...iv,...new Uint8Array(data)))
  const row=await db('passes/'+id,user,'PUT',{title,link:token(12),box,enabled:true,created:stamp})
  return {pw,id,row}
 }
 const source=location.hash.match(/^#invite=([a-f0-9]{24})$/)?.[1]||'direct'
 let attempt
 const visit=()=>db('visits/'+token(16),null,'PUT',{ts:stamp,source})
 async function login(pw){
  const id=await digest('pass:'+pw)
  const tag='tour-browser-'+id.substring(0,16)
  let browser=token(16)
  try{
   const stored=localStorage.getItem(tag)
   if(/^[a-f0-9]{32}$/.test(stored))browser=stored
  }catch{}
  const user=attempt??=await auth()
  const path='sessions/'+id+'/'+user.localId
  await db(path,user,'PUT',{ts:stamp,browser,source})
  attempt=null
  const box=await db('passes/'+id+'/box',user)
  const raw=await unwrap(pw,box,id)
  const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt'])
  try{localStorage.setItem(tag,browser)}catch{}
  return {key,opened:(tour,model)=>db(path+'/opens/'+token(16),user,'PUT',{ts:stamp,tour,mode:model?'model':'walk'})}
 }
 return {auth,db,unwrap,create,visit,login}
})()
