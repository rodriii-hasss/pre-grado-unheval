const juryPages = {
  'jury-designations':'Designación de jurado','jury-calendar':'Programación y calendario',
  'jury-evaluation':'Evaluación y actas','jury-documents':'Documentos',
  'jury-reports':'Reportes y resultados','jury-profile':'Mi perfil',
};
const juryResults = ['Aprobado','No aprobado'];

function juryMenu() {
  return Object.entries(juryPages).map(([page,label]) => '<button data-page="' + page + '">' + label + '</button>').join('');
}
function jurySchedule(record) {
  return record.hearing?.schedule || record.history?.findLast(item => item.label === 'Jurado programó la sustentación')?.note?.match(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/)?.[0]?.replace(' ','T') || '';
}
function juryResult(record) {
  return record.hearing?.result || record.history?.findLast(item => item.label.startsWith('Resultado de sustentación: '))?.label.split(': ')[1] || '';
}
function juryData(list) {
  return {
    designations:list.filter(row => row.state === academicStates[1] && !row.hearing?.members),
    toSchedule:list.filter(row => row.state === academicStates[1] && row.hearing?.members),
    scheduled:list.filter(row => row.state === academicStates[2]).sort((a,b) => jurySchedule(a).localeCompare(jurySchedule(b))),
    finished:list.filter(row => row.state === academicStates[3]),
  };
}

function renderJury(view,list) {
  const {designations,toSchedule,scheduled,finished} = juryData(list);
  const options = {records:'Expedientes con conformidad',...juryPages};
  const go = (page,label) => '<button class="secondary" data-jury-page="' + page + '">' + label + '</button>';
  const open = (record,label) => '<button class="secondary" data-expediente="' + escapeHtml(record.id) + '">' + label + '</button>';
  const entries = (rows,label='Ver expediente') => rows.length ? '<ul class="dash-recent">' + rows.map(row => {
    const schedule = jurySchedule(row);
    const result = juryResult(row);
    return '<li><div><strong>' + escapeHtml(row.title) + '</strong><small>' + escapeHtml([row.id,row.state,schedule.replace('T',' '),result].filter(Boolean).join(' · ')) + '</small></div>' + open(row,label) + '</li>';
  }).join('') + '</ul>' : '<p>No hay expedientes en esta etapa.</p>';
  const counters = [['Por designar',designations.length,'jury-designations'],['Por programar',toSchedule.length,'jury-calendar'],['Programadas',scheduled.length,'jury-evaluation'],['Con resultado',finished.length,'jury-reports']];
  const stats = '<div class="tiles dash-tiles secretary-summary">' + counters.map(([label,count,page]) =>
    '<button class="tile" data-jury-page="' + page + '"><span>' + label + '</span><b>' + count + '</b></button>').join('') + '</div>';
  if (view === 'dashboard') {
    main.innerHTML = `<section class="student-hero"><div><p>Pre-Grado · Psicología</p><h1 tabindex="-1">Panel de Jurado</h1>
      <p>Designa evaluadores, programa sustentaciones y registra sus resultados.</p></div>${go('records','Abrir expedientes')}</section>
      ${stats}<div class="dash-content"><section class="panel"><h2>Por designar o programar</h2>${entries([...designations,...toSchedule].slice(0,5))}</section>
      <section class="panel"><h2>Sustentaciones en agenda</h2>${entries(scheduled.slice(0,5))}</section></div>
      <section class="panel"><h2>Funciones de Jurado</h2><div class="student-services">${Object.entries(options).map(([page,label]) => '<div>' + go(page,label) + '</div>').join('')}</div></section>`;
  } else {
    let content = '';
    if (view === 'jury-designations') content = '<h2>Por designar</h2>' + entries(designations,'Designar jurado') + '<h2>Con jurado registrado</h2>' + entries(list.filter(row => row.hearing?.members));
    if (view === 'jury-calendar') content = '<h2>Pendientes de programación</h2>' + entries(toSchedule,'Programar') + '<h2>Agenda de sustentaciones</h2>' + entries(scheduled);
    if (view === 'jury-evaluation') content = '<h2>Sustentaciones programadas</h2>' + entries(scheduled,'Abrir evaluación') + '<h2>Resultados y actas</h2>' + entries(finished);
    if (view === 'jury-documents') content = list.length ? '<ul class="dash-recent">' + list.map(row => '<li><div><strong>' + escapeHtml(row.title) + '</strong><small>' + escapeHtml(row.id) + '</small></div><div class="actions">' +
      (row.draft ? '<button class="secondary" data-jury-draft="' + escapeHtml(row.id) + '">Borrador</button>' : '') +
      (row.hearing?.act ? '<button class="secondary" data-jury-act="' + escapeHtml(row.id) + '">Acta</button>' : '') + open(row,'Ver expediente') + '</div></li>').join('') + '</ul>' : '<p>No hay documentos.</p>';
    if (view === 'jury-reports') content = stats + '<div class="actions"><button id="jury-csv">Descargar reporte CSV</button></div><h2>Resultados registrados</h2>' + entries(finished);
    if (view === 'jury-profile') content = '<p>Perfil activo: Jurado</p><p>Cuenta de demostración: jurado@demo.test</p>';
    main.innerHTML = '<h1 tabindex="-1">' + juryPages[view] + '</h1><section class="panel">' + content + '</section>';
  }
  main.querySelectorAll('[data-jury-page]').forEach(button => button.onclick = () => navigate(button.dataset.juryPage));
  bindJuryDownloads(list);
  const csv = document.querySelector('#jury-csv');
  if (csv) csv.onclick = () => downloadSecretaryCsv([['Expediente','Tesis','Fecha y hora Perú','Lugar','Resultado','Acta'],
    ...list.map(row => [row.id,row.title,jurySchedule(row).replace('T',' '),row.hearing?.venue,juryResult(row),row.hearing?.actNumber])],'jurado-sustentaciones.csv');
  bindRows();
}

