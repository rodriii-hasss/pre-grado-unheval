const proceduresKey = 'unheval-tramites-v1';
const procedureTypes = ['Inscripción de tesis','Cambio de tema','Cambio de asesor','Prórroga','Solicitud de sustentación','Trámite de título'];
const procedureStates = ['Pendiente','En proceso','Observado','Aprobado','Rechazado'];
const transitions = {
  Pendiente:['En proceso','Observado'],
  'En proceso':['Observado','Aprobado','Rechazado'],
};
const procedures = () => JSON.parse(storedValue(proceduresKey) || '[]');
const secretaryPages = {
  documentos:'Documentos', notificaciones:'Notificaciones', calendario:'Calendario',
  reportes:'Reportes y estadísticas', auditoria:'Auditoría', perfil:'Mi perfil', integracion:'Integración institucional',
};
function secretaryMenu() {
  return Object.entries({payments:'Derecho de pago',tramites:'Trámites',...secretaryPages}).map(([key,label]) =>
    '<button data-page="' + key + '">' + label + '</button>').join('');
}
function renderProcedures() {
  const staff = role === 'Secretaría';
  const list = procedures();
  const theses = records();
  main.innerHTML = `<h1 tabindex="-1">Trámites administrativos</h1>
    <p>${staff ? 'Registra y atiende solicitudes vinculadas a un expediente.' : 'Presenta solicitudes y revisa su estado.'}</p>
    <section class="panel"><h2>Solicitudes</h2>
      <div class="toolbar"><input type="search" id="procedure-search" aria-label="Buscar trámite" placeholder="Número, expediente o tipo">
      <select id="procedure-state" aria-label="Estado"><option value="">Todos los estados</option>${procedureStates.map(state => '<option>' + state + '</option>').join('')}</select></div>
      <div id="procedure-results"></div>
    </section>
    ${theses.length ? `<section class="panel"><h2>Registrar solicitud</h2><form id="new-procedure">
      <label>Expediente<select name="thesis" required>${theses.map(record => '<option value="' + escapeHtml(record.id) + '">' + escapeHtml(record.id + ' · ' + record.title) + '</option>').join('')}</select></label>
      <label>Tipo de trámite<select name="type" required>${procedureTypes.map(type => '<option>' + type + '</option>').join('')}</select></label>
      <label>Motivo o sustento<textarea name="note" maxlength="900" required></textarea></label>
      <button>Registrar trámite</button><p class="error" role="alert"></p></form></section>` : '<section class="panel"><p>Registra primero un expediente de tesis para presentar un trámite.</p></section>'}`;
  const search = document.querySelector('#procedure-search');
  const filter = document.querySelector('#procedure-state');
  const results = document.querySelector('#procedure-results');
  function refresh() {
    const q = search.value.trim().toLowerCase();
    const filtered = list.filter(row => (!filter.value || row.state === filter.value) &&
      [row.id,row.thesis,row.type,row.student].join(' ').toLowerCase().includes(q));
    results.innerHTML = filtered.length ? filtered.map(row => procedureCard(row,staff)).join('') : '<p>No hay trámites para mostrar.</p>';
    results.querySelectorAll('[data-procedure]').forEach(form => bindProcedure(form, (data,current) => {
      const row = current.find(item => item.id === form.dataset.procedure);
      const note = data.get('note').trim();
      const next = staff ? data.get('state') : 'Pendiente';
      if (!row || !note || (staff ? !transitions[row.state]?.includes(next) : row.state !== 'Observado')) {
        throw new Error('Indica el sustento y una acción disponible para este trámite.');
      }
      if (next === 'Aprobado') row.effect = procedureEffect(row.type,data);
      row.state = next;
      row.history.push(event(staff ? 'Secretaría: ' + next : 'Estudiante: subsanación presentada',note));
    }));
  }
  search.oninput = filter.onchange = refresh;
  refresh();
  bindProcedure(document.querySelector('#new-procedure'),(data,current) => {
    const thesis = records().find(row => row.id === data.get('thesis'));
    const type = data.get('type');
    const note = data.get('note').trim();
    if (!thesis || !procedureTypes.includes(type) || !note) throw new Error('Selecciona el expediente, el tipo e indica el sustento.');
    if (current.some(row => row.thesis === thesis.id && row.type === type && !['Aprobado','Rechazado'].includes(row.state))) throw new Error('Ya hay un trámite abierto de este tipo para el expediente.');
    current.push({id:'TRA-' + crypto.randomUUID().slice(0,8).toUpperCase(),thesis:thesis.id,type,student:thesis.student?.name || '',date:todayInPeru(),state:'Pendiente',history:[event(staff ? 'Recibido por Secretaría' : 'Presentado por estudiante',note)]});
  });
}
function procedureCard(row,staff) {
  const options = staff ? transitions[row.state] || [] : [];
  const fields = options.length
    ? '<label>Decisión<select name="state">' + options.map(value => '<option>' + value + '</option>').join('') + '</select></label>'
    : '';
  const form = options.length || (!staff && row.state === 'Observado') ? `<form data-procedure="${escapeHtml(row.id)}">
    ${fields}${staff && options.includes('Aprobado') ? procedureEffectFields(row.type) : ''}<label>${staff ? 'Motivo o sustento' : 'Respuesta a la observación'}<textarea name="note" maxlength="900" required></textarea></label>
    <button>${staff ? 'Registrar decisión' : 'Enviar subsanación'}</button><p class="error" role="alert"></p></form>` : '';
  return `<article class="panel"><h3>${escapeHtml(row.type)} <span class="badge">${escapeHtml(row.state)}</span></h3>
    <p>${escapeHtml(row.id)} · ${escapeHtml(row.thesis)}${row.student ? ' · ' + escapeHtml(row.student) : ''} · ${escapeHtml(row.date)} · Atención de Secretaría</p>
    ${row.effect ? '<p>Aplicado al expediente: ' + escapeHtml(row.effect.label) + ' · ' + escapeHtml(row.effect.value) + '</p>' : ''}
    <details><summary>Historial del trámite</summary><ol class="history">${row.history.map(item => '<li><strong>' + escapeHtml(item.label) + '</strong> · ' + escapeHtml(item.at) + '<br>' + escapeHtml(item.note) + '</li>').join('')}</ol></details>
    ${form}</article>`;
}
function bindProcedure(form,update) {
  if (!form) return;
  form.onsubmit = async submission => {
    submission.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const rows = procedures();
      update(new FormData(form),rows);
      await saveValue(proceduresKey,JSON.stringify(rows));
      renderProcedures();
    } catch (error) {
      form.querySelector('.error').textContent = error.message;
    } finally { button.disabled = false; }
  };
}

