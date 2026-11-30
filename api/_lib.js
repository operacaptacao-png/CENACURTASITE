'use strict';
const crypto=require('node:crypto');
function config(){
 const url=process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
 const token=process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
 if(!url||!token)throw new Error('Armazenamento de contatos ainda não configurado.');
 return {url:url.replace(/\/$/,''),token};
}
async function redis(commands){
 const {url,token}=config();
 if(!Array.isArray(commands)||!commands.length)throw Error('Operação inválida');
 const response=await fetch(url+'/pipeline',{
   method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify(commands),signal:AbortSignal.timeout(8000)
 });
 if(!response.ok)throw new Error('Falha ao acessar armazenamento');
 const body=await response.json();
 if(!Array.isArray(body)||body.length!==commands.length||body.some(r=>r.error))throw new Error('Erro no armazenamento');
 return body.map(r=>r.result);
}
function send(res,status,payload){
 res.setHeader('Content-Type','application/json; charset=utf-8');
 res.setHeader('Cache-Control','no-store, max-age=0');
 res.setHeader('X-Content-Type-Options','nosniff');
 return res.status(status).json(payload);
}
function sameOrigin(req){
 const origin=req.headers.origin;
 if(!origin)return true;
 try{return new URL(origin).host === (req.headers['x-forwarded-host']||req.headers.host);}catch{return false;}
}
function payload(req,maxBytes=9500){
 const original=req.body;
 if(typeof original==='string'&&Buffer.byteLength(original)>maxBytes)throw Error('Dados enviados excedem o tamanho permitido.');
 const data=typeof original==='string'?JSON.parse(original||'{}'):(original||{});
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Dados inválidos.');
 if(Buffer.byteLength(JSON.stringify(data))>maxBytes)throw Error('Dados enviados excedem o tamanho permitido.');
 return data;
}
function rateKey(req,purpose){
 const ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||req.socket?.remoteAddress||'anon').split(',')[0].trim();
 const hashed=crypto.createHash('sha256').update(ip).digest('hex').slice(0,24);
 return `cenacurta:rate:${purpose}:${hashed}`;
}
async function limited(req,purpose,max,windowSeconds){
 const key=rateKey(req,purpose);
 const [num]=await redis([['INCR',key],['EXPIRE',key,windowSeconds]]);
 return Number(num)>max;
}
function authConfig(){
 const password=process.env.CENACURTA_ADMIN_PASSWORD||'';
 const secret=process.env.CENACURTA_SESSION_SECRET||'';
 if(password.length<12||secret.length<32)throw Error('Acesso administrativo não configurado.');
 return {password,secret};
}
function cookieValue(exp,secret){
 const hmac=crypto.createHmac('sha256',secret).update('cenacurta-admin:'+exp).digest('hex');
 return exp+'.'+hmac;
}
function isAdmin(req){
 try{
  const {secret}=authConfig();
  const cookies=(req.headers.cookie||'').split(';').map(x=>x.trim());
  const cc=cookies.find(x=>x.startsWith('cc_admin='));
  if(!cc)return false;
  const value=decodeURIComponent(cc.slice('cc_admin='.length));
  const [expiry,sig,...extra]=value.split('.');
  if(extra.length||!/^[0-9]{13}$/.test(expiry)||Number(expiry)<Date.now()||!/^[0-9a-f]{64}$/.test(sig))return false;
  return crypto.timingSafeEqual(Buffer.from(sig,'hex'),Buffer.from(cookieValue(expiry,secret).split('.')[1],'hex'));
 }catch{return false;}
}
function adminCookie(value,maxAge){
 const secure=process.env.VERCEL||process.env.NODE_ENV==='production'?'; Secure':'';
 return `cc_admin=${value}; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=${maxAge}${secure}`;
}
module.exports={redis,send,sameOrigin,payload,limited,authConfig,cookieValue,isAdmin,adminCookie};
