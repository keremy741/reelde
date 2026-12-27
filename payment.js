const crypto=require('node:crypto')
const {PAYTR_ID:merchant_id,PAYTR_KEY:key,PAYTR_SALT:salt}=process.env
const test_mode=process.env.PAYTR_LIVE==='yes'?'0':'1'
exports.ready=Boolean(merchant_id&&key&&salt)
const mac=s=>crypto.createHmac('sha256',key).update(s).digest('base64')
exports.begin=async({item,name,address,phone,email,uid,ip,origin,db,sku})=>{
const id=crypto.randomBytes(16).toString('hex')
const amount=String(item.price)
const basket=Buffer.from(JSON.stringify([[item.name,(item.price/100).toFixed(2),1]])).toString('base64')
const token=mac(merchant_id+ip+id+email+amount+basket+'10TL'+test_mode+salt)
await db.query('insert into reelde_orders(id,uid,amount,details) values ($1,$2,$3,$4)',[id,uid,item.price,{sku,item,name,address,phone,email,test_mode}])
const back=origin+'/?order='+id
const body=new URLSearchParams({merchant_id,user_ip:ip,merchant_oid:id,email,payment_amount:amount,user_basket:basket,paytr_token:token,no_installment:'1',max_installment:'0',currency:'TL',test_mode,user_name:name,user_address:address,user_phone:phone,merchant_ok_url:back,merchant_fail_url:back,timeout_limit:'15',lang:'tr'})
const r=await fetch('https://www.paytr.com/odeme/api/get-token',{method:'POST',body,signal:AbortSignal.timeout(12000)})
const data=await r.json()
if(data.status!=='success'||!data.token)throw Error()
return {id,token:data.token}}
exports.callback=async({merchant_oid:id,status,total_amount:total,hash},db)=>{
if(!/^[a-f0-9]{32}$/.test(id)||!['success','failed'].includes(status)||!/^\d+$/.test(total)||typeof hash!=='string')throw Error()
const expected=Buffer.from(mac(id+salt+status+total)),actual=Buffer.from(hash)
if(actual.length!==expected.length||!crypto.timingSafeEqual(expected,actual))throw Error()
const r=await db.query("update reelde_orders set state=case when state!='pending' then state when $2='failed' then 'failed' when amount!=$3 then 'review' when details->>'test_mode'='1' then 'test' else 'paid' end where id=$1 returning state",[id,status,Number(total)])
if(!r.rows.length)throw Error()}
