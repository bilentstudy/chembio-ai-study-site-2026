import * as lib from './library.js?v=lib1'
import {scope,account,caption,attach} from './student.js?v=lib1'
import { localFiles, getPresentation, presentationRequest } from './presentations.js?v=lib1';
import { createPhotoInput } from './chat-photo.js';
import { videoPanel, quizPanel, formatAnswer } from './study.js?v=lib1';
import {localFetch as fetch} from "./local-api.js";
const $=s=>document.querySelector(s), el=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text||'';if(cls)n.className=cls;return n};
function presentationPanel(isAdmin=false){const panel=el('section','','presentations-panel'),list=el('div','','presentation-list'),notice=el('p','Загрузка списка…','presentation-notice');panel.append(el('h2',isAdmin?'Презентации и файлы':'Презентации'),el('p','PPTX, PPT, PDF, ODP, KEY и другие форматы. Максимум 20 МБ на файл. Файлы доступны всем вошедшим ученикам.'),notice);if(isAdmin){const upload=el('form'),name=field('Название презентации'),topic=el('input'),file=el('input'),sub=el('select'),submit=el('button','Загрузить файл','primary'),message=el('p','','presentation-notice');name.required=false;topic.placeholder='Тема (необязательно)';file.type='file';file.required=true;file.setAttribute('aria-label','Выберите презентацию');for(const [v,t] of [['chem','Химия'],['bio','Биология']]){const o=el('option',t);o.value=v;sub.append(o)}upload.append(name,sub,topic,file,submit,message);upload.onsubmit=async e=>{e.preventDefault();const selected=file.files[0];if(!selected)return;if(selected.size>20*1024*1024){message.textContent='Файл превышает 20 МБ.';return}submit.disabled=true;message.textContent='Загружаем файл…';const data=new FormData();data.append('file',selected);data.append('title',name.value||selected.name);data.append('subject',sub.value);data.append('topic',topic.value);try{await presentationRequest('',{method:'POST',body:data});message.textContent='Файл сохранён!';upload.reset();await refresh()}catch(err){message.textContent=err.message}finally{submit.disabled=false}};panel.append(upload)}panel.append(list);async function refresh(){try{const items=await presentationRequest();list.replaceChildren();notice.textContent=items.length?`${items.length} материалов`:'Пока нет презентаций.';for(const item of items){const card=el('div','','presentation-row'),icon=el('div',(item.name.split('.').pop()||'FILE').slice(0,5).toUpperCase(),'file-icon'),meta=el('div','','presentation-meta');meta.append(el('strong',item.title||item.name),el('small',`${item.subject==='bio'?'Биология':'Химия'}${item.topic?' · '+item.topic:''} · ${(item.size/1048576).toFixed(2)} МБ`),el('small',item.name));const a=el('a','Скачать','secondary');a.href='#';a.onclick=async event=>{event.preventDefault();try{const file=await getPresentation(item.id);const url=URL.createObjectURL(file);const link=el('a');link.href=url;link.download=item.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(error){notice.textContent=error.message}};card.append(icon,meta,a);if(isAdmin)card.append(button('Удалить',async()=>{if(!confirm('Удалить этот файл навсегда?'))return;try{await presentationRequest('/'+encodeURIComponent(item.id),{method:'DELETE'});await refresh()}catch(e){notice.textContent=e.message}}));list.append(card)}}catch(e){notice.textContent=e.message}}panel.append(button('Обновить список',refresh));refresh();return panel}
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
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(scope+'cb_'+k))??d}catch{return d}}, save=(k,v)=>localStorage.setItem(scope+'cb_'+k,JSON.stringify(v));let chats=load('chats',[]),subject=load('subject','chem'),active=load('active',null),mode=load('mode','explain'),controller=null,curriculum=[];const screen=$('#screen'),dialog=$('#dialog'),db=$('#dialogBody');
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
 const profile=button(caption,account,'accountAction')
 links.append(profile,button('ИИ-репетитор',()=>{newChat();$('#message').focus()},'bio-nav-text'),menu);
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

