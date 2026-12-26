// Download and inference are opt-in. The model runs in this worker, not a remote inference API.
let engine=null,generator=null,loading=false;
const MODEL='Qwen2.5-0.5B-Instruct-q4f32_1-MLC';
self.onmessage=async({data})=>{
 try{
  if(data.type==='load'){
   if(loading||engine||generator)return;loading=true;
   if(data.backend==='cpu'){
    const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
    env.allowLocalModels=false;env.backends.onnx.wasm.numThreads=1;
    generator=await pipeline('text-generation','onnx-community/Qwen2.5-0.5B-Instruct',{device:'wasm',dtype:'q8',progress_callback:p=>self.postMessage({type:'progress',progress:p.progress? p.progress/100:0,text:p.status==='progress'?'Descargando '+(p.file||'modelo')+' · '+Math.round(p.progress||0)+' %':'Preparando modelo CPU…'})});
   }else{
   const {CreateMLCEngine,prebuiltAppConfig}=await import('https://esm.run/@mlc-ai/web-llm@0.2.89');
   if(!prebuiltAppConfig.model_list.some(m=>m.model_id===MODEL))throw Error('Modelo no incluido en la biblioteca.');
   engine=await CreateMLCEngine(MODEL,{initProgressCallback:p=>self.postMessage({type:'progress',progress:p.progress,text:p.text})},{context_window_size:2048});
   }self.postMessage({type:'ready',backend:data.backend});loading=false;
  }else if(data.type==='ask'){
   if(generator){
    const out=await generator(data.messages,{max_new_tokens:160,do_sample:false,return_full_text:false});const value=out[0]?.generated_text;
    const text=typeof value==='string'?value:Array.isArray(value)?value.filter(m=>m.role==='assistant').at(-1)?.content:'';
    self.postMessage({type:'answer',id:data.id,text:text||''});return;
   }
   if(!engine)throw Error('El modelo no está cargado.');
   const result=await engine.chat.completions.create({messages:data.messages,temperature:.25,max_tokens:240});
   self.postMessage({type:'answer',id:data.id,text:result.choices[0]?.message?.content||''});
  }
 }catch(e){if(data.type==='load')loading=false;self.postMessage({type:'error',id:data.id,text:String(e.message||e)})}
}