function renderSecretaryPage(view) {
  const theses = records();
  const requests = procedures();
  if (view === 'auditoria') return renderSecretaryAudit(theses,requests);
  if (view === 'integracion') return renderInstitutionalIntegration();
  const cells = (rows,columns) => rows.length ? '<div class="table"><table><thead><tr>' + columns.map(name => '<th>' + name + '</th>').join('') +
    '</tr></thead><tbody>' + rows.map(row => '<tr>' + row.map(value => '<td>' + escapeHtml(value ?? '') + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>' : '<p>Aún no hay registros.</p>';
  let content = '';
  if (view === 'documentos') {
    content = table(theses);
  } else if (view === 'notificaciones') {
    content = '<p>Acciones pendientes de Secretaría.</p>' + cells([
      ...theses.filter(row => row.state === states[0] || row.state === states[2]).map(row => [row.id,row.state === states[2] ? 'Derivar a Asesoría' : 'Revisar expediente']),
      ...requests.filter(row => ['Pendiente','En proceso'].includes(row.state)).map(row => [row.id,'Atender ' + row.type]),
    ],['Código','Acción']) + '<div class="actions"><button id="secretary-records">Ver expedientes</button><button id="secretary-requests">Ver trámites</button></div>';
  } else if (view === 'calendario') {
    const dates = [
      ...theses.flatMap(row => [[row.received,row.id,'Recepción del expediente'],[row.routing?.at,row.id,'Derivación a Asesoría']]),
      ...requests.map(row => [row.date,row.id,'Presentación: ' + row.type]),
    ].filter(([date]) => date).sort((a,b) => b[0].localeCompare(a[0]));
    content = '<p>Agenda de recepciones y derivaciones registradas.</p>' + cells(dates,['Fecha','Código','Evento']);
  } else if (view === 'reportes') {
    const totals = [
      ['Expedientes',theses.length],
      ...states.map(state => ['Expedientes · ' + state,theses.filter(row => row.state === state || (state === states[3] && academicStates.includes(row.state))).length]),
      ...procedureStates.map(state => ['Trámites · ' + state,requests.filter(row => row.state === state).length]),
      ...['Pendiente','Observado','Validado'].map(state => ['Derecho de pago · ' + state,theses.filter(row => paymentState(row) === state).length]),
    ];
    content = cells(totals,['Indicador','Total']) + '<div class="actions"><button id="report-csv">Descargar reporte CSV</button></div>';
  } else {
    content = '<p>Perfil activo: Secretaría</p><p>Cuenta de demostración: secretaria@demo.test</p>';
  }
  main.innerHTML = '<h1 tabindex="-1">' + secretaryPages[view] + '</h1><section class="panel">' + content + '</section>';
  if (view === 'documentos') {
    bindRows();
    main.querySelectorAll('[data-document]').forEach(button => {
      button.onclick = () => {
        const file = theses.find(row => row.id === button.dataset.record)?.[button.dataset.document];
        if (file) download(file);
      };
    });
  }
  if (view === 'notificaciones') {
    document.querySelector('#secretary-records').onclick = () => navigate('records');
    document.querySelector('#secretary-requests').onclick = () => navigate('tramites');
  }
  if (view === 'reportes') document.querySelector('#report-csv').onclick = () => {
    const rows = [['Código','Expediente','Tipo','Estado','Pago'],
      ...theses.map(row => [row.id,row.id,'Expediente',row.state,paymentState(row)]),
      ...requests.map(row => [row.id,row.thesis,row.type,row.state,'']),
    ];
    downloadSecretaryCsv(rows,'secretaria-reporte.csv');
  };
}

function secretaryDashboardData(theses,requests) {
  return {
    reviews:theses.filter(row => row.state === states[0]),
    payments:theses.filter(row => row.state === states[0] && paymentState(row) !== 'Validado'),
    corrections:theses.filter(row => row.state === states[1]),
    routing:theses.filter(row => row.state === states[2]),
    openRequests:requests.filter(row => ['Pendiente','En proceso'].includes(row.state)),
  };
}

function renderSecretaryDashboard(theses) {
  const {reviews,payments,routing,openRequests} = secretaryDashboardData(theses,procedures());
  const students = new Set(theses.map(record => record.student?.code?.trim()).filter(Boolean)).size;
  const recent = theses.slice().sort((a,b) => (b.received || '').localeCompare(a.received || '')).slice(0,5);
  const options = [
    ['records','Expedientes'],['payments','Derecho de pago'],['tramites','Trámites'],
    ['calendario','Calendario'],['reportes','Reportes'],['integracion','Integración'],
  ];
  const counters = [
    ['Expedientes',theses.length,'records','records'],
    ['Pagos pendientes',payments.length,'payments','payments','Pendiente'],
    ['Estudiantes',students,'records','teamwork'],
    ['Notificaciones',reviews.length + routing.length + openRequests.length,'notificaciones','notificaciones'],
  ];
  main.innerHTML = `
    <section class="student-hero secretary-hero reference-hero">
      <div class="reference-brand"><img src="/psicologia-emblema.webp" alt="Emblema de Psicología" width="108" height="108">
        <div><strong>UNHEVAL</strong><p>Universidad Nacional Hermilio Valdizán</p><h1 tabindex="-1">Panel de Secretariado</h1></div>
      </div>
    </section>
    <div class="tiles dash-tiles secretary-summary">
      ${counters.map(([label,total,page,icon,filter]) => `<button class="tile reference-metric" data-secretary-page="${page}"${filter ? ' data-filter="' + filter + '"' : ''}>
        <span class="metric-icon">${dashboardIcon(icon)}</span><span class="metric-text">${label}<b>${total}</b></span></button>`).join('')}
    </div>
    <div class="dash-content reference-grid">
      <section class="panel reference-panel"><div class="reference-panel-title"><h2>${dashboardIcon('records')} Expedientes recientes</h2><button data-secretary-page="records">Ver todos</button></div>
        ${recent.length ? '<div class="table reference-table"><table><thead><tr><th scope="col">N.º</th><th scope="col">Estudiante</th><th scope="col">Tesis</th><th scope="col">Estado</th><th scope="col">Fecha</th></tr></thead><tbody>' +
          recent.map(record => '<tr><td><button class="record-link" data-expediente="' + escapeHtml(record.id) + '">' + escapeHtml(record.id) + '</button></td><td>' +
            escapeHtml(record.student?.name || 'Sin registrar') + '</td><td>' + escapeHtml(record.title) + '</td><td><span class="badge ' +
            (record.state === states[0] ? 'badge-pending' : record.state === states[1] ? 'badge-warning' : record.state === states[2] ? 'badge-success' : 'badge-forwarded') +
            '">' + escapeHtml(record.state) + '</span></td><td>' + escapeHtml(record.received || '—') + '</td></tr>').join('') +
          '</tbody></table></div>' : '<div class="reference-empty">' + dashboardIcon('documentos') + '<p>Aún no hay expedientes registrados.</p></div>'}
      </section>
      <section class="panel reference-panel"><div class="reference-panel-title"><h2>${dashboardIcon('tools')} Accesos rápidos</h2></div><div class="student-services reference-services reference-quick">
        ${options.map(([page,label]) => '<button class="secondary" data-secretary-page="' + page + '">' + dashboardIcon(page) + '<span>' + label + '</span></button>').join('')}
      </div></section>
    </div>`;
  main.querySelectorAll('[data-secretary-page]').forEach(button => {
    button.onclick = () => {
      const destination = button.dataset.secretaryPage;
      navigate(destination);
      if (button.dataset.filter) {
        const filter = document.querySelector(destination === 'payments' ? '#payment-filter' : '#filter');
        filter.value = button.dataset.filter;
        filter.onchange();
      }
      if (button.dataset.query) {
        const search = document.querySelector('#procedure-search');
        search.value = button.dataset.query;
        search.oninput();
      }
    };
  });
  bindRows();
}

function renderSecretaryPayments(theses) {
  main.innerHTML = `
    <button class="secondary" id="return-secretary">Volver al panel</button>
    <h1 tabindex="-1">Derecho de pago</h1><p>Consulta los comprobantes del expediente y registra su revisión desde el detalle.</p>
    <section class="panel"><div class="toolbar"><select id="payment-filter" aria-label="Estado del derecho de pago"><option value="">Todos los estados</option><option>Pendiente</option><option>Observado</option><option>Validado</option></select></div><div id="payment-results"></div></section>`;
  const filter = document.querySelector('#payment-filter');
  const refresh = () => {
    const rows = theses.filter(row => !filter.value || paymentState(row) === filter.value);
    const display = row => `<tr><td>${escapeHtml(row.id)}</td><td>${escapeHtml(row.student?.name || 'Sin registrar')}</td>
      <td>${escapeHtml(row.payment?.operation || 'Sin registrar')}</td><td>${row.payment?.amount ? soles(row.payment.amount) : '—'}</td>
      <td><span class="badge">${escapeHtml(paymentState(row))}</span></td><td><button class="secondary" data-expediente="${escapeHtml(row.id)}">Ver expediente</button></td></tr>`;
    document.querySelector('#payment-results').innerHTML = rows.length
      ? '<div class="table"><table><thead><tr><th>Expediente</th><th>Estudiante</th><th>Operación</th><th>Monto</th><th>Pago</th><th>Acción</th></tr></thead><tbody>' + rows.map(display).join('') + '</tbody></table></div>'
      : '<p>No hay pagos para mostrar con este filtro.</p>';
    bindRows();
  };
  filter.onchange = refresh;
  document.querySelector('#return-secretary').onclick = () => navigate('dashboard');
  refresh();
  main.querySelector('h1').focus();
}

function downloadSecretaryCsv(rows,filename) {
  const csvCell = value => {
    const text = String(value ?? '');
    const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"','""') + '"';
  };
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}

const auditColumns = ['Fecha y hora','Tipo','Código','Responsable','Acción','Detalle'];

function secretaryAuditEntries(theses,requests) {
  const stamp = item => {
    const recorded = Date.parse(item.timestamp);
    if (Number.isFinite(recorded)) return recorded;
    const parts = String(item.at || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?(.*)$/);
    if (!parts) return 0;
    const [,day,month,year,hour,minute,second,meridiem] = parts;
    let hours = Number(hour);
    if (/^\s*[ap]/i.test(meridiem)) hours = hours % 12 + (/^\s*p/i.test(meridiem) ? 12 : 0);
    return Date.UTC(Number(year),Number(month) - 1,Number(day),hours + 5,Number(minute),Number(second || 0));
  };
  return [[theses,'Expediente'],[requests,'Trámite']].flatMap(([rows,type]) =>
    rows.flatMap(record => (record.history || []).map(item => {
      const timestamp = stamp(item);
      const actor = item.actor || String(item.label).match(/^(Secretaría|Asesoría|Jurado|Estudiante)\b/u)?.[0] || 'Sin registrar';
      return {...item,code:record.id,type,actor,timestamp,date:timestamp ? new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Lima'}).format(timestamp) : ''};
    }))
  ).sort((a,b) => b.timestamp - a.timestamp);
}

function filterSecretaryAudit(entries,{query,type,actor,from,to}) {
  const term = query.trim().toLocaleLowerCase('es');
  return entries.filter(item =>
    (!type || item.type === type) &&
    (!actor || item.actor === actor) &&
    (!from || item.date && item.date >= from) &&
    (!to || item.date && item.date <= to) &&
    [item.code,item.label,item.note].join(' ').toLocaleLowerCase('es').includes(term)
  );
}

function renderSecretaryAudit(theses,requests) {
  const entries = secretaryAuditEntries(theses,requests);
  const actors = [...new Set(entries.map(item => item.actor))].sort();
  main.innerHTML = `
    <section class="dash-heading"><div><h1 tabindex="-1">Auditoría de Secretariado</h1><p>Historial de acciones registradas en expedientes y trámites.</p></div><button id="audit-home" class="secondary">Volver a Inicio</button></section>
    <div class="tiles dash-tiles">${[
      ['Movimientos',entries.length],
      ['De expedientes',entries.filter(item => item.type === 'Expediente').length],
      ['De trámites',entries.filter(item => item.type === 'Trámite').length],
    ].map(([label,count]) => '<div class="tile">' + label + '<b>' + count + '</b></div>').join('')}</div>
    <section class="panel"><h2>Registro de auditoría</h2>
      <form id="audit-filters" class="audit-filters">
        <label>Buscar<input name="query" type="search" placeholder="Código, acción o detalle"></label>
        <label>Tipo<select name="type"><option value="">Todos</option><option>Expediente</option><option>Trámite</option></select></label>
        <label>Responsable<select name="actor"><option value="">Todos</option>${actors.map(actor => '<option>' + escapeHtml(actor) + '</option>').join('')}</select></label>
        <label>Desde<input name="from" type="date"></label>
        <label>Hasta<input name="to" type="date"></label>
      </form>
      <div class="actions"><button id="audit-reset" class="secondary">Limpiar filtros</button><button id="audit-export">Exportar resultados a CSV</button></div>
      <p id="audit-count" role="status"></p><div id="audit-results"></div>
      <div class="actions" id="audit-pagination"><button class="secondary" id="audit-prev">Anterior</button><button class="secondary" id="audit-next">Siguiente</button></div>
    </section>`;
  const form = document.querySelector('#audit-filters');
  const output = document.querySelector('#audit-results');
  const count = document.querySelector('#audit-count');
  const exportButton = document.querySelector('#audit-export');
  const previous = document.querySelector('#audit-prev');
  const next = document.querySelector('#audit-next');
  const size = 15;
  let pageIndex = 0;
  let filtered = [];
  const rowValues = item => [item.at,item.type,item.code,item.actor,item.label,item.note];
  function refresh() {
    const filters = Object.fromEntries(new FormData(form));
    const invalid = filters.from && filters.to && filters.from > filters.to;
    filtered = invalid ? [] : filterSecretaryAudit(entries,filters);
    const pages = Math.max(1,Math.ceil(filtered.length / size));
    pageIndex = Math.min(pageIndex,pages - 1);
    count.textContent = invalid ? 'La fecha Desde debe ser anterior o igual a Hasta.' : filtered.length + ' movimientos · Página ' + (pageIndex + 1) + ' de ' + pages;
    exportButton.disabled = !filtered.length;
    previous.disabled = pageIndex === 0;
    next.disabled = pageIndex >= pages - 1;
    const visible = filtered.slice(pageIndex * size,(pageIndex + 1) * size);
    output.innerHTML = visible.length ? '<div class="table"><table><thead><tr>' + [...auditColumns,'Registro'].map(label => '<th scope="col">' + label + '</th>').join('') +
      '</tr></thead><tbody>' + visible.map(item => '<tr>' + rowValues(item).map(value => '<td>' + escapeHtml(value ?? '') + '</td>').join('') +
        '<td><button class="secondary" ' + (item.type === 'Trámite' ? 'data-audit-request' : 'data-expediente') + '="' + escapeHtml(item.code) + '">Ver registro</button></td></tr>').join('') + '</tbody></table></div>' :
      '<p class="empty-records">No hay movimientos para mostrar.</p>';
    bindRows();
    output.querySelectorAll('[data-audit-request]').forEach(button => {
      button.onclick = () => {
        navigate('tramites');
        const search = document.querySelector('#procedure-search');
        search.value = button.dataset.auditRequest;
        search.oninput();
      };
    });
  }
  form.onsubmit = event => event.preventDefault();
  form.oninput = () => { pageIndex = 0; refresh(); };
  document.querySelector('#audit-home').onclick = () => navigate('dashboard');
  document.querySelector('#audit-reset').onclick = () => { form.reset(); pageIndex = 0; refresh(); };
  exportButton.onclick = () => downloadSecretaryCsv([auditColumns,...filtered.map(rowValues)],'auditoria-secretariado.csv');
  previous.onclick = () => { pageIndex--; refresh(); };
  next.onclick = () => { pageIndex++; refresh(); };
  refresh();
}


const procedureEffectTypes = {
  'Cambio de tema':{key:'title',label:'Nuevo título aprobado',type:'text'},
  'Cambio de asesor':{key:'advisor',label:'Asesor aprobado',type:'text'},
  Prórroga:{key:'deadline',label:'Nuevo plazo aprobado',type:'date'},
  'Inscripción de tesis':{key:'registration',label:'Referencia de inscripción',type:'text'},
  'Solicitud de sustentación':{key:'hearingRequest',label:'Referencia de aprobación de solicitud',type:'text'},
  'Trámite de título':{key:'degreeRequest',label:'Referencia del trámite de título',type:'text'},
};
function procedureEffectFields(type) {
  const effect = procedureEffectTypes[type];
  return effect ? '<label>' + effect.label + ' (solo al aprobar)<input name="effect" type="' + effect.type + '" maxlength="180"></label>' : '';
}
function procedureEffect(type,data) {
  const effect = procedureEffectTypes[type];
  const value = String(data.get('effect') || '').trim();
  if (!effect || !value || value.length > 180 || (effect.type === 'date' && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < todayInPeru()))) throw new Error('Completa el dato que se aplicará al expediente al aprobar.');
  return {...effect,value,approvedAt:new Date().toISOString()};
}
function approvedProcedureEffects() {
  const byThesis = new Map();
  for (const row of procedures().filter(row => row.state === 'Aprobado' && row.effect).sort((a,b) => a.effect.approvedAt.localeCompare(b.effect.approvedAt))) {
    const effects = byThesis.get(row.thesis) || {};
    effects[row.effect.key] = {...row.effect,procedure:row.id};
    byThesis.set(row.thesis,effects);
  }
  return byThesis;
}

function renderInstitutionalIntegration() {
  const priorities = [
    {
      name:'Identidad y permisos',
      status:'Prioridad inmediata',
      tasks:[
        'Habilitar el acceso con cuentas institucionales y la administración de usuarios y roles.',
        'Asignar asesores y jurados a expedientes concretos.',
        'Validar en el servidor qué expedientes puede consultar o editar cada cuenta.',
      ],
      dependency:'Confirmar el proveedor de identidad y el padrón de usuarios y responsables.',
    },
    {
      name:'Reglas oficiales del trámite',
      status:'Pendiente de confirmación',
      tasks:[
        'Confirmar tarifas, requisitos y plazos por tipo de trámite de Secretaría.',
        'Con la ficha M1.8.4.FP, confirmar si la solicitud aprobada habilita la sustentación, quién designa al jurado y cómo se evalúa.',
      ],
      dependency:'Procedimiento administrativo de la facultad y ficha M1.8.4.FP.',
    },
    {
      name:'Integraciones externas',
      status:'Sujetas a confirmación',
      tasks:[
        'Conectar Editorial con los portales de las revistas si la facultad requiere publicar desde Pre-Grado.',
        'Conectar Secretaría con el sistema institucional de pagos si se requiere validar comprobantes automáticamente.',
      ],
      dependency:'Confirmar el alcance y obtener acceso a los servicios institucionales correspondientes.',
    },
    {
      name:'Prueba final en la web publicada',
      status:'Pendiente del acceso institucional',
      tasks:[
        'Probar con cuentas separadas desde el envío del borrador y comprobante hasta la descarga del acta.',
        'Comprobar que un usuario carezca de acceso a expedientes ajenos y que cada evaluador vea sus asignaciones.',
      ],
      dependency:'Cuentas de prueba representativas y permisos activos por usuario.',
    },
  ];
  main.innerHTML = `
    <section class="dash-heading"><div><h1 tabindex="-1">Integración institucional</h1>
      <p>Prioridades para pasar de la demostración al uso institucional de Pre-Grado.</p></div>
      <button class="secondary" id="integration-home">Volver a Inicio</button></section>
    <div class="dash-content">${priorities.map((item,index) => `<section class="panel">
      <h2>${index + 1}. ${item.name}</h2><p><span class="badge badge-warning">${item.status}</span></p>
      <ul class="history">${item.tasks.map(task => '<li>' + task + '</li>').join('')}</ul>
      <p><strong>Para avanzar</strong><br>${item.dependency}</p>
    </section>`).join('')}</div>`;
  document.querySelector('#integration-home').onclick = () => navigate('dashboard');
}
