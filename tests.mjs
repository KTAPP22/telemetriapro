import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseRCZ} from './parser.js';
import {makeDemo} from './demo.js';
import {align, sampleAt, detectCurves, curveStats, zoneDeltas, ideal, endurance, frameOffset} from './analysis.js';
const s=makeDemo(),a=s.laps[2],b=s.laps[8];
const same=align(a,a,s,s);assert(same.ok);assert(zoneDeltas(a,same).every(z=>z.delta===0));
const al=align(a,b,s,s);assert(al.ok);assert(Math.abs(zoneDeltas(a,al).reduce((sum,z)=>sum+z.delta,0)-(a.ms-b.ms))<1e-6);
assert.equal(sampleAt(a,0,0)[0],0);assert.equal(sampleAt(a,a.ms,0)[0],a.ms);
const different={...s,id:'different',trackId:'other',demo:false,gpsOrigin:[39,0]};assert(!align(a,{...b},s,different).ok);
const bad={...b,points:b.points.map(p=>[p[0],p[1],p[2]+200,p[3],...p.slice(4)])};assert(!align(a,bad,s,s).ok);
const c=detectCurves(a);assert(c.length>0);assert(c.every(curve=>curveStats(a,curve).ms>0));
const i=ideal(a,s,s.laps.map(lap=>({lap,session:s})),Array.from({length:9},(_,i)=>i/8));assert(i.ms<=a.ms+1e-6);assert(i.parts.every(p=>p.ms>0));
let e=endurance(s.laps.map(l=>l.n===9?{...l,ms:l.ms+10000}:l));assert(e.outliers.includes(9));assert(e.clean.n<e.all.n);assert.equal(e.chunks.reduce((sum,c)=>sum+c.n,0),e.all.n);
assert.equal(frameOffset({...s,id:'a',demo:false,gpsOrigin:null},{...s,id:'b',demo:false,gpsOrigin:null}),null);
try{await parseRCZ(new ArrayBuffer(16));assert.fail('accepted invalid RCZ')}catch(err){assert.notEqual(err.message,'accepted invalid RCZ')}
if(process.argv[2]){const raw=fs.readFileSync(process.argv[2]),r=await parseRCZ(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));const v=r.laps.find(l=>l.points.length);assert(v);assert.equal(v.points[0][0],0);assert.equal(v.points.at(-1)[0],v.ms);assert(r.analysisVersion===3);assert(v.quality.samples>0);assert(r.laps.filter(l=>l.points.length).every(l=>l.quality.gaps===0&&l.quality.invalid===0));console.log('Archivo RCZ comprobado:',r.laps.length,'vueltas;',r.laps.filter(l=>l.points.length).length,'con GPS.')}
console.log('Pruebas de análisis correctas.');