function bindJuryDownloads(list) {
  main.querySelectorAll('[data-jury-act]').forEach(button => button.onclick = () => {
    const act = list.find(row => row.id === button.dataset.juryAct)?.hearing?.act;
    if (act) download(act);
  });
  main.querySelectorAll('[data-jury-draft]').forEach(button => button.onclick = () => {
    const draft = list.find(row => row.id === button.dataset.juryDraft)?.draft;
    if (draft) download(draft);
  });
}
function renderJurySummary(record) {
  const hearing = record.hearing;
  const schedule = jurySchedule(record);
  const result = juryResult(record);
  if (!hearing && !schedule && !result) return;
  main.insertAdjacentHTML('beforeend', `<section class="panel"><h2>Sustentación</h2>
    ${hearing?.members ? '<p>Jurado: ' + hearing.members.map(escapeHtml).join(' · ') + '</p>' : ''}
    ${schedule ? '<p>Fecha y hora de Perú: ' + escapeHtml(schedule.replace('T',' ')) + (hearing?.venue ? ' · ' + escapeHtml(hearing.venue) : '') + '</p>' : ''}
    ${result ? '<p>Resultado: <strong>' + escapeHtml(result) + '</strong>' + (hearing?.score ? ' · Puntaje: ' + escapeHtml(hearing.score) + '/20' : '') + '</p>' : ''}
    ${hearing?.act ? '<p>Acta: ' + escapeHtml(hearing.actNumber) + '</p><button class="secondary" data-jury-act="' + escapeHtml(record.id) + '">Descargar acta</button>' : ''}
  </section>`);
  bindJuryDownloads([record]);
}

