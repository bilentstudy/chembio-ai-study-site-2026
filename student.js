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
</style><dialog aria-labelledby="heading"><button id="close" aria-label="Закрыть">×</button><span class="tag">ChemBio AI</span><h2 id="heading"></h2><section></section><div role="status" id="msg"></div></dialog>`
const q=s=>root.querySelector(s),box=q('dialog'),panel=q('section'),message=q('#msg')
q('#close').onclick=()=>box.close()
box.onclose=()=>{panel.replaceChildren();message.textContent=''}
function login(register){
 message.textContent=''
 q('h2').textContent=register?'Регистрация ученика':'Вход в ChemBio AI'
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
  db.from('library_editors').select('is_owner').eq('id',user.id).maybeSingle().then(({data,error})=>{
   if(!log.isConnected)return
   if(error){message.textContent='Не удалось проверить права. Откройте кабинет ещё раз.';return}
   if(!data)return
   const access=document.createElement('section')
   access.innerHTML='<button>Открыть админ-панель</button><p></p>'
   access.querySelector('button').onclick=()=>{box.close();document.querySelector('#admin').click()}
   panel.prepend(access)
   if(!data.is_owner)return
   const roles=document.createElement('details')
   roles.innerHTML='<summary style="cursor:pointer">Другие администраторы</summary><label>Логин зарегистрированного пользователя<input maxlength="24" autocomplete="off"></label><button>Назначить</button> <button>Снять права</button><p role="status"></p>'
   access.append(roles)
   const buttons=roles.querySelectorAll('button'),status=roles.querySelector('p')
   buttons.forEach((btn,i)=>btn.onclick=async()=>{
    const login_name=roles.querySelector('input').value.trim().normalize('NFC').toLowerCase()
    if(!/^[a-zа-яёәғқңөұүһі0-9_]{3,24}$/.test(login_name)){status.textContent='Проверьте логин.';return}
    if(!confirm(btn.textContent+' — '+login_name+'?'))return
    buttons.forEach(b=>b.disabled=true)
    status.textContent='Сохранение…'
    try{
     const r=await db.rpc('set_library_admin',{login_name,enabled:i===0})
     status.textContent=r.error?'Ошибка сохранения. Повторите попытку.':!r.data?'Проверьте логин. Права владельца изменить нельзя.':login_name+(i?' больше не администратор.':' теперь администратор. Обновите страницу.')
    }finally{buttons.forEach(b=>b.disabled=false)}
   })
  })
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
 const b=document.createElement('button');b.className='nav';b.textContent=user?'Личный кабинет':'Вход и регистрация';b.onclick=account
 sidebar.querySelector('.brand').after(b)
 }else{
 const link=document.createElement('button');link.textContent=caption;link.onclick=account
 document.querySelector('nav').prepend(link)
 }
}


export {db,user}
