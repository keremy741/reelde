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
const preview=checkout,oldDetail=detail
detail=i=>{oldDetail(i);if(items[i]?.stockConfirmed)bodyText.querySelector('button.cta').textContent='Satın al'}
checkout=i=>{
const item=items[i]
if(!item?.stockConfirmed)return preview(i)
if(!credential){modal.close();box.scrollIntoView();return}
bodyText.innerHTML='<form class="inside"><h2></h2><p>1 adet · Teslimat dahil</p><label>Ad soyad<input name="buyer" required maxlength="60" minlength="3"></label><label>Telefon<input name="phone" type="tel" placeholder="05XXXXXXXXX" pattern="05[0-9]{9}" required></label><label>Adres<textarea name="address" required minlength="12" maxlength="200"></textarea></label><button class="cta">PayTR ile devam et</button><small role="status"></small></form>'
const f=bodyText.querySelector('form')
f.querySelector('h2').textContent=item.name+' · '+(item.price/100).toFixed(2)+' TL'
f.onsubmit=async e=>{e.preventDefault()
const b=f.querySelector('button');b.disabled=true
try{const {token}=await post('order',{sku:i,name:f.elements.buyer.value,address:f.elements.address.value,phone:f.elements.phone.value})
const frame=document.createElement('iframe');frame.title='PayTR';frame.src='https://www.paytr.com/odeme/guvenli/'+encodeURIComponent(token);frame.style='margin-top:50px;width:100%;height:75vh;border:none';bodyText.replaceChildren(frame)}
catch{b.disabled=false;f.querySelector('small').textContent='Ödeme ekranı açılamadı. Girişini ve bilgilerini kontrol et.'}}
}
})()