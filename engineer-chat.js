import {align,zoneDeltas,sampleAt,detectCurves,ideal} from './analysis.js?v=4';
const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const fms=ms=>Number.isFinite(ms)?(ms/1000).toFixed(3).replace('.',',')+' s':'no disponible';
const speed=x=>Number.isFinite(x)?x.toFixed(1).replace('.',',')+' km/h':'no disponible';
const delta=x=>Number.isFinite(x)?(x>0?'+':'')+fms(x):'no disponible';
export const idealBounds=l=>{const b=[0,...detectCurves(l).flatMap(c=>[c.a,c.b]).filter(x=>x>0&&x<1).sort((a,b)=>a-b).filter((x,i,a)=>i===0||x-a[i-1]>.0001),1];return b.length>2?b:Array.from({length:9},(_,i)=>i/8)};
const statsCache=new WeakMap();
export function engineerFacts(session,lap,ref=null,refSession=session){
 const valid=session.laps.filter(l=>!l.invalid&&Number.isFinite(l.ms)),b=valid.reduce((x,y)=>x.ms<=y.ms?x:y),worst=valid.reduce((x,y)=>x.ms>=y.ms?x:y),mean=valid.reduce((s,l)=>s+l.ms,0)/valid.length;
 ref=ref||b;const al=align(lap,ref,session,refSession),zones=zoneDeltas(lap,al).map(z=>{
  const samples=Array.from({length:61},(_,i)=>z.a+(z.b-z.a)*i/60),own=samples.map(f=>sampleAt(lap,f*lap.length)[4]),other=samples.map(f=>al.sample(f)[4]);
  return {...z,start:z.a*lap.length,end:z.b*lap.length,entry:own[0],min:Math.min(...own),exit:own.at(-1),refEntry:other[0],refMin:Math.min(...other),refExit:other.at(-1)}
 });
 const losses=zones.filter(z=>z.delta>0.5).sort((a,b)=>b.delta-a.delta),q=lap.quality;
 return {demo:!!session.demo,session,lap,ref,refSession,best:b,worst,mean,sigma:Math.sqrt(valid.reduce((s,l)=>s+(l.ms-mean)**2,0)/valid.length),valid:valid.length,alignment:al,zones,losses,q};
}
function zoneReply(f,z){
 if(!z)return {text:'No puedo localizar esta zona con los datos disponibles. '+(f.alignment.reason||'Selecciona una vuelta GPS compatible.')};
 const loss=z.delta;
 const meaning=loss>0.5?'Pierdes tiempo':loss<-.5?'Ganas tiempo':'No hay una diferencia apreciable al milisegundo';
 const advice=z.exit<z.refExit-1?'La velocidad de salida es menor; revisa la trazada antes de acelerar.':z.min<z.refMin-1?'La velocidad mínima es menor; revisa si puedes conservar velocidad sin comprometer la salida.':'Revisa el perfil de velocidad y la trayectoria; los extremos del tramo no explican por sí solos el delta.';
 return {zone:z.i,text:`Zona ${z.i} (entre ${Math.round(z.start)} y ${Math.round(z.end)} m desde meta), V${f.lap.n} frente a V${f.ref.n}. ${meaning}: ${delta(loss)}. Tiempo del tramo: ${fms(z.ms)} frente a ${fms(z.refMs)}.\n\nVelocidad de entrada: ${speed(z.entry)} frente a ${speed(z.refEntry)}. Mínima: ${speed(z.min)} frente a ${speed(z.refMin)}. Salida: ${speed(z.exit)} frente a ${speed(z.refExit)}. (Velocidades estimadas por muestreo espacial.)\n\n${advice} El GPS no confirma posición de pedales, tráfico ni fallo mecánico.`};
}
export function factualAnswer(question,f,lastZone=null){
 const t=norm(question),zmatch=t.match(/\b(?:zona|z)\s*([1-8])\b/),zone=zmatch?Number(zmatch[1]):/esa zona|ese tramo|en ella|alli/.test(t)?lastZone:null;
 let answer;
 if(zone)answer=zoneReply(f,f.zones.find(z=>z.i===zone));
 else if(/vuelta ideal|vuelta optima|potencial|tiempo teorico/.test(t)){
  let i=statsCache.get(f.session);if(i===undefined){i=ideal(f.best,f.session,f.session.laps.filter(l=>!l.invalid).map(lap=>({lap,session:f.session})),idealBounds(f.best));statsCache.set(f.session,i)}
  answer={text:i?`Vuelta ideal calculada: ${fms(i.ms)}, mejor real de sesión: ${fms(f.best.ms)}. Margen teórico: ${fms(f.best.ms-i.ms)}. Se han usado ${i.eligible} de ${i.total} vueltas válidas mediante alineación GPS. Es una combinación matemática de tramos, no un tiempo garantizado.`:'No es posible calcular la vuelta ideal sin trazadas válidas y compatibles.'};
 }else if(/calidad|gps|muestras|frecuencia|precision|huecos/.test(t)){
  answer={text:f.q?`Vuelta V${f.lap.n}: ${f.q.samples} muestras, frecuencia observada ${f.q.frequency.toFixed(1)} Hz, intervalo máximo ${f.q.maxGap} ms, ${f.q.gaps} huecos y ${f.q.invalid} muestras inválidas. La precisión absoluta no está medida.`:'No hay comprobaciones GPS nativas disponibles para esta vuelta. No atribuyo una precisión absoluta al dispositivo.'};
 }else if(/regularidad|consistencia|ritmo|media|constancia/.test(t)){
  answer={text:`Ritmo medio de ${f.valid} vueltas válidas: ${fms(f.mean)}. Desviación estándar: ${fms(f.sigma)}. Mejor vuelta: V${f.best.n}, ${fms(f.best.ms)}. Peor vuelta válida: V${f.worst.n}, ${fms(f.worst.ms)}. Revisa las vueltas lentas y repite en condiciones similares; los tiempos no demuestran la causa de la variación.`};
 }else if(/mejor vuelta|vuelta rapida|peor vuelta|tiempo de vuelta|cuanto tiempo|que tiempo/.test(t)){
  answer={text:`Mejor vuelta: V${f.best.n}, ${fms(f.best.ms)}. Vuelta seleccionada: V${f.lap.n}, ${fms(f.lap.ms)}. Referencia: V${f.ref.n}, ${fms(f.ref.ms)}. Diferencia: ${delta(f.lap.ms-f.ref.ms)}. Peor vuelta válida: V${f.worst.n}, ${fms(f.worst.ms)}.`};
 }else if(/velocidad max|velocidad min|punta|km\/h/.test(t)){
  answer={text:`V${f.lap.n}: máxima ${speed(f.lap.vmax)} y mínima ${speed(f.lap.vmin)}. Referencia V${f.ref.n}: máxima ${speed(f.ref.vmax)} y mínima ${speed(f.ref.vmin)}. La velocidad no indica por sí sola el estado del motor ni la posición de los pedales.`};
 }else if(/perd|pierd|gan[oa] tiempo|analiza|diagnost|diferencia|compar|prioridad|problema de mi|donde soy|mejorar mi tiempo|donde.*mejorar/.test(t)){
  if(!f.alignment.ok)answer={text:'Se pueden comparar los tiempos totales, pero no localizar pérdidas: '+f.alignment.reason+'. Selecciona una vuelta con datos GPS compatibles.'};
  else if(f.lap===f.ref)answer={text:`Estás comparando V${f.lap.n} consigo misma. Selecciona otra vuelta en «Vuelta a evaluar» para localizar pérdidas frente a la mejor.`};
  else if(!f.losses.length)answer={text:`No hay zonas con pérdida superior a medio milisegundo respecto a V${f.ref.n}. Delta total: ${delta(f.lap.ms-f.ref.ms)}.`};
  else{const z=f.losses[0];answer={zone:z.i,text:`V${f.lap.n} frente a V${f.ref.n}: diferencia total ${delta(f.lap.ms-f.ref.ms)}. Mayores pérdidas: ${f.losses.slice(0,3).map(x=>'Z'+x.i+' '+delta(x.delta)).join('; ')}.\n\nPrioriza Z${z.i}. ${zoneReply(f,z).text}`}}
 }else if(/mi kart|motor.*fall|problema.*motor|mecan|neumatic.*desgast|kart.*lento|kart.*rapido|estoy frenando|freno demasiado|pedal.*dato|mide.*pedal/.test(t)){
  answer={text:'No puedo confirmar un problema de frenado, acelerador, motor o neumáticos solo con GPS. Para distinguir conducción de material, compara vueltas limpias del mismo piloto y kart, y luego cambia una sola variable. Pide una revisión al personal del circuito si notas un problema mecánico. Puedes preguntar por una zona concreta para consultar sus velocidades y delta.'};
 }
 return answer?{...answer,text:(f.demo?'[Demostración: datos simulados]\n':'')+answer.text}:null
}
// Only qualitative context is sent to the local language model. Numerical facts come from factualAnswer.
export function qualitativeContext(f){
 if(!f.alignment.ok)return 'No hay correspondencia GPS válida. No realizar diagnóstico de la vuelta.';
 if(f.lap===f.ref)return 'La vuelta se compara consigo misma. No se pueden identificar pérdidas.';
 const z=f.losses[0];return z?(z.exit<z.refExit-1?'Hay un tramo con pérdida y menor velocidad de salida.':z.min<z.refMin-1?'Hay un tramo con pérdida y menor velocidad mínima.':'Hay una diferencia de tiempo sin causa confirmada.'):'No se han localizado pérdidas en los tramos comparados.';
}
export function safeModelText(text){
 if(typeof text!=='string')return null;
 const cleaned=text.trim().replace(/^\s*\d+[.)]\s+/gm,'• ').replace(/\*\*/g,'');
 // Numeric output is deliberately excluded: telemetry quantities are returned by the calculator.
 if(!cleaned||/\d/.test(cleaned.replace(/\b4T\b/gi,'')))return null;
 return cleaned.slice(0,2400)
}
