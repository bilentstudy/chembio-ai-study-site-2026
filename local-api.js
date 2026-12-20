import * as lib from './library.js?v=lib1'
import { browserAnswer } from './browser-ai.js';
import {sections,findTopic} from './content.js';
let row
const read=()=>structuredClone(row?.data||sections)
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
export async function localFetch(path,opts={}){
 const method=opts.method||'GET',b=opts.body?JSON.parse(opts.body):{};
 if(path==='/api/status')return response({mode:'offline'});
 if(path==='/api/curriculum'){
 if(method==='GET'){row=await lib.readItem('topics');return response(read())}const list=read();
 if(b.kind==='section'&&b.name?.trim()&&['chem','bio'].includes(b.subject))list.push({id:crypto.randomUUID(),name:b.name.trim().slice(0,100),subject:b.subject,topics:[]});
 else if(b.kind==='topic'&&b.title?.trim()&&b.text?.trim()){const s=list.find(x=>x.id===b.section);if(!s)return response({error:'Раздел не найден'},400);s.topics.push({title:b.title.trim().slice(0,150),text:b.text.trim().slice(0,10000),example:String(b.example||'').slice(0,2000)});}
 else if(b.kind==='deleteTopic'){const s=list.find(x=>x.id===b.section);if(!s||!Number.isInteger(b.index)||b.index<0||b.index>=s.topics.length)return response({error:'Тема не найдена'},400);s.topics.splice(b.index,1);}
 else return response({error:'Проверьте поля'},400);row=await lib.writeItem('topics',list,row);return response(list);}
 if(path==='/api/chat'){
 if(localStorage.getItem('cb_browser_ai')==='yes'){
   if(b.image)return response({error:'Локальный ИИ работает с текстом. Убери фото и отправь вопрос ещё раз.'},400);
   try{
     const text=await browserAnswer(b,opts.signal);
     const raw=JSON.stringify({title:'Ответ ChemBio AI',text,provider:'Qwen'});
     return new Response(JSON.stringify({delta:raw})+'\n',{headers:{'Content-Type':'application/x-ndjson'}});
   }catch(error){if(error.name==='AbortError')throw error;return response({error:error.message},503)}
 }
 if(b.image)return response({error:'Для анализа фото включи ИИ в настройках.'},503);
 const q=(b.messages||[]).filter(m=>m.role==='user').map(m=>m.content).reverse();const topic=q.map(x=>findTopic(read(),x,b.subject)).find(Boolean);let out;
 if(topic){out={title:topic.title,text:topic.text,example:topic.example,visual:topic.visual};if(['quiz','check','ent'].includes(b.mode)&&topic.options)out.quiz={question:topic.question,options:topic.options,answer:topic.answer,explanation:topic.text};if(b.mode==='notes')out.text='Ключевые сведения: '+topic.text;if(b.mode==='solve')out.text='Разбор учебного примера: '+(topic.example||topic.text)+'\n\n'+topic.text;
 }
 else out={title:/привет|здравствуй/i.test(q[0]||'')?'Привет!':'Выбери учебную тему',text:'Я помогу изучить химию и биологию по подготовленным материалам. Открой учебные темы или напиши, например, «Строение атома» или «Митоз». Сейчас работает автономная учебная база.'};
 const raw=JSON.stringify(out),encoder=new TextEncoder();let i=0,timer,finished=false;const stream=new ReadableStream({start(c){const stop=()=>{if(finished)return;finished=true;clearInterval(timer);c.error(new DOMException('Остановлено','AbortError'))};if(opts.signal?.aborted){stop();return}opts.signal?.addEventListener('abort',stop,{once:true});timer=setInterval(()=>{if(i>=raw.length){finished=true;clearInterval(timer);opts.signal?.removeEventListener('abort',stop);c.close();return}c.enqueue(encoder.encode(JSON.stringify({delta:raw.slice(i,i+40)})+'\n'));i+=40},15)},cancel(){finished=true;clearInterval(timer)}});return new Response(stream,{headers:{'Content-Type':'application/x-ndjson'}});}
 return response({error:'Не найдено'},404);
}

