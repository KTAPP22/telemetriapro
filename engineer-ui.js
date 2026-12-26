import {engineerFacts,factualAnswer,qualitativeContext,safeModelText} from './engineer-chat.js?v=7';
const chats=new Map();
let active=null,worker=null,modelState='idle',modelMessage='',pending=null,seq=0,recognition=null,autoVoice=false;
const $=id=>document.getElementById(id);
let backend='gpu';
const supportedSpeech=()=>typeof speechSynthesis!=='undefined'&&typeof SpeechSynthesisUtterance!=='undefined';
const recognitionType=()=>window.SpeechRecognition||window.webkitSpeechRecognition;
export function engineerChatMarkup(){
 return `<section class="panel ai-panel" id="engineerChat"><div class="ai-title"><div class="ai-symbol" aria-hidden="true">⌁</div><div><h2>Ingeniero IA</h2><p id="aiContext"></p></div><div class="ai-status" id="aiStatus" role="status">Análisis local disponible</div></div>
 <div class="ai-model"><div><strong>Modelo conversacional local</strong><small id="aiModelInfo">Opcional. Descarga el modelo para responder preguntas abiertas; puede usar GPU o CPU y necesita memoria disponible. Sin claves ni cuota de API.</small></div><div class="ai-load-buttons"><button class="secondary" id="aiLoad">Activar IA local (GPU)</button><button class="secondary" id="aiLoadCPU">Activar por CPU</button></div></div>
 <div id="aiMessages" class="ai-messages" role="log" aria-live="polite" aria-label="Conversación con el ingeniero"></div>
 <div class="ai-suggestions"><button class="subtle" data-ai-prompt="¿Dónde pierdo tiempo?">¿Dónde pierdo tiempo?</button><button class="subtle" data-ai-prompt="¿Cómo voy de regularidad?">Mi regularidad</button><button class="subtle" data-ai-prompt="¿Cuál es mi vuelta ideal?">Vuelta ideal</button><button class="subtle" data-ai-prompt="¿Qué ejercicios puedo practicar para una trazada más suave?">Ejercicios de conducción</button></div>
 <form id="aiForm" class="ai-compose"><label class="sr-only" for="aiQuestion">Escribe tu pregunta</label><textarea id="aiQuestion" rows="2" maxlength="700" placeholder="Pregunta sobre tu telemetría o conducción…" required></textarea><button type="button" class="secondary" id="aiMic" title="Dictar pregunta">🎙 Dictar</button><button class="primary" id="aiSend" type="submit">Enviar</button></form>
 <div class="ai-footer"><label><input id="aiAutoVoice" type="checkbox"> Leer respuestas en voz alta</label><button class="subtle" id="aiStopVoice">Detener voz</button><button class="subtle" id="aiClear">Limpiar conversación</button></div><p class="footnote">Los valores de telemetría salen del motor de análisis. El modelo generativo solo ofrece orientación y puede equivocarse. El dictado y la lectura pueden depender de servicios de voz del navegador o del sistema; son opcionales.</p></section>`
}
function updateStatus(){
 if(!$('aiStatus'))return;
 $('aiStatus').textContent=({idle:'Análisis local disponible',loading:'Descargando modelo…',ready:'IA local activa',error:'Modelo no disponible'})[modelState];
 $('aiLoad').disabled=!navigator.gpu||modelState==='loading'||modelState==='ready';$('aiLoadCPU').disabled=modelState==='loading'||modelState==='ready';
 $('aiLoad').textContent=modelState==='ready'?'IA activada':modelState==='loading'?'Cargando…':'Activar IA local (GPU)';
 if(modelMessage)$('aiModelInfo').textContent=modelMessage;
 $('aiSend').disabled=!!pending;$('aiQuestion').disabled=!!pending;
}
function say(text){
 if(!supportedSpeech())return;
 speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text.replace(/^\[Demostración: datos simulados\]\n/,''));u.lang='es-ES';
 const voices=speechSynthesis.getVoices(),voice=voices.find(v=>v.localService&&v.lang==='es-ES')||voices.find(v=>v.localService&&v.lang.startsWith('es'))||voices.find(v=>v.lang.startsWith('es'));
 if(voice)u.voice=voice;u.rate=1;u.onerror=()=>{if($('aiStatus'))$('aiStatus').textContent='No se pudo reproducir la voz en este navegador.'};speechSynthesis.speak(u)
}
function redrawMessages(){
 const log=$('aiMessages');if(!log||!active)return;log.replaceChildren();
 for(const m of active.chat.messages){
  const row=document.createElement('article');row.className='ai-bubble '+(m.role==='user'?'ai-user':'ai-assistant');
  const label=document.createElement('small');label.className='ai-label';label.textContent=m.role==='user'?'Tú':m.kind==='model'?'IA local · consejo no verificado':m.kind==='fact'?'Telemetría calculada':'Ingeniero · asistente';row.append(label);
  const p=document.createElement('p');p.textContent=m.text;row.append(p);
  if(m.role==='assistant'){
   const actions=document.createElement('div');actions.className='ai-message-actions';
   if(m.zone){const b=document.createElement('button');b.className='subtle';b.textContent='Ver Z'+m.zone+' en el mapa';b.type='button';b.onclick=()=>active?.highlight(m.zone);actions.append(b)}
   if(supportedSpeech()){const b=document.createElement('button');b.className='subtle';b.type='button';b.textContent='▶ Escuchar';b.onclick=()=>say(m.text);actions.append(b)}
   row.append(actions)
  }
  log.append(row)
 }
 if(pending&&pending.chat===active.chat){const p=document.createElement('p');p.className='ai-pending';p.textContent='El modelo está pensando…';log.append(p)}
 log.scrollTop=log.scrollHeight;updateStatus()
}
function reply(chat,text,kind='hint',zone=null){
 chat.messages.push({role:'assistant',text,kind,zone});if(zone)chat.lastZone=zone;
 if(active?.chat===chat){redrawMessages();if(autoVoice)say(text)}
}
function modelFail(message){
 modelState='error';modelMessage='No se pudo activar el modelo: '+String(message).slice(0,200)+'. El análisis de telemetría sigue disponible.';
 const job=pending;pending=null;if(worker)worker.terminate();worker=null;
 if(job)reply(job.chat,'El modelo no pudo responder. Puedes seguir utilizando las consultas de telemetría y volver a activar la IA.');
 updateStatus()
}
function loadModel(target='gpu'){
 if(modelState==='ready'||modelState==='loading')return;
 if(target==='gpu'&&!navigator.gpu){modelFail('Este navegador no dispone de WebGPU');return}
 backend=target;modelState='loading';modelMessage='Primera descarga: puede ocupar cientos de MB y tardar varios minutos. Los datos se procesan en el dispositivo.';updateStatus();
 try{
  worker=new Worker(new URL('./engineer-worker.js?v=7',import.meta.url),{type:'module'});
  worker.onerror=e=>modelFail(e.message||'Error del navegador al cargar el modelo');
  worker.onmessage=({data})=>{
   if(data.type==='progress'){modelMessage=data.text||'Descargando modelo…';updateStatus()}
   if(data.type==='ready'){modelState='ready';modelMessage='Modelo Qwen local activo ('+(backend==='cpu'?'CPU':'GPU')+'). Los consejos generativos no son mediciones verificadas.';updateStatus()}
   if(data.type==='error')modelFail(data.text);
   if(data.type==='answer'&&pending?.id===data.id){const job=pending;pending=null;const answer=safeModelText(data.text);
    reply(job.chat,answer||'La respuesta del modelo contenía cifras no verificadas o no era utilizable. Para obtener valores concretos, pregunta por una zona, velocidad, ritmo o tiempo de vuelta.',answer?'model':'hint');updateStatus()}
  };worker.postMessage({type:'load',backend})
 }catch(e){modelFail(e.message)}
}
const systemPrompt='Eres un asistente de entrenamiento de karting de alquiler, en español. Responde con consejos breves, concretos y prudentes. No inventes cifras, tiempos, zonas, mediciones, causas ni hechos sobre el kart o piloto. Nunca recomiendes asumir riesgos, frenar más tarde sin contexto, ignorar banderas ni intervenir mecánicamente en un kart de alquiler. Explica qué comprobar y pide más contexto si falta. No incluyas ningún número. Las mediciones están en el motor de cálculo y no debes producirlas. El contexto cualitativo es solo una observación, no una causa probada.';
function submit(q){
 if(!active||pending)return;q=String(q).trim().slice(0,700);if(!q)return;
 const {chat,f}=active;chat.messages.push({role:'user',text:q});$('aiQuestion').value='';redrawMessages();
 try{const fact=factualAnswer(q,f,chat.lastZone);if(fact){reply(chat,fact.text,'fact',fact.zone);return}}
 catch(e){reply(chat,'No pude calcular esa consulta con los datos disponibles. Prueba otra vuelta o una pregunta más concreta.');return}
 if(modelState!=='ready'||!worker){reply(chat,'Para conversar sobre preguntas abiertas, activa el modelo IA local. Mientras tanto puedo calcular pérdidas por zona, tiempos, velocidad, regularidad, vuelta ideal y calidad GPS.');return}
 const history=chat.messages.filter(m=>m.role==='user'||m.kind==='model').slice(-6).map(m=>({role:m.role,content:m.text.slice(0,700)}));
 pending={id:++seq,chat};redrawMessages();worker.postMessage({type:'ask',id:seq,messages:[{role:'system',content:systemPrompt+' Contexto cualitativo: '+qualitativeContext(f)},...history]})
}
function dictate(){
 if(recognition){recognition.stop();return}
 const R=recognitionType();if(!R)return;
 if(!confirm('El dictado puede enviar tu audio al servicio de reconocimiento de voz de tu navegador. ¿Quieres activarlo?'))return;
 try{const r=new R();recognition=r;r.lang='es-ES';r.interimResults=false;r.maxAlternatives=1;
  r.onstart=()=>{if($('aiMic'))$('aiMic').textContent='Detener dictado'};
  r.onresult=e=>{if($('aiQuestion')){$('aiQuestion').value=e.results[0][0].transcript;$('aiQuestion').focus()}};
  r.onend=()=>{recognition=null;if($('aiMic'))$('aiMic').textContent='🎙 Dictar'};
  r.onerror=()=>{if($('aiStatus'))$('aiStatus').textContent='Dictado no disponible. Escribe tu pregunta.'};
  r.start()
 }catch{recognition=null;updateStatus()}
}
export function deactivateEngineerChat(){active=null;if(recognition){recognition.abort();recognition=null}if(supportedSpeech())speechSynthesis.cancel()}
export function mountEngineerChat(session,lap,highlight){
 if(!$('engineerChat'))return;
 const key=JSON.stringify([session.id,lap.n]);let chat=chats.get(key);
 if(!chat){chat={messages:[{role:'assistant',kind:'hint',text:'Hola. Soy tu ingeniero de pista. Pregúntame por la vuelta seleccionada, por una zona del circuito o por tu regularidad. Los consejos abiertos requieren activar el modelo local.'}],lastZone:null};chats.set(key,chat)}
 let f;try{f=engineerFacts(session,lap)}catch{f=null}
 active={chat,f,highlight};
 $('aiContext').textContent=(session.demo?'Demostración · ':'')+'Vuelta V'+lap.n+(f?' · referencia V'+f.ref.n:'');
 $('aiForm').onsubmit=e=>{e.preventDefault();if(f)submit($('aiQuestion').value);else reply(chat,'No hay datos válidos para analizar esta sesión.')};
 $('aiLoad').onclick=()=>loadModel('gpu');$('aiLoadCPU').onclick=()=>loadModel('cpu');$('aiClear').onclick=()=>{if(pending?.chat===chat)return;chat.messages=[];chat.lastZone=null;redrawMessages()};
 $('aiAutoVoice').checked=autoVoice;$('aiAutoVoice').disabled=!supportedSpeech();$('aiAutoVoice').onchange=e=>{autoVoice=e.target.checked;if(!autoVoice&&supportedSpeech())speechSynthesis.cancel()};
 $('aiStopVoice').disabled=!supportedSpeech();$('aiStopVoice').onclick=()=>{if(supportedSpeech())speechSynthesis.cancel()};
 $('aiMic').disabled=!recognitionType();$('aiMic').onclick=dictate;
 document.querySelectorAll('[data-ai-prompt]').forEach(b=>b.onclick=()=>{if(f)submit(b.dataset.aiPrompt)});
 if(!navigator.gpu&&modelState==='idle'){modelState='error';modelMessage='Este navegador no dispone de WebGPU. Puedes intentar la opción CPU, más lenta; los cálculos no dependen del modelo.'}
 redrawMessages()
}
