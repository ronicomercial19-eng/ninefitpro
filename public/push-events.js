// Imported by the generated Workbox worker; never replace that worker at runtime.
const notificationTarget = value => {
 try { const target = new URL(value || '/9fit/notificacoes',self.location.origin); return target.origin === self.location.origin && target.pathname.startsWith('/9fit/') ? target.href : new URL('/9fit/notificacoes',self.location.origin).href; }
 catch { return new URL('/9fit/notificacoes',self.location.origin).href; }
};
self.addEventListener('push',event=>{
 let data={};try{data=event.data?.json()||{}}catch{}
 event.waitUntil(self.registration.showNotification(typeof data.title==='string'?data.title.slice(0,150):'9FIT',{
  body:typeof data.body==='string'?data.body.slice(0,1000):'Você tem uma nova notificação.',
  icon:'/icons/icon-192.png',badge:'/icons/icon-192.png',data:{url:notificationTarget(data.url)}
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();const target=notificationTarget(event.notification.data?.url);
 event.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(async windows=>{
  const current=windows.find(w=>w.url===target) || windows.find(w=>{
   try { return new URL(w.url).origin===self.location.origin && new URL(w.url).pathname === '/9fit/notificacoes'; }
   catch { return false; }
  });
  if(current){
   try {
    const destination=current.url===target ? current : await current.navigate(target);
    if(destination)return destination.focus();
   } catch {}
  }
  return clients.openWindow(target);
 }));
});

self.addEventListener('pushsubscriptionchange',event=>{
 // Re-subscribe with the same key; the app re-links the rotated endpoint
 // to the signed-in account on next open (usePushNotifications).
 const key=event.oldSubscription?.options?.applicationServerKey;
 if(!key)return;
 event.waitUntil(self.registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key}).catch(()=>{}));
});
