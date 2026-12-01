const databaseKeys = ['unheval-expedientes-v1','unheval-financiamiento-v1','unheval-seguimiento-v1','unheval-jornadas-v1','unheval-publicaciones-v1','unheval-tramites-v1','unheval-laboratorio-v1','unheval-centros-v1','unheval-sabatico-v1'];
const databaseCache = new Map();
const databaseUrl = key => '/api/records/' + key;
const storedValue = key => databaseCache.get(key)?.value ?? null;
async function saveValue(key,value) {
  const response = await fetch(databaseUrl(key),{
    method:'PUT',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({revision:databaseCache.get(key)?.revision ?? null,value:JSON.parse(value)}),
  });
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'No se pudo guardar el cambio.');
  const {revision} = await response.json();
  databaseCache.set(key,{revision,value});
}
async function loadDatabase() {
  const entries = await Promise.all(databaseKeys.map(async key => {
    const response = await fetch(databaseUrl(key),{cache:'no-store'});
    if (!response.ok) throw new Error('No se pudieron cargar los datos. Comprueba tu acceso y vuelve a intentar.');
    return [key,await response.json()];
  }));
  entries.forEach(([key,value]) => databaseCache.set(key,value));
}
function offerLocalImport() {
  const status = document.querySelector('#database-status');
  const legacy = databaseKeys.flatMap(key => {
    const value = localStorage.getItem(key);
    if (value === null || storedValue(key) !== null) return [];
    try {
      const parsed = JSON.parse(value);
      const hasRecords = Array.isArray(parsed) ? parsed.length : parsed.calls?.length || parsed.applications?.length;
      return hasRecords ? [[key,value]] : [];
    } catch { return []; }
  });
  if (!legacy.length) return;
  const button = document.createElement('button');
  button.textContent = 'Importar datos de este navegador';
  status.append('Hay datos locales de prueba que puedes importar a secciones vacías. ',button);
  button.onclick = async () => {
    button.disabled = true;
    try {
      for (const [key,value] of legacy) {
        if (storedValue(key) === null) await saveValue(key,value);
      }
      status.textContent = 'Datos locales importados.';
      render();
    } catch (error) {
      status.textContent = error.message;
      offerLocalImport();
    }
  };
}
