import {scope,attach,recordGame} from './student.js'
attach()
const $=id=>document.getElementById(id),icon=id=>'<svg><use href="#'+id+'"/></svg>'
const substances=[
 ['Na + H₂O','Натрий и вода','Бурная реакция'],
 ['KCN','Цианид калия','Высокая токсичность'],
 ['Cl₂','Хлор','Токсичный газ'],
 ['H₂SO₄','Серная кислота','Химические ожоги'],
 ['Hg','Ртуть','Токсичные пары'],
 ['NH₄NO₃','Нитрат аммония','Окислитель']
]
let streak=0,result,hits=0
try{streak=Number(localStorage[scope+'chemSeries'])||0}catch{}
function series(v){streak=v;$('streak').textContent=v;try{localStorage[scope+'chemSeries']=v}catch{}}
const questions=[
['Какой символ у натрия?','Na','N','Ne','Ni'],
['Какой элемент обозначают Fe?','Железо','Фтор','Фосфор','Франций'],
['Сколько атомов в молекуле H₂O?','3','2','1','4'],
['Какая формула у углекислого газа?','CO₂','CO','O₂','CaO'],
['Что определяет номер элемента?','Число протонов','Число нейтронов','Атомная масса','Число оболочек'],
['Какой заряд у электрона?','Отрицательный','Положительный','Нулевой'],
['Выбери благородный газ.','Аргон','Азот','Кислород','Водород'],
['Какой элемент находится в первой группе?','Калий','Кальций','Кремний','Кислород'],
['Что обозначает символ Ag?','Серебро','Золото','Аргон','Алюминий'],
['Какая формула у поваренной соли?','NaCl','NaOH','KCl','CaCO₃'],
['Сколько электронов у нейтрального атома углерода?','6','12','4','8'],
['Какой элемент относится к галогенам?','Хлор','Гелий','Сера','Бор'],
['Какой символ у меди?','Cu','Ca','C','Co'],
['Какой элемент самый лёгкий?','Водород','Гелий','Литий','Углерод'],
['Сколько атомов кислорода в молекуле озона O₃?','3','1','2','4'],
['Как называется ряд элементов по горизонтали?','Период','Группа','Изотоп','Орбиталь'],
['Что обозначает символ Au?','Золото','Серебро','Алюминий','Аргон'],
['Какая частица в ядре не имеет заряда?','Нейтрон','Протон','Электрон']
]
let n,mines,cells,done,start,seconds,flags,opened,marking,tries,deck,muted=false,ctx,mode,locked
const shuffle=a=>{for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function tone(f,d=.1){
 if(muted||!window.AudioContext)return
 try{ctx??=new AudioContext();const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=f;g.gain.setValueAtTime(.045,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+d);o.connect(g).connect(ctx.destination);o.start();o.stop(ctx.currentTime+d)}catch{}
}
function format(s){return [Math.floor(s/60),s%60].map(v=>String(v).padStart(2,'0')).join(':')}
function tick(){if(start&&!done){seconds=Math.floor((performance.now()-start)/1000);$('time').textContent=format(seconds)}}
setInterval(tick,200)
function neighbors(i){
 const a=[],r=Math.floor(i/n),c=i%n
 for(let y=Math.max(0,r-1);y<=Math.min(n-1,r+1);y++)for(let x=Math.max(0,c-1);x<=Math.min(n-1,c+1);x++)if(y*n+x!==i)a.push(cells[y*n+x])
 return a
}
function update(){
 $('left').textContent=flags+' / '+mines
 $('count').textContent=opened+' / '+(n*n-mines)
 $('progress').style.width=100*opened/(n*n-mines)+'%'
 $('quiz').textContent=done?'Игра завершена':tries?'Получить подсказку · '+tries:'Подсказки закончились'
 $('quiz').disabled=done||!tries
 $('quiz').style.opacity=$('quiz').disabled?.6:1
}
function setMode(m){
 marking=m;$('mark').setAttribute('aria-pressed',m);$('dig').setAttribute('aria-pressed',!m)
 if(!done)$('status').textContent=m?'Отметь подозрительную клетку. Нажми ещё раз, чтобы снять флаг.':start?'Число показывает, сколько опасных клеток рядом.':'Начни с любой клетки. Первый ход безопасен!'
}
function reset(){
 n=[8,12,16][$('level').selectedIndex];mines=[10,25,45][$('level').selectedIndex]
 series(start&&!done?0:streak)
 $('review').hidden=true;result=null;hits=0
 $('board').classList.toggle('dense',n>8)
 done=false;start=null;seconds=flags=opened=0;tries=3;deck=shuffle([...questions]);cells=[]
 $('board').style.setProperty('--n',n);$('board').replaceChildren();$('time').textContent='00:00'
 try{$('best').textContent=localStorage[scope+'reagentBest'+n]||'—'}catch{}
 for(let i=0;i<n*n;i++){
 const b=document.createElement('button'),label='Ряд '+(Math.floor(i/n)+1)+', клетка '+(i%n+1)
 const cell={b,i,label,open:false,mine:false,flag:false,value:0}
 b.className='tile';b.setAttribute('aria-label',label)
 let press,held=false,x,y,touchAt=-Infinity
 const cancel=()=>clearTimeout(press)
 b.onpointerdown=e=>{
   held=false;cancel()
   if(done||e.pointerType==='mouse'||!e.isPrimary)return
   x=e.clientX;y=e.clientY;touchAt=performance.now()
   press=setTimeout(()=>{if(!b.isConnected||!cells.includes(cell))return;held=true;flag(cell)},460)
 }
 b.onpointermove=e=>{if(Math.hypot(e.clientX-x,e.clientY-y)>10)cancel()}
 b.onpointerup=b.onpointercancel=b.onpointerleave=cancel
 b.onclick=()=>{if(held){held=false;return}if(done){if(cell.mine)detail(cell);return}marking?flag(cell):reveal(cell)}
 b.oncontextmenu=e=>{e.preventDefault();if(e.pointerType==='touch'||performance.now()-touchAt<1000||held)return;flag(cell)}
 b.onkeydown=e=>{if(e.code==='KeyF'){e.preventDefault();flag(cell)}}
 cells.push(cell);$('board').append(b)
 }
 setMode(false);update()
}
function seed(c){
 const safe=new Set([c,...neighbors(c.i)])
 shuffle(cells.filter(t=>!safe.has(t))).slice(0,mines).forEach((t,j)=>{t.mine=true;t.chemical=substances[j%substances.length]})
 cells.forEach(t=>t.value=neighbors(t.i).filter(v=>v.mine).length)
 start=performance.now()
}
function flag(c){
 if(done||c.open)return
 if(!c.flag&&flags>=mines){$('status').textContent='Флажки закончились. Сними один, чтобы переставить его.';return}
 c.flag=!c.flag;flags+=c.flag?1:-1;c.b.classList.toggle('mark',c.flag);c.b.innerHTML=c.flag?icon('flag'):''
 c.b.setAttribute('aria-label',c.label+(c.flag?', флаг':''));tone(c.flag?550:360);update()
}
function reveal(c){
 if(done||c.flag)return
 if(!start)seed(c)
 let queue=[c]
 if(c.open){
 const around=neighbors(c.i)
 if(!c.value||around.filter(t=>t.flag).length!==c.value)return
 queue=around.filter(t=>!t.flag&&!t.open)
 }
 while(queue.length){
 const t=queue.pop()
 if(t.open||t.flag)continue
 if(t.mine){finish(false,t);return}
 t.open=true;opened++;t.b.className='tile open';t.b.textContent=t.value||''
 t.b.style.color=['','#255cad','#007861','#cb4144','#743cb3','#9e4833','#087480','#26223b','#55606e'][t.value]
 t.b.setAttribute('aria-label',t.label+', опасных клеток рядом '+t.value)
 if(!t.value)queue.push(...neighbors(t.i))
 }
 tone(420+c.value*80);update()
 if(opened===n*n-mines){finish(true);return}
 $('status').textContent='Число показывает, сколько опасных клеток рядом.'
}
function popup(kind,title,text,action){
 mode=kind;$('title').textContent=title;$('text').textContent=text;$('options').replaceChildren();$('feedback').textContent='';$('ok').textContent=action;$('modal').showModal()
}
function action(label,fn){
 const b=document.createElement('button');b.className='answer';b.textContent=label;b.onclick=fn;$('options').append(b)
}
function detail(c){
 const [formula,name,risk]=c.chemical
 popup('detail',formula+' · '+name,c.label+'\n'+risk+'. '+(c.flag?'Здесь был верный флаг.':c===result.t?'На этой клетке закончилась партия.':'Клетка осталась без флага.'),'К полю')
 action('Разбор партии',review)
}
function review(){
 if(!result)return
 const {correct,wrong,t}=result
 popup('review','Разбор партии',(t?'Открыта опасная клетка. '+t.label+' — '+t.chemical[0]+' ('+t.chemical[1]+'). '+t.chemical[2]+'.':'Все безопасные клетки открыты.')+
 '\n\nВерных флагов — '+correct+' из '+mines+' · Ошибок — '+wrong+'\nБез отметки — '+(mines-correct)+' · Время — '+format(seconds)+'\nВерных ответов — '+hits+' из '+(3-tries)+'\n\nРеагенты на поле · отмечено / всего','Посмотреть поле')
 for(const sub of substances){
 const group=cells.filter(c=>c.chemical===sub)
 const row=document.createElement('div');row.className='report'
 row.innerHTML='<strong>'+sub[0]+'</strong><span>'+sub[1]+'</span><b>'+group.filter(c=>c.flag).length+' / '+group.length+'</b>'
 $('options').append(row)
 }
 $('feedback').textContent='Жёлтый — верный флаг, красный — пропуск, × — лишний флаг. Нажми на реагент на поле, чтобы узнать об опасности.'
}
function finish(win,t){
 tick();done=true
 result={t,correct:cells.filter(c=>c.mine&&c.flag).length,wrong:cells.filter(c=>!c.mine&&c.flag).length}
 series(win?streak+1:0)
 for(const c of cells){
 if(c.mine){
 const f=c.chemical[0]
 c.b.className='tile chem boom'+(c.flag?' found':'')+(c===t?' hit':'')+(f.length>3?' long':'')
 c.b.textContent=f.replace('Na + H₂O','Na +\nH₂O').replace('NH₄NO₃','NH₄\nNO₃').replace('H₂SO₄','H₂\nSO₄')
 c.b.title=f+' · '+c.chemical[1]
 c.b.setAttribute('aria-label',c.label+', '+f+(c.flag?', верный флаг':''))
 }else if(c.flag){c.b.textContent='×';c.b.className='tile miss';c.b.setAttribute('aria-label',c.label+', ошибочный флаг')}
 }
 if(win){try{let k=scope+'reagentBest'+n;if(!localStorage[k]||seconds<Number(localStorage[k+'Seconds'])){localStorage[k]=format(seconds);localStorage[k+'Seconds']=seconds;$('best').textContent=format(seconds)}}catch{}}
 update();tone(win?890:110,.5);$('review').hidden=false
 $('status').textContent='Нажми на реагент, чтобы узнать, чем он опасен.'
 popup('end',win?'Лаборатория спасена!':'Обнаружен реагент!',(win?'Все безопасные клетки открыты. Серия побед — '+streak+'.':t.chemical[0]+' · '+t.chemical[1]+'\n'+t.chemical[2]+'.')+'\n\nОткрыто '+opened+' из '+(n*n-mines)+' · '+format(seconds),'Играть ещё')
 recordGame(n,opened,n*n-mines,seconds)
 action('Разбор партии',review)
 action('Посмотреть поле',()=>$('modal').close())
}
function hint(){
 if(done||!tries)return
 let safe=cells.filter(c=>!c.open&&!c.flag&&!c.mine)
 if(!safe.length){$('status').textContent='Сначала сними один из флажков с безопасной клетки.';return}
 let target=shuffle(safe)[0]
 const [question,correct,...others]=deck.at(-1)
 popup('quiz','Задание по химии',question,'Вернуться к полю')
 locked=false
 for(const answer of shuffle([correct,...others])){
 const b=document.createElement('button');b.className='answer';b.textContent=answer
 b.onclick=()=>{
 if(locked)return
 locked=true;deck.pop();tries--;update()
 for(const opt of $('options').children){opt.disabled=true;if(opt.textContent===correct)opt.classList.add('right')}
 if(answer!==correct){b.classList.add('wrong');tone(165,.2);$('feedback').textContent='Правильный ответ — '+correct+'.';return}
 hits++;tone(800);$('modal').close();setMode(false);reveal(target)
 if(!done){target.b.animate([{outline:'4px solid #ffac24',transform:'scale(1.12)'},{outline:'0px solid transparent'}],{duration:2000});$('status').textContent='Верно! Открыта безопасная клетка.'}
 }
 $('options').append(b)
 }
}
$('ok').onclick=()=>{$('modal').close();if(mode==='end')reset()}
$('review').onclick=review
$('help').onclick=()=>popup('help','Как играть?','Открой все безопасные клетки. Первый ход и соседние клетки безопасны. Цифра показывает количество опасных соседей, включая диагонали.\n\nОтмечай реагенты правым кликом, долгим нажатием или кнопкой «Ставить флаг». Счётчик показывает флаги и общее число опасных клеток. Нажатие на цифру открывает соседей, если флагов рядом столько же. Неверный флаг может привести к проигрышу.\n\nТрижды за партию можно ответить на вопрос и открыть безопасную клетку. Поражение или перезапуск начатой партии обнуляет серию побед. После игры доступен разбор.','К игре')
$('quiz').onclick=hint;$('reset').onclick=$('again').onclick=$('level').onchange=reset
$('mark').onclick=()=>setMode(true);$('dig').onclick=()=>setMode(false)
$('sound').onclick=()=>{muted=!muted;$('sound').setAttribute('aria-pressed',!muted);$('sound').style.opacity=muted?.5:1;tone(670)}
reset()

