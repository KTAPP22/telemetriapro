/* RCZ v1 parser — ZIP central directory, verified channel layouts. */
const byId=(files,id,kind='1',device='100')=>files.get('channel_'+kind+'_'+device+'_0_'+id+'_'+([1,2,3].includes(id)?1:0));
function lower(a,x){let l=0,r=a.length;while(l<r){let m=(l+r)>>1;if(a[m]<x)l=m+1;else r=m}return l}
function finite(v){return typeof v==='number'&&Number.isFinite(v)}
function checked(v,msg){if(!v)throw Error(msg)}
// Some iOS Safari versions implement gzip but not raw DEFLATE streams.
async function inflateZipMember(arr,crc,raw){
 checked(typeof DecompressionStream!=='undefined','Este navegador no admite descompresión. Actualiza iOS/Safari.');
 let stream,blob=new Blob([arr]);
 try{stream=new DecompressionStream('deflate-raw')}
 catch{
  // ZIP supplies the CRC32 and original size required by a gzip trailer.
  const header=new Uint8Array([31,139,8,0,0,0,0,0,0,255]),tail=new Uint8Array(8),v=new DataView(tail.buffer);
  v.setUint32(0,crc,true);v.setUint32(4,raw,true);
  blob=new Blob([header,arr,tail]);stream=new DecompressionStream('gzip');
 }
 return new Uint8Array(await new Response(blob.stream().pipeThrough(stream)).arrayBuffer())
}
export async function readRCZFile(file){
 checked(file&&file.size>0,'El archivo está vacío. Descárgalo de nuevo desde Archivos.');
 checked(file.size<100*1024*1024,'Archivo superior a 100 MB.');
 let buf;
 try{buf=await file.arrayBuffer()}catch{
  try{buf=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.onabort=()=>reject(Error('Lectura cancelada'));reader.readAsArrayBuffer(file)})}
  catch{throw Error('No se pudo leer el archivo. Comprueba que se ha descargado por completo en Archivos y vuelve a seleccionarlo.')}
 }
 return parseRCZ(buf,file.name||'sesion.rcz')
}
export async function unzip(buf){
 const u=new Uint8Array(buf),d=new DataView(buf);let p=u.length-22;
 while(p>=Math.max(0,u.length-65557)&&d.getUint32(p,true)!==0x06054b50)p--;
 checked(p>=0&&p>=u.length-65557,'El fichero no es un RCZ/ZIP válido.');
 const count=d.getUint16(p+10,true);let off=d.getUint32(p+16,true);const out=new Map();let total=0;
 checked(count<=300,'Demasiados canales en el fichero.');
 for(let i=0;i<count;i++){
  checked(off+46<=u.length&&d.getUint32(off,true)===0x02014b50,'Directorio ZIP dañado.');
  const method=d.getUint16(off+10,true),crc=d.getUint32(off+16,true),len=d.getUint32(off+20,true),raw=d.getUint32(off+24,true),nl=d.getUint16(off+28,true),xl=d.getUint16(off+30,true),cl=d.getUint16(off+32,true),local=d.getUint32(off+42,true);
  const name=new TextDecoder().decode(u.subarray(off+46,off+46+nl));off+=46+nl+xl+cl;total+=raw;
  checked(total<=160*1024*1024,'Fichero demasiado grande una vez descomprimido.');
  if(!/^(session\.json|sessionfragment\.json|trackId\.json|channel_1_\d+_0_\d+_[01])$/.test(name))continue;
  checked(local+30<=u.length&&d.getUint32(local,true)===0x04034b50,'Cabecera ZIP no válida.');
  let start=local+30+d.getUint16(local+26,true)+d.getUint16(local+28,true);
  checked(start+len<=u.length,'Canal ZIP incompleto.');
  let arr=u.slice(start,start+len);
  if(method===8){arr=await inflateZipMember(arr,crc,raw)}
  else checked(method===0,'Método de compresión ZIP no compatible.');
  checked(arr.length===raw,'Longitud de canal incorrecta.');out.set(name,arr);
 }
 return out;
}
const decode=(a,bytes)=>{if(!a)return null;checked(a.length%bytes===0,'Canal binario incompleto.');const dv=new DataView(a.buffer,a.byteOffset,a.byteLength);return Array.from({length:a.length/bytes},(_,i)=>bytes===8?Number(dv.getBigInt64(i*8,true)):dv.getInt32(i*4,true))};
const smooth=(a,i,r=5)=>{let l=Math.max(0,i-r),h=Math.min(a.length-1,i+r);return (a[h]-a[l])/(h-l||1)};
export async function parseRCZ(buffer,name='sesion.rcz'){
 checked(buffer.byteLength<100*1024*1024,'Archivo superior a 100 MB.');
 const files=await unzip(buffer);checked(files.has('session.json'),'No se encuentra session.json dentro del RCZ.');
 let s;try{s=JSON.parse(new TextDecoder().decode(files.get('session.json')))}catch{throw Error('Metadatos JSON dañados.')}
 checked(Array.isArray(s.laps)&&finite(s.firstTimestamp),'No se reconoce la estructura RCZ.');
 const laps=s.laps.filter(l=>finite(l.startTimestamp)&&finite(l.finishTimestamp)&&l.finishTimestamp>l.startTimestamp).map(l=>({n:l.number,ms:l.finishTimestamp-l.startTimestamp,start:l.startTimestamp,end:l.finishTimestamp,invalid:!!l.isInvalid,points:[]}));
 checked(laps.length,'No hay vueltas completas en este fichero.');
 let fragment={};try{fragment=JSON.parse(new TextDecoder().decode(files.get('sessionfragment.json')))}catch{}
 const device=String(fragment.primaryGpsDeviceIndex??100);
 const t=decode(byId(files,1,'1',device),8),dist=decode(byId(files,2,'1',device),8),speed=decode(byId(files,4,'1',device),4),gps=byId(files,3,'1',device),course=decode(byId(files,6,'1',device),4);
 let channels=false,note='Solo se reconocen los tiempos de vuelta de este archivo.',rate=null,origin=null;
 if(t&&dist&&speed&&gps&&t.length===dist.length&&t.length===speed.length&&gps.length===t.length*8&&t.length>10&&t.every((v,i)=>!i||v>=t[i-1])&&dist.every((v,i)=>!i||v>=dist[i-1])&&t[0]>=s.firstTimestamp-10000&&t[0]<=s.firstTimestamp+10000&&speed.every(v=>v>=0&&v<100000)){
  const g=new DataView(gps.buffer,gps.byteOffset,gps.byteLength),lat=g.getInt32(0,true)/6e6,lon=g.getInt32(4,true)/6e6;
  const avg=speed.reduce((a,b)=>a+b,0)/speed.length,distAvg=(dist.at(-1)-dist[0])/(t.at(-1)-t[0])*1000;
  if(Math.abs(lat)<=90&&Math.abs(lon)<=180&&Math.abs(avg-distAvg)<Math.max(1000,avg*.2)&&(!finite(s.firstPositionLatitude)||Math.abs(lat-s.firstPositionLatitude/6e6)<.02)){
   channels=true;rate=Math.round((t.length-1)*1000/(t.at(-1)-t[0]));origin=[lat,lon];
   let heading=null;if(course?.length===t.length&&course.every(v=>v>=0&&v<=360000)){heading=[course[0]/1000];for(let i=1;i<course.length;i++){const diff=((course[i]-course[i-1])/1000+540)%360-180;heading.push(heading[i-1]+diff)}}
   const xScale=111320*Math.cos(lat*Math.PI/180),yScale=111195;
   const xs=Array.from({length:t.length},(_,i)=>(g.getInt32(i*8+4,true)/6e6-lon)*xScale),ys=Array.from({length:t.length},(_,i)=>(g.getInt32(i*8,true)/6e6-lat)*yScale);
   const broken=new Set(),fixed=new Set();
   for(let i=0;i<t.length;i++){if(Math.abs(g.getInt32(i*8,true)/6e6)>90||Math.abs(g.getInt32(i*8+4,true)/6e6)>180)broken.add(i)}
   for(let i=1;i<t.length-1;i++){const a=Math.hypot(xs[i]-xs[i-1],ys[i]-ys[i-1]),b=Math.hypot(xs[i+1]-xs[i],ys[i+1]-ys[i]),c=Math.hypot(xs[i+1]-xs[i-1],ys[i+1]-ys[i-1]),dt=(t[i+1]-t[i-1])/1000;
    if((broken.has(i)||a>Math.max(8,3+speed[i]/1000*dt*2)&&b>Math.max(8,3+speed[i]/1000*dt*2))&&dt>0&&dt<=.4&&c<Math.max(5,3+speed[i]/1000*dt*2)&&!broken.has(i-1)&&!broken.has(i+1)){const f=(t[i]-t[i-1])/(t[i+1]-t[i-1]);xs[i]=xs[i-1]+f*(xs[i+1]-xs[i-1]);ys[i]=ys[i-1]+f*(ys[i+1]-ys[i-1]);broken.delete(i);fixed.add(i)}}
   const jumps=new Set();for(let i=1;i<t.length;i++){const dt=(t[i]-t[i-1])/1000;if(dt<=0||Math.hypot(xs[i]-xs[i-1],ys[i]-ys[i-1])>Math.max(8,4+Math.max(speed[i],speed[i-1])/1000*dt*2))jumps.add(i)}

   for(const l of laps){
    const i0=Math.max(0,lower(t,l.start)-1),i1=Math.min(t.length-1,lower(t,l.end));
    if(i1<=i0||t[i0]>l.start||t[i1]<l.end)continue;
    let gaps=0,maxGap=0,invalid=0,corrected=0;for(let i=i0;i<=i1;i++){if(i>i0){const d=t[i]-t[i-1];maxGap=Math.max(maxGap,d);if(d>500||d<=0)gaps++}if(broken.has(i)||jumps.has(i))invalid++;if(fixed.has(i))corrected++}
    l.quality={samples:i1-i0+1,maxGap,gaps,invalid,corrected,frequency:(i1-i0)*1000/(t[i1]-t[i0])};
    if(gaps||invalid)continue;
    const interpol=(a,ms)=>{let j=lower(t,ms);if(j<=0)return a[0];if(j>=t.length)return a.at(-1);let f=(ms-t[j-1])/(t[j]-t[j-1]||1);return a[j-1]+(a[j]-a[j-1])*f};
    const d0=interpol(dist,l.start),d1=interpol(dist,l.end);l.length=(d1-d0)/1000;if(l.length<20)continue;
    const point=(ms)=>{let j=Math.min(t.length-1,Math.max(1,lower(t,ms)));let f=Math.max(0,Math.min(1,(ms-t[j-1])/(t[j]-t[j-1]||1)));let coord=a=>a[j-1]*(1-f)+a[j]*f;
      let a=Math.max(0,lower(t,ms-200)),b=Math.min(t.length-1,lower(t,ms+200)),dt=(t[b]-t[a])/1000||.4;
      const sp=interpol(speed,ms)/1000, longitudinal=(speed[b]-speed[a])/1000/dt/9.80665;
      const lateral=heading?sp*(heading[b]-heading[a])*Math.PI/180/dt/9.80665:null;
      return [Math.round((ms-l.start)),Math.round((interpol(dist,ms)-d0)/10)/100,Math.round(coord(xs)*100)/100,Math.round(coord(ys)*100)/100,Math.round(sp*360)/100,Math.round(longitudinal*1000)/1000,lateral===null?null:Math.round(lateral*1000)/1000]};
    // Original timestamps and interpolated exact lap boundaries.
    l.points.push(point(l.start));for(let i=i0+1;i<=i1;i++){if(t[i]>l.start&&t[i]<l.end)l.points.push(point(t[i]))}l.points.push(point(l.end));
    const lapSpeeds=speed.slice(lower(t,l.start),lower(t,l.end)).map(v=>v*.0036);l.vmax=Math.max(...lapSpeeds,...l.points.map(p=>p[4]));l.vmin=Math.min(...lapSpeeds,...l.points.map(p=>p[4]));
   }
   note='GPS RCZ v1 con muestras originales, control de saltos y huecos; aceleraciones estimadas con ventana de 0,4 s.';
  }
 }
 const valid=laps.filter(l=>!l.invalid);checked(valid.length,'No hay vueltas válidas.');
 const best=valid.reduce((a,b)=>a.ms<=b.ms?a:b);
 return {analysisVersion:3,id:String(s.trackId??'track')+'-'+s.firstTimestamp,filename:name,track:s.trackName||'Circuito sin nombre',trackId:s.trackId??null,date:s.timeCreated||s.firstTimestamp,duration:s.lengthTime??(s.latestTimestamp-s.firstTimestamp),distance:finite(s.lengthDistance)?s.lengthDistance/1000:null,optimal:finite(s.optimalLaptime)?s.optimalLaptime:null,best:best.ms,laps,channels,rate,gpsOrigin:origin,note,driver:'',kart:'',notes:''};
}
