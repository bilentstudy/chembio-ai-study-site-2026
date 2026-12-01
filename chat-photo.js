const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const maxEncodedLength = 2_000_000;

export function createPhotoInput({input, button, preview, status, composer, message, busy}) {
  let photo = null;
  let revision = 0;
  let processing = false;

  function clear() {
    revision++;
    processing = false;
    photo = null;
    input.value = '';
    status.textContent = '';
    preview.hidden = true;
    preview.querySelector('img').removeAttribute('src');
  }

  async function attach(file) {
    if (!file || busy()) return;
    clear();
    const attempt = revision;
    if (!allowedTypes.has(file.type) || file.size > 12 * 1024 * 1024) {
      status.textContent = 'Выбери JPG, PNG или WebP размером до 12 МБ.';
      return;
    }
    processing = true;
    status.textContent = 'Подготавливаю фото…';
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
      if (attempt !== revision) return;
      const canvas = document.createElement('canvas');
      const ratio = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
      canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      let data = canvas.toDataURL('image/jpeg', .84);
      if (data.length > maxEncodedLength) data = canvas.toDataURL('image/jpeg', .60);
      if (data.length > maxEncodedLength || data === 'data:,') throw Error('Image is too large');
      photo = data;
      preview.querySelector('img').src = data;
      preview.querySelector('strong').textContent = file.name || 'Фото';
      preview.hidden = false;
      status.textContent = '';
      message.focus();
    } catch {
      if (attempt === revision) status.textContent = 'Не удалось прочитать фото. Попробуй другой файл.';
    } finally {
      bitmap?.close();
      if (attempt === revision) processing = false;
    }
  }

  button.onclick = () => input.click();
  input.onchange = () => attach(input.files[0]);
  preview.querySelector('button').onclick = clear;
  message.addEventListener('paste', event => {
    const file = [...event.clipboardData.files].find(item => item.type.startsWith('image/'));
    if (file) { event.preventDefault(); attach(file); }
  });
  composer.addEventListener('dragover', event => {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault();
  });
  composer.addEventListener('drop', event => {
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    attach(event.dataTransfer.files[0]);
  });
  return { clear, get photo() { return photo; }, get processing() { return processing; } };
}
