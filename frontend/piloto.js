const pilot = document.querySelector('#pilot');
const safePilot = value => String(value ?? '').replace(/[&<>"']/g,ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
const labels = {admin:'Administración',estudiante:'Estudiante',secretaria:'Secretaría',asesoria:'Asesoría',jurado:'Jurado'};
const localTime = value => new Date(value).toLocaleString('es-PE',{timeZone:'America/Lima'});
let identity;
let currentId;
async function requestPilot(path,method='GET',data) {
  const response = await fetch('/api/pilot/' + path,{method,...(data ? {headers:{'Content-Type':'application/json'},body:JSON.stringify(data)} : {})});
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'No se pudo completar la operación.');
  return result;
}
function bindPilot(id,handler) {
  const form = document.querySelector(id);
  if (!form) return;
  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try { await handler(new FormData(form)); }
    catch (error) { form.querySelector('.error').textContent = error.message; }
    finally { button.disabled = false; }
  };
}
function pilotForm(id,fields,label) {
  return '<form id="' + id + '">' + fields + '<button>' + label + '</button><p class="error" role="alert"></p></form>';
}
function pilotPanel(title,content) {
  return '<section class="panel"><h2>' + title + '</h2>' + content + '</section>';
}
function pilotOption(value,label) { return '<option value="' + safePilot(value) + '">' + safePilot(label) + '</option>'; }
function showPilotError(error) {
  pilot.innerHTML = '<h1>Espacio piloto</h1><p class="error" role="alert">' + safePilot(error.message) + '</p>';
}
async function showPilotAlerts() {
  const alerts = await requestPilot('alerts');
  pilot.innerHTML = '<button class="secondary" id="pilot-alerts-back">Volver a expedientes</button>' +
    '<h1>Notificaciones de Jurado</h1><p>Vista de prueba. Las alertas quedan registradas aquí.</p>' +
    pilotPanel('Historial de correo', alerts.length ? '<ul class="dash-recent">' + alerts.map(item =>
      '<li><div><strong>' + safePilot(item.subject) + '</strong> <span class="badge">' + safePilot(item.status) + '</span>' +
      '<small>' + safePilot(item.recipient) + ' · ' + safePilot(localTime(item.created_at)) + '</small>' +
      '<small>Expediente: ' + safePilot(item.case_id) + '</small><p>' + safePilot(item.message) + '</p></div></li>'
    ).join('') + '</ul>' : '<p>Aún no se han generado alertas.</p>');
  document.querySelector('#pilot-alerts-back').onclick = () => showPilotHome().catch(showPilotError);
}
async function showPilotHome() {
  const rows = await requestPilot('cases');
  const users = identity.role === 'admin' ? await requestPilot('users') : [];
  currentId = null;
  pilot.innerHTML = '<div class="dash-heading"><div><h1>Espacio piloto</h1><p>' + safePilot(labels[identity.role]) + ' · ' + safePilot(identity.email) + '</p></div></div>' +
    '<p>Usa expedientes ficticios para validar permisos con cuentas separadas.</p>' +
    (['admin','secretaria'].includes(identity.role) ? '<div class="actions"><button id="pilot-alerts">Ver notificaciones de Jurado</button></div>' : '') +
    (identity.role === 'admin' ? pilotPanel('Usuarios y permisos',pilotForm('pilot-user',
      '<label>Correo verificado de acceso<input type="email" name="email" required></label><label>Rol<select name="role">' +
      Object.entries(labels).filter(([key])=>key !== 'admin').map(([key,label])=>pilotOption(key,label)).join('') +
      '</select></label><label>Acceso<select name="enabled"><option value="yes">Habilitado</option><option value="no">Suspendido</option></select></label>','Guardar cuenta') +
      (users.length ? '<ul class="dash-recent">' + users.map(user=>'<li><div><strong>' + safePilot(user.email) + '</strong><small>' + safePilot(labels[user.role]) + ' · ' + (user.enabled ? 'Habilitado' : 'Suspendido') + '</small></div></li>').join('') + '</ul>' : '') +
      '<p>El correo debe tener acceso al sitio privado para entrar.</p>') : '') +
    (identity.role === 'estudiante' ? pilotPanel('Nuevo expediente',pilotForm('pilot-create','<label>Título de tesis<input name="title" maxlength="180" required></label>','Crear expediente')) : '') +
    pilotPanel('Expedientes',rows.length ? '<ul class="dash-recent">' + rows.map(row=>'<li><div><strong>' + safePilot(row.title) + '</strong><small>' + safePilot(row.state) + ' · ' + safePilot(localTime(row.updated_at)) + '</small></div><button class="secondary" data-pilot-case="' + safePilot(row.id) + '">Abrir</button></li>').join('') + '</ul>' : '<p>No hay expedientes disponibles para tu cuenta.</p>');
  pilot.querySelectorAll('[data-pilot-case]').forEach(button=>button.onclick=()=>showPilotCase(button.dataset.pilotCase).catch(showPilotError));
  const alertsButton = document.querySelector('#pilot-alerts');
  if (alertsButton) alertsButton.onclick = () => showPilotAlerts().catch(showPilotError);
  bindPilot('#pilot-user',async data=>{
    await requestPilot('users','PUT',{email:data.get('email'),role:data.get('role'),enabled:data.get('enabled')==='yes'});
    await showPilotHome();
  });
  bindPilot('#pilot-create',async data=>{
    const {id}=await requestPilot('cases','POST',{title:data.get('title')});
    await showPilotCase(id);
  });
}
async function showPilotCase(id) {
  const path = 'cases/' + id;
  const {record,history,documents} = await requestPilot(path);
  currentId = id;
  const transitions = {
    estudiante:{Observado:['Recibido'],'Observado por Asesoría':['En asesoría']},secretaria:{Recibido:['Observado','En asesoría']},
    asesoria:{'En asesoría':['Observado por Asesoría','Para jurado']},jurado:{'Para jurado':['Cerrado']},
  };
  const next = transitions[identity.role]?.[record.state] || [];
  const canAssign = ['admin','secretaria'].includes(identity.role);
  const kinds = identity.role === 'estudiante' && ['Recibido','Observado','Observado por Asesoría'].includes(record.state) ? ['Borrador','Comprobante']
    : identity.role === 'jurado' && record.state === 'Para jurado' ? ['Acta'] : [];
  pilot.innerHTML = '<button class="secondary" id="pilot-back">Volver a expedientes</button><h1>' + safePilot(record.title) + '</h1><p><span class="badge">' + safePilot(record.state) + '</span></p>' +
    pilotPanel('Asignaciones','<p>Estudiante: ' + safePilot(record.student) + '<br>Asesoría: ' + safePilot(record.adviser || 'Pendiente') + '<br>Jurado: ' +
      safePilot(record.jury || 'Pendiente') + '</p>' + (canAssign ? pilotForm('pilot-assign',
        '<label>Correo de Asesoría<input name="adviser" type="email" value="' + safePilot(record.adviser) + '"></label>' +
        '<label>Correo de Jurado<input name="jury" type="email" value="' + safePilot(record.jury) + '"></label>','Guardar asignaciones') : '')) +
    pilotPanel('Documentos',documents.length ? '<ul>' + documents.map(doc=>'<li><a href="/api/pilot/' + path + '/documents/' + safePilot(doc.id) + '">' + safePilot(doc.kind + ' · ' + doc.name) + '</a> · ' + safePilot(localTime(doc.at)) + '</li>').join('') + '</ul>' : '<p>Aún no hay documentos.</p>') +
    (kinds.length ? pilotPanel('Adjuntar documento',pilotForm('pilot-document','<label>Tipo<select name="kind">' + kinds.map(kind=>pilotOption(kind,kind)).join('') +
      '</select></label><label>Archivo PDF de hasta 750 KB<input name="file" type="file" accept=".pdf,application/pdf" required></label>','Subir PDF')) : '') +
    (next.length ? pilotPanel('Decisión',pilotForm('pilot-decision','<label>Siguiente estado<select name="state">' + next.map(state=>pilotOption(state,state)).join('') +
      '</select></label><label>Sustento<textarea name="note" maxlength="900" required></textarea></label>','Registrar decisión')) : '') +
    pilotPanel('Historial','<ol class="history">' + history.map(item=>'<li><strong>' + safePilot(item.state) + '</strong> · ' + safePilot(localTime(item.at)) +
      '<br>' + safePilot(item.actor) + ' · ' + safePilot(item.note) + '</li>').join('') + '</ol>');
  document.querySelector('#pilot-back').onclick=()=>showPilotHome().catch(showPilotError);
  bindPilot('#pilot-assign',async data=>{
    await requestPilot(path+'/assign','PUT',{adviser:data.get('adviser'),jury:data.get('jury')});
    await showPilotCase(currentId);
  });
  bindPilot('#pilot-decision',async data=>{
    await requestPilot(path+'/decision','PUT',{state:data.get('state'),note:data.get('note')});
    await showPilotCase(currentId);
  });
  bindPilot('#pilot-document',async data=>{
    const file = data.get('file');
    if (!file || file.size > 750 * 1024) throw new Error('Adjunta un PDF de hasta 750 KB.');
    const bytes = await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(String(reader.result).split(',')[1]);
      reader.onerror=()=>reject(new Error('No se pudo leer el archivo.'));
      reader.readAsDataURL(file);
    });
    await requestPilot(path+'/documents','POST',{kind:data.get('kind'),name:file.name,bytes});
    await showPilotCase(currentId);
  });
}
requestPilot('me').then(user=>{identity=user;return showPilotHome()}).catch(showPilotError);
