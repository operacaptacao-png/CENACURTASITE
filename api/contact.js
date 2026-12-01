'use strict';
const crypto=require('node:crypto');
const {redis,send,sameOrigin,payload,limited}=require('./_lib');
const {notifyNewContact}=require('./_push');
const subjects=new Set(['Projeto audiovisual','Publicidade e conteúdo','Documentário ou filme','Parceria artística','Outro assunto']);
const clean=(x,n)=>typeof x==='string'?x.trim().slice(0,n):'';
module.exports=async function handler(req,res){
 if(req.method!=='POST'){res.setHeader('Allow','POST');return send(res,405,{message:'Método não permitido.'});}
 if(!sameOrigin(req))return send(res,403,{message:'Origem não autorizada.'});
 try{
  const body=payload(req);
  if(body.website)return send(res,200,{ok:true});
  const name=clean(body.name,120), email=clean(body.email,180), phone=clean(body.phone,30),message=clean(body.message,2000);
  const subject=subjects.has(body.subject)?body.subject:'Outro assunto';
  if(name.length<2||!/^\S+@\S+\.\S+$/.test(email)||message.length<10||body.consent!==true)
   return send(res,400,{message:'Preencha nome, e-mail e mensagem e confirme a autorização de contato.'});
  if(await limited(req,'contact',5,900))return send(res,429,{message:'Muitas tentativas. Tente novamente mais tarde.'});
  const id=crypto.randomUUID();
  const now=new Date().toISOString();
  const lead={id,name,email,phone,subject,message,createdAt:now,status:'novo'};
  await redis([['SET','cenacurta:lead:'+id,JSON.stringify(lead)],['ZADD','cenacurta:leads',Date.now(),id]]);
  // O cadastro foi persistido; uma falha de push nunca impede o envio.
  try{await notifyNewContact();}catch(e){console.error('push notify:',e.message);}
  return send(res,201,{ok:true});
 }catch(e){
  if(e.message.startsWith('Dados'))return send(res,400,{message:e.message});
  console.error('contact:',e.message);
  return send(res,503,{message:'O formulário ainda não está disponível. Entre em contato pelo WhatsApp.'});
 }
};
