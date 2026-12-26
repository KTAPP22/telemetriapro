import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseRCZ} from './parser.js';
import {makeDemo} from './demo.js';
import {engineerFacts,factualAnswer,idealBounds,safeModelText} from './engineer-chat.js';
import {align, sampleAt, detectCurves, curveStats, zoneDeltas, ideal, endurance, frameOffset, zoneGeometry, ZONE_BOUNDS} from './analysis.js';
const s=makeDemo(),a=s.laps[2],b=s.laps[8];
const same=align(a,a,s,s);assert(same.ok);assert(zoneDeltas(a,same).every(z=>z.delta===0));
function checkZoneGeometry(l){
 const geometry=zoneGeometry(l),delta=zoneDeltas(l,align(l,l,s,s));
 assert.equal(geometry.length,8);
 for(const [j,z] of geometry.entries()){
  assert.equal(z.i,j+1);assert.equal(z.a,ZONE_BOUNDS[j]);assert.equal(z.b,ZONE_BOUNDS[j+1]);
  assert.equal(z.a,delta[j].a);assert.equal(z.b,delta[j].b);
  assert(Math.abs(z.points[0][1]-z.start)<1e-6);
  assert(Math.abs(z.points.at(-1)[1]-z.end)<.0051);
  assert(Math.abs(z.mid[1]-(z.start+z.end)/2)<1e-6);
  if(j)assert.deepEqual(geometry[j-1].points.at(-1),z.points[0]);
 }
}
checkZoneGeometry(a);
const al=align(a,b,s,s);assert(al.ok);assert(Math.abs(zoneDeltas(a,al).reduce((sum,z)=>sum+z.delta,0)-(a.ms-b.ms))<1e-6);
assert.equal(sampleAt(a,0,0)[0],0);assert.equal(sampleAt(a,a.ms,0)[0],a.ms);
const different={...s,id:'different',trackId:'other',demo:false,gpsOrigin:[39,0]};assert(!align(a,{...b},s,different).ok);
const bad={...b,points:b.points.map(p=>[p[0],p[1],p[2]+200,p[3],...p.slice(4)])};assert(!align(a,bad,s,s).ok);
const f=engineerFacts(s,a,b);assert(f.alignment.ok);assert.equal(f.zones.length,8);assert(Math.abs(f.zones.reduce((n,z)=>n+z.delta,0)-(a.ms-b.ms))<1e-6);assert.equal(factualAnswer('Analiza zona 4',f).zone,4);assert(factualAnswer('¿Dónde pierdo tiempo?',f));assert(factualAnswer('¿Cuál es mi mejor vuelta?',f).text.includes('V3'));assert(factualAnswer('¿Cuál es mi vuelta ideal?',f).text.includes('Margen teórico'));assert.equal(factualAnswer('¿Cómo trazar una curva?',f),null);assert.equal(safeModelText('Perdiste 2 segundos'),null);assert(safeModelText('Revisa la trazada antes de acelerar.'));
const c=detectCurves(a);assert(c.length>0);assert(c.every(curve=>curveStats(a,curve).ms>0));
const i=ideal(a,s,s.laps.map(lap=>({lap,session:s})),Array.from({length:9},(_,i)=>i/8));assert(i.ms<=a.ms+1e-6);assert(i.parts.every(p=>p.ms>0));
let e=endurance(s.laps.map(l=>l.n===9?{...l,ms:l.ms+10000}:l));assert(e.outliers.includes(9));assert(e.clean.n<e.all.n);assert.equal(e.chunks.reduce((sum,c)=>sum+c.n,0),e.all.n);
assert.equal(frameOffset({...s,id:'a',demo:false,gpsOrigin:null},{...s,id:'b',demo:false,gpsOrigin:null}),null);
try{await parseRCZ(new ArrayBuffer(16));assert.fail('accepted invalid RCZ')}catch(err){assert.notEqual(err.message,'accepted invalid RCZ')}
if(process.argv[2]){const raw=fs.readFileSync(process.argv[2]),r=await parseRCZ(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));const v=r.laps.find(l=>l.points.length);assert(v);checkZoneGeometry(v);const real=engineerFacts(r,v);assert(factualAnswer('¿Cuál es mi mejor vuelta?',real).text.includes((real.best.ms/1000).toFixed(3).replace('.',',')+' s'));assert(factualAnswer('calidad GPS',real).text.includes(String(v.quality.samples)));assert(!factualAnswer('¿Cuál es mi mejor vuelta?',real).text.includes('Demostración'));assert.equal(v.points[0][0],0);assert.equal(v.points.at(-1)[0],v.ms);assert(r.analysisVersion===3);assert(v.quality.samples>0);assert(r.laps.filter(l=>l.points.length).every(l=>l.quality.gaps===0&&l.quality.invalid===0));console.log('Archivo RCZ comprobado:',r.laps.length,'vueltas;',r.laps.filter(l=>l.points.length).length,'con GPS.')}
console.log('Pruebas de análisis correctas.');
