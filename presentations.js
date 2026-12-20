import * as lib from './library.js?v=lib1'
const STORE = 'files';
let connection;

function database() {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('chembio-presentations', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, {keyPath: 'id'});
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(Error('Хранилище браузера недоступно.'));
  });
  return connection;
}

async function operation(mode, callback) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = callback(transaction.objectStore(STORE));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(Error('Не удалось сохранить или открыть файл.'));
  });
}


export async function localFiles(){return operation('readonly',s=>s.getAll())}
export async function presentationRequest(path='',options={}){
 if(options.method==='DELETE')return lib.eraseFile(decodeURIComponent(path.slice(1)))
 if(options.method!=='POST')return lib.files()
 const d=options.body
 return lib.publishFile(d.get('file'),{title:d.get('title'),topic:d.get('topic'),subject:d.get('subject')})
}
export const getPresentation=lib.download
