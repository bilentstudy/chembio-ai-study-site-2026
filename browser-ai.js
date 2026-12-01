let worker;

export async function browserAnswer(payload,signal){
  signal?.throwIfAborted();
  worker??=new Worker(new URL('./browser-ai-worker.js',import.meta.url),{type:'module'});
  const active=worker;
  const status=document.querySelector('#composer > p');
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>finish(Error('Модель загружается слишком долго. Попробуй ещё раз по Wi‑Fi.'),true),240_000);
    function finish(error,reset,text){
      clearTimeout(timeout);
      signal?.removeEventListener('abort',abort);
      active.onmessage=null;
      active.onerror=null;
      if(reset){active.terminate();worker=null}
      if(error)reject(error);
      else resolve(text);
    }
    function abort(){finish(new DOMException('Остановлено','AbortError'),true)}
    signal?.addEventListener('abort',abort,{once:true});
    active.onmessage=({data})=>{
      if(data.status){status.textContent=data.status;return}
      if(data.error){status.textContent='Локальная модель недоступна';finish(Error(data.error),true);return}
      status.textContent='Qwen работает в браузере';
      finish(null,false,data.text);
    };
    active.onerror=()=>{
      status.textContent='Локальная модель недоступна';
      finish(Error('Не удалось загрузить модель. Проверь интернет или переключись на учебную базу.'),true);
    };
    status.textContent='Запускаю локальную модель…';
    active.postMessage(payload);
  });
}
