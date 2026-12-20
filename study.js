import * as lib from './library.js?v=lib1'
import katex from './katex.js';

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function youtubeId(input) {
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:') return null;
    const [, type, pathId] = url.pathname.split('/');
    const id = url.hostname === 'youtu.be' ? type :
      ['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname)
        ? (type === 'watch' ? url.searchParams.get('v') :
          ['shorts','embed','live'].includes(type) ? pathId : null) : null;
    return /^[\w-]{11}$/.test(id || '') ? id : null;
  } catch { return null; }
}

export function videoPanel(admin = false) {
  const key = 'cb_videos';
  let videos;
  let row,loaded=false;videos=[];
  const panel = node('section', '', 'video-panel');
  const grid = node('div', '', 'video-grid');
  if (admin) {
    const form = node('form', '', 'video-form');
    const title = node('input'), url = node('input'), status = node('p');
    title.placeholder = 'Название урока';
    title.setAttribute('aria-label', 'Название урока');
    title.maxLength = 120;
    url.placeholder = 'Ссылка на YouTube';
    url.setAttribute('aria-label', 'Ссылка на YouTube');
    url.type = 'url';
    title.required = url.required = true;
    status.setAttribute('role', 'status');
    form.append(title, url, node('button', 'Добавить видео', 'primary'), status);
    form.onsubmit = async event => {
      event.preventDefault();
      const id = youtubeId(url.value.trim());
      if (!id || !title.value.trim()) { status.textContent = 'Укажите название и корректную ссылку YouTube.'; return; }
      if (videos.some(video => video.id === id)) { status.textContent = 'Этот ролик уже добавлен.'; return; }
      if(!await save([{id, title: title.value.trim()}, ...videos]))return;
      form.reset();
      status.textContent = 'Видео добавлено.';
    };
    panel.append(node('h3', 'Управление видео'), form);
  }
  panel.append(grid);
  async function save(next) {
    try{if(!loaded)throw Error('Дождитесь загрузки библиотеки.');row=await lib.writeItem('videos',next,row);videos=next;render();return true}
    catch(e){alert(e.message);return false}
  }
  function render() {
    grid.replaceChildren();
    if (!videos.length) grid.append(node('p', 'В видеотеке пока нет уроков.', 'video-empty'));
    for (const video of videos) {
      if (!/^[\w-]{11}$/.test(video.id)) continue;
      const card = node('article', '', 'video-card');
      card.append(node('h3', video.title));
      if (admin) {
        const remove = node('button', 'Удалить', 'secondary');
        remove.onclick = () => save(videos.filter(item => item.id !== video.id));
        card.append(remove);
      } else {
        const player = node('div', '', 'video-player');
        const play = node('button', '▶  Смотреть видео');
        play.onclick = () => {
          const frame = node('iframe');
          frame.src = 'https://www.youtube-nocookie.com/embed/' + video.id + '?autoplay=1';
          frame.title = video.title;
          frame.allow = 'autoplay; encrypted-media; picture-in-picture';
          frame.allowFullscreen = true;
          frame.referrerPolicy = 'strict-origin-when-cross-origin';
          player.replaceChildren(frame);
        };
        const link = node('a', 'Открыть на YouTube');
        link.href = 'https://www.youtube.com/watch?v=' + video.id;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        player.append(play);
        card.prepend(player);
        card.append(link);
      }
      grid.append(card);
    }
  }
  grid.textContent=lib.signed?'Загрузка…':'Войдите, чтобы увидеть видео.'
  if(lib.signed)lib.readItem('videos').then(r=>{row=r;videos=r?.data||[];loaded=true;render()}).catch(e=>grid.textContent=e.message)
  return panel;
}

function math(source, original, displayMode = false) {
  const container = node(displayMode ? 'div' : 'span', '', displayMode ? 'study-math-block' : 'study-math');
  try {
    katex.render(source.trim(), container, {
      output: 'mathml',
      displayMode,
      trust: false,
      strict: 'ignore',
      maxExpand: 500,
      maxSize: 20,
    });
  } catch {
    container.textContent = original;
  }
  return container;
}

function inline(parent, text) {
  const tokens = /\\\((.+?)\\\)|\\\[(.+?)\\\]|\$([^\s$](?:[^$]*?[^\s$])?)\$|\x60([^\x60]+)\x60|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let end = 0;
  for (const match of text.matchAll(tokens)) {
    parent.append(text.slice(end, match.index));
    const formula = match[1] ?? match[2] ?? match[3];
    if (formula !== undefined) {
      parent.append(math(formula, match[0]));
    } else if (match[4] !== undefined) {
      parent.append(node('code', match[4]));
    } else {
      const emphasis = node(match[5] ? 'strong' : 'em');
      inline(emphasis, match[5] ?? match[6]);
      parent.append(emphasis);
    }
    end = match.index + match[0].length;
  }
  parent.append(text.slice(end));
}

function displayMath(lines, index) {
  const first = lines[index].trim();
  const opener = first.startsWith('\\[') ? '\\[' : first.startsWith('$$') ? '$$' : null;
  if (!opener) return null;
  const closer = opener === '\\[' ? '\\]' : '$$';
  for (let next = index; next < lines.length; next++) {
    const line = next === index ? first.slice(opener.length) : lines[next];
    const close = line.indexOf(closer);
    if (close < 0) continue;
    if (line.slice(close + closer.length).trim()) return null;
    const source = next === index ? line.slice(0, close) :
      [first.slice(opener.length), ...lines.slice(index + 1, next), line.slice(0, close)].join('\n');
    return { end: next, element: math(source, lines.slice(index, next + 1).join('\n'), true) };
  }
  return null;
}

