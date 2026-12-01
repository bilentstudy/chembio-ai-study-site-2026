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

export async function presentationRequest(path = '', options = {}) {
  const method = options.method || 'GET';
  if (method === 'GET') {
    const records = await operation('readonly', store => store.getAll());
    return records.sort((a,b) => b.created - a.created).map(({file,...metadata}) => metadata);
  }
  if (method === 'DELETE') {
    await operation('readwrite', store => store.delete(decodeURIComponent(path.slice(1))));
    return;
  }
  const data = options.body;
  const file = data.get('file');
  if (!(file instanceof File) || !file.size || file.size > 20 * 1024 * 1024) {
    throw Error('Выбери файл размером до 20 МБ.');
  }
  const record = {id:crypto.randomUUID(),name:file.name,size:file.size,created:Date.now(),file,
    title:String(data.get('title')||file.name).slice(0,180),
    subject:data.get('subject'),topic:String(data.get('topic')||'').slice(0,180)};
  await operation('readwrite', store => store.put(record));
}

export async function getPresentation(id) {
  const record = await operation('readonly', store => store.get(id));
  if (!record) throw Error('Файл не найден.');
  return record.file;
}
