// Download and inference are opt-in. The model runs in this worker, not a remote inference API.
let engine=null,loading=false;
const MODEL='Qwen2.5-0.5B-Instruct-q4f32_1-MLC';
self.onmessage=async({data})=>{
 try{
  if(data.type==='load'){
   if(loading||engine)return;loading=true;
   const {CreateMLCEngine,prebuiltAppConfig}=await import('https://esm.run/@mlc-ai/web-llm@0.2.89');
   if(!prebuiltAppConfig.model_list.some(m=>m.model_id===MODEL))throw Error('Modelo no incluido en la biblioteca.');
   engine=await CreateMLCEngine(MODEL,{initProgressCallback:p=>self.postMessage({type:'progress',progress:p.progress,text:p.text})},{context_window_size:2048});
   self.postMessage({type:'ready'});loading=false;
  }else if(data.type==='ask'){
   if(!engine)throw Error('El modelo no está cargado.');
   const result=await engine.chat.completions.create({messages:data.messages,temperature:.25,max_tokens:240});
   self.postMessage({type:'answer',id:data.id,text:result.choices[0]?.message?.content||''});
  }
 }catch(e){if(data.type==='load')loading=false;self.postMessage({type:'error',id:data.id,text:String(e.message||e)})}
}