screen.replaceChildren();
if(page==='home'){
 const landing=welcome();
 if(changed)landing.classList.add('landing-enter');
 screen.append(landing);
 updateCardStack();
 return;
}
if(page==='topics'){const area=topicsPage(),before=JSON.stringify(curriculum);screen.append(area);api('curriculum').then(data=>{if(area.isConnected&&JSON.stringify(data)!==before){curriculum=data;area.replaceWith(topicsPage())}}).catch(()=>area.prepend(el('p','Не удалось обновить темы.')));return}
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
async function admin(){
 if(!lib.signed){closeMenu();return account()}
 showDialog('Админ-панель');db.append(el('p','Загрузка…'))
 try{
 if(!await lib.canEdit()){db.append(el('p','Публиковать материалы может только редактор.'));db.querySelector('p').remove();return}
 await refreshTools();curriculum=await api('curriculum');adminEditor()
 }catch(e){db.append(el('p',e.message));db.querySelector('p').remove()}
}
function adminEditor(){
 const sections=el('div','','admin-sections');
 sections.setAttribute('role','group');
 sections.setAttribute('aria-label','Раздел администрирования');
 const topics=el('section','','admin-pane');
 const panes=[['Темы',topics],['Видео',videoPanel(true)],['Квизы',quizPanel(true)],['Презентации',presentationPanel(true)],['ИИ',aiSettings()],...toolPanes(),['Перенос',migration()]];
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
syncModes();$('#send').onclick=()=>controller?controller.abort():send();$('#message').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()}};$('#message').oninput=()=>{$('#message').rows=Math.min(5,Math.max(1,$('#message').value.split('\n').length))};$('#admin').onclick=admin;$('#settings').onclick=()=>{showDialog('Настройки');db.append(el('p','Чаты хранятся на этом устройстве и не синхронизируются. Общие учебные материалы доступны после входа.'),button('Экспорт истории',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(chats,null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download='chembio-history.json';a.click();URL.revokeObjectURL(url)}),button('Очистить историю',()=>{if(confirm('Удалить все локальные чаты?')){chats=[];active=null;persist();render();dialog.close()}}))};if(load('dark',false))document.body.classList.add('dark');updateSubject();render();api('curriculum').then(data=>curriculum=data).catch(()=>{});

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
const labels=['Карточки','Таблица Менделеева','Химический сапёр','Фоновая музыка']
const defaults={cards:[['Что определяет порядковый номер элемента?','Число протонов в ядре.'],['Какой элемент обозначают Fe?','Железо'],['Где в растительной клетке идёт фотосинтез?','В хлоропластах.'],['Формула углекислого газа?','CO₂']],table:'https://www.rsc.org/periodic-table',game:'',music:'',name:''}
const keys=['cards','table','game','music']
const audio=new Audio()
audio.loop=true
audio.volume=.3
let state={...defaults},rows={}
async function refreshTools(){
 const entries=await Promise.all(keys.map(async k=>[k,await lib.readItem(k)]))
 rows=Object.fromEntries(entries)
 state={...defaults}
 for(const r of Object.values(rows))if(r)Object.assign(state,r.data)
}
function url(s){if(!s)return '';const u=new URL(s);if(u.protocol!=='https:')throw Error();return u.href}
function openLink(s){
 const a=el('a','Открыть ↗','primary')
 a.href=url(s);a.target='_blank';a.rel='noopener noreferrer'
 return a
}
async function saveTools(patch,msg){
 try{
 const k=Object.keys(patch)[0]
 rows[k]=await lib.writeItem(k,patch,rows[k])
 Object.assign(state,patch)
 msg.textContent='Опубликовано для всех учеников.'
 }catch(e){msg.textContent=e.message}
}
let currentAudio='',expires=0
function resetAudio(){
 audio.pause();audio.removeAttribute('src');audio.load();currentAudio=''
}
async function player(box,path,name){
 const title=el('strong',name),info=el('p','Подготавливаем запись…')
 box.append(title,info)
 if(!path)return
 try{
 if(currentAudio!==path||(audio.paused&&Date.now()>expires)){
 const src=path.startsWith('data:audio/')?path:await lib.audioURL(path)
 if(!box.isConnected)return
 resetAudio();currentAudio=path;expires=Date.now()+13500000;audio.src=src
 }
 const play=button('',async()=>{
 if(!audio.paused){audio.pause();return}
 try{if(audio.error)audio.load();await audio.play()}catch{info.textContent='Не удалось запустить музыку. Проверьте соединение или выберите MP3.'}
 })
 const sync=()=>{play.textContent=audio.paused?'▶ Включить':'Ⅱ Пауза'}
 sync()
 const controller=new AbortController()
 for(const ev of ['play','pause'])audio.addEventListener(ev,sync,{signal:controller.signal})
 dialog.addEventListener('close',()=>controller.abort(),{once:true})
 const volume=el('input');volume.type='range';volume.min=0;volume.max=1;volume.step=.01;volume.value=audio.volume
 volume.setAttribute('aria-label','Громкость');volume.oninput=()=>{audio.muted=false;audio.volume=Number(volume.value)}
 info.textContent='Музыка продолжит играть после закрытия окна.'
 box.append(play,el('small','Громкость'),volume)
 }catch(e){info.textContent=e.message}
}
function musicEditor(box,input,msg){
 input.type='file';input.accept='audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac,.opus,.webm'
 const now=el('p',state.name||'Запись пока не выбрана'),preview=el('audio')
 preview.controls=true;preview.hidden=true
 let tmp=''
 input.onchange=()=>{
 if(tmp)URL.revokeObjectURL(tmp)
 const file=input.files[0];preview.hidden=!file
 if(file){tmp=URL.createObjectURL(file);preview.src=tmp}
 }
 dialog.addEventListener('close',()=>{preview.pause();if(tmp)URL.revokeObjectURL(tmp)},{once:true})
 const publish=async f=>{
 if(f===undefined){msg.textContent='Сначала выберите файл.';return}
 if(!f&&!confirm('Убрать общую музыку у всех учеников?'))return
 preview.pause();add.disabled=remove.disabled=true;msg.textContent=f?'Проверяем и загружаем…':'Убираем запись…'
 try{
 const row=await lib.publishAudio(f,rows.music)
 rows.music=row;Object.assign(state,row.data);resetAudio()
 now.textContent=state.name||'Запись не выбрана';input.value='';preview.hidden=true
 msg.textContent=f?'Музыка опубликована. Откройте «Фоновая музыка» и нажмите «Включить».':'Музыка убрана.'
 }catch(e){msg.textContent=e.message}finally{add.disabled=remove.disabled=false}
 }
 const add=button('Загрузить',()=>publish(input.files[0])),remove=button('Убрать музыку',()=>publish(null))
 box.append(now,el('small','До 25 МБ. Для телефонов рекомендуем MP3. Перед публикацией можно прослушать трек.'),input,preview,add,remove)
}
function migration(){
 const panel=el('section','','toolBox')
 panel.append(el('h3','Перенос из старой версии'),el('p','Откройте на устройстве, где добавляли материалы. Каждая кнопка публикует выбранный материал для всех вошедших учеников. Локальная копия останется.'))
 function offer(label,fn){
 const line=el('div'),msg=el('small'),b=button(label,async()=>{
 if(!confirm('Опубликовать «'+label+'» для всех учеников?'))return
 b.disabled=true;msg.textContent='Переносим…'
 try{await fn();msg.textContent='Опубликовано. Откройте раздел заново.'}catch(e){msg.textContent=e.message;b.disabled=false}
 });line.append(b,msg);panel.append(line)
 }
 const old=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}}
 const tools=old('cbTools')
 if(tools?.music?.startsWith('data:audio/'))offer('Музыка · '+tools.name,async()=>{
 const blob=await (await window.fetch(tools.music)).blob()
 const row=await lib.publishAudio(new File([blob],tools.name,{type:blob.type}),rows.music)
 rows.music=row;Object.assign(state,row.data);resetAudio()
 })
 for(const [k,title,value] of [['videos','Видео',old('cb_videos')],['quizzes','Квизы',old('cb_wayground_quizzes')],['topics','Учебные темы',old('cb_curriculum')],['cards','Карточки',tools?.cards]]){
 if(!Array.isArray(value)||!value.length)continue
 offer(title+' · '+value.length,async()=>{
 const prev=await lib.readItem(k)
 if(prev&&k==='cards'&&!confirm('Заменить общие карточки локальными?'))throw Error('Отменено.')
 let next=structuredClone(prev?.data||[])
 if(k==='cards')next={cards:value}
 else for(const item of value){
 const same=next.find(v=>k==='quizzes'?v.url===item.url:v.id===item.id)
 if(!same)next.push(item)
 else if(k==='topics')for(const t of item.topics)if(!same.topics.some(x=>x.title===t.title))same.topics.push(t)
 }
 await lib.writeItem(k,next,prev)
 })
 }
 localFiles().then(items=>{
 for(const {file,title,topic,subject,name} of items)offer('Файл · '+name,async()=>{
 if((await lib.files()).some(x=>x.name===name&&x.size===file.size))throw Error('Файл с таким именем и размером уже опубликован.')
 await lib.publishFile(file,{title,topic,subject})
 })
 if(panel.children.length===2)panel.append(el('small','В этом браузере старых материалов нет.'))
 }).catch(()=>panel.append(el('small','Нет доступа к хранилищу этого браузера.')))
 return panel
}
function editor(i){
 const box=el('section','','toolBox'),msg=el('p')
 msg.role='status'
 {

 const key=keys[i],input=el(i===0?'textarea':'input')
 input.setAttribute('aria-label',labels[i])
 box.append(el('h3',labels[i]))
 if(i===3){
 musicEditor(box,input,msg)
 }else{
 if(!i){input.rows=7;input.value=state.cards.map(c=>c.join(' | ')).join('\n');box.append(el('p','По одной карточке на строку. Разделяйте вопрос и ответ знаком |.'))}
 else{if(i===2)box.append(el('p','Игра встроена в сайт. Ссылка ниже служит для проверки внешней версии.'));if(i===1)box.append(el('p','Встроенная таблица открывается сразу. Здесь можно указать дополнительный справочник.'));input.type='url';input.placeholder='https://…';input.value=state[key]}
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
 }
 return box
}
async function openTool(i){
 if(i===2){location.href='./saper.html';return}
 if(i===1){closeMenu();try{Object.assign(state,(await lib.readItem('table'))?.data||{})}catch{}periodicView();return}
 showDialog(labels[i])
 const box=el('section','','toolBox')
 db.append(box)
 try{
 const r=await lib.readItem(keys[i]);Object.assign(state,r?.data||{})
 }catch(e){box.append(el('p',e.message));return}
 if(i===3){
 if(!lib.signed){box.append(el('p','Войдите, чтобы слушать общую музыку.'),button('Войти',()=>{dialog.close();account()}));return}
 if(!state.music)return box.append(el('p','Редактор пока не опубликовал музыку.'))
 await player(box,state.music,state.name);return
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
.toolBox audio[hidden]{display:none!important}.toolBox small{display:block;margin:10px 0}
.toolBox .flipCard{display:block;width:100%;min-height:170px;border-radius:18px;background:var(--soft);color:var(--text);font-size:21px;padding:24px;font-weight:600;white-space:normal}
`)
document.head.append(css)


const periodicData=[[1,"H","Водород",1,1,1,1.008,[1],9],[2,"He","Гелий",18,1,1,4,[2],6],[3,"Li","Литий",1,2,2,6.94,[2,1],0],[4,"Be","Бериллий",2,2,2,9.01,[2,2],1],[5,"B","Бор",13,2,2,10.81,[2,3],4],[6,"C","Углерод",14,2,2,12.01,[2,4],9],[7,"N","Азот",15,2,2,14.01,[2,5],9],[8,"O","Кислород",16,2,2,16,[2,6],9],[9,"F","Фтор",17,2,2,19,[2,7],5],[10,"Ne","Неон",18,2,2,20.18,[2,8],6],[11,"Na","Натрий",1,3,3,22.99,[2,8,1],0],[12,"Mg","Магний",2,3,3,24.3,[2,8,2],1],[13,"Al","Алюминий",13,3,3,26.98,[2,8,3],3],[14,"Si","Кремний",14,3,3,28.09,[2,8,4],4],[15,"P","Фосфор",15,3,3,30.97,[2,8,5],9],[16,"S","Сера",16,3,3,32.06,[2,8,6],9],[17,"Cl","Хлор",17,3,3,35.45,[2,8,7],5],[18,"Ar","Аргон",18,3,3,39.95,[2,8,8],6],[19,"K","Калий",1,4,4,39.1,[2,8,8,1],0],[20,"Ca","Кальций",2,4,4,40.08,[2,8,8,2],1],[21,"Sc","Скандий",3,4,4,44.96,[2,8,9,2],2],[22,"Ti","Титан",4,4,4,47.87,[2,8,10,2],2],[23,"V","Ванадий",5,4,4,50.94,[2,8,11,2],2],[24,"Cr","Хром",6,4,4,52,[2,8,13,1],2],[25,"Mn","Марганец",7,4,4,54.94,[2,8,13,2],2],[26,"Fe","Железо",8,4,4,55.845,[2,8,14,2],2],[27,"Co","Кобальт",9,4,4,58.93,[2,8,15,2],2],[28,"Ni","Никель",10,4,4,58.69,[2,8,16,2],2],[29,"Cu","Медь",11,4,4,63.55,[2,8,18,1],2],[30,"Zn","Цинк",12,4,4,65.38,[2,8,18,2],2],[31,"Ga","Галлий",13,4,4,69.72,[2,8,18,3],3],[32,"Ge","Германий",14,4,4,72.63,[2,8,18,4],4],[33,"As","Мышьяк",15,4,4,74.92,[2,8,18,5],4],[34,"Se","Селен",16,4,4,78.97,[2,8,18,6],9],[35,"Br","Бром",17,4,4,79.9,[2,8,18,7],5],[36,"Kr","Криптон",18,4,4,83.8,[2,8,18,8],6],[37,"Rb","Рубидий",1,5,5,85.47,[2,8,18,8,1],0],[38,"Sr","Стронций",2,5,5,87.62,[2,8,18,8,2],1],[39,"Y","Иттрий",3,5,5,88.91,[2,8,18,9,2],2],[40,"Zr","Цирконий",4,5,5,91.22,[2,8,18,10,2],2],[41,"Nb","Ниобий",5,5,5,92.91,[2,8,18,12,1],2],[42,"Mo","Молибден",6,5,5,95.95,[2,8,18,13,1],2],[43,"Tc","Технеций",7,5,5,98,[2,8,18,13,2],2],[44,"Ru","Рутений",8,5,5,101.07,[2,8,18,15,1],2],[45,"Rh","Родий",9,5,5,102.91,[2,8,18,16,1],2],[46,"Pd","Палладий",10,5,5,106.42,[2,8,18,18],2],[47,"Ag","Серебро",11,5,5,107.87,[2,8,18,18,1],2],[48,"Cd","Кадмий",12,5,5,112.41,[2,8,18,18,2],2],[49,"In","Индий",13,5,5,114.82,[2,8,18,18,3],3],[50,"Sn","Олово",14,5,5,118.71,[2,8,18,18,4],3],[51,"Sb","Сурьма",15,5,5,121.76,[2,8,18,18,5],4],[52,"Te","Теллур",16,5,5,127.6,[2,8,18,18,6],4],[53,"I","Иод",17,5,5,126.9,[2,8,18,18,7],5],[54,"Xe","Ксенон",18,5,5,131.29,[2,8,18,18,8],6],[55,"Cs","Цезий",1,6,6,132.91,[2,8,18,18,8,1],0],[56,"Ba","Барий",2,6,6,137.33,[2,8,18,18,8,2],1],[57,"La","Лантан",3,9,6,138.91,[2,8,18,18,9,2],7],[58,"Ce","Церий",4,9,6,140.12,[2,8,18,19,9,2],7],[59,"Pr","Празеодим",5,9,6,140.91,[2,8,18,21,8,2],7],[60,"Nd","Неодим",6,9,6,144.24,[2,8,18,22,8,2],7],[61,"Pm","Прометий",7,9,6,145,[2,8,18,23,8,2],7],[62,"Sm","Самарий",8,9,6,150.36,[2,8,18,24,8,2],7],[63,"Eu","Европий",9,9,6,151.96,[2,8,18,25,8,2],7],[64,"Gd","Гадолиний",10,9,6,157.25,[2,8,18,25,9,2],7],[65,"Tb","Тербий",11,9,6,158.93,[2,8,18,27,8,2],7],[66,"Dy","Диспрозий",12,9,6,162.5,[2,8,18,28,8,2],7],[67,"Ho","Гольмий",13,9,6,164.93,[2,8,18,29,8,2],7],[68,"Er","Эрбий",14,9,6,167.26,[2,8,18,30,8,2],7],[69,"Tm","Тулий",15,9,6,168.93,[2,8,18,31,8,2],7],[70,"Yb","Иттербий",16,9,6,173.05,[2,8,18,32,8,2],7],[71,"Lu","Лютеций",17,9,6,174.97,[2,8,18,32,9,2],7],[72,"Hf","Гафний",4,6,6,178.49,[2,8,18,32,10,2],2],[73,"Ta","Тантал",5,6,6,180.95,[2,8,18,32,11,2],2],[74,"W","Вольфрам",6,6,6,183.84,[2,8,18,32,12,2],2],[75,"Re","Рений",7,6,6,186.21,[2,8,18,32,13,2],2],[76,"Os","Осмий",8,6,6,190.23,[2,8,18,32,14,2],2],[77,"Ir","Иридий",9,6,6,192.22,[2,8,18,32,15,2],2],[78,"Pt","Платина",10,6,6,195.08,[2,8,18,32,17,1],2],[79,"Au","Золото",11,6,6,196.97,[2,8,18,32,18,1],2],[80,"Hg","Ртуть",12,6,6,200.59,[2,8,18,32,18,2],2],[81,"Tl","Таллий",13,6,6,204.38,[2,8,18,32,18,3],3],[82,"Pb","Свинец",14,6,6,207.2,[2,8,18,32,18,4],3],[83,"Bi","Висмут",15,6,6,208.98,[2,8,18,32,18,5],3],[84,"Po","Полоний",16,6,6,209,[2,8,18,32,18,6],3],[85,"At","Астат",17,6,6,210,[2,8,18,32,18,7],5],[86,"Rn","Радон",18,6,6,222,[2,8,18,32,18,8],6],[87,"Fr","Франций",1,7,7,223,[2,8,18,32,18,8,1],0],[88,"Ra","Радий",2,7,7,226,[2,8,18,32,18,8,2],1],[89,"Ac","Актиний",3,10,7,227,[2,8,18,32,18,9,2],8],[90,"Th","Торий",4,10,7,232.04,[2,8,18,32,18,10,2],8],[91,"Pa","Протактиний",5,10,7,231.04,[2,8,18,32,20,9,2],8],[92,"U","Уран",6,10,7,238.03,[2,8,18,32,21,9,2],8],[93,"Np","Нептуний",7,10,7,237,[2,8,18,32,22,9,2],8],[94,"Pu","Плутоний",8,10,7,244,[2,8,18,32,24,8,2],8],[95,"Am","Америций",9,10,7,243,[2,8,18,32,25,8,2],8],[96,"Cm","Кюрий",10,10,7,247,[2,8,18,32,25,9,2],8],[97,"Bk","Берклий",11,10,7,247,[2,8,18,32,27,8,2],8],[98,"Cf","Калифорний",12,10,7,251,[2,8,18,32,28,8,2],8],[99,"Es","Эйнштейний",13,10,7,252,[2,8,18,32,29,8,2],8],[100,"Fm","Фермий",14,10,7,257,[2,8,18,32,30,8,2],8],[101,"Md","Менделевий",15,10,7,258,[2,8,18,32,31,8,2],8],[102,"No","Нобелий",16,10,7,259,[2,8,18,32,32,8,2],8],[103,"Lr","Лоуренсий",17,10,7,266,[2,8,18,32,32,8,3],8],[104,"Rf","Резерфордий",4,7,7,267,[2,8,18,32,32,10,2],2],[105,"Db","Дубний",5,7,7,268,[2,8,18,32,32,11,2],2],[106,"Sg","Сиборгий",6,7,7,269,[2,8,18,32,32,12,2],2],[107,"Bh","Борий",7,7,7,270,[2,8,18,32,32,13,2],2],[108,"Hs","Хассий",8,7,7,277,[2,8,18,32,32,14,2],2],[109,"Mt","Мейтнерий",9,7,7,278,[2,8,18,32,32,15,2],2],[110,"Ds","Дармштадтий",10,7,7,281,[2,8,18,32,32,16,2],2],[111,"Rg","Рентгений",11,7,7,282,[2,8,18,32,32,17,2],2],[112,"Cn","Коперниций",12,7,7,285,[2,8,18,32,32,18,2],2],[113,"Nh","Нихоний",13,7,7,286,[2,8,18,32,32,18,3],3],[114,"Fl","Флеровий",14,7,7,289,[2,8,18,32,32,18,4],3],[115,"Mc","Московий",15,7,7,290,[2,8,18,32,32,18,5],3],[116,"Lv","Ливерморий",16,7,7,293,[2,8,18,32,32,18,6],3],[117,"Ts","Теннессин",17,7,7,294,[2,8,18,32,32,18,7],5],[118,"Og","Оганесон",18,7,7,294,[2,8,18,32,32,18,8],6]];
function periodicView(){
 const host=document.createElement('div'),root=host.attachShadow({mode:'open'})
 document.body.append(host)
 root.innerHTML=`<style>
 *{box-sizing:border-box}dialog{width:min(1240px,97vw);height:min(910px,96dvh);max-width:none;max-height:none;padding:0;border:1px solid #334657;border-radius:24px;background:radial-gradient(ellipse at 18% 0,#193b41,transparent 52%),#0c1421;color:#edf7ff;font:14px system-ui;overflow:auto;scrollbar-color:#3f5668 transparent;animation:enter .28s ease-out}
 dialog::backdrop{background:#050c19b8;backdrop-filter:blur(7px)}
 header,article,footer,.legend{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
 header{position:sticky;top:0;padding:16px 22px;background:#101d29f7;z-index:5;border-bottom:1px solid #ffffff17}
 h1{font-size:clamp(18px,2vw,26px);letter-spacing:-.6px;margin:0 auto 0 0}
 button,input{color:inherit;font:inherit;background:#ffffff09;border:1px solid #ffffff24;border-radius:12px;padding:10px;cursor:pointer}
 input{width:245px;cursor:text;padding-left:14px}input::placeholder{color:#acc0cf}
 button:hover,button:focus-visible,input:focus-visible{outline:2px solid #90f4dd;outline-offset:1px}
 main{padding:16px 22px}article{padding:10px 20px;border:1px solid #ffffff19;background:linear-gradient(110deg,color-mix(in srgb,var(--c) 11%,transparent),#101a29);border-radius:20px}
 svg{width:132px;overflow:visible;color:var(--c)}g{transform-origin:80px 80px;animation:spin 18s linear infinite}
 h2{font-size:25px;margin:3px 0}small,footer{color:#adbfcd;font-size:12px}
 .info{min-width:195px;flex:1}.facts{display:grid;grid-template-columns:repeat(3,1fr);gap:14px 26px;flex:1.5}
 strong{display:block;font-size:16px;margin-top:2px;overflow-wrap:anywhere}.legend{gap:5px;margin:12px 0}.legend button{font-size:12px;border:0;padding:6px 9px;color:var(--c,#fff)}
 .legend [aria-pressed=true]{background:#ffffff20;box-shadow:inset 0 0 0 1px currentColor}
 .scroll{overflow:auto;padding:5px;scrollbar-color:#405566 transparent}
 .grid{display:grid;grid-template-columns:repeat(18,1fr);grid-template-rows:18px repeat(7,auto) 6px repeat(2,auto);gap:4px;min-width:830px;text-align:center}
 .grid span{font-size:11px;color:#a7b8ca;align-self:center}
 .tile{position:relative;border-radius:9px;padding:3px 5px 6px;color:var(--c);background:color-mix(in srgb,var(--c) 11%,#101927);border:1px solid color-mix(in srgb,var(--c) 26%,transparent);transition:transform .18s,opacity .18s;animation:enter .34s backwards}
 .tile b{font-size:clamp(17px,1.6vw,23px);line-height:1.1}.tile small{text-align:left;color:inherit;font-size:10px;display:block}
 .tile:hover,.tile[aria-pressed=true]{transform:translateY(-2px);background:var(--c);color:#091420;box-shadow:0 4px 20px color-mix(in srgb,var(--c) 25%,transparent);z-index:2}
 .dim{opacity:.22}.tile:hover{opacity:1}
 footer{margin:14px 0;justify-content:space-between}a{color:#93e1cd}
 @keyframes spin{to{transform:rotate(360deg)}}@keyframes enter{from{opacity:0;transform:translateY(8px)}}
 @media(max-width:760px){dialog{height:100dvh;width:100vw;border:0;border-radius:0}header{padding:10px 14px;gap:8px}input{order:3;width:100%}main{padding:10px}article{padding:10px;gap:8px}svg{width:95px}.info{min-width:150px}.facts{flex-basis:100%;gap:8px}strong{font-size:14px}small{font-size:11px}.legend{flex-wrap:nowrap;overflow:auto}.legend button{white-space:nowrap}.scroll{max-height:52dvh}.grid{min-width:910px}}
 @media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
 </style><dialog aria-labelledby="ptHeading"><header><h1 id="ptHeading">Таблица Менделеева</h1><input type="search" placeholder="Название, символ или номер" aria-label="Найти элемент"><button aria-label="Закрыть">✕</button></header><main><article aria-live="polite"></article><div class="legend"></div><div role="status"></div><div class="scroll"><div class="grid"></div></div><footer><span>118 элементов · Модель электронных оболочек</span><a href="https://github.com/Bowserinator/Periodic-Table-JSON" target="_blank" rel="noopener">Данные · Periodic Table JSON</a></footer></main></dialog>`
 const q=s=>root.querySelector(s),d=q('dialog'),grid=q('.grid'),input=q('input'),panel=q('article')
 const colors=['#ffaf99','#ffd38a','#8ecbff','#b9baff','#67dfcc','#f5a8d6','#d1a5ff','#ffb482','#ff939e','#a4e591']
 const types=['Щелочные металлы','Щёлочноземельные','Переходные металлы','Другие металлы','Металлоиды','Галогены','Благородные газы','Лантаноиды','Актиноиды','Другие неметаллы']
 let selected,filter=-1
 const tiles=[]
 function choose(row,scroll=false){
 const [n,s,name,x,y,p,m,a,k]=row
 selected=n
 tiles.forEach((b,i)=>b.setAttribute('aria-pressed',i+1===n))
 panel.style.setProperty('--c',colors[k])
 const rings=a.map((v,j)=>{
 const r=25+50*(j+1)/a.length
 return `<circle cx="80" cy="80" r="${r}" fill="none" stroke="currentColor" opacity=".32"/><g style="animation-duration:${9+j*4}s;animation-direction:${j%2?'reverse':'normal'}">${Array.from({length:v},(_,i)=>`<circle cx="${80+r*Math.cos(2*Math.PI*i/v)}" cy="${80+r*Math.sin(2*Math.PI*i/v)}" r="2.6" fill="currentColor"/>`).join('')}</g>`
 }).join('')
 panel.innerHTML=`<svg viewBox="0 0 160 160" aria-hidden="true">${rings}<circle cx="80" cy="80" r="24" fill="currentColor"/><text x="80" y="87" fill="#101827" text-anchor="middle" font-size="19" font-weight="700">${s}</text></svg><div class="info"><small style="color:var(--c)">№ ${n} · ${s}</small><h2>${name}</h2>${types[k]}</div><div class="facts">${[[(n===43||n===61||n>=84&&![90,91,92].includes(n))?'Массовое число':'Атомная масса ≈',m.toLocaleString('ru',{maximumFractionDigits:4})],['Период',p],['Группа',y>7?'—':x],['Протоны',n],['Электроны',n],['По слоям',a.join('·')]].map(([t,v])=>`<div><small>${t}</small><strong>${v}</strong></div>`).join('')}</div>`
 if(scroll){const view=q('.scroll'),b=tiles[n-1],r=b.getBoundingClientRect(),v=view.getBoundingClientRect();view.scrollBy(r.left-v.left-v.width/2+r.width/2,r.top-v.top-v.height/2+r.height/2)}
 }
 function mark(t,x,y){const b=el('span',t);b.style.gridArea=(y+1)+' / '+x;grid.append(b)}
 for(let i=1;i<=18;i++)mark(i,i,0)
 mark('57–71',3,6);mark('89–103',3,7)
 periodicData.forEach(row=>{
 const [n,s,name,x,y,p,m,a,k]=row,b=button('',()=>choose(row),'tile')
 b.style.gridArea=(y+1)+' / '+x;b.style.setProperty('--c',colors[k]);b.style.animationDelay=(x+y)*12+'ms'
 b.title=name;b.setAttribute('aria-label',n+' '+name+' '+s);b.append(el('small',n),el('b',s));tiles.push(b);grid.append(b)
 })
 function update(){
 const t=input.value.trim().toLowerCase().replaceAll('йод','иод'),matches=[]
 periodicData.forEach(row=>{
 const [n,s,name]=row,ok=(filter<0||row[8]===filter)&&(!t||String(n)===t||s.toLowerCase().startsWith(t)||name.toLowerCase().includes(t))
 tiles[n-1].classList.toggle('dim',!ok);if(ok)matches.push(row)
 })
 q('[role=status]').textContent=matches.length?'':'Ничего не найдено. Проверьте название или номер.'
 Array.from(q('.legend').children).forEach((b,i)=>b.setAttribute('aria-pressed',filter===i-1))
 if(matches.length&&(t||filter>=0))choose(matches.find(r=>r[1].toLowerCase()===t)||matches[0],true)
 }
 ;['Все',...types].forEach((t,i)=>{const b=button(t,()=>{filter=filter===i-1?-1:i-1;input.value='';update()});if(i)b.style.setProperty('--c',colors[i-1]);q('.legend').append(b)})
 input.oninput=()=>{filter=-1;update()}
 q('header button').onclick=()=>d.close()
 d.onclose=()=>host.remove()
 q('header button').autofocus=true;d.showModal();q('header button').focus();choose(periodicData[0]);update()
 if(state.table)try{const a=openLink(state.table);a.textContent='Дополнительный справочник ↗';q('footer').append(a)}catch{}
}




attach()
if(lib.signed)lib.canEdit().then(ok=>{if(!ok)$('#admin').style.display='none'}).catch(()=>{})
else $('#admin').style.display='none'
const accountCSS=document.createElement('style')
accountCSS.textContent='.accountAction{color:#19392c;background:#c5f6b6;font-size:14px;font-weight:650;padding:9px 14px;border-radius:7px} @media(max-width:650px){.bio-stack-hero .bio-nav-links .bio-nav-text{display:none!important}.accountAction{padding:7px;font-size:12px}.bio-nav .bio-wordmark{font-size:16px}}'
document.head.append(accountCSS)
