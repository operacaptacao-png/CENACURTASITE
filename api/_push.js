'use strict';
const crypto=require('node:crypto');
const {redis}=require('./_lib');
const INDEX='cenacurta:push:subscriptions';
const hash=endpoint=>crypto.createHash('sha256').update(endpoint).digest('hex');
const itemKey=endpoint=>'cenacurta:push:subscription:'+hash(endpoint);
function config(){
 const publicKey=process.env.CENACURTA_VAPID_PUBLIC_KEY||'';
 const privateKey=process.env.CENACURTA_VAPID_PRIVATE_KEY||'';
 const subject=process.env.CENACURTA_VAPID_SUBJECT||'';
 if(!publicKey||!privateKey||!/^mailto:[^@\s]+@[^@\s]+$|^https:\/\//.test(subject))return null;
 return {publicKey,privateKey,subject};
}
function validate(sub){
 if(!sub||typeof sub!=='object'||Array.isArray(sub))throw Error('Inscrição inválida.');
 const {endpoint,keys}=sub;
 if(typeof endpoint!=='string'||endpoint.length>2048)throw Error('Endpoint inválido.');
 let url;try{url=new URL(endpoint)}catch{throw Error('Endpoint inválido.')}
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.search.length>512)throw Error('Endpoint inválido.');
 const host=url.hostname.toLowerCase();
 const allowed=host==='fcm.googleapis.com'||host==='updates.push.services.mozilla.com'||host==='notify.windows.com'||host.endsWith('.notify.windows.com')||host==='push.apple.com'||host.endsWith('.push.apple.com');
 if(!allowed)throw Error('Serviço de push não autorizado.');
 if(!keys||typeof keys.p256dh!=='string'||typeof keys.auth!=='string'||! /^[A-Za-z0-9_-]{40,160}={0,2}$/.test(keys.p256dh)||! /^[A-Za-z0-9_-]{12,64}={0,2}$/.test(keys.auth))throw Error('Chaves inválidas.');
 return {endpoint,keys:{p256dh:keys.p256dh,auth:keys.auth}};
}
function publicKey(){const cfg=config();return cfg?cfg.publicKey:null}
async function subscribe(sub){
 if(!config())throw Error('Notificações ainda não configuradas.');
 const value=validate(sub);
 await redis([['SET',itemKey(value.endpoint),JSON.stringify(value)],['ZADD',INDEX,Date.now(),hash(value.endpoint)]]);
}
async function unsubscribe(endpoint){
 if(typeof endpoint!=='string'||endpoint.length>2048)return;
 const id=hash(endpoint);
 await redis([['DEL','cenacurta:push:subscription:'+id],['ZREM',INDEX,id]]);
}
async function notifyNewContact(){
 const cfg=config();if(!cfg)return;
 const webpush=require('web-push');
 webpush.setVapidDetails(cfg.subject,cfg.publicKey,cfg.privateKey);
 const [ids]=await redis([['ZREVRANGE',INDEX,0,29]]);
 if(!ids||!ids.length)return;
 const rows=await redis(ids.map(id=>['GET','cenacurta:push:subscription:'+id]));
 const message=JSON.stringify({kind:'new-contact'});
 await Promise.allSettled(rows.map(async(raw,i)=>{
  if(!raw)return;
  try{
   const sub=JSON.parse(raw);
   await webpush.sendNotification(sub,message,{TTL:3600,urgency:'normal'});
  }catch(error){
   if(error.statusCode===404||error.statusCode===410){
    await redis([['DEL','cenacurta:push:subscription:'+ids[i]],['ZREM',INDEX,ids[i]]]);
   }else console.error('push:',String(error.message||error).slice(0,160));
  }
 }));
}
module.exports={publicKey,subscribe,unsubscribe,notifyNewContact,validate};
