'use strict';
const crypto=require('node:crypto');
const {redis,send,sameOrigin,payload,limited,authConfig,cookieValue,isAdmin,adminCookie}=require('./_lib');
const push=require('./_push');
const validStatus=new Set(['novo','em contato','concluído']);
function safeEqual(a,b){
 const aa=crypto.createHash('sha256').update(a).digest();
 const bb=crypto.createHash('sha256').update(b).digest();
 return crypto.timingSafeEqual(aa,bb);
}
function actionName(req){try{return new URL(req.url,'https://cenacurta.local').searchParams.get('action')||'';}catch{return '';}}
module.exports=async function handler(req,res){
 const action=actionName(req);
 if(!sameOrigin(req))return send(res,403,{message:'Origem não autorizada.'});
 try{
  if(action==='login'&&req.method==='POST'){
   const body=payload(req,2000);
   const {password,secret}=authConfig();
   if(await limited(req,'admin-login',10,900))return send(res,429,{message:'Muitas tentativas. Tente mais tarde.'});
   if(typeof body.password!=='string'||!safeEqual(body.password,password))return send(res,401,{message:'Senha incorreta.'});
   const expires=Date.now()+12*60*60*1000;
   res.setHeader('Set-Cookie',adminCookie(cookieValue(String(expires),secret),43200));
   return send(res,200,{ok:true});
  }
  if(action==='session'&&req.method==='GET')return send(res,200,{authenticated:isAdmin(req)});
  if(!isAdmin(req))return send(res,401,{message:'Acesso restrito. Faça login.'});
  if(action==='logout'&&req.method==='POST'){
    res.setHeader('Set-Cookie',adminCookie('',0));
    return send(res,200,{ok:true});
  }
  if(action==='push-key'&&req.method==='GET')return send(res,200,{publicKey:push.publicKey()});
  if(action==='push-subscribe'&&req.method==='POST'){
    const b=payload(req,5000);
    await push.subscribe(b.subscription);
    return send(res,200,{ok:true});
  }
  if(action==='push-unsubscribe'&&req.method==='POST'){
    const b=payload(req,5000);
    await push.unsubscribe(b.endpoint);
    return send(res,200,{ok:true});
  }
  if(action==='leads'&&req.method==='GET'){
   const [ids]=await redis([['ZREVRANGE','cenacurta:leads',0,499]]);
   if(!ids?.length)return send(res,200,{leads:[]});
   const rows=await redis(ids.map(id=>['GET','cenacurta:lead:'+id]));
   const leads=rows.filter(Boolean).map(x=>{try{return JSON.parse(x);}catch{return null;}}).filter(Boolean);
   return send(res,200,{leads});
  }
  if(action==='status'&&req.method==='PATCH'){
   const b=payload(req,1200);
   if(!/^[0-9a-f-]{36}$/i.test(b.id||'')||!validStatus.has(b.status))return send(res,400,{message:'Dados inválidos.'});
   const [raw]=await redis([['GET','cenacurta:lead:'+b.id]]);
   if(!raw)return send(res,404,{message:'Contato não encontrado.'});
   const lead=JSON.parse(raw);lead.status=b.status;
   await redis([['SET','cenacurta:lead:'+b.id,JSON.stringify(lead)]]);
   return send(res,200,{ok:true});
  }
  if(action==='remove'&&req.method==='DELETE'){
   const b=payload(req,1200);
   if(!/^[0-9a-f-]{36}$/i.test(b.id||''))return send(res,400,{message:'Identificador inválido.'});
   await redis([['DEL','cenacurta:lead:'+b.id],['ZREM','cenacurta:leads',b.id]]);
   return send(res,200,{ok:true});
  }
  res.setHeader('Allow','GET, POST, PATCH, DELETE');
  return send(res,405,{message:'Operação não permitida.'});
 }catch(e){
  console.error('admin:',e.message);
  if(e.message.includes('configurado'))return send(res,503,{message:'Área administrativa ainda não configurada no servidor.'});
  if(e.message.includes('Dados'))return send(res,400,{message:e.message});
  return send(res,500,{message:'Não foi possível concluir a operação. Tente novamente.'});
 }
};
