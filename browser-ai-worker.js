import {pipeline,env} from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';

env.allowLocalModels=false;
env.backends.onnx.wasm.numThreads=1;
env.backends.onnx.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';
let generator;
const files=new Map();
const modeHints={
  notes:'Сделай компактный конспект.', solve:'Разбери задачу по шагам.',
  check:'Задай один вопрос для проверки знаний.', quiz:'Предложи простой учебный тест.',
};
function report(event){
  if(event.status!=='progress'||!event.total)return;
  files.set(event.file,{loaded:event.loaded,total:event.total});
  const state=files.get('onnx/model_quantized.onnx');
  self.postMessage({status:state?'Модель: '+Math.floor(100*state.loaded/state.total)+'%':'Загружаю файлы модели…'});
}
self.onmessage=async ({data})=>{
  try{
    generator??=pipeline('text-generation','onnx-community/Qwen2.5-0.5B-Instruct',{
      device:'wasm',dtype:'q8',revision:'516c8d04add8a80c5228f32102b57953b8d421a9',progress_callback:report,
    });
    const model=await generator;
    self.postMessage({status:'Модель готова. Готовлю ответ…'});
    const subject=data.subject==='bio'?'биология':'химия';
    const messages=[{role:'system',content:'Ты ChemBio AI, учебный помощник. Предмет: '+subject+'. Отвечай понятно и кратко на языке вопроса. Если не уверен, так и скажи. Опасные запросы не выполняй. '+(modeHints[data.mode]||'')},
      ...data.messages.slice(-5).map(({role,content})=>({role,content:content.slice(0,800)}))];
    const response=await model(messages,{max_new_tokens:160,do_sample:false,return_full_text:false});
    const generated=response[0]?.generated_text;
    const answer=Array.isArray(generated)?generated.at(-1)?.content:generated;
    if(typeof answer!=='string'||!answer.trim())throw Error('Empty output');
    self.postMessage({text:answer.trim()});
  }catch(error){
    console.error('Qwen inference:',error);
    generator=null;
    self.postMessage({error:'Не удалось запустить модель на этом устройстве. Можно перейти к учебной базе.'});
  }
};

