const adviserPages = {
  review:'Revisiones', observations:'Observaciones', 'advisor-documents':'Documentos',
  'advisor-notices':'Notificaciones', 'advisor-calendar':'Calendario',
  'advisor-reports':'Reportes y estadísticas', 'advisor-profile':'Mi perfil',
};
const adviserSections = ['Documento completo','Planteamiento del problema','Marco teórico','Metodología','Resultados y discusión','Conclusiones','Referencias y formato'];

function adviserMenu() {
  return Object.entries(adviserPages).map(([page,label]) => '<button data-page="' + page + '">' + label + '</button>').join('');
}
function adviserReviewFields() {
  return '<label>Sección revisada<select name="section">' + adviserSections.map(section => '<option>' + section + '</option>').join('') +
    '</select></label><label>Sustento de la revisión<textarea name="note" maxlength="900" required></textarea></label>' +
    '<div class="actions"><button name="action" value="observe" class="secondary">Devolver con observaciones</button><button name="action" value="approve">Dar conformidad para Jurado</button></div>';
}
function adviserReview(data, action, entry) {
  const section = data.get('section');
  const note = String(data.get('note') || '').trim();
  if (!adviserSections.includes(section) || !note || !['observe','approve'].includes(action)) throw new Error('Selecciona una sección y escribe el sustento de la decisión.');
  return {section,note,version:entry.version || 1,outcome:action === 'observe' ? 'Observado' : 'Conforme'};
}
function adviserData(list) {
  const reviews = list.flatMap(record => (record.history || []).filter(event => event.review || ['Asesoría devolvió el expediente','Asesoría dio su conformidad'].includes(event.label))
    .map(event => ({...event,record}))).sort((a,b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
  return {
    pending:list.filter(row => row.state === states[3]),
    observed:list.filter(row => row.state === academicStates[0]),
    approved:list.filter(row => academicStates.slice(1).includes(row.state)),
    reviews,
  };
}
function renderAdviser(view,list) {
  const {pending,observed,approved,reviews} = adviserData(list);
  const links = {records:'Tesis derivadas',...adviserPages};
  const go = (page,label) => '<button class="secondary" data-adviser-page="' + page + '">' + label + '</button>';
  const recordButton = (record,label) => '<button class="secondary" data-expediente="' + escapeHtml(record.id) + '">' + label + '</button>';
  const recordList = rows => rows.length ? '<ul class="dash-recent">' + rows.map(row => '<li><div><strong>' + escapeHtml(row.title) + '</strong><small>' + escapeHtml(row.id) + ' · ' + escapeHtml(row.state) + '</small></div>' + recordButton(row,'Abrir expediente') + '</li>').join('') + '</ul>' : '<p>No hay expedientes para mostrar.</p>';
  const tiles = [['Por revisar',pending.length,'review'],['Esperando subsanación',observed.length,'observations'],['Con conformidad',approved.length,'advisor-reports'],['Revisiones registradas',reviews.length,'advisor-reports']];
  const stats = '<div class="tiles dash-tiles secretary-summary">' + tiles.map(([label,total,page]) => '<button class="tile" data-adviser-page="' + page + '"><span>' + label + '</span><b>' + total + '</b></button>').join('') + '</div>';
  const reviewList = items => items.length ? '<ul class="dash-recent">' + items.map(item => `<li><div>
    <strong>${escapeHtml(item.record.title)}</strong><small>${escapeHtml(item.record.id)} · ${escapeHtml(item.at || '')}</small>
    <p>${escapeHtml(item.review?.outcome || item.label)}${item.review ? ' · Versión ' + escapeHtml(item.review.version) + ' · ' + escapeHtml(item.review.section) : ''}</p>
    ${item.note ? '<p class="student-note">' + escapeHtml(item.note) + '</p>' : ''}</div>${recordButton(item.record,'Ver expediente')}</li>`).join('') + '</ul>' : '<p>Aún no hay revisiones registradas.</p>';
  let content = '';
  if (view === 'dashboard') {
    main.innerHTML = `<section class="student-hero"><div><p>Pre-Grado · Psicología</p><h1 tabindex="-1">Panel de Asesoría</h1>
      <p>Revisa los borradores derivados, responde las subsanaciones y registra la conformidad.</p></div>${go('review','Abrir revisiones')}</section>
      ${stats}<div class="dash-content"><section class="panel"><h2>Tesis por revisar</h2>${recordList(pending.slice(0,5))}</section>
      <section class="panel"><h2>Últimas revisiones</h2>${reviewList(reviews.slice(0,4))}</section></div>
      <section class="panel"><h2>Funciones de Asesoría</h2><div class="student-services">
      ${Object.entries(links).map(([page,label]) => '<div>' + go(page,label) + '</div>').join('')}</div></section>`;
  } else {
    if (view === 'review') content = '<p>Expedientes derivados y correcciones reenviadas para revisión.</p>' + recordList(pending);
    if (view === 'observations') content = '<h2>En espera de subsanación</h2>' + recordList(observed) + '<h2>Historial de observaciones</h2>' + reviewList(reviews.filter(item => item.review?.outcome === 'Observado' || item.label === 'Asesoría devolvió el expediente'));
    if (view === 'advisor-documents') content = list.length ? '<ul class="dash-recent">' + list.map(record =>
      '<li><div><strong>' + escapeHtml(record.title) + '</strong><small>' + escapeHtml(record.id) + ' · Borrador v' + escapeHtml(record.version || 1) + '</small></div>' +
      (record.draft ? '<button class="secondary" data-adviser-file="' + escapeHtml(record.id) + '">Descargar borrador</button>' : '<span>Sin borrador</span>') + '</li>'
    ).join('') + '</ul>' : '<p>No hay borradores para mostrar.</p>';
    if (view === 'advisor-notices') content = '<p>Derivaciones y subsanaciones que esperan una decisión.</p>' + recordList(pending);
    if (view === 'advisor-calendar') {
      const appointments = list.map(record => ({record,date:jurySchedule(record).replace('T',' ')}))
        .filter(item => item.date).sort((a,b) => a.date.localeCompare(b.date));
      content = appointments.length ? '<ul class="dash-recent">' + appointments.map(({record,date}) =>
        '<li><div><strong>' + escapeHtml(record.title) + '</strong><small>' + escapeHtml(date) + '</small></div>' + recordButton(record,'Ver expediente') + '</li>'
      ).join('') + '</ul>' : '<p>No hay sustentaciones programadas en las tesis derivadas.</p>';
    }
    if (view === 'advisor-profile') content = '<p>Perfil activo: Asesoría</p><p>Cuenta de demostración: asesoria@demo.test</p>';
    if (view === 'advisor-reports') content = stats + '<div class="actions"><button id="advisor-csv">Descargar reporte CSV</button></div><h2>Historial de revisiones</h2>' + reviewList(reviews);
    main.innerHTML = '<h1 tabindex="-1">' + adviserPages[view] + '</h1><section class="panel">' + content + '</section>';
  }
  main.querySelectorAll('[data-adviser-page]').forEach(button => button.onclick = () => navigate(button.dataset.adviserPage));
  main.querySelectorAll('[data-adviser-file]').forEach(button => button.onclick = () => {
    const draft = list.find(row => row.id === button.dataset.adviserFile)?.draft;
    if (draft) download(draft);
  });
  const exportButton = document.querySelector('#advisor-csv');
  if (exportButton) exportButton.onclick = () => downloadSecretaryCsv([['Expediente','Tesis','Fecha','Versión','Sección','Acción','Sustento'],
    ...reviews.map(item => [item.record.id,item.record.title,item.at,item.review?.version,item.review?.section,item.label,item.note])],'asesoria-revisiones.csv');
  bindRows();
}
