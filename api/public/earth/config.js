const storageKey = 'marviva-earth-ion-token';

export function connectTerrainSettings(setTerrainToken) {
  const dialog = document.getElementById('ion-dialog');
  const open = document.getElementById('ion-settings');
  const input = document.getElementById('ion-token');
  const form = document.getElementById('ion-form');
  const remove = document.getElementById('ion-remove');
  const feedback = document.getElementById('ion-feedback');
  const submit = document.getElementById('ion-apply');
  let token = '';
  try { token = localStorage.getItem(storageKey) || ''; } catch {}

  function save(value) {
    token = value;
    try {
      if (value) localStorage.setItem(storageKey, value);
      else localStorage.removeItem(storageKey);
      return true;
    } catch {
      return false;
    }
  }

  open.disabled = false;
  open.addEventListener('click', () => {
    input.value = '';
    feedback.textContent = token ? 'Hay un token configurado en este navegador.' : '';
    remove.disabled = !token;
    dialog.showModal();
  });
  document.getElementById('ion-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { input.value = ''; });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const value = input.value.trim();
    if (!value) return;
    input.value = '';
    submit.disabled = true;
    remove.disabled = true;
    feedback.textContent = 'Comprobando la conexión y los datos de elevación…';
    const accepted = await setTerrainToken(value);
    submit.disabled = false;
    if (!accepted) {
      remove.disabled = !token;
      feedback.textContent = 'No se pudo cargar el relieve. Comprueba el permiso, el activo 1, la URL autorizada y la conexión.';
      if (dialog.open) input.focus();
      return;
    }
    const persisted = save(value);
    remove.disabled = false;
    if (persisted) dialog.close();
    else feedback.textContent = 'Relieve activo en esta pestaña. El navegador impidió guardar el token.';
  });

  remove.addEventListener('click', () => {
    if (!save('')) {
      feedback.textContent = 'El navegador impidió borrar el token guardado.';
      return;
    }
    setTerrainToken('');
    dialog.close();
  });

  if (token) setTerrainToken(token);
}
