/* Analysis in the reference lap's GPS coordinate frame. No confidence scores. */
export const median=a=>quantile(a,.5);
export function quantile(a,p){if(!a.length)return null;const v=[...a].sort((a,b)=>a-b),i=(v.length-1)*p,j=Math.floor(i);return v[j]+(v[Math.min(j+1,v.length-1)]-v[j])*(i-j)}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const hasTrace=l=>l?.length>20&&l.points?.length>2&&l.points.every(p=>Number.isFinite(p[0])&&Number.isFinite(p[1])&&Number.isFinite(p[2])&&Number.isFinite(p[3])&&Number.isFinite(p[4]));
export function sampleAt(l,x,k=1){
 const p=l?.points;if(!p?.length)return null;let lo=0,hi=p.length-1;x=clamp(x,p[0][k],p[hi][k]);while(lo<hi){const m=(lo+hi)>>1;if(p[m][k]<x)lo=m+1;else hi=m}const b=p[lo],a=p[Math.max(0,lo-1)],f=b[k]===a[k]?0:clamp((x-a[k])/(b[k]-a[k]),0,1);return a.map((v,i)=>Number.isFinite(v)&&Number.isFinite(b[i])?v+(b[i]-v)*f:null)
}
export function frameOffset(a,b){if(a.id===b.id)return [0,0];if(a.demo&&b.demo)return [0,0];if(!a.gpsOrigin||!b.gpsOrigin)return null;return [(b.gpsOrigin[1]-a.gpsOrigin[1])*111320*Math.cos(a.gpsOrigin[0]*Math.PI/180),(b.gpsOrigin[0]-a.gpsOrigin[0])*111195]}
const cache=new WeakMap();
export function align(a,b,sa,sb){
 if(!hasTrace(a)||!hasTrace(b))return {ok:false,reason:'Trazada GPS no disponible'};
 let m=cache.get(a);if(!m){m=new WeakMap();cache.set(a,m)}if(m.has(b))return m.get(b);
 let ans=alignImpl(a,b,sa,sb);m.set(b,ans);return ans
}
function alignImpl(a,b,sa,sb){
 if(a===b)return {ok:true,p95:0,maxGap:0,back:0,coverage:1,start:0,end:0,offset:[0,0],matched:a.points.length,sample:f=>sampleAt(a,a.length*clamp(f,0,1))};
 const off=frameOffset(sa,sb);if(!off)return {ok:false,reason:'No se conoce el origen GPS de ambos archivos; vuelve a importarlos.'};
 if(sa.trackId!=null&&sb.trackId!=null&&sa.trackId!==sb.trackId)return {ok:false,reason:'Identificadores de circuito distintos'};
 if(Math.abs(a.length-b.length)/a.length>.12)return {ok:false,reason:'Longitudes demasiado diferentes (más del 12 %).'};
 const n=Math.max(50,Math.ceil(a.length/3)),ref=Array.from({length:n+1},(_,i)=>sampleAt(a,a.length*i/n)),dist=(p,q)=>Math.hypot(p[2]-q[2]-off[0],p[3]-q[3]-off[1]);
 const start=dist(ref[0],b.points[0]),end=dist(ref[n],b.points.at(-1));if(Math.max(start,end)>15)return {ok:false,reason:'Las líneas de salida/meta no coinciden (más de 15 m).',start,end};
 const nb=Math.max(50,Math.ceil(b.length/2.5)),window=Math.max(15,Math.ceil(n*.065)),anchors=[{x:0,p:b.points[0]}],errors=[],regress=[];let last=0;
 for(let i=1;i<nb;i++){
  const p=sampleAt(b,b.length*i/nb),x=p[2]+off[0],y=p[3]+off[1],j0=Math.max(0,Math.floor(i/nb*n)-window),j1=Math.min(n-1,Math.ceil(i/nb*n)+window);let near=null;
  for(let j=j0;j<=j1;j++){const c=ref[j],d=ref[j+1],dx=d[2]-c[2],dy=d[3]-c[3],den=dx*dx+dy*dy;if(den<1e-8)continue;const u=clamp(((x-c[2])*dx+(y-c[3])*dy)/den,0,1),err=Math.hypot(x-c[2]-u*dx,y-c[3]-u*dy),s=(j+u)*a.length/n;
   // Small progress penalty prevents jumping between close parallel sections.
   const score=err+.035*Math.abs(s-a.length*i/nb);if(!near||score<near.score)near={s,err,score}
  }
  if(!near)continue;errors.push(near.err);regress.push(Math.max(0,last-near.s));
  if(near.s>last+.03&&near.s<a.length-.03){anchors.push({x:near.s,p});last=near.s}
 }
 anchors.push({x:a.length,p:b.points.at(-1)});
 const p95=quantile(errors,.95),maxGap=Math.max(...anchors.slice(1).map((v,i)=>v.x-anchors[i].x)),back=Math.max(0,...regress),coverage=errors.length/(nb-1);
 const diagnostics={p95,maxGap,back,coverage,start,end,offset:off,matched:errors.length};
 if(p95==null||p95>12||maxGap>30||back>10||coverage<.98)return {ok:false,reason:'Correspondencia espacial insuficiente (desvío, huecos o retrocesos).',...diagnostics};
 return {ok:true,...diagnostics,sample(f){const x=clamp(f,0,1)*a.length;let lo=0,hi=anchors.length-1;while(lo<hi){const mid=(lo+hi)>>1;if(anchors[mid].x<x)lo=mid+1;else hi=mid}const q=anchors[lo],p=anchors[Math.max(0,lo-1)],u=q.x===p.x?0:(x-p.x)/(q.x-p.x);return p.p.map((v,i)=>Number.isFinite(v)&&Number.isFinite(q.p[i])?v+(q.p[i]-v)*u:null)}}
}
export const ZONE_BOUNDS=Object.freeze(Array.from({length:9},(_,i)=>i/8));
const zoneCache=new WeakMap();
export function zoneGeometry(l){
 if(!hasTrace(l))return [];
 if(zoneCache.has(l))return zoneCache.get(l);
 const zones=ZONE_BOUNDS.slice(1).map((b,i)=>{
  const a=ZONE_BOUNDS[i],start=a*l.length,end=b*l.length;
  return {i:i+1,a,b,start,end,mid:sampleAt(l,(start+end)/2),points:[sampleAt(l,start),...l.points.filter(p=>p[1]>start&&p[1]<end),sampleAt(l,end)]};
 });
 zoneCache.set(l,zones);return zones
}
export function zoneDeltas(a,alignment,bounds=ZONE_BOUNDS){
 if(!alignment?.ok)return [];return bounds.slice(1).map((b,i)=>{let f=bounds[i],p=sampleAt(a,a.length*f),q=sampleAt(a,a.length*b),u=alignment.sample(f),v=alignment.sample(b);return {i:i+1,a:f,b,delta:q[0]-p[0]-(v[0]-u[0]),l0:p[0],l1:q[0],refMs:v[0]-u[0],ms:q[0]-p[0]}})
}
export function detectCurves(l){
 if(!hasTrace(l))return [];const step=3,n=Math.max(10,Math.ceil(l.length/step)),p=Array.from({length:n+1},(_,i)=>sampleAt(l,i*l.length/n)),turn=[];
 for(let i=0;i<=n;i++){const a=p[Math.max(0,i-3)],b=p[i],c=p[Math.min(n,i+3)],u=[b[2]-a[2],b[3]-a[3]],v=[c[2]-b[2],c[3]-b[3]];turn.push(Math.hypot(...u)>2&&Math.hypot(...v)>2?Math.atan2(u[0]*v[1]-u[1]*v[0],u[0]*v[0]+u[1]*v[1]):0)}
 const raw=[];let i=0;while(i<=n){if(Math.abs(turn[i])<.12){i++;continue}let start=i,sign=Math.sign(turn[i]),sum=0;while(i<=n&&Math.abs(turn[i])>=.07&&Math.sign(turn[i])===sign){sum+=Math.abs(turn[i]);i++}if(i-start>=3&&sum>=.55)raw.push({a:Math.max(0,(start-2)/n),b:Math.min(1,(i+1)/n),dir:sign>0?'Izquierda':'Derecha'});}
 // Merge neighboring pieces of same-direction curve, avoiding overlapping zones.
 const merged=[];for(const c of raw){const last=merged.at(-1);if(last&&last.dir===c.dir&&(c.a-last.b)*l.length<12)last.b=Math.max(last.b,c.b);else{if(last&&last.b>c.a){const mid=(last.b+c.a)/2;last.b=mid;c.a=mid}merged.push(c)}}
 return merged.map((c,i)=>({...c,i:i+1}))
}
export function curveStats(l,c,sampler=f=>sampleAt(l,f*l.length)){
 const p=sampler(c.a),q=sampler(c.b);if(!p||!q)return null;const values=Array.from({length:51},(_,i)=>({f:c.a+(c.b-c.a)*i/50,p:sampler(c.a+(c.b-c.a)*i/50)})).filter(x=>x.p);if(!values.length)return null;const minimum=values.reduce((a,b)=>a.p[4]<=b.p[4]?a:b);let brakeStart=null,brakeEnd=null;const before=Math.max(0,c.a-45/l.length),window=Array.from({length:60},(_,i)=>({f:before+(minimum.f-before)*i/59,p:sampler(before+(minimum.f-before)*i/59)}));
 // Require three consecutive samples below −0.15 g; this is deceleration, not pedal use.
 let start=null;for(let i=0;i<=window.length;i++){if(i<window.length&&Number.isFinite(window[i].p[5])&&window[i].p[5]<-.15){if(start===null)start=i}else if(start!==null){const end=i-1;if(end-start>=2&&window[end].p[0]-window[start].p[0]>=150){brakeStart=window[start];brakeEnd=window[end]}start=null}}
 let recovery=null;let recStart=null;for(let i=0;i<values.length;i++){const x=values[i];if(x.f<minimum.f)continue;if(Number.isFinite(x.p[5])&&x.p[5]>.08){if(recStart===null)recStart=x;if(x.p[0]-recStart.p[0]>=150){recovery=recStart.f*l.length;break}}else recStart=null}

 return {entry:p[4],min:minimum.p[4],exit:q[4],ms:q[0]-p[0],apex:minimum.f*l.length,recovery,brakeM:brakeStart?brakeStart.f*l.length:null,brakeDistance:brakeStart&&brakeEnd?(brakeEnd.p[1]-brakeStart.p[1]):null,brakeMs:brakeStart&&brakeEnd?brakeEnd.p[0]-brakeStart.p[0]:null}
}
export function ideal(reference,rs,candidates,bounds){
 if(!hasTrace(reference))return null;const eligible=[];for(const {lap,session} of candidates){if(lap.invalid||!hasTrace(lap))continue;const al=align(reference,lap,rs,session);if(al.ok)eligible.push({lap,session,al})}
 if(!eligible.length)return null;const parts=bounds.slice(1).map((end,i)=>{let start=bounds[i];const times=eligible.map(({lap,session,al})=>({lap:lap.n,session:session.id,driver:session.driver||session.track,ms:al.sample(end)[0]-al.sample(start)[0]}));return {i:i+1,start,end,...times.reduce((a,b)=>a.ms<=b.ms?a:b)}});
 return {ms:parts.reduce((s,p)=>s+p.ms,0),parts,eligible:eligible.length,total:candidates.length}
}
export function endurance(laps,block=10){
 const valid=laps.filter(l=>!l.invalid&&Number.isFinite(l.ms)),times=valid.map(l=>l.ms),med=median(times),mad=median(times.map(t=>Math.abs(t-med))),limit=med==null?null:med+Math.max(750,3*1.4826*mad),outliers=valid.filter(l=>l.ms>limit).map(l=>l.n),clean=valid.filter(l=>!outliers.includes(l.n));
 const stats=a=>{const t=a.map(l=>l.ms),avg=t.length?t.reduce((s,v)=>s+v,0)/t.length:null;return {n:t.length,mean:avg,best:t.length?Math.min(...t):null,sigma:avg==null?null:Math.sqrt(t.reduce((s,v)=>s+(v-avg)**2,0)/t.length),median:median(t)}};
 const chunks=[];for(let i=0;i<laps.length;i+=block){const list=laps.slice(i,i+block);chunks.push({start:list[0].n,end:list.at(-1).n,...stats(list.filter(l=>!l.invalid)),outliers:list.filter(l=>outliers.includes(l.n)).length})}
 return {all:stats(valid),clean:stats(clean),outliers,limit,chunks}
}
