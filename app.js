(async()=>{
const {gid,items}=await (await fetch('/config')).json()
if(!gid)return
let credential=''
const box=document.createElement('div')
box.style='display:flex;justify-content:center;gap:12px;padding-top:12px;align-items:center;flex-wrap:wrap'
document.querySelector('header').after(box)
const post=async(path,data={})=>{
const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,credential})})
if(!r.ok)throw Error()
return r.json()}
const s=document.createElement('script')
s.src='https://accounts.google.com/gsi/client'
s.onload=()=>{
google.accounts.id.initialize({client_id:gid,callback:async result=>{
credential=result.credential
try{let {email}=await post('login')
box.textContent=email
const out=document.createElement('button');out.textContent='Çıkış';out.onclick=()=>location.assign('/');box.append(out)
const id=new URLSearchParams(location.search).get('order')
if(id){const {state}=await post('status',{id})
box.append(({paid:'Ödeme doğrulandı',test:'Test ödemesi tamamlandı',failed:'Ödeme başarısız',review:'Ödeme incelemede'})[state]||'Ödeme henüz doğrulanmadı')}}
catch{credential='';box.textContent='Giriş doğrulanamadı. Sayfayı yenileyip tekrar dene.'}}})
google.accounts.id.renderButton(box,{theme:'outline',locale:'tr'})}
document.head.append(s)
})()