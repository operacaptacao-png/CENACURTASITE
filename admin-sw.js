/* Service Worker exclusivo do aplicativo administrativo. Não armazena dados de cadastros. */
'use strict';
self.addEventListener('push', event => {
 let data={};
 try{data=event.data?event.data.json():{}}catch{}
 event.waitUntil(self.registration.showNotification('CenaCurta Admin',{
  body:'Um novo cadastro foi recebido. Abra o painel para conferir.',
  icon:'/assets/admin-icon-192.png',
  badge:'/assets/admin-icon-192.png',
  tag:'cenacurta-novo-cadastro',
  renotify:true,
  data:{url:'/admin.html'}
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const clientsList=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const target=clientsList.find(client=>new URL(client.url).pathname==='/admin.html');
  if(target){await target.focus();return;}
  await self.clients.openWindow('/admin.html');
 })());
});
