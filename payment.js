const crypto=require('node:crypto')
function split(price,bps){
if(!Number.isSafeInteger(price)||price<100||price>10000000||!Number.isInteger(bps)||bps<0||bps>5000)throw Error()
const fee=Math.round(price*bps/10000)
return {price,fee,seller:price-fee}}
function valid(r,o){
const item=r.itemTransactions?.[0]
return r.status==='success'&&r.paymentStatus==='SUCCESS'&&r.fraudStatus===1&&r.basketId===o.id&&r.currency==='TRY'&&Math.round(+r.paidPrice*100)===o.amount&&r.itemTransactions?.length===1&&item?.itemId===o.listing&&Math.round(+item.subMerchantPrice*100)===o.share&&!!item.paymentTransactionId}
function mount(app,env,origin){
const rate=Number(env.COMMISSION_BPS||1000),live=env.IYZI_MODE==='live'
split(100,rate)
const db=env.DATABASE_URL?new (require('pg').Pool)({connectionString:env.DATABASE_URL}):null
const active=!!(db&&env.IYZI_API_KEY&&env.IYZI_SECRET&&env.MARKET_READY==='yes'&&(!live||env.COMMISSION_BPS))
const ready=db?db.query(`CREATE TABLE IF NOT EXISTS sellers(uid text primary key, merchant text unique not null, approved boolean default false);
CREATE TABLE IF NOT EXISTS listings(id text primary key,uid text references sellers,name text,amount integer,state text default 'pending');
CREATE TABLE IF NOT EXISTS orders(id text primary key,listing text references listings, buyer text, amount integer,share integer,delivery jsonb,token text unique,txn text unique,state text default 'pending',created timestamptz default now());`).then(()=>true).catch(()=>false):Promise.resolve(false)
async function api(path,payload){
const random=crypto.randomBytes(16).toString('hex'),body=JSON.stringify(payload)
const sig=crypto.createHmac('sha256',env.IYZI_SECRET).update(random+path+body).digest('hex')
const auth=Buffer.from('apiKey:'+env.IYZI_API_KEY+'&randomKey:'+random+'&signature:'+sig).toString('base64')
const r=await fetch((live?'https://api.iyzipay.com':'https://sandbox-api.iyzipay.com')+path,{method:'POST',headers:{'Content-Type':'application/json','x-iyzi-rnd':random,Authorization:'IYZWSv2 '+auth},body,signal:AbortSignal.timeout(15000)})
if(!r.ok)throw Error()
return r.json()}
const select="select l.id,l.name,l.amount,l.uid,s.merchant from listings l join sellers s on l.uid=s.uid where s.approved and l.state='active'"
app.get('/market',async(req,res)=>{
const enabled=active&&await ready
res.json({rate,enabled,live:enabled&&live,items:enabled?(await db.query('select id,name,amount from ('+select+') as products limit 100')).rows:[]})})
app.post('/api/list',async(req,res)=>{
if(!await ready)return res.sendStatus(503)
const {name,amount}=req.body
if(typeof name!=='string'||name.trim().length<3||name.length>75)return res.sendStatus(400)
split(amount,rate)
const r=await db.query('insert into listings(id,uid,name,amount) select $1,uid,$3,$4 from sellers where uid=$2 and approved returning id',[crypto.randomUUID(),req.user.sub,name.trim(),amount])
if(!r.rowCount)return res.sendStatus(403)
res.json({pending:true})})
app.post('/api/buy',async(req,res)=>{
if(!active||!await ready)return res.sendStatus(503)
const {listing,name,surname,phone,address,city,identityNumber}=req.body
if(![listing,name,surname,phone,address,city,identityNumber].every(x=>typeof x==='string'&&x.trim().length>=2&&x.length<250)||!/^05[0-9]{9}$/.test(phone)||!/^\d{11}$/.test(identityNumber)||address.length<12)return res.sendStatus(400)
const l=(await db.query(select+' and l.id=$1',[listing])).rows[0]
if(!l||l.uid===req.user.sub||l.amount!==req.body.amount)return res.sendStatus(409)
const {price,seller}=split(l.amount,rate),id=crypto.randomUUID(),money=n=>(n/100).toFixed(2)
const delivery={contactName:name+' '+surname,city,country:'Turkey',address}
await db.query('insert into orders(id,listing,buyer,amount,share,delivery) values($1,$2,$3,$4,$5,$6)',[id,l.id,req.user.sub,price,seller,{...delivery,phone}])
const r=await api('/payment/iyzipos/checkoutform/initialize/auth/ecom',{locale:'tr',conversationId:id,basketId:id,price:money(price),paidPrice:money(price),currency:'TRY',paymentGroup:'PRODUCT',enabledInstallments:[1],callbackUrl:origin+'/iyzi/callback',buyer:{id:req.user.sub,name,surname,email:req.user.email,identityNumber,gsmNumber:'+9'+phone,registrationAddress:address,city,country:'Turkey',ip:req.ip},shippingAddress:delivery,billingAddress:delivery,basketItems:[{id:l.id,name:l.name,category1:'Aksesuar',itemType:'PHYSICAL',price:money(price),subMerchantKey:l.merchant,subMerchantPrice:money(seller)}]})
if(r.status!=='success'||!r.token||!/^https:\/\/([a-z0-9-]+\.)*iyzipay\.com\//.test(r.paymentPageUrl))return res.sendStatus(502)
await db.query('update orders set token=$1 where id=$2',[r.token,id])
res.json({url:r.paymentPageUrl})})
app.post('/iyzi/callback',async(req,res)=>{
if(!db||!await ready||typeof req.body.token!=='string')return res.sendStatus(400)
const o=(await db.query('select * from orders where token=$1',[req.body.token])).rows[0]
if(!o)return res.sendStatus(404)
if(o.state==='pending'){
const r=await api('/payment/iyzipos/checkoutform/auth/ecom/detail',{locale:'tr',conversationId:o.id,token:o.token})
const success=valid(r,o)
await db.query("update orders set state=$1,txn=$2 where id=$3 and state='pending'",[success?(live?'paid':'test'):'review',success?r.itemTransactions[0].paymentTransactionId:null,o.id])}
res.redirect(303,'/?order='+o.id)})
app.post('/api/status',async(req,res)=>{
if(!db)return res.sendStatus(503)
res.json({state:(await db.query('select state from orders where id=$1 and buyer=$2',[req.body.id,req.user.sub])).rows[0]?.state||'unknown'})})
}
module.exports={split,valid,mount}