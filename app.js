import { getPresentation, presentationRequest } from './presentations.js';
import { createPhotoInput } from './chat-photo.js';
import { videoPanel, quizPanel, formatAnswer } from './study.js';
import {localFetch as fetch} from "./local-api.js";
const $=s=>document.querySelector(s), el=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text||'';if(cls)n.className=cls;return n};
function presentationPanel(isAdmin=false){const panel=el('section','','presentations-panel'),list=el('div','','presentation-list'),notice=el('p','Загрузка списка…','presentation-notice');panel.append(el('h2',isAdmin?'Презентации и файлы':'Презентации'),el('p','PPTX, PPT, PDF, ODP, KEY и другие форматы. Максимум 20 МБ на файл. Файлы хранятся в этом браузере.'),notice);if(isAdmin){const upload=el('form'),name=field('Название презентации'),topic=el('input'),file=el('input'),sub=el('select'),submit=el('button','Загрузить файл','primary'),message=el('p','','presentation-notice');name.required=false;topic.placeholder='Тема (необязательно)';file.type='file';file.required=true;file.setAttribute('aria-label','Выберите презентацию');for(const [v,t] of [['chem','Химия'],['bio','Биология']]){const o=el('option',t);o.value=v;sub.append(o)}upload.append(name,sub,topic,file,submit,message);upload.onsubmit=async e=>{e.preventDefault();const selected=file.files[0];if(!selected)return;if(selected.size>20*1024*1024){message.textContent='Файл превышает 20 МБ.';return}submit.disabled=true;message.textContent='Загружаем файл…';const data=new FormData();data.append('file',selected);data.append('title',name.value||selected.name);data.append('subject',sub.value);data.append('topic',topic.value);try{await presentationRequest('',{method:'POST',body:data});message.textContent='Файл сохранён!';upload.reset();await refresh()}catch(err){message.textContent=err.message}finally{submit.disabled=false}};panel.append(upload)}panel.append(list);async function refresh(){try{const items=await presentationRequest();list.replaceChildren();notice.textContent=items.length?`${items.length} материалов`:'Пока нет презентаций.';for(const item of items){const card=el('div','','presentation-row'),icon=el('div',(item.name.split('.').pop()||'FILE').slice(0,5).toUpperCase(),'file-icon'),meta=el('div','','presentation-meta');meta.append(el('strong',item.title||item.name),el('small',`${item.subject==='bio'?'Биология':'Химия'}${item.topic?' · '+item.topic:''} · ${(item.size/1048576).toFixed(2)} МБ`),el('small',item.name));const a=el('a','Скачать','secondary');a.href='#';a.onclick=async event=>{event.preventDefault();try{const file=await getPresentation(item.id);const url=URL.createObjectURL(file);const link=el('a');link.href=url;link.download=item.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(error){notice.textContent=error.message}};card.append(icon,meta,a);if(isAdmin)card.append(button('Удалить',async()=>{if(!confirm('Удалить этот файл навсегда?'))return;try{await presentationRequest('/'+encodeURIComponent(item.id),{method:'DELETE'});await refresh()}catch(e){notice.textContent=e.message}}));list.append(card)}}catch(e){notice.textContent=e.message}}refresh();return panel}
function openPresentations(){
 page='presentations';render();closeMenu();
}
function aiSettings(){
 return el('section','Локальную модель Qwen можно включить прямо в чате.','ai-settings');
}
function refreshAI(){
 $('.status').replaceChildren(el('i'),document.createTextNode(' Учебная база'));
 $('#composer > p').textContent='Учебная база · ИИ сейчас выключен';
}
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem('cb_'+k))??d}catch{return d}}, save=(k,v)=>localStorage.setItem('cb_'+k,JSON.stringify(v));let chats=load('chats',[]),subject=load('subject','chem'),active=load('active',null),mode=load('mode','explain'),controller=null,curriculum=[];const screen=$('#screen'),dialog=$('#dialog'),db=$('#dialogBody');
const button=(text,fn,cls='secondary')=>{const b=el('button',text,cls);b.onclick=fn;return b};const api=async(path,opts={})=>{const r=await fetch('/api/'+path,{...opts,headers:{'Content-Type':'application/json'}});const x=await r.json();if(!r.ok)throw Error(x.error||'Ошибка запроса');return x};
function persist(){save('chats',chats);save('active',active);save('subject',subject);save('mode',mode)}function current(){return chats.find(c=>c.id===active)}function closeMenu(restoreFocus=false){
 document.body.classList.remove('open');
 const controls=[...document.querySelectorAll('[aria-controls=sidebar][aria-expanded]')];
 for(const control of controls)control.setAttribute('aria-expanded','false');
 if(restoreFocus===true)controls.find(control=>control.getClientRects().length)?.focus();
}
function toggleMenu(){
 if(document.body.classList.contains('open')){closeMenu(true);return}
 document.body.classList.add('open');
 document.querySelectorAll('[aria-controls=sidebar][aria-expanded]').forEach(control=>control.setAttribute('aria-expanded','true'));
 $('#sidebar-close').focus();
}
function updateSubject(){document.body.classList.toggle('bio',subject==='bio');$('#subjectName').textContent=subject==='bio'?'Биология':'Химия';document.querySelectorAll('.subject').forEach(b=>b.classList.toggle('active',b.dataset.subject===subject));persist()}
let page='home';
let mountedPage;
let effort=load('reasoning_effort','medium')==='high'?'high':'medium';
const photoByMessage=new WeakMap();
let attachments;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
function newChat(s=subject){if(controller)controller.abort();attachments?.clear();subject=s;page='chat';active=null;updateSubject();render();closeMenu()}
function history(){const q=$('#search').value.toLowerCase(),h=$('#history');h.replaceChildren();for(const c of chats.filter(c=>c.name.toLowerCase().includes(q))){const row=el('div','',`history-row ${c.id===active?'active':''}`);row.append(button(c.name,()=>{if(controller)controller.abort();attachments?.clear();active=c.id;page='chat';subject=c.subject;updateSubject();render();closeMenu()},''),button('✎',()=>{const n=prompt('Название чата',c.name);if(n?.trim()){c.name=n.trim().slice(0,80);persist();history()}},''),button('×',()=>{if(!confirm('Удалить чат?'))return;chats=chats.filter(x=>x!==c);if(active===c.id)active=null;persist();render()},''));h.append(row)}}
function openTopics(){
 page='topics';render();closeMenu();
}

function workspacePage(title,description,variant=''){
 const section=el('section','','workspace-page '+variant);
 const heading=el('div','','workspace-heading');
 heading.append(el('h1',title),el('p',description));
 section.append(heading);
 return section;
}

function topicsPage(){
 const section=workspacePage('Учебные темы','Выбери раздел и начни разбор с ИИ-репетитором.');
 const filters=el('div','','topic-filters');
 filters.setAttribute('role','group');
 filters.setAttribute('aria-label','Предмет');
 const groups=el('div','','topic-groups');
 const choices=[['all','Все темы'],['chem','Химия'],['bio','Биология']];
 for(const [value,label] of choices){
   const chip=button(label,()=>select(value),'mode-chip');
   chip.dataset.value=value;
   filters.append(chip);
 }
 function select(value){
   for(const chip of filters.children)chip.setAttribute('aria-pressed',String(chip.dataset.value===value));
   groups.replaceChildren();
   for(const group of curriculum.filter(entry=>value==='all'||entry.subject===value)){
     if(!group.topics.length)continue;
     const category=el('section','','topic-group');
     category.append(el('h2',group.name));
     const list=el('div','','workspace-topics');
     for(const topic of group.topics){
       const item=button('',()=>{newChat(group.subject);send(topic.title)},'workspace-topic');
       const arrow=el('span','↗','workspace-arrow');
       arrow.setAttribute('aria-hidden','true');
       item.append(el('strong',topic.title),arrow);
       list.append(item);
     }
     category.append(list);
     groups.append(category);
   }
   if(!groups.children.length)groups.append(el('p','В этом разделе пока нет тем.','workspace-empty'));
 }
 section.append(filters,groups);
 select('all');
 return section;
}

function chatStart(){
 const intro=el('section','','tutor-start');
 const identity=el('div','','tutor-identity');
 const mark=$('#sidebar .brand svg').cloneNode(true);
 identity.append(mark,el('span',subject==='bio'?'Биология':'Химия'));
 intro.append(identity,el('h1','Что разберём?'),
   el('p','Задай вопрос, попроси объяснить тему на примере или выбери готовый вопрос.'));
 const suggestions=el('div','','tutor-suggestions');
 const prompts=subject==='bio'
   ? ['Как работает фотосинтез?','Чем митоз отличается от мейоза?','За что отвечают органоиды клетки?']
   : ['Чем отличаются типы химических связей?','Как найти массу вещества по формуле?','Как устроен атом?'];
 for(const prompt of prompts){
   const card=button('',()=>{
     const input=$('#message');
     input.value=prompt;
     input.focus();
     input.setSelectionRange(prompt.length,prompt.length);
   },'tutor-suggestion');
   const arrow=el('span','↗','workspace-arrow');
   arrow.setAttribute('aria-hidden','true');
   card.append(el('span',prompt),arrow);
   suggestions.append(card);
 }
 intro.append(suggestions);
 return intro;
}

function welcome() {
 const landing = el('div','','bio-landing');
 const stage = el('div','','bio-stack-stage');
 const hero = el('section','','bio-stack-hero');
 const nav = el('nav','','bio-nav');
 nav.setAttribute('aria-label','Главная навигация');
 const brand = el('h1','','bio-wordmark');
 brand.append($('#sidebar .brand svg').cloneNode(true),el('span','ChemBio AI'));
 const links = el('div','','bio-nav-links');
 const menu = button('Меню',toggleMenu,'bio-nav-menu');
 menu.setAttribute('aria-controls','sidebar');
 menu.setAttribute('aria-expanded',String(document.body.classList.contains('open')));
 links.append(button('ИИ-репетитор',()=>{newChat();$('#message').focus()},'bio-nav-text'),menu);
 nav.append(brand,links);

 const band=el('div','Химия  ·  Биология  ·  Химия  ·  Биология','bio-stack-band');
 band.setAttribute('aria-hidden','true');
 const items=[
   ['Платформа для учёбы','Химия и биология в одном месте: от строения атома до работы клетки.'],
   ['Объяснения с ИИ','Задавай вопросы, разбирай задачи по шагам и читай формулы прямо в чате.'],
   ['Учебные материалы','Смотри видеоуроки и возвращайся к презентациям, когда нужно повторить тему.'],
   ['Проверка знаний','Открой квиз на Wayground и проверь, что уже понял, а что стоит повторить.'],
 ];
 const deck=el('ol','','bio-stack');
 deck.setAttribute('aria-label','Возможности ChemBio AI');
 items.forEach(([title,summary],index)=>{
   const card=el('li','','bio-stack-card');
   const count=el('span',String(index+1).padStart(2,'0'),'bio-stack-number');
   count.setAttribute('aria-hidden','true');
   const body=el('div','','bio-stack-copy');
   body.append(el('h2',title),el('p',summary));
   const track=el('div','','bio-stack-track');
   track.setAttribute('aria-hidden','true');
   items.forEach((_,position)=>track.append(el('i','',position<=index?'filled':'')));
   card.append(count,body,track);
   deck.append(card);
 });
 function scrollToSections(){
   const offset=screen.scrollTop+stage.getBoundingClientRect().bottom-screen.getBoundingClientRect().top;
   screen.scrollTo({top:offset,behavior:reducedMotion.matches?'instant':'smooth'});
 }
 let tapIndex=0;
 let lastTap=0;
 const tap=button('',()=>{
   const now=performance.now();
   const shown=Number(hero.dataset.cardIndex||0);
   tapIndex=(now-lastTap<350?Math.max(shown,tapIndex):shown)+1;
   lastTap=now;
   if(tapIndex>=items.length){scrollToSections();return}
   const top=screen.scrollTop+stage.getBoundingClientRect().top-screen.getBoundingClientRect().top;
   const distance=Math.max(1,stage.offsetHeight-hero.offsetHeight);
   screen.scrollTo({top:top+distance*(tapIndex*.21+.105),behavior:'smooth'});
 },'bio-stack-tap');
 tap.type='button';
 tap.setAttribute('aria-label','Следующая карточка');
 const foot=el('div','','bio-stack-footer');
 const hint=button('К разделам  ↓',scrollToSections,'bio-scroll-hint');
 foot.append(el('span','Листай или нажимай на карточку'),hint);
 hero.append(nav,band,deck,tap,foot);
 stage.append(hero);

 const learn = el('section','','bio-learn');
 const learnHeading = el('div','','bio-section-head');
 learnHeading.append(el('h2','С чего начнём?'),
   button('Все учебные темы  ↗',openTopics,'bio-text-link'));
 const subjects = el('div','','bio-paths');
 const entries = [
   ['chem','Химия','От строения атома до реакций и расчётов',()=>newChat('chem')],
   ['bio','Биология','От строения клетки до наследственности',()=>newChat('bio')],
   ['video','Видеоуроки','Смотри разборы в удобном темпе',openVideos],
   ['quiz','Квизы','Проверь знания в Wayground',openQuizzes],
 ];
 for (const [symbol,title,description,action] of entries) {
   const card = button('',action,'bio-path');
   const top = el('span','','bio-path-top');
   const formula = navIcon(symbol);
   const arrow = el('span','↗','bio-path-arrow');
   arrow.setAttribute('aria-hidden','true');
   top.append(formula,arrow);
   card.append(top,el('strong',title),el('span',description,'bio-path-description'));
   subjects.append(card);
 }
 learn.append(learnHeading,subjects);

 const feature = el('section','','bio-feature');
 const image = el('img');
 image.src = new URL('./cell-hero.jpg',import.meta.url).href;
 image.alt = 'Монохромная иллюстрация разреза животной клетки';
 image.loading = 'lazy';
 const details = el('div','','bio-feature-copy');
 details.append(el('h2',chats.length?'Продолжить обучение':'Разбери первую тему'));
 if(chats.length){
   for(const chat of chats.slice(0,3))details.append(button(chat.name,()=>{
     controller?.abort();active=chat.id;page='chat';subject=chat.subject;updateSubject();render();
   },'overview-list-item'));
 }else{
   for(const entry of curriculum.flatMap(group=>group.topics.map(topic=>({topic,subject:group.subject}))).slice(0,3)){
     details.append(button(entry.topic.title,()=>{newChat(entry.subject);send(entry.topic.title)},'overview-list-item'));
   }
 }
 feature.append(image,details);
 landing.append(stage,learn,feature);
 return landing;
}
const modelData={atom:[['Ядро',150,100,26,'Содержит протоны и нейтроны.'],['Электрон',50,100,7,'Несёт отрицательный заряд.'],['Электрон',250,100,7,'Электронная оболочка показана условно.']],molecule:[['O',150,80,24,'Кислород'],['H',80,135,15,'Водород'],['H',220,135,15,'Водород']],cell:[['Ядро',150,95,35,'Хранит генетическую информацию.'],['Митохондрия',80,60,17,'Участвует в синтезе АТФ.'],['Рибосома',220,115,9,'Синтезирует белок.']],plant:[['Хлоропласт',75,100,22,'Фотосинтез.'],['Ядро',220,100,26,'Хранит ДНК.'],['Вакуоль',150,80,45,'Хранение воды и поддержание тургора.']],dna:[['А',85,50,12,'Аденин образует пару с тимином.'],['Т',215,50,12,'Тимин.'],['Г',85,125,12,'Гуанин образует пару с цитозином.'],['Ц',215,125,12,'Цитозин.']],mitosis:[['Профаза',40,90,16,'Хромосомы конденсируются.'],['Метафаза',115,90,16,'Хромосомы выстраиваются по экватору.'],['Анафаза',190,90,16,'Хроматиды расходятся.'],['Телофаза',265,90,16,'Формируются дочерние ядра.']]};
function visual(kind){const data=modelData[kind];if(!data)return el('div');const box=el('div','','model'),ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 300 200');const info=el('p','Нажми на элемент схемы, чтобы узнать его функцию.');if(['cell','plant','atom'].includes(kind)){const shape=document.createElementNS(ns,'ellipse');for(const [k,v] of Object.entries({cx:150,cy:100,rx:145,ry:85,fill:'none',stroke:'currentColor','stroke-width':2,opacity:.3}))shape.setAttribute(k,v);svg.append(shape)}if(kind==='molecule'||kind==='dna'){for(const [a,b] of kind==='dna'?[[0,1],[2,3]]:[[0,1],[0,2]]){const l=document.createElementNS(ns,'line');for(const [k,v] of Object.entries({x1:data[a][1],y1:data[a][2],x2:data[b][1],y2:data[b][2],stroke:'#777','stroke-width':5}))l.setAttribute(k,v);svg.append(l)}}data.forEach(([name,x,y,r,desc],i)=>{const g=document.createElementNS(ns,'g'),c=document.createElementNS(ns,'circle'),t=document.createElementNS(ns,'text');g.setAttribute('data-part',name);g.setAttribute('tabindex','0');g.setAttribute('role','button');g.setAttribute('aria-label',name);for(const [k,v] of Object.entries({cx:x,cy:y,r,fill:['#9279dc','#40ae99','#eab568','#79a7e4'][i%4]}))c.setAttribute(k,v);t.setAttribute('x',x);t.setAttribute('y',y+r+15);t.setAttribute('text-anchor','middle');t.setAttribute('font-size','10');t.setAttribute('fill','currentColor');t.textContent=name;g.append(c,t);g.onclick=()=>info.textContent=name+': '+desc;g.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')g.click()};svg.append(g)});box.append(svg,info);return box}
function quiz(q){const box=el('div','','quiz');box.append(el('strong',q.question));const buttons=q.options.map((o,i)=>button(o,()=>{buttons.forEach((b,j)=>{b.disabled=true;if(j===q.answer)b.classList.add('correct');if(j===i&&i!==q.answer)b.classList.add('wrong')});box.append(el('p',(i===q.answer?'Верно! 1/1. ':'Неверно. 0/1. ')+q.explanation))}));box.append(...buttons);return box}
function render(){history();
const changed=mountedPage!==page;
if(changed&&page!=='chat')attachments?.clear();
mountedPage=page;
if(changed)screen.scrollTop=0;
const isLanding=document.body.classList.toggle('landing-view',page==='home');
$('#sidebar').setAttribute('aria-label',isLanding?'Меню ChemBio AI':'Разделы ChemBio AI');
$('#composer').hidden=page!=='chat';
$('#home').classList.toggle('active',page==='home');
$('#subjectName').textContent={home:'Обзор',chat:'ИИ-репетитор',topics:'Учебные темы',presentations:'Презентации',videos:'Видеотека',quizzes:'Квизы'}[page];
$('.header-sub').textContent=page==='chat'?' / '+(subject==='bio'?'Биология':'Химия'):'';
$('#new').classList.toggle('active',page==='chat');
$('#presentations-nav').classList.toggle('active',page==='presentations');
$('#topics').classList.toggle('active',page==='topics');
$('#videos-nav').classList.toggle('active',page==='videos');
$('#quizzes-nav').classList.toggle('active',page==='quizzes');
document.querySelectorAll('.subject').forEach(link=>link.classList.toggle('active',page==='chat'&&link.dataset.subject===subject));
if(!changed&&['topics','presentations','videos','quizzes'].includes(page))return;
screen.replaceChildren();
if(page==='home'){
 const landing=welcome();
 if(changed)landing.classList.add('landing-enter');
 screen.append(landing);
 updateCardStack();
 return;
}
if(page==='topics'){screen.append(topicsPage());return}
if(page==='presentations'){
 const library=workspacePage('Библиотека презентаций','Учебные материалы по химии и биологии.','library-page');
 library.append(presentationPanel());
 screen.append(library);return;
}
if(page==='videos'){
 const library=workspacePage('Видеотека','Учебные видео по химии и биологии.','videos-page');
 library.append(videoPanel());
 screen.append(library);return;
}
if(page==='quizzes'){
 const library=workspacePage('Квизы','Выбери тему и открой тест на Wayground.');
 library.append(quizPanel());
 screen.append(library);return;
}
const c=current();
if(!c?.messages.length){screen.append(chatStart());return}
const wrap=el('div','','messages');for(const [i,m] of c.messages.entries()){const item=el('article','',`message ${m.role}`);if(m.role==='user'){
 if(m.hasPhoto){
   const photo=photoByMessage.get(m);
   if(photo){
     const thumbnail=el('img','','message-photo');
     thumbnail.src=photo;thumbnail.alt='Прикреплённое фото';
     item.append(thumbnail);
   }else item.append(el('small','В сообщении было фото','message-photo-label'));
 }
 item.append(el('div',m.content));
}else{item.append(el('div',m.result?.provider||!m.result?'ChemBio AI':'Учебная база','assistant-label'));if(m.result){const r=m.result;if(!r.provider)item.append(el('h2',r.title));item.append(r.provider?formatAnswer(r.text):el('div',r.text));if(r.example)item.append(el('div','Пример: '+r.example,'example'));if(r.visual)item.append(visual(r.visual));if(r.quiz)item.append(quiz(r.quiz));const actions=el('div','','actions');actions.append(button('Копировать',async()=>{try{await navigator.clipboard.writeText(m.content)}catch{alert('Не удалось скопировать')}}),button('Повторить',()=>{if(!controller){c.messages.splice(i);persist();request(c)}}));for(const [label,query,mo] of [['Проще','Объясни проще','explain'],['Подробнее','Объясни подробнее','notes'],['Пример','Приведи пример','solve'],['Похожая задача','Дай пример задачи','solve'],['Проверить знания','Проверь мои знания','quiz']])actions.append(button(label,()=>{mode=mo;syncModes();send(r.provider?query:r.title+'. '+query)}));item.append(actions)}else item.append(el('div',m.content||'Подбираю материал…'))}wrap.append(item)}screen.append(wrap);screen.scrollTop=screen.scrollHeight}
async function send(text){
 if(controller||attachments?.processing)return;
 const photo=text===undefined?attachments?.photo:null;
 const question=(text??$('#message').value).trim();
 if(!question&&!photo)return;
 if(page!=='chat')newChat();
 let chat=current();
 const content=question||'Опиши фото и помоги разобраться в том, что на нём показано.';
 if(!chat){
   chat={id:String(Date.now()),name:question?question.slice(0,50):'Разбор фото',subject,messages:[]};
   chats.unshift(chat);active=chat.id;
 }
 const message={role:'user',content:content.slice(0,5000)};
 if(photo){message.hasPhoto=true;photoByMessage.set(message,photo)}
 chat.messages.push(message);
 attachments?.clear();
 $('#message').value='';
 $('#message').rows=1;
 persist();
 await request(chat);
}
function chatPayload(chat){
 const context=chat.messages.slice(-23);
 let remaining=25_000;
 const recent=[];
 for(let i=context.length-1;i>=0;i--){
   const content=String(context[i].content).slice(0,5000);
   if(content.length>remaining)break;
   remaining-=content.length;
   recent.unshift({source:context[i],role:context[i].role,content});
 }
 const imageIndex=recent.findLastIndex(item=>photoByMessage.has(item.source));
 const image=imageIndex<0?null:{index:imageIndex,data:photoByMessage.get(recent[imageIndex].source)};
 return {subject:chat.subject,mode,effort,messages:recent.map(({role,content})=>({role,content})),image};
}
async function request(c){const m={role:'assistant',content:'Подбираю материал…'};const payload=chatPayload(c);c.messages.push(m);controller=new AbortController();$('#attach-photo').disabled=true;$('#send').textContent='■';$('#send').setAttribute('aria-label','Остановить ответ');render();try{const r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal});if(!r.ok)throw Error((await r.json()).error);const reader=r.body.getReader(),decoder=new TextDecoder();let buffer='',raw='';while(true){const {done,value}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});const lines=buffer.split('\n');buffer=lines.pop();for(const line of lines){if(!line)continue;raw+=JSON.parse(line).delta;const match=raw.match(/"text":"((?:[^"\\]|\\.)*)/);if(match){m.content=match[1].replace(/\\n/g,'\n');if(active===c.id)render()}}}m.result=JSON.parse(raw);m.content=m.result.title+'\n'+m.result.text+(m.result.example?'\n'+m.result.example:'')}catch(e){m.content=e.name==='AbortError'?'Получение материала остановлено.':'Ошибка: '+e.message}finally{controller=null;$('#attach-photo').disabled=false;$('#send').textContent='↑';$('#send').setAttribute('aria-label','Отправить');persist();render()}}
function openVideos(){page='videos';render();closeMenu()}
function openQuizzes(){page='quizzes';render();closeMenu()}
function showDialog(title){closeMenu();db.replaceChildren(el('h2',title));dialog.setAttribute('aria-label',title);dialog.showModal()};function field(ph,type='text'){const n=el('input');n.placeholder=ph;n.type=type;n.required=true;return n}function form(fields,fn,label){const f=el('form');const msg=el('div','','error');const submit=el('button',label,'primary');submit.type='submit';f.append(...fields,submit,msg);f.onsubmit=async e=>{e.preventDefault();try{await fn()}catch(err){msg.textContent=err.message}};return f}
function admin(){showDialog('Админ-панель');adminEditor()}
function adminEditor(){
 const sections=el('div','','admin-sections');
 sections.setAttribute('role','group');
 sections.setAttribute('aria-label','Раздел администрирования');
 const topics=el('section','','admin-pane');
 const panes=[['Темы',topics],['Видео',videoPanel(true)],['Квизы',quizPanel(true)],['Презентации',presentationPanel(true)],['ИИ',aiSettings()],...toolPanes()];
 for(const [,pane] of panes)pane.classList.add('admin-pane');
 function show(index){
   panes.forEach(([,pane],i)=>{pane.hidden=i!==index});
   Array.from(sections.children).forEach((toggle,i)=>toggle.setAttribute('aria-pressed',String(i===index)));
 }
 panes.forEach(([label],index)=>sections.append(button(label,()=>show(index),'mode-chip')));
 db.replaceChildren(el('h2','Управление материалами'),sections,...panes.map(([,pane])=>pane));
 show(0);
const name=field('Название раздела'),sub=el('select');for(const [v,t] of [['chem','Химия'],['bio','Биология']]){const o=el('option',t);o.value=v;sub.append(o)}const change=async b=>{curriculum=await api('curriculum',{method:'POST',body:JSON.stringify(b)});if(page==='topics'){mountedPage=undefined;render()}adminEditor()};topics.append(el('h3','Новый раздел'),form([name,sub],()=>change({kind:'section',name:name.value,subject:sub.value}),'Создать раздел'));const section=el('select');for(const s of curriculum){const o=el('option',s.name);o.value=s.id;section.append(o)}const title=field('Название темы'),text=el('textarea'),example=el('textarea');text.placeholder='Проверенный учебный материал';text.required=true;example.placeholder='Пример (необязательно)';topics.append(el('h3','Новая тема'),form([section,title,text,example],()=>change({kind:'topic',section:section.value,title:title.value,text:text.value,example:example.value}),'Добавить тему'));for(const s of curriculum){topics.append(el('h4',s.name));s.topics.forEach((t,index)=>{const row=el('div','','topic-row');row.append(el('span',t.title),button('Удалить',()=>{if(confirm('Удалить тему?'))change({kind:'deleteTopic',section:s.id,index}).catch(e=>alert(e.message))}));topics.append(row)})}}
$('#home').onclick=()=>{controller?.abort();page='home';active=null;persist();render();closeMenu()};$('#new').onclick=()=>newChat();$('#search').oninput=history;$('#topics').onclick=openTopics;const presentationsNav=button('Презентации',openPresentations,'nav');presentationsNav.id='presentations-nav';const videosNav=button('Видеотека',openVideos,'nav');videosNav.id='videos-nav';const quizzesNav=button('Квизы',openQuizzes,'nav');quizzesNav.id='quizzes-nav';$('#topics').after(presentationsNav,videosNav,quizzesNav);document.querySelectorAll('.subject').forEach(b=>b.onclick=()=>newChat(b.dataset.subject));$('#theme').onclick=()=>{document.body.classList.toggle('dark');save('dark',document.body.classList.contains('dark'))};$('#menu').onclick=toggleMenu;$('#overlay').onclick=()=>closeMenu(true);$('#sidebar-close').onclick=()=>closeMenu(true);$('#close').onclick=()=>dialog.close();$('#reasoning-effort').hidden=true;const modeOptions=[...$('#mode').options];
for(const option of modeOptions){
 const chip=button(option.textContent,()=>{mode=option.value;syncModes();persist()},'mode-chip');
 chip.dataset.mode=option.value;
 $('#mode-picker').append(chip);
}
const sidebarIcons={
 home:'M3 10l9-7 9 7v10H3z M9 20v-6h6v6',
 chat:'M4 5h16v11H9l-5 4z M8 10h8 M8 13h5',
 chem:'M9 3h6 M10 3v7l-6 9a1 1 0 0 0 1 2h14a1 1 0 0 0 1-2l-6-9V3 M7 15h10',
 bio:'M20 4C11 4 5 8 6 15c1 5 7 5 11 1 3-3 3-8 3-12z M4 21l10-10',
 topics:'M3 5h7a2 2 0 0 1 2 2v13a3 3 0 0 0-3-2H3z M21 5h-7a2 2 0 0 0-2 2v13a3 3 0 0 1 3-2h6z',
 presentations:'M3 4h18v13H3z M12 17v4 M8 21h8 M7 13l3-3 3 2 4-4',
 video:'M3 5h18v14H3z M10 9l5 3-5 3z',
 photo:'M3 5h18v14H3z M3 16l5-5 4 4 3-3 6 6 M16 9h.01',
 quiz:'M7 3h10v3h3v15H4V6h3z M8 11l1 1 3-3 M13 12h4 M8 16l1 1 3-3 M13 17h4',
 theme:'M20 15a8 8 0 0 1-11-11 8.5 8.5 0 1 0 11 11z',
 settings:'M4 6h16 M4 12h16 M4 18h16 M8 4v4 M15 10v4 M10 16v4',
 admin:'M12 3l8 3v5c0 5-3 8-8 10-5-2-8-5-8-10V6z M9 12l2 2 4-4',
};
function navIcon(name){
 const ns='http://www.w3.org/2000/svg';
 const svg=document.createElementNS(ns,'svg');
 svg.classList.add('menu-icon');
 svg.setAttribute('viewBox','0 0 24 24');
 svg.setAttribute('aria-hidden','true');
 svg.setAttribute('fill','none');
 svg.setAttribute('stroke','currentColor');
 svg.setAttribute('stroke-width','1.6');
 svg.setAttribute('stroke-linecap','round');
 svg.setAttribute('stroke-linejoin','round');
 const path=document.createElementNS(ns,'path');
 path.setAttribute('d',sidebarIcons[name]);
 svg.append(path);
 return svg;
}
for(const [selector,name] of [
 ['#home','home'],['#new','chat'],['[data-subject=chem]','chem'],['[data-subject=bio]','bio'],
 ['#topics','topics'],['#presentations-nav','presentations'],['#videos-nav','video'],['#quizzes-nav','quiz'],
 ['#theme','theme'],['#settings','settings'],['#admin','admin'],
]){
 const control=$(selector);
 control.querySelector('.dot')?.remove();
 control.prepend(navIcon(name));
}
const browserButton=$('#browser-ai-toggle');
function updateBrowserMode(){
 const enabled=localStorage.getItem('cb_browser_ai')==='yes';
 browserButton.textContent=enabled?'Перейти к учебной базе':'Включить ИИ';
 browserButton.setAttribute('aria-pressed',String(enabled));
 $('#attach-photo').hidden=true;
 if(enabled){
   $('.status').replaceChildren(el('i'),document.createTextNode(' ИИ в браузере'));
   $('#composer > p').textContent='Режим Qwen. При первом вопросе скачивается модель (~530 МБ).';
 }else refreshAI();
}
browserButton.onclick=()=>{
 if(controller)return;
 const enabled=localStorage.getItem('cb_browser_ai')==='yes';
 if(!enabled&&!confirm('Для первого ответа нужно скачать около 530 МБ. Лучше подключиться к Wi‑Fi. Включить ИИ?'))return;
 if(!enabled)attachments?.clear();
 localStorage.setItem('cb_browser_ai',enabled?'no':'yes');
 updateBrowserMode();
};
const composer=$('#composer');
const attachButton=$('#attach-photo');
attachButton.prepend(navIcon('photo'));
attachments=createPhotoInput({
 input:$('#photo-input'),button:attachButton,preview:$('#photo-preview'),status:$('#photo-status'),
 composer,message:$('#message'),busy:()=>Boolean(controller),
});
const effortButton=$('#reasoning-effort');
function syncEffort(){
 effortButton.textContent=effort==='high'?'Усилие: максимум':'Усилие: среднее';
 effortButton.setAttribute('aria-pressed',String(effort==='high'));
}
effortButton.onclick=()=>{
 effort=effort==='high'?'medium':'high';
 save('reasoning_effort',effort);
 syncEffort();
};
syncEffort();
syncModes();$('#send').onclick=()=>controller?controller.abort():send();$('#message').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()}};$('#message').oninput=()=>{$('#message').rows=Math.min(5,Math.max(1,$('#message').value.split('\n').length))};$('#admin').onclick=admin;$('#settings').onclick=()=>{showDialog('Настройки');db.append(el('p','Чаты хранятся на этом устройстве и не синхронизируются. Учебные темы сохраняются в браузере этого устройства.'),button('Экспорт истории',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(chats,null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download='chembio-history.json';a.click();URL.revokeObjectURL(url)}),button('Очистить историю',()=>{if(confirm('Удалить все локальные чаты?')){chats=[];active=null;persist();render();dialog.close()}}))};if(load('dark',false))document.body.classList.add('dark');updateSubject();try{curriculum=await api('curriculum')}catch{screen.append(el('p','Сервер недоступен.','error'))}render();

updateBrowserMode();




function syncModes(){
 $('#mode').value=mode;
 for(const chip of $('#mode-picker').children)chip.setAttribute('aria-pressed',String(chip.dataset.mode===mode));
}


document.addEventListener('keydown',event=>{if(event.key==='Escape'&&document.body.classList.contains('open'))closeMenu(true)});

dialog.addEventListener('close',()=>{
 if(dialog.getAttribute('aria-label')!=='Админ-панель')return;
 if(['videos','presentations','quizzes'].includes(page)){
   mountedPage=undefined;
   render();
 }
});
function updateCardStack(){
 const stage=screen.querySelector('.bio-stack-stage');
 if(!stage)return;
 const hero=stage.firstElementChild;
 const travel=Math.max(1,stage.offsetHeight-hero.offsetHeight);
 const progress=Math.min(1,Math.max(0,screen.scrollTop/travel));
 hero.style.setProperty('--deck-progress',progress.toFixed(4));
 if(reducedMotion.matches)return;
 const cards=[...stage.querySelectorAll('.bio-stack-card')];
 const rises=cards.map((_,index)=>{
   if(index===0)return 1;
   const t=Math.min(1,Math.max(0,(progress-index*.21+.08)/.17));
   return t*t*(3-2*t);
 });
 const currentCard=rises.findLastIndex(rise=>rise>=.98);
 hero.dataset.cardIndex=String(currentCard);
 hero.querySelector('.bio-stack-tap').setAttribute('aria-label',
   currentCard===cards.length-1?'К учебным разделам':'Следующая карточка');
 cards.forEach((card,index)=>{
   const rise=rises[index];
   const depth=rises.slice(index+1).reduce((sum,value)=>sum+value,0);
   card.style.setProperty('--rise',rise.toFixed(4));
   card.style.setProperty('--depth',depth.toFixed(4));
   card.style.setProperty('--lean',index%2===0?'-1':'1');
   card.classList.toggle('stack-visible',rise>0);
 });
}
let stackFrame=0;
function scheduleCardStack(){
 if(stackFrame)return;
 stackFrame=requestAnimationFrame(()=>{
   stackFrame=0;
   updateCardStack();
 });
}
screen.addEventListener('scroll',scheduleCardStack,{passive:true});
window.addEventListener('resize',scheduleCardStack);
reducedMotion.addEventListener('change',scheduleCardStack);

