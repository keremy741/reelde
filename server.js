const express=require('express'),app=express(),env=process.env
const {OAuth2Client}=require('google-auth-library'), google=new OAuth2Client()
const {rateLimit}=require('express-rate-limit')

const origin=env.SITE_URL||env.RENDER_EXTERNAL_URL
const gid=env.GOOGLE_CLIENT_ID||''
app.set('trust proxy',1)
app.disable('x-powered-by')
app.use(express.json({limit:'12kb'}),express.urlencoded({extended:false,limit:'12kb'}))
app.use((req,res,next)=>{res.set('X-Content-Type-Options','nosniff');res.set('X-Frame-Options','DENY');res.set('Cache-Control','no-store');next()})
app.get('/healthz',(req,res)=>res.send('ok'))
app.get('/',(req,res)=>res.type('html').send(require('fs').readFileSync('index.html','utf8').replace('<title>', '<meta name="description" content="Reelde karakterlerini keşfet, videolardaki aksesuarlara benzeyen ürünleri bul."><link rel="canonical" href="https://reelde-vitrin.onrender.com/"><title>').replace('</html>','<script src="/app.js"></script></html>')))
for(const f of ['models.png','app.js'])app.get('/'+f,(req,res)=>res.sendFile(__dirname+'/'+f))
app.get('/config',(req,res)=>res.json({gid}))
app.get('/robots.txt',(req,res)=>res.type('text').send('User-agent: *\nAllow: /\nSitemap: https://reelde-vitrin.onrender.com/sitemap.xml'))
app.get('/sitemap.xml',(req,res)=>res.type('xml').send('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://reelde-vitrin.onrender.com/</loc></url></urlset>'))
app.use('/api',rateLimit({windowMs:60000,limit:15}),async(req,res,next)=>{
if(!gid||req.headers.origin!==origin||!req.is('application/json'))return res.sendStatus(403)
try{const t=await google.verifyIdToken({idToken:req.body.credential,audience:gid});req.user=t.getPayload()
if(!req.user.email_verified)throw Error()}catch{return res.sendStatus(401)}
next()})
app.post('/api/login',(req,res)=>res.json({email:req.user.email}))
require('./payment').mount(app,env,origin)
app.use((err,req,res,next)=>res.status(400).json({error:'İşlem tamamlanamadı'}))
app.listen(env.PORT||3000,'0.0.0.0')