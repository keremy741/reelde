const express=require('express'),app=express(),env=process.env
const {OAuth2Client}=require('google-auth-library'), google=new OAuth2Client()
const {rateLimit}=require('express-rate-limit')
const db=env.DATABASE_URL?new (require('pg').Pool)({connectionString:env.DATABASE_URL}):null
const origin=env.SITE_URL||env.RENDER_EXTERNAL_URL
const gid=env.GOOGLE_CLIENT_ID||''
app.set('trust proxy',1)
app.disable('x-powered-by')
app.use(express.json({limit:'12kb'}),express.urlencoded({extended:false,limit:'12kb'}))
app.use((req,res,next)=>{res.set('X-Content-Type-Options','nosniff');res.set('X-Frame-Options','DENY');res.set('Cache-Control','no-store');next()})
app.get('/healthz',(req,res)=>res.send('ok'))
app.get('/',(req,res)=>res.type('html').send(require('fs').readFileSync('index.html','utf8').replace('</html>','<script src="/app.js"></script></html>')))
for(const f of ['models.png','app.js'])app.get('/'+f,(req,res)=>res.sendFile(__dirname+'/'+f))
const catalog=JSON.parse(env.VERIFIED_PRODUCTS||'{}')
const pay=require('./payment')
const enabled=!!(db&&gid&&origin&&pay.ready&&env.CHECKOUT_ENABLED==='yes')
app.get('/config',(req,res)=>res.json({gid,items:enabled?catalog:{}}))
app.post('/payment/callback',async(req,res)=>{if(!db||!pay.ready)return res.sendStatus(503)
await pay.callback(req.body,db);res.type('text').send('OK')})
app.use('/api',rateLimit({windowMs:60000,limit:15}),async(req,res,next)=>{
if(!gid||req.headers.origin!==origin||!req.is('application/json'))return res.sendStatus(403)
try{const t=await google.verifyIdToken({idToken:req.body.credential,audience:gid});req.user=t.getPayload()
if(!req.user.email_verified)throw Error()}catch{return res.sendStatus(401)}
next()})
app.post('/api/login',(req,res)=>res.json({email:req.user.email}))
app.post('/api/order',async(req,res)=>{
if(!enabled)return res.sendStatus(503)
const {sku,name,address,phone}=req.body
if(!Number.isInteger(sku)||sku<0||sku>5||!Object.hasOwn(catalog,sku))return res.sendStatus(400)
const item=catalog[sku]
if(![name,address,phone].every(v=>typeof v==='string'&&v.trim().length>2&&v.length<=200)||!/^05[0-9]{9}$/.test(phone)||address.length<12||!Number.isSafeInteger(item.price)||item.price<=0||item.price>10000000||!item.name||!item.stockConfirmed)return res.sendStatus(400)
res.json(await pay.begin({item,name,address,phone,email:req.user.email,uid:req.user.sub,ip:req.ip,origin,db,sku}))})
app.post('/api/status',async(req,res)=>{
if(!db)return res.sendStatus(503)
const r=await db.query('select state from reelde_orders where id=$1 and uid=$2',[req.body.id,req.user.sub])
res.json({state:r.rows[0]?.state||'unknown'})})
app.use((e,req,res,next)=>res.sendStatus(400))
async function start(){
if(db)await db.query("create table if not exists reelde_orders(id text primary key,uid text not null, amount integer not null, details jsonb not null,state text default 'pending',created timestamptz default now())")
app.listen(env.PORT||3000,'0.0.0.0')}
start().catch(()=>process.exit(1))
