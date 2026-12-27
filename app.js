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
const market=await fetch('/market').then(r=>r.json())
const money=n=>(n/100).toLocaleString('tr-TR',{style:'currency',currency:'TRY'})
const terms=document.querySelector('#terms')
terms.textContent=(market.live?'':'Önizleme · ')+'%'+market.rate/100+' komisyon satış tutarından düşülür.'
const formField=(label,key,extra='')=>'<label>'+label+'<input required name="'+key+'" '+extra+'></label>'
function openForm(title,html,action){
bodyText.innerHTML='<form class="inside"><h2></h2>'+html+'<button class="cta"></button><small role="status"></small></form>'
const f=bodyText.querySelector('form')
f.querySelector('h2').textContent=title
f.querySelector('button').textContent=action
modal.showModal();return f}
document.querySelector('#sell').onclick=()=>{
let draft={}
try{draft=JSON.parse(localStorage.reeldeDraft||'{}')}catch{}
const f=openForm('Ürün ekle',formField('Ürün adı','title','maxlength="75" minlength="3" placeholder="Örn. Kalp gözlük"')+formField('Satış fiyatı (TL)','amount','type="number" min="1" max="100000" step="0.01"')+'<output></output><small>Alıcı girdiğin fiyatı öder. Kargo ve vergi bu hesaba dahil değil. '+(market.enabled?'İlan göndermek için onaylı satıcı hesabı gerekir.':'Satıcı başvuruları henüz açılmadı. Taslak yalnızca bu tarayıcıda saklanır.')+'</small>',market.enabled?'İncelemeye gönder':'Taslağı kaydet')
const t=f.elements.namedItem('title'),p=f.elements.amount,msg=f.querySelector('small[role]')
t.value=draft.name||'';p.value=draft.amount??500
const amount=()=>Math.round(+p.value*100)
p.oninput=()=>{let n=amount(),fee=Math.round(n*market.rate/10000);f.querySelector('output').textContent=n<100||n>10000000?'1 ile 100.000 TL arasında fiyat gir.':'Komisyon '+money(fee)+' · Satıcı payı '+money(n-fee)}
p.oninput()
f.onsubmit=async e=>{e.preventDefault()
if(!market.enabled){try{localStorage.reeldeDraft=JSON.stringify({name:t.value,amount:p.value});msg.textContent='Taslak kaydedildi. Tekrar Ürün ekle’ye dokunarak düzenleyebilirsin.'}catch{msg.textContent='Tarayıcı kaydetmeye izin vermedi.'}return}
if(!credential){msg.textContent='Önce Google ile giriş yap.';return}
try{await post('list',{name:t.value,amount:amount()});msg.textContent='İlan incelemeye gönderildi.';f.querySelector('button').disabled=true}catch{msg.textContent='Satıcı onayını ve ürün bilgilerini kontrol et.'}}}
for(const item of market.items){
const b=document.createElement('button');b.className='pill';b.textContent=item.name+' · '+money(item.amount)+' · '+(market.live?'Satın al':'Test ödemesi')
document.querySelector('#offers').append(b)
b.onclick=()=>{
if(!credential){box.scrollIntoView();terms.textContent='Alışveriş için Google ile giriş yap.';return}
const f=openForm(item.name+' · '+money(item.amount),[['Ad','name'],['Soyad','surname'],['Telefon (05…)','phone'],['İl','city'],['Teslimat ve fatura adresi','address'],['iyzico için T.C. kimlik numarası','identityNumber']].map(([l,k])=>formField(l,k,'autocomplete="off" maxlength="249"')).join('')+'<small>'+(market.live?'Kimlik numarası iyzico’ya iletilir, sipariş kaydına eklenmez.':'Test ortamı. Gerçek kişisel bilgi girme.')+'</small>','iyzico ile devam et')
f.onsubmit=async e=>{e.preventDefault();const btn=f.querySelector('button');btn.disabled=true
try{const r=await post('buy',{...Object.fromEntries(new FormData(f)),listing:item.id,amount:item.amount});location.assign(r.url)}catch{f.querySelector('small[role]').textContent='Ödeme başlatılamadı. Bilgileri ve ürün fiyatını kontrol et.';btn.disabled=false}}}}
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