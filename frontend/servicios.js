const serviceRoles = {Laboratorio:'Atenciones de laboratorio',Posgrado:'Centros de producción','Departamento Académico':'Año sabático'};
const serviceKeys = {lab:'unheval-laboratorio-v1',centers:'unheval-centros-v1',sabbatical:'unheval-sabatico-v1'};
const serviceRows = type => JSON.parse(storedValue(serviceKeys[type]) || '[]');
const safe = value => escapeHtml(value ?? '—');
const serviceId = prefix => prefix + '-' + crypto.randomUUID().slice(0,8).toUpperCase();
const field = (name,label,type='text',extra='') => '<label>' + label + '<input name="' + name + '" type="' + type + '" required ' + extra + '></label>';
const selectField = (name,label,options) => '<label>' + label + '<select name="' + name + '">' + options.map(item => '<option>' + safe(item) + '</option>').join('') + '</select></label>';
const notesField = (name,label) => '<label>' + label + '<textarea name="' + name + '" maxlength="900" required></textarea></label>';
const serviceForm = (id,fields,label) => '<form ' + id + '>' + fields + '<button>' + label + '</button><p class="error" role="alert"></p></form>';
const serviceText = (data,key) => String(data.get(key) || '').trim();
function serviceHeading(title,description,metrics) {
  return '<section class="student-hero"><div><p>Pre-Grado · Psicología</p><h1 tabindex="-1">' + title + '</h1><p>' + description + '</p></div></section>' +
    '<div class="tiles dash-tiles">' + metrics.map(([label,value]) => '<div class="tile">' + label + '<b>' + value + '</b></div>').join('') + '</div>';
}
function serviceHistory(row) {
  return '<details><summary>Historial</summary><ol class="history">' + (row.history || []).map(item =>
    '<li>' + safe(item.at) + ' · <strong>' + safe(item.label) + '</strong>' + (item.note ? '<br>' + safe(item.note) : '') + '</li>').join('') + '</ol></details>';
}
function bindServiceForm(form,type,render,update) {
  if (!form) return;
  form.onsubmit = async request => {
    request.preventDefault();
    const submit = form.querySelector('button');
    submit.disabled = true;
    try {
      const snapshot = storedValue(serviceKeys[type]);
      const rows = serviceRows(type);
      await update(new FormData(form),rows);
      if (storedValue(serviceKeys[type]) !== snapshot) throw new Error('Hay cambios recientes. Abre la sección y vuelve a intentar.');
      await saveValue(serviceKeys[type],JSON.stringify(rows));
      render();
    } catch (error) { form.querySelector('.error').textContent = error.message; }
    finally { submit.disabled = false; }
  };
}
function serviceCsv(id,rows,name) {
  const button = document.querySelector(id);
  if (button) button.onclick = () => downloadSecretaryCsv(rows,name);
}

