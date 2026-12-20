import {db,user} from './student.js?v=lib1'
export const signed=!!user
const store=db.storage.from('chem-library')
const table=()=>db.from('library_items')
const message='Не удалось связаться с библиотекой. Проверьте интернет и повторите попытку.'
export async function canEdit(){
 if(!signed)return false
 const {data,error}=await db.from('library_editors').select('id').eq('id',user.id)
 if(error)throw Error(message)
 return !!data.length
}
export async function readItem(id){
 if(!signed)return null
 const {data,error}=await table().select('data,revision').eq('id',id).maybeSingle()
 if(error)throw Error(message)
 return data
}
export async function writeItem(id,data,previous){
 const item={id,data,revision:crypto.randomUUID()}
 const query=previous?table().update(item).eq('id',id).eq('revision',previous.revision):table().insert(item)
 const {data:row,error}=await query.select('revision').maybeSingle()
 if(error?.code==='42501')throw Error('Публикация доступна только редактору.')
 if(error&&error.code!=='23505')throw Error(message)
 if(!row)throw Error('Материалы изменились. Откройте раздел заново и повторите.')
 return item
}
export async function files(){
 if(!signed)throw Error('Войдите в аккаунт, чтобы увидеть общие файлы.')
 const {data,error}=await table().select('id,data').like('id','file:%').order('created',{ascending:false})
 if(error)throw Error(message)
 return data.map(r=>({...r.data,id:r.id}))
}
async function upload(file,kind){
 if(!file?.size||file.size>(kind==='audio'?25:20)*1024*1024)throw Error('Проверьте размер файла.')
 const ext=file.name.split('.').pop().toLowerCase()
 if(kind==='audio'?!/^(mp3|m4a|ogg|wav|aac|webm|flac|opus)$/.test(ext):!/^(pdf|ppt|pptx|doc|docx|xls|xlsx|odp|key|txt|png|jpg|jpeg|webp|odt|rtf|csv)$/.test(ext))throw Error('Этот формат не поддерживается.')
 const path=kind+'/'+crypto.randomUUID()+'.'+ext
 const {error}=await store.upload(path,file,{contentType:kind==='audio'?({mp3:'audio/mpeg',wav:'audio/wav',m4a:'audio/mp4',opus:'audio/ogg'}[ext]||'audio/'+ext):'application/octet-stream'})
 if(error)throw Error('Загрузка не удалась. Проверьте права редактора, размер файла и интернет.')
 return path
}
async function remove(path){
 if(!path)return
 const {error}=await store.remove([path])
 if(error)throw Error('Запись изменена, но очистить старый файл в хранилище не удалось.')
}
export async function publishFile(file,info){
 const path=await upload(file,'docs')
 try{await writeItem('file:'+crypto.randomUUID(),{...info,path,name:file.name,size:file.size})}
 catch(e){await remove(path);throw e}
}
export async function eraseFile(id){
 if(!id.startsWith('file:'))throw Error('Неизвестный файл.')
 const {data,error}=await table().delete().eq('id',id).select('data').single()
 if(error)throw Error(message)
 await remove(data.data.path)
}
export async function download(id){
 const row=await readItem(id)
 if(!row)throw Error('Файл не найден.')
 const {data,error}=await store.download(row.data.path)
 if(error)throw Error(message)
 return data
}
export async function audioURL(path){
 const {data,error}=await store.createSignedUrl(path,14400)
 if(error)throw Error('Не удалось открыть запись. Войдите снова и повторите.')
 return data.signedUrl
}
export async function publishAudio(file,old){
 let path=''
 if(file){
 const audio=new Audio(),url=URL.createObjectURL(file)
 try{await new Promise((resolve,reject)=>{
 const timeout=setTimeout(()=>reject(Error('Не удалось проверить аудио. Попробуйте MP3.')),12000)
 audio.oncanplay=()=>{clearTimeout(timeout);resolve()}
 audio.onerror=()=>{clearTimeout(timeout);reject(Error('Браузер не воспроизводит эту запись. Попробуйте MP3.'))}
 audio.preload='auto';audio.src=url;audio.load()
 })}finally{audio.removeAttribute('src');audio.load();URL.revokeObjectURL(url)}
 path=await upload(file,'audio')
 }
 let row
 try{row=await writeItem('music',{music:path,name:file?.name||''},old)}
 catch(e){await remove(path);throw e}
 if(old?.data.music)await remove(old.data.music)
 return row
}