function juryDesignation(data) {
  const members = ['president','secretary','member'].map(key => String(data.get(key) || '').trim());
  if (members.some(value => !value) || new Set(members.map(value => value.toLocaleLowerCase('es'))).size !== members.length) {
    throw new Error('Escribe los nombres de tres integrantes distintos.');
  }
  return members;
}
function juryDate(data) {
  const schedule = String(data.get('schedule') || '');
  const venue = String(data.get('venue') || '').trim();
  const instant = Date.parse(schedule + '-05:00');
  if (!Number.isFinite(instant) || instant <= Date.now() || !venue) throw new Error('Indica una fecha y hora futuras y el lugar de la sustentación.');
  return {schedule,venue};
}
function bindJuryDecision(entry,decision,move) {
  if (![academicStates[1],academicStates[2],academicStates[3]].includes(entry.state)) return;
  if (!entry.hearing?.members && entry.state !== academicStates[3]) {
    decision('<h3>Designar integrantes</h3><label>Presidencia<input name="president" maxlength="120" required></label><label>Secretaría del jurado<input name="secretary" maxlength="120" required></label><label>Vocalía<input name="member" maxlength="120" required></label><button>Registrar designación</button>', data => {
      const members = juryDesignation(data);
      return move(entry.state,'Jurado registró la designación',members.join(' · '),undefined,undefined,undefined,{members});
    });
    return;
  }
  const legacy = entry.state === academicStates[3];
  const currentSchedule = jurySchedule(entry);
  const scheduled = Date.parse(currentSchedule + '-05:00');
  const future = Number.isFinite(scheduled) && scheduled > Date.now();
  const firstSchedule = entry.state === academicStates[1];
  if (firstSchedule || (!legacy && (!Number.isFinite(scheduled) || future))) {
    const title = firstSchedule ? 'Programar sustentación' : 'Reprogramar sustentación';
    decision(`<h3>${title}</h3>
      ${future ? '<p>La evaluación se habilita al llegar la fecha y hora programadas.</p>' : ''}
      <label>Fecha y hora de Perú<input type="datetime-local" name="schedule" value="${escapeHtml(currentSchedule)}" required></label>
      <label>Lugar o sala<input name="venue" maxlength="180" value="${escapeHtml(entry.hearing?.venue || '')}" required></label>
      <button>${title}</button>`, data => {
      const schedule = juryDate(data);
      return move(academicStates[2],firstSchedule ? 'Jurado programó la sustentación' : 'Jurado reprogramó la sustentación',
        schedule.schedule.replace('T',' ') + ' (hora de Perú) · ' + schedule.venue,undefined,undefined,undefined,schedule);
    });
    return;
  }
  if (legacy && entry.hearing?.act) return;
  decision((legacy ? '<h3>Adjuntar acta al resultado registrado</h3>' : '<h3>Registrar evaluación</h3><label>Resultado<select name="result" required><option value="">Selecciona un resultado</option><option>Aprobado</option><option>No aprobado</option></select></label><label>Puntaje sobre 20 (opcional)<input name="score" type="number" min="0" max="20" step=".01"></label><label>Sustento<textarea name="note" maxlength="900" required></textarea></label>') +
    '<label>Número de acta<input name="actNumber" maxlength="100" required></label><label>Acta en PDF (hasta 750 KB)<input name="act" type="file" accept=".pdf,application/pdf" required></label><button>Guardar ' + (legacy ? 'acta' : 'resultado y acta') + '</button>', async data => {
    const result = legacy ? juryResult(entry) : data.get('result');
    const note = legacy ? '' : data.get('note').trim();
    const score = String(data.get('score') || '').trim();
    const actNumber = data.get('actNumber').trim();
    const file = data.get('act');
    if (!juryResults.includes(result) || (!legacy && !note) || !actNumber || (score && (!Number.isFinite(Number(score)) || Number(score) < 0 || Number(score) > 20))) throw new Error('Revisa el resultado, el puntaje y el número de acta.');
    if (!file?.name.toLowerCase().endsWith('.pdf') || file.size > 750 * 1024 || await file.slice(0,5).text() !== '%PDF-') throw new Error('Adjunta un PDF válido de hasta 750 KB.');
    const act = await read(file);
    return move(academicStates[3],legacy ? 'Jurado adjuntó el acta' : 'Resultado de sustentación: ' + result,actNumber + (note ? ' · ' + note : ''),undefined,undefined,undefined,{result,score,actNumber,act});
  });
}