function renderLab() {
  const rows = serviceRows('lab');
  const staff = role === 'Laboratorio';
  const answers = rows.filter(row => row.rating && row.ratedAt?.slice(0,4) === todayInPeru().slice(0,4) &&
    (row.ratedAt.slice(5,7) <= '06') === (todayInPeru().slice(5,7) <= '06'));
  const satisfaction = answers.length ? Math.round(answers.filter(row => row.rating >= 4).length / answers.length * 100) + '%' : 'Sin datos';
  main.innerHTML = serviceHeading('Laboratorio','Solicitudes, reservas, préstamos e incidencias · M4.1.5.1.FP',[
    ['Solicitudes pendientes',rows.filter(row => row.status === 'Solicitada').length],
    ['Atenciones programadas',rows.filter(row => row.status === 'Reservada').length],
    ['Satisfacción del semestre',satisfaction],
  ]) + '<section class="panel"><h2>' + (staff ? 'Registrar solicitud recibida' : 'Solicitar atención') + '</h2>' +
    serviceForm('id="lab-request"',field('requester','Solicitante','text','maxlength="140"') +
      selectField('type','Servicio',['Uso de laboratorio','Préstamo de equipo o material']) +
      field('resource','Laboratorio, equipo o material','text','maxlength="140"') + field('date','Fecha y hora solicitadas (Perú)','datetime-local') +
      notesField('reason','Motivo'),'Registrar solicitud') + '</section>' +
    '<section class="panel"><h2>Atenciones registradas</h2>' +
    (rows.length ? rows.slice().reverse().map(row => labCard(row,staff)).join('') : '<p>Aún no hay solicitudes.</p>') + '</section>';
  bindServiceForm(document.querySelector('#lab-request'),'lab',renderLab,(data,current) => {
    const [requester,type,resource,date,reason] = ['requester','type','resource','date','reason'].map(key => serviceText(data,key));
    if (!requester || !resource || !reason || !['Uso de laboratorio','Préstamo de equipo o material'].includes(type) ||
        !Number.isFinite(Date.parse(date + '-05:00')) || Date.parse(date + '-05:00') <= Date.now()) throw new Error('Completa la solicitud y elige una fecha futura.');
    current.push({id:serviceId('LAB'),requester,type,resource,date,reason,status:'Solicitada',history:[event('Solicitud registrada',reason)]});
  });
  main.querySelectorAll('[data-lab]').forEach(form => bindServiceForm(form,'lab',renderLab,(data,current) => {
    const row = current.find(item => item.id === form.dataset.lab);
    if (!row) throw new Error('Solicitud no disponible.');
    if (!staff) {
      const rating = Number(data.get('rating'));
      if (row.status !== 'Atendida' || row.rating || !Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error('La encuesta no está disponible.');
      Object.assign(row,{rating,ratedAt:todayInPeru()});
      row.history.push(event('Encuesta registrada'));
      return;
    }
    const action = serviceText(data,'action');
    const note = serviceText(data,'note');
    const allowed = {Solicitada:['Reservada','Rechazada'],Reservada:['En atención','Cancelada','Incidencia'],'En atención':['Atendida','Incidencia']};
    if (!allowed[row.status]?.includes(action) || !note) throw new Error('Selecciona una acción e indica el sustento.');
    if (action === 'Reservada' && current.some(item => item.id !== row.id && ['Reservada','En atención'].includes(item.status) &&
      item.date === row.date && item.resource.toLocaleLowerCase('es') === row.resource.toLocaleLowerCase('es'))) throw new Error('Ese recurso ya tiene una reserva a la misma hora.');
    if (action !== 'Incidencia') row.status = action;
    row.history.push(event(action === 'Atendida' && row.type.startsWith('Préstamo') ? 'Devolución registrada' : action,note));
  }));
}
function labCard(row,staff) {
  const allowed = {Solicitada:['Reservada','Rechazada'],Reservada:['En atención','Cancelada','Incidencia'],'En atención':['Atendida','Incidencia']};
  const options = allowed[row.status];
  return '<article class="panel"><h3>' + safe(row.resource) + ' · ' + safe(row.status) + '</h3><p>' + safe(row.id) + ' · ' + safe(row.requester) + ' · ' + safe(row.type) + ' · ' + safe(row.date.replace('T',' ')) + '</p>' +
    (staff && options ? serviceForm('data-lab="' + safe(row.id) + '"',selectField('action','Acción',options) + notesField('note','Sustento, incidencia o condición de devolución'),'Guardar atención') : '') +
    (!staff && row.status === 'Atendida' && !row.rating ? serviceForm('data-lab="' + safe(row.id) + '"',selectField('rating','Satisfacción (1 a 5)',['1','2','3','4','5']),'Enviar encuesta') : '') +
    (row.rating ? '<p>Satisfacción: ' + safe(row.rating) + '/5</p>' : '') + serviceHistory(row) + '</article>';
}

function renderCenters() {
  const rows = serviceRows('centers');
  const year = todayInPeru().slice(0,4);
  const sum = (moves,kind,period) => moves.filter(m => m.kind === kind && (!period || m.date.startsWith(period + '-'))).reduce((total,m) => total + m.cents,0) / 100;
  const allMoves = rows.flatMap(row => row.moves);
  const current = sum(allMoves,'Ingreso',year);
  const prior = sum(allMoves,'Ingreso',String(Number(year) - 1));
  main.innerHTML = serviceHeading('Centros de producción','Producción, comercialización y gestión financiera · M4.2.1.FP y M4.2.2.FP',[
    ['Servicios ofertados este año',rows.flatMap(row => row.services).filter(item => item.date.startsWith(year + '-')).length],
    ['Ingresos ' + year,soles(current)],
    ['Variación anual de ingresos',prior ? ((current - prior) / prior * 100).toFixed(1) + '%' : 'Sin base anterior'],
  ]) + '<section class="panel"><h2>Registrar centro</h2>' + serviceForm('id="center-new"',field('name','Nombre del centro','text','maxlength="140"'),'Crear centro') + '</section>' +
    rows.map(row => '<section class="panel"><h2>' + safe(row.name) + '</h2><p>' + safe(row.id) + ' · Ingresos: ' + soles(sum(row.moves,'Ingreso')) + ' · Gastos: ' + soles(sum(row.moves,'Gasto')) + '</p>' +
      '<h3>Servicios ofertados</h3>' + (row.services.length ? '<ul>' + row.services.map(item => '<li>' + safe(item.name) + ' · ' + soles(item.cents / 100) + ' · ' + safe(item.date) + '</li>').join('') + '</ul>' : '<p>Sin servicios registrados.</p>') +
      '<details><summary>Agregar servicio</summary>' + serviceForm('data-center="' + row.id + '" data-kind="service"', field('name','Servicio','text','maxlength="140"') + moneyField('Precio unitario (S/)'),'Agregar al catálogo') + '</details>' +
      '<details><summary>Registrar venta, gasto o presupuesto</summary>' + serviceForm('data-center="' + row.id + '" data-kind="move"',
      selectField('kind','Tipo',['Ingreso','Gasto','Presupuesto','Cuenta por cobrar','Cuenta por pagar']) +
      '<label>Servicio asociado al ingreso (opcional)<select name="service"><option value="">Sin servicio asociado</option>' + row.services.map(item => '<option value="' + safe(item.id) + '">' + safe(item.name) + '</option>').join('') + '</select></label>' +
      field('date','Fecha','date') + moneyField('Monto (S/)') + field('reference','Concepto, comprobante o resolución','text','maxlength="180"'),'Guardar movimiento') + '</details>' +
      '<details><summary>Registrar conciliación</summary>' + serviceForm('data-center="' + row.id + '" data-kind="conciliation"',field('date','Fecha','date') + notesField('reference','Referencia del acta y resultado'),'Registrar conciliación') + '</details>' +
      '<h3>Movimientos y conciliaciones</h3>' + (row.moves.length ? '<ul>' + row.moves.map(item => '<li>' + safe(item.date) + ' · ' + safe(item.kind) + ' · ' + safe(item.reference) + (item.cents ? ' · ' + soles(item.cents / 100) : '') + '</li>').join('') + '</ul>' : '<p>Sin movimientos.</p>') + '</section>').join('') +
    '<section class="panel"><button id="centers-csv">Exportar movimientos a CSV</button></section>';
  bindServiceForm(document.querySelector('#center-new'),'centers',renderCenters,(data,currentRows) => {
    const name = serviceText(data,'name');
    if (!name || currentRows.some(row => row.name.toLowerCase() === name.toLowerCase())) throw new Error('Indica un nombre de centro nuevo.');
    currentRows.push({id:serviceId('CEN'),name,services:[],moves:[]});
  });
  main.querySelectorAll('[data-center]').forEach(form => bindServiceForm(form,'centers',renderCenters,(data,currentRows) => {
    const row = currentRows.find(item => item.id === form.dataset.center);
    const cents = Math.round(Number(data.get('amount')) * 100);
    const date = serviceText(data,'date');
    const reference = serviceText(data,'reference');
    const kind = serviceText(data,'kind');
    if (!row) throw new Error('Centro no disponible.');
    if (form.dataset.kind === 'service') {
      const name = serviceText(data,'name');
      if (!name || !Number.isSafeInteger(cents) || cents < 1) throw new Error('Indica servicio y precio.');
      row.services.push({id:serviceId('SER'),name,cents,date:todayInPeru()});
    } else if (form.dataset.kind === 'conciliation') {
      if (!date || !reference) throw new Error('Indica fecha y resultado de la conciliación.');
      row.moves.push({kind:'Conciliación',date,reference});
    } else {
      const service = serviceText(data,'service');
      if (!['Ingreso','Gasto','Presupuesto','Cuenta por cobrar','Cuenta por pagar'].includes(kind) || !date || !reference || !Number.isSafeInteger(cents) || cents < 1 ||
        (service && (kind !== 'Ingreso' || !row.services.some(item => item.id === service)))) throw new Error('Verifica el tipo, monto, concepto y servicio asociado.');
      row.moves.push({kind,date,reference,cents,service});
    }
  }));
  serviceCsv('#centers-csv',[['Centro','Fecha','Tipo','Referencia','Monto (PEN)'],
    ...rows.flatMap(row => row.moves.map(move => [row.name,move.date,move.kind,move.reference,move.cents ? move.cents / 100 : '']))],'centros-movimientos.csv');
}
function moneyField(label) {
  return field('amount',label,'number','min="0.01" max="99999999.99" step="0.01"');
}

function renderSabbatical() {
  const rows = serviceRows('sabbatical');
  const year = todayInPeru().slice(0,4);
  const due = rows.flatMap(row => row.deliveries).filter(item => item.due.startsWith(year + '-'));
  const onTime = (type,key) => due.filter(item => item.type === type && item[key] && item[key] <= item.due).length;
  main.innerHTML = serviceHeading('Investigación por año sabático','Seguimiento docente e informe final · M4.1.2.FP y M4.1.3.1.FP',[
    ['Proyectos registrados',rows.length],
    ['Avances presentados a tiempo · ' + year,onTime('Informe de avance','submitted')],
    ['Informes finales verificados a tiempo · ' + year,onTime('Informe final','verified')],
  ]) + '<section class="panel"><h2>Registrar proyecto docente</h2>' +
    serviceForm('id="sabbatical-new"',field('title','Título','text','maxlength="180"') + field('teacher','Docente','text','maxlength="140"') + field('reference','Resolución de autorización','text','maxlength="100"'),'Registrar proyecto') + '</section>' +
    rows.map(row => '<section class="panel"><h2>' + safe(row.title) + '</h2><p>' + safe(row.teacher) + ' · Resolución ' + safe(row.reference) + '</p>' +
      serviceForm('data-sabbatical-plan="' + row.id + '"',selectField('type','Entrega',['Informe de avance','Informe final']) + field('due','Fecha límite','date'),'Programar entrega') +
      row.deliveries.map(item => '<article class="panel"><h3>' + safe(item.type) + ' · ' + safe(item.status) + '</h3><p>Fecha límite: ' + safe(item.due) + ' · Presentado: ' + safe(item.submitted) + ' · Verificado: ' + safe(item.verified) + '</p>' +
        (item.file ? '<button class="secondary" data-sabbatical-file="' + item.id + '">Descargar informe</button>' : '') +
        (['Por presentar','Observado'].includes(item.status) ? serviceForm('data-sabbatical-fileform="' + item.id + '"',field('submitted','Fecha de presentación','date') + field('file','Informe PDF','file','accept=".pdf,application/pdf"'),'Registrar entrega') : '') +
        (item.status === 'Por verificar' ? serviceForm('data-sabbatical-review="' + item.id + '"',selectField('status','Decisión',['Conforme','Observado']) + notesField('note','Sustento u oficio'),'Registrar verificación') : '') +
        serviceHistory(item) + '</article>').join('') + '</section>').join('');
  bindServiceForm(document.querySelector('#sabbatical-new'),'sabbatical',renderSabbatical,(data,current) => {
    const [title,teacher,reference] = ['title','teacher','reference'].map(key => serviceText(data,key));
    if (!title || !teacher || !reference) throw new Error('Completa el proyecto, docente y resolución.');
    current.push({id:serviceId('SAB'),title,teacher,reference,deliveries:[]});
  });
  main.querySelectorAll('[data-sabbatical-plan]').forEach(form => bindServiceForm(form,'sabbatical',renderSabbatical,(data,current) => {
    const row = current.find(item => item.id === form.dataset.sabbaticalPlan);
    const type = serviceText(data,'type');
    const due = serviceText(data,'due');
    if (!row || !due || !['Informe de avance','Informe final'].includes(type) || (type === 'Informe final' && row.deliveries.some(item => item.type === type))) throw new Error('Indica una entrega y su fecha límite. Solo se admite un informe final por proyecto.');
    row.deliveries.push({id:serviceId('INF'),type,due,status:'Por presentar',history:[event('Entrega programada')]});
  }));
  const lookup = (items,id) => items.flatMap(row => row.deliveries).find(item => item.id === id);
  main.querySelectorAll('[data-sabbatical-fileform]').forEach(form => bindServiceForm(form,'sabbatical',renderSabbatical,async(data,current) => {
    const item = lookup(current,form.dataset.sabbaticalFileform);
    const submitted = serviceText(data,'submitted');
    if (!item || !['Por presentar','Observado'].includes(item.status) || !submitted || submitted > todayInPeru()) throw new Error('Revisa el estado y la fecha de presentación.');
    item.file = await manuscriptFile(data.get('file'));
    item.status = 'Por verificar';
    item.submitted = submitted;
    item.history.push(event('Informe presentado',submitted));
  }));
  main.querySelectorAll('[data-sabbatical-review]').forEach(form => bindServiceForm(form,'sabbatical',renderSabbatical,(data,current) => {
    const item = lookup(current,form.dataset.sabbaticalReview);
    const status = serviceText(data,'status');
    const note = serviceText(data,'note');
    if (!item || item.status !== 'Por verificar' || !['Conforme','Observado'].includes(status) || !note) throw new Error('Registra la decisión y su sustento.');
    item.status = status;
    if (status === 'Conforme') item.verified = todayInPeru();
    item.history.push(event(status,note));
  }));
  main.querySelectorAll('[data-sabbatical-file]').forEach(button => button.onclick = () => {
    const item = lookup(rows,button.dataset.sabbaticalFile);
    if (item?.file) download(item.file);
  });
}