;(()=>{})();
const server=Boolean(document.querySelector('script[src="/app.js"]'))
const endpoint=server?'/api/study-tools':'./study-tools.json'
const labels=['Карточки','Таблица Менделеева','Химический сапёр','Фоновая музыка']
const defaults={cards:[['Что определяет порядковый номер элемента?','Число протонов в ядре.'],['Какой элемент обозначают Fe?','Железо'],['Где в растительной клетке идёт фотосинтез?','В хлоропластах.'],['Формула углекислого газа?','CO₂']],table:'https://www.rsc.org/periodic-table',game:'',music:'',name:''}
const keys=['cards','table','game','music']
const audio=new Audio()
audio.loop=true
audio.volume=.3
let state={...defaults},failed=false
const ready=window.fetch(endpoint,{cache:'no-store'}).then(async r=>{
 if(!r.ok)throw Error()
 Object.assign(state,await r.json())
}).catch(()=>failed=server).then(()=>{if(!server)try{Object.assign(state,JSON.parse(localStorage.cbTools||'{}'))}catch{}})
function url(s){if(!s)return '';const u=new URL(s);if(u.protocol!=='https:')throw Error();return u.href}
function openLink(s){
 const a=el('a','Открыть ↗','primary')
 a.href=url(s);a.target='_blank';a.rel='noopener noreferrer'
 return a
}
async function saveTools(patch,msg){
 const next={...state,...patch}
 try{
 if(server){
 const r=await window.fetch(endpoint,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(patch)})
 if(!r.ok)throw Error()
 }else localStorage.cbTools=JSON.stringify(next)
 state=next
 if('music' in patch){audio.pause();audio.removeAttribute('src');audio.load()}
 msg.textContent=server?'Сохранено для всех учеников.':'Сохранено в этом браузере.'
 }catch{msg.textContent=server?'Ошибка сохранения. Проверьте вход и хранилище.':'Недостаточно места. Попробуйте файл меньшего размера.'}
}
function editor(i){
 const box=el('section','','toolBox'),msg=el('p')
 msg.role='status'
 ready.then(()=>{
 if(failed){box.append(el('p','Настройки недоступны. Проверьте подключение.'));return}
 const key=keys[i],input=el(i===0?'textarea':'input')
 input.setAttribute('aria-label',labels[i])
 box.append(el('h3',labels[i]))
 if(i===3){
 input.type='file';input.accept='audio/mpeg,audio/wav,audio/ogg,audio/mp4'
 box.append(el('p',(state.name||'Выберите аудиофайл')+' · до 3 МБ'),input,button('Загрузить',()=>{
 const f=input.files[0]
 if(!f||!f.type.startsWith('audio/')||f.size>3145728){msg.textContent='Выберите аудиофайл до 3 МБ.';return}
 const reader=new FileReader()
 reader.onload=()=>saveTools({music:reader.result,name:f.name},msg)
 reader.onerror=()=>msg.textContent='Не удалось прочитать файл.'
 reader.readAsDataURL(f)
 }),button('Убрать музыку',()=>saveTools({music:'',name:''},msg)))
 }else{
 if(!i){input.rows=7;input.value=state.cards.map(c=>c.join(' | ')).join('\n');box.append(el('p','По одной карточке на строку. Разделяйте вопрос и ответ знаком |.'))}
 else{input.type='url';input.placeholder='https://…';input.value=state[key]}
 box.append(input,button('Сохранить',()=>{
 try{
 let value=input.value.trim()
 if(i)value=url(value)
 else{
 value=value.split('\n').filter(Boolean).map(l=>l.split('|').map(t=>t.trim()))
 if(!value.length||value.some(c=>c.length!==2||!c[0]||!c[1]))throw Error()
 }
 saveTools({[key]:value},msg)
 }catch{msg.textContent=i?'Введите полную ссылку https://…':'Проверьте формат «вопрос | ответ».'}
 }))
 if(i)box.append(button('Открыть ↗',()=>{try{const s=url(input.value.trim());if(!s)throw Error();openLink(s).click()}catch{msg.textContent='Сначала укажите ссылку.'}}))
 }
 box.append(msg)
 if(!server)box.append(el('small','Для всех учеников замените study-tools.json в репозитории экспортированным файлом.'),button('Экспорт настроек',()=>{
 const a=el('a');a.download='study-tools.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(state)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
 }))
 })
 return box
}
async function openTool(i){
 await ready
 showDialog(labels[i])
 const box=el('section','','toolBox')
 db.append(box)
 if(failed)return box.append(el('p','Не удалось загрузить настройки.'))
 if(i===3){
 if(!state.music)return box.append(el('p','Музыка пока не загружена.'))
 if(!audio.hasAttribute('src'))audio.src=state.music
 const play=button(audio.paused?'▶ Включить':'Ⅱ Пауза',async()=>{
 if(!audio.paused){audio.pause();play.textContent='▶ Включить';return}
 try{await audio.play();play.textContent='Ⅱ Пауза'}catch{play.textContent='Ошибка воспроизведения'}
})
const volume=el('input')
volume.type='range';volume.min=0;volume.max=1;volume.step=.01;volume.value=audio.volume
volume.setAttribute('aria-label','Громкость')
volume.oninput=()=>audio.volume=Number(volume.value)
 box.append(el('strong',state.name),play,el("small","Громкость"),volume,el('p','Нажмите ▶ для запуска. Музыка продолжит играть после закрытия окна.'))
 return
 }
 if(i){
 const s=state[keys[i]]
 box.append(el('p',i===1?'Выберите элемент в таблице, чтобы посмотреть его свойства.':'Откройте симулятор в новой вкладке.'),s?openLink(s):el('p','Ссылка пока не добавлена.'))
 return
 }
 let n=0,side=0
 const count=el('small'),card=button('',()=>{side=1-side;draw()},'flipCard')
 function draw(){count.textContent=(n+1)+' из '+state.cards.length+' · '+(side?'Ответ':'Вопрос');card.textContent=state.cards[n][side]}
 function move(d){n=(n+d+state.cards.length)%state.cards.length;side=0;draw()}
 box.append(count,card,el('small','Нажмите на карточку, чтобы перевернуть её.'),button('← Назад',()=>move(-1)),button('Дальше →',()=>move(1)))
 draw()
}
const toolPanes=()=>labels.map((l,i)=>[l,editor(i)])
const anchor=document.querySelector('#topics')
let musicBtn
labels.forEach((l,i)=>{
 const b=button(l,()=>openTool(i),'nav studyNav')
 b.prepend(el('span',['▤','⚛','⚑','♫'][i]))
 anchor.parentNode.insertBefore(b,document.querySelector('.toolsEnd')||anchor.nextElementSibling)
 if(i===3)musicBtn=b
})
audio.onplay=()=>musicBtn.lastChild.textContent='Музыка · играет'
audio.onpause=()=>musicBtn.lastChild.textContent=labels[3]
const css=el('style',`
#sidebar{overflow-y:auto}#sidebar>*:not(#history){flex-shrink:0}#history{min-height:48px}
#sidebar .studyNav{font-size:13px;line-height:1.3;gap:8px;padding:7px 9px}
.studyNav span{font-size:19px;width:20px;color:#a7dcc2}
.admin-sections{display:flex!important;flex-wrap:wrap;gap:6px}
.toolBox{padding:10px 0;overflow-wrap:anywhere}
.toolBox textarea,.toolBox input,.toolBox audio{display:block;width:100%;margin:12px 0;box-sizing:border-box}
.toolBox textarea{font:inherit;background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:12px;padding:12px}
.toolBox .secondary{margin:6px 6px 6px 0}.toolBox a{display:inline-block;text-decoration:none;margin:10px 0}
.toolBox small{display:block;margin:10px 0}
.toolBox .flipCard{display:block;width:100%;min-height:170px;border-radius:18px;background:var(--soft);color:var(--text);font-size:21px;padding:24px;font-weight:600;white-space:normal}
`)
document.head.append(css)

