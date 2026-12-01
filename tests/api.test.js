'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const contact = require('../api/contact');
const admin = require('../api/admin');
process.env.UPSTASH_REDIS_REST_URL = 'https://example-redis.test';
process.env.UPSTASH_REDIS_REST_TOKEN = 'test-redis-token';
process.env.CENACURTA_ADMIN_PASSWORD = 'senha_de_testes_valida_muito_longa';
process.env.CENACURTA_SESSION_SECRET = 'segredo-local-testes-nao-publicar-' + 'x'.repeat(40);
const values = new Map(), sorted = new Map();
function response(){return {statusCode:200,headers:{},payload:null,setHeader(k,v){this.headers[k.toLowerCase()]=v;},status(code){this.statusCode=code;return this;},json(data){this.payload=data;return this;}};}
function req(method,url,body={},cookie=''){return {method,url,body,headers:{host:'cenacurta.test',origin:'https://cenacurta.test',cookie},socket:{remoteAddress:'127.0.0.1'}};}
const originalFetch=global.fetch;
global.fetch=async(url,options)=>{
 assert.equal(url,'https://example-redis.test/pipeline');
 assert.equal(options.headers.Authorization,'Bearer test-redis-token');
 const commands=JSON.parse(options.body);
 const answer=commands.map(([op,...a])=>{
 let result=null;
 if(op==='INCR'){result=Number(values.get(a[0])||0)+1;values.set(a[0],String(result));}
 else if(op==='EXPIRE'){result=1;}
 else if(op==='SET'){values.set(a[0],a[1]);result='OK';}
 else if(op==='GET'){result=values.get(a[0])||null;}
 else if(op==='ZADD'){let x=sorted.get(a[0])||new Map();x.set(a[2],Number(a[1]));sorted.set(a[0],x);result=1;}
 else if(op==='ZREVRANGE'){let x=sorted.get(a[0])||new Map();result=[...x].sort((v,w)=>w[1]-v[1]).slice(a[1],a[2]+1).map(v=>v[0]);}
 else if(op==='ZREM'){result=sorted.get(a[0])?.delete(a[1])?1:0;}
 else if(op==='DEL'){result=values.delete(a[0])?1:0;}
 else throw Error('Unexpected Redis operation '+op);
 return {result};
 });
 return {ok:true,json:async()=>answer};
};
test.after(()=>{global.fetch=originalFetch;});
test('public form rejects incomplete and foreign-origin requests',async()=>{
 let r=response();await contact(req('POST','/api/contact',{name:'A',email:'invalid',message:'oi'}),r);assert.equal(r.statusCode,400);
 r=response();const q=req('POST','/api/contact',{name:'Maria',email:'maria@test.com',message:'Gostaria de conversar sobre um projeto e equipe.',consent:true});q.headers.origin='https://outro-site.test';await contact(q,r);assert.equal(r.statusCode,403);
});
test('form stores contact but denies unauthorized admin access',async()=>{
 let r=response();await contact(req('POST','/api/contact',{name:'Maria de Teste',email:'maria@exemplo.com',phone:'75999999999',subject:'Projeto audiovisual',message:'Quero conversar sobre uma produção e orçamentos.',consent:true}),r);assert.equal(r.statusCode,201);
 r=response();await admin(req('GET','/api/admin?action=leads'),r);assert.equal(r.statusCode,401);
});
test('admin login lists, updates and deletes leads',async()=>{
 let r=response();await admin(req('POST','/api/admin?action=login',{password:'senha_errada'}),r);assert.equal(r.statusCode,401);
 r=response();await admin(req('POST','/api/admin?action=login',{password:process.env.CENACURTA_ADMIN_PASSWORD}),r);assert.equal(r.statusCode,200);assert.match(r.headers['set-cookie'],/HttpOnly/);
 const cookie=r.headers['set-cookie'].split(';')[0];
 r=response();await admin(req('GET','/api/admin?action=session',{},cookie),r);assert.equal(r.payload.authenticated,true);
 r=response();await admin(req('GET','/api/admin?action=leads',{},cookie),r);assert.equal(r.payload.leads.length,1);
 const id=r.payload.leads[0].id;
 r=response();await admin(req('PATCH','/api/admin?action=status',{id,status:'em contato'},cookie),r);assert.equal(r.statusCode,200);
 r=response();await admin(req('GET','/api/admin?action=leads',{},cookie),r);assert.equal(r.payload.leads[0].status,'em contato');
 r=response();await admin(req('DELETE','/api/admin?action=remove',{id},cookie),r);assert.equal(r.statusCode,200);
 r=response();await admin(req('GET','/api/admin?action=leads',{},cookie),r);assert.equal(r.payload.leads.length,0);
});

test('push subscription requires login and validated service endpoint',async()=>{
 const push=require('../api/_push');
 assert.throws(()=>push.validate({endpoint:'https://127.0.0.1/private',keys:{p256dh:'a'.repeat(87),auth:'b'.repeat(22)}}),/não autorizado/);
 let result=response();
 await admin(req('GET','/api/admin?action=push-key'),result);
 assert.equal(result.statusCode,401);
 result=response();
 await admin(req('POST','/api/admin?action=push-subscribe',{subscription:{}}),result);
 assert.equal(result.statusCode,401);
 result=response();
 await admin(req('POST','/api/admin?action=login',{password:process.env.CENACURTA_ADMIN_PASSWORD}),result);
 const cookie=result.headers['set-cookie'].split(';')[0];
 result=response();
 await admin(req('GET','/api/admin?action=push-key',{},cookie),result);
 assert.equal(result.statusCode,200);
 assert.equal(result.payload.publicKey,null);
 process.env.CENACURTA_VAPID_PUBLIC_KEY='test-public-key';
 process.env.CENACURTA_VAPID_PRIVATE_KEY='test-private-key';
 process.env.CENACURTA_VAPID_SUBJECT='mailto:admin@example.com';
 const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/test-push',keys:{p256dh:'a'.repeat(87),auth:'b'.repeat(22)}};
 result=response();
 await admin(req('POST','/api/admin?action=push-subscribe',{subscription},cookie),result);
 assert.equal(result.statusCode,200);
 result=response();
 await admin(req('POST','/api/admin?action=push-unsubscribe',{endpoint:subscription.endpoint},cookie),result);
 assert.equal(result.statusCode,200);
 delete process.env.CENACURTA_VAPID_PUBLIC_KEY;
 delete process.env.CENACURTA_VAPID_PRIVATE_KEY;
 delete process.env.CENACURTA_VAPID_SUBJECT;
});
