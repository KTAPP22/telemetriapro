// Synthetic demonstration. No personal RCZ data or GPS coordinates are included.
export function makeDemo(){
 const n=500, length=1240, laps=[];
 const curve=(u,lap)=>{let a=u*Math.PI*2;return [115*Math.sin(a)+31*Math.sin(3*a)+2*Math.sin(lap+4*a),85*Math.cos(a)-29*Math.cos(2*a)+1.2*Math.sin(lap+3*a)]};
 const baseSpeed=u=>{let a=u*Math.PI*2;return 63+17*Math.sin(a*4+.9)+8*Math.cos(a*7-.4)};
 for(let k=1;k<=12;k++){
  const ms=71500+Math.round(560*(1+Math.sin(k*1.72))+40*k+(k===9?2100:0)), pts=[];
  for(let i=0;i<=n;i++){let f=i/n,[x,y]=curve(f,k),speed=baseSpeed(f)+2*Math.sin(19*f+k);let previous=baseSpeed(Math.max(0,f-.002))+2*Math.sin(19*Math.max(0,f-.002)+k);let a=(speed-previous)/3.6/(ms/n/1000)/9.80665,lat=.72*Math.sin(f*12*Math.PI)+.21*Math.sin(f*26*Math.PI);pts.push([Math.round(f*ms),f*length,x,y,speed,a,lat]);}
  laps.push({n:k,ms,start:0,end:ms,points:pts,invalid:false,length,vmax:Math.max(...pts.map(p=>p[4])),vmin:Math.min(...pts.map(p=>p[4]))});
 }
 const best=Math.min(...laps.map(l=>l.ms));return {id:'demo-simulated',demo:true,track:'Circuito de demostración',trackId:'demo',filename:'Ejemplo simulado',date:Date.UTC(2026,0,1,12),duration:laps.reduce((a,l)=>a+l.ms,0),distance:length*laps.length,optimal:best-150,best,laps,channels:true,rate:25,gpsOrigin:null,note:'Datos sintéticos de demostración. Importa tu RCZ para analizar una sesión real.',driver:'',kart:'',notes:''};
}
