import {createClient} from './supabase.js'

const db=createClient('https://jlbnncduqtwyjmzdhupx.supabase.co','sb_publishable_O0GLSJkWjlDETbgH3mcudg_Q15P11pb',{auth:{storageKey:'chembio-student-v1',detectSessionInUrl:false}})
const user=(await db.auth.getSession()).data.session?.user
export const scope=user?'student:'+user.id+':':''
export const caption=user?'Кабинет':'Войти'
let changing=false
db.auth.onAuthStateChange((event,session)=>{
 if(!changing&&event!=='INITIAL_SESSION'&&session?.user?.id!==user?.id)location.reload()
})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
function alias(name){
 const bytes=new TextEncoder().encode(name)
 return 'u'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')+'@students.chembio.invalid'
}
export async function recordGame(n,score,total,seconds){
 if(!user)return
 const note=document.createElement('small')
 note.style.display='block';note.style.marginTop='8px'
 document.getElementById('text').append(note)
 note.textContent='Сохраняем результат…'
 try{
 const {error}=await db.from('student_results').insert({activity:'saper',label:'Сапёр · '+n+' × '+n,score,total,seconds})
 if(error)throw error
 note.textContent='Результат сохранён в кабинете.'
 }catch{note.textContent='Не удалось сохранить результат в облаке.'}
}
const host=document.createElement('div')
document.body.append(host)
const root=host.attachShadow({mode:'open'})
root.innerHTML=`<style>
*{box-sizing:border-box}dialog{border:1px solid #d5e7db;border-radius:24px;width:min(428px,94vw);padding:26px;color:#18392e;background:#fbfdf8;font:15px/1.45 system-ui;box-shadow:0 20px 70px #14271e38;max-height:92dvh}dialog::backdrop{background:#071d18a8;backdrop-filter:blur(5px)}h2{font-size:26px;letter-spacing:-.7px;margin:12px 0 8px;overflow-wrap:anywhere}small,p{color:#516a60;font-size:14px}small{display:block}button,input{font:inherit;border:1px solid #c9dcd0;border-radius:12px;padding:12px;width:100%;color:inherit;background:white}button{font-weight:650;cursor:pointer}button:disabled{opacity:.55}input:focus{outline:2px solid #268367}label{display:block;font-weight:600;margin:13px 0 5px}form button{margin-top:16px;background:#15624d;color:white}#close{float:right;padding:3px;width:34px;font-size:18px}#switch{border:none;background:none;color:#14644d;font-size:14px}#msg{color:#a63627;margin:8px 0}.tag{display:inline-block;background:#d9f5d6;color:#19533a;border-radius:20px;padding:6px 12px;font-weight:700;font-size:12px}.entry{padding:10px 0;border-bottom:1px solid #d8e7d8}.entry b{float:right}#log{max-height:38vh;overflow:auto;margin:15px 0}#log small{font-size:12px}
</style><dialog aria-labelledby="heading"><button id="close" aria-label="Закрыть">×</button><span class="tag">ChemBio AI · Ученик</span><h2 id="heading"></h2><section></section><div role="status" id="msg"></div></dialog>`
const q=s=>root.querySelector(s),box=q('dialog'),panel=q('section'),message=q('#msg')
q('#close').onclick=()=>box.close()
box.onclose=()=>{panel.replaceChildren();message.textContent=''}
function login(register){
 message.textContent=''
 q('h2').textContent=register?'Регистрация ученика':'Вход для учеников'
 panel.innerHTML=`<form><label for="login">Логин</label><input id="login" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Например, atom_27" maxlength="24" required><label for="password">Пароль</label><input type="password" id="password" autocomplete="${register?'new-password':'current-password'}" placeholder="От 8 символов" required><p>${register?'Используй псевдоним и отдельный пароль. Запомни их — восстановления через почту нет.':'Войди, чтобы видеть свои результаты в «Химическом сапёре» на разных устройствах.'}</p><button>${register?'Зарегистрироваться':'Войти'}</button></form><button id="switch">${register?'Уже есть аккаунт? Войти':'Создать аккаунт ученика'}</button>`
 q('#switch').onclick=()=>login(!register)
 q('form').onsubmit=async e=>{
 e.preventDefault()
 const name=q('#login').value.trim().normalize('NFC').toLowerCase(),password=q('#password').value
 if(!/^[a-zа-яёәғқңөұүһі0-9_]{3,24}$/u.test(name)){message.textContent='Логин — от 3 до 24 букв, цифр или знаков _.';return}
 if(password.length<8||!password.trim()||new TextEncoder().encode(password).length>72){message.textContent='Пароль должен содержать от 8 символов и занимать не больше 72 байт.';return}
 changing=true;message.textContent='Подключаемся…'
 const controls=[...root.querySelectorAll('button,input')];controls.forEach(b=>b.disabled=true)
 try{
 const creds={email:alias(name),password}
 const {data,error}=register?await db.auth.signUp({...creds,options:{data:{login:name}}}):await db.auth.signInWithPassword(creds)
 if(error||!data?.session)throw error
 location.reload()
 }catch(err){
 changing=false;controls.forEach(b=>b.disabled=false)
 message.textContent=err?.status===429?'Слишком много попыток. Попробуй чуть позже.':err?.code==='user_already_exists'?'Логин уже занят. Выбери другой.':err?.code==='invalid_credentials'?'Проверь логин и пароль.':err?.code==='weak_password'?'Выбери более сложный пароль.':'Не удалось подключиться. Попробуй ещё раз.'
 }
 }
}
box.oncancel=e=>{if(changing)e.preventDefault()}
export async function account(){
 if(!box.open)box.showModal()
 if(!user){login(false);q('#login').focus();return}
 q('h2').textContent=String(user.user_metadata?.login||'Ученик').slice(0,24)
 panel.innerHTML='<strong>Последние партии</strong><div id="log">Загрузка…</div><small>В облаке хранятся результаты игры. История чата остаётся на устройстве.</small><p></p><button id="exit">Выйти из аккаунта</button>'
 const log=q('#log')
 if(document.querySelector('#sidebar')){
 const claim=document.createElement('button')
 claim.textContent='Стать редактором';claim.style.marginTop='12px'
 panel.append(claim)
 db.from('library_editors').select('id').eq('id',user.id).then(({data})=>{
 if(data?.length){claim.textContent='Открыть админ-панель';claim.onclick=()=>{box.close();document.querySelector('#admin').click()}}
 })
 claim.onclick=()=>{
 const f=document.createElement('form')
 f.innerHTML='<label for="invitation">Код владельца</label><input type="password" id="invitation" required autocomplete="off" placeholder="Одноразовый код"><button>Активировать</button>'
 claim.replaceWith(f);f.querySelector('input').focus()
 f.onsubmit=async e=>{
 e.preventDefault()
 const code=f.querySelector('input').value.trim()
 if(!/^[0-9a-f]{48}$/.test(code)){message.textContent='Вставьте весь код из файла владельца.';return}
 const submit=f.querySelector('button');submit.disabled=true
 const {data,error}=await db.rpc('claim_editor',{code})
 if(data===true){location.reload();return}
 submit.disabled=false;message.textContent=error?'Не удалось проверить код. Повторите позже.':'Код неверен, уже использован или истёк.'
 }
 }
 }
 q('#exit').onclick=async()=>{
 changing=true
 const {error}=await db.auth.signOut({scope:'local'})
 if(error){changing=false;message.textContent='Не удалось выйти. Проверь интернет.';return}
 location.reload()
 }
 const {data,error}=await db.from('student_results').select('created_at,label,score,total,seconds').order('created_at',{ascending:false}).limit(30)
 log.textContent=error?'Не удалось загрузить результаты.':!data.length?'Здесь появятся результаты после первой партии.':''
 for(const row of data||[]){
 const item=document.createElement('div'),score=document.createElement('b'),date=document.createElement('small')
 item.className='entry';score.textContent=row.score+' / '+row.total
 date.textContent=new Date(row.created_at).toLocaleString('ru')+' · '+row.seconds+' с · '+(row.score===row.total?'Победа':'Поражение')
 item.append(score,document.createTextNode(row.label),date);log.append(item)
 }
}
export function attach(){
 const sidebar=document.querySelector('#sidebar')
 if(sidebar){
 const b=document.createElement('button');b.className='nav';b.textContent=user?'Кабинет ученика':'Вход и регистрация';b.onclick=account
 sidebar.querySelector('.brand').after(b)
 }else{
 const link=document.createElement('button');link.textContent=caption;link.onclick=account
 document.querySelector('nav').prepend(link)
 }
}


export {db,user}