export function formatAnswer(text) {
  const article = node('div', '', 'study-answer');
  const lines = String(text).trim().split(/\r?\n/);
  const cells = line => line.trim().replace(/^\||\|$/g,'').split('|').map(cell => cell.trim());
  const bullet = /^\s*(?:([-*+])|(\d+)[.)])\s+(.+)/;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const display = displayMath(lines, i);
    if (display) {
      article.append(display.element);
      i = display.end;
      continue;
    }
    const heading = line.match(/^#{1,6}\s+(.+)/);
    if (heading) { const h = node('h3'); inline(h, heading[1]); article.append(h); continue; }
    if (/^[-*_]{3,}$/.test(line)) { article.append(node('hr')); continue; }
    if (line.includes('|') && lines[i+1]?.includes('|') && cells(lines[i+1]).every(cell => /^:?-{3,}:?$/.test(cell))) {
      const wrap = node('div', '', 'study-table'), table = node('table');
      wrap.tabIndex = 0;
      wrap.setAttribute('role', 'region');
      wrap.setAttribute('aria-label', 'Таблица в ответе');
      const headers = cells(line);
      if (/^(?:шаг|№|step)$/iu.test(headers[0])) table.classList.add('study-step-table');
      const head = table.createTHead().insertRow();
      headers.forEach(value => { const th = node('th'); th.scope = 'col'; inline(th,value); head.append(th); });
      const body = table.createTBody();
      i++;
      while (lines[i+1]?.trim().includes('|')) {
        const row = body.insertRow();
        cells(lines[++i]).forEach(value => inline(row.insertCell(),value));
      }
      wrap.append(table);
      article.append(wrap);
      continue;
    }
    const item = line.match(bullet);
    if (item) {
      const list = node(item[2] ? 'ol' : 'ul');
      if (item[2]) list.start = Number(item[2]);
      let match = item;
      while (match && Boolean(match[2]) === Boolean(item[2])) {
        const li = node('li'); inline(li, match[3]); list.append(li);
        match = lines[++i]?.match(bullet);
      }
      i--;
      article.append(list);
      continue;
    }
    const p = node('p');
    inline(p, line);
    article.append(p);
  }
  return article;
}

const quizStorageKey = 'cb_wayground_quizzes';

function waygroundUrl(value) {
  try {
    const url = new URL(value);
    const allowed = ['wayground.com','quizizz.com'].some(domain =>
      url.hostname === domain || url.hostname.endsWith('.' + domain));
    if (!allowed || url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    if (url.pathname === '/' && !url.search) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function quizPanel(admin = false) {
  const panel = node('section', '', 'wayground-panel');
  const list = node('div', '', 'wayground-list');
  const status = node('p', '', 'wayground-status');
  status.setAttribute('role', 'status');
  let quizzes = [];
  let row,loaded=false
  async function save(next){
    try{if(!loaded)throw Error('Дождитесь загрузки библиотеки.');row=await lib.writeItem('quizzes',next,row);quizzes=next;render();return true}
    catch(e){status.textContent=e.message;return false}
  }
  if (admin) {
    const form = node('form', '', 'wayground-form');
    const title = node('input');
    title.id = 'wayground-title';
    title.required = true;
    title.maxLength = 120;
    title.placeholder = 'Например, строение клетки';
    const url = node('input');
    url.id = 'wayground-url';
    url.type = 'url';
    url.required = true;
    url.maxLength = 2048;
    url.placeholder = 'https://wayground.com/…';
    const titleLabel = node('label', 'Название темы');
    titleLabel.htmlFor = title.id;
    const urlLabel = node('label', 'Ссылка Wayground');
    urlLabel.htmlFor = url.id;
    const submit = node('button', 'Добавить квиз', 'primary');
    submit.type = 'submit';
    form.append(titleLabel, title, urlLabel, url, submit, status);
    form.onsubmit = async event => {
      event.preventDefault();
      const topic = title.value.trim();
      const link = waygroundUrl(url.value.trim());
      if (!topic || !link) {
        status.textContent = 'Введи название темы и ссылку на квиз Wayground или Quizizz.';
        return;
      }
      if (quizzes.some(quiz => quiz.url === link)) {
        status.textContent = 'Этот квиз уже добавлен.';
        return;
      }
      if (await save([{title:topic,url:link}, ...quizzes])) {
        form.reset();
        status.textContent = 'Квиз добавлен.';
      }
    };
    panel.append(form);
  }
  panel.append(list);

  function render() {
    list.replaceChildren();
    if (!quizzes.length) {
      list.append(node('p', 'Квизы пока не добавлены.', 'workspace-empty'));
      return;
    }
    for (const quiz of quizzes) {
      const card = node('article', '', 'wayground-card');
      const copy = node('div');
      copy.append(node('small', 'Wayground'), node('h2', quiz.title));
      const link = node('a', 'Открыть квиз ↗', 'secondary wayground-link');
      link.href = waygroundUrl(quiz.url);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', 'Открыть квиз «' + quiz.title + '» в новой вкладке');
      card.append(copy, link);
      if (admin) {
        const remove = node('button', 'Удалить', 'secondary');
        remove.onclick = async () => {
          if (confirm('Удалить квиз «' + quiz.title + '»?') &&
              await save(quizzes.filter(item => item.url !== quiz.url))) status.textContent = 'Квиз удалён.';
        };
        card.append(remove);
      }
      list.append(card);
    }
  }

  list.textContent=lib.signed?'Загрузка…':'Войдите, чтобы увидеть квизы.'
  if(lib.signed)lib.readItem('quizzes').then(r=>{row=r;quizzes=(r?.data||[]).filter(x=>waygroundUrl(x.url));loaded=true;render()}).catch(e=>list.textContent=e.message)
  return panel;
}
