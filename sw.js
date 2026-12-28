const storeName='diplom-offline-v1'
const root=self.registration.scope
const page=new URL('index.html',root).href
const assets=['manifest.webmanifest','192.png','512.png','180.png','drawings.png'].map(x=>new URL(x,root).href)
async function version(response){
 if(!response?.ok||response.redirected)return ''
 const html=await response.clone().text()
 return html.includes('diplom.group.v1')&&html.trimEnd().endsWith('</html>')&&html.match(/const release='(\d+\.\d+\.\d+)'/)?.[1]||''
}
async function request(url){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000)
 try{
 const res=await fetch(url,{cache:'no-store',signal:controller.signal})
 if(!res.ok||res.redirected)throw Error('offline')
 return res
 }finally{clearTimeout(timer)}
}
async function refresh(cache,expected){
 const response=await request(page),next=await version(response)
 if(!next||expected&&expected!==next)throw Error('Invalid release')
 const old=await version(await cache.match(page))
 if(old&&next.localeCompare(old,'en',{numeric:true})<0)throw Error('Older release')
 await cache.put(page,response.clone())
 return response
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(storeName)
 await refresh(cache)
 await self.skipWaiting()
})()))
async function asset(cache,url){
 const saved=await cache.match(url)
 if(saved)return saved
 const res=await request(url)
 if(!res.headers.get('content-type')?.includes('text/html'))await cache.put(url,res.clone()).catch(()=>{})
 return res
}
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await self.clients.claim()
 const cache=await caches.open(storeName)
 await Promise.allSettled(assets.map(url=>asset(cache,url)))
})()))
self.addEventListener('message',event=>{
 if(event.data!=='offline-status'||!event.ports[0])return
 event.waitUntil(caches.open(storeName).then(c=>c.match(page)).then(version).then(v=>event.ports[0].postMessage(v)).catch(()=>event.ports[0].postMessage('')))
})
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url),path=u.origin+u.pathname
 if(req.method!=='GET'||u.origin!==self.location.origin)return
 if(path===root||path===page){
 event.respondWith((async()=>{
 const cache=await caches.open(storeName).catch(()=>null)
 if(!cache)return fetch(req)
 const expected=u.searchParams.get('diplom-update')
 if(path===page&&req.mode!=='navigate'&&(expected||req.cache==='reload')){
 try{return await refresh(cache,expected)}catch{return Response.error()}
 }
 const hit=await cache.match(page).catch(()=>null)
 if(hit)return hit
 try{return await refresh(cache)}catch{return fetch(req)}
 })())
 }else if(assets.includes(path)){
 event.respondWith(caches.open(storeName).then(c=>asset(c,path)).catch(()=>Response.error()))
 }
})
