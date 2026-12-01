const researchPages = {
  funding:'Financiamiento', monitoring:'Seguimiento e informe final', jornadas:'Jornadas de investigación',
  'research-notices':'Pendientes y plazos', 'research-reports':'Reportes e indicadores', 'research-profile':'Mi perfil',
};

function researchMenu() {
  return Object.entries(researchPages).map(([page,label]) => '<button data-page="' + page + '">' + label + '</button>').join('');
}
function researchData() {
  const {calls,applications} = fundingRecords();
  const milestones = monitoringRecords();
  const jornadas = jornadasRecords();
  return {calls,applications,milestones,jornadas,
    evaluations:applications.filter(item => !item.evaluated),
    resolutions:applications.filter(item => item.selected && !item.resolution),
    advances:milestones.filter(item => item.state === 'Por verificar' && item.kind === 'Informe de avance'),
    finals:milestones.filter(item => item.state === 'Por verificar' && item.kind === 'Informe final y acta'),
    presentations:jornadas.flatMap(jornada => jornada.presentations).filter(item => !item.evaluation),
  };
}
function researchIndicators(data,year) {
  const cohort = data.applications.filter(app => app.submitted?.startsWith(year + '-'));
  const deadlines = new Map(data.calls.map(call => [call.id,call.due]));
  const timely = cohort.filter(app => app.evaluated && deadlines.has(app.callId) && app.evaluated <= deadlines.get(app.callId)).length;
  const {scheduled,onTime} = jornadaTotals(data.jornadas,year);
  const pct = (n,d) => d ? Math.round(n / d * 100) + '%' : 'Sin datos';
  return [
    ['M4.1.1.1.FP-I1','Postulaciones evaluadas dentro del plazo',timely,cohort.length,pct(timely,cohort.length)],
    ['M4.1.3.2.FP-I1','Exposiciones docentes evaluadas conforme al programa',onTime,scheduled,pct(onTime,scheduled)],
  ];
}
let researchYear = '';
function renderResearch(view) {
  const data = researchData();
  const {evaluations,resolutions,advances,finals,presentations} = data;
  const go = (page,label) => '<button class="secondary" data-research-page="' + page + '">' + label + '</button>';
  const tasks = [
    ['Postulaciones por evaluar',evaluations.length,'funding'],
    ['Subvenciones por registrar',resolutions.length,'funding'],
    ['Avances por verificar',advances.length,'monitoring'],
    ['Informes finales por verificar',finals.length,'monitoring'],
    ['Exposiciones por evaluar',presentations.length,'jornadas'],
  ];
  const counters = '<div class="tiles dash-tiles secretary-summary">' + tasks.map(([label,total,page]) =>
    '<button class="tile" data-research-page="' + page + '"><span>' + label + '</span><b>' + total + '</b></button>').join('') + '</div>';
  const services = [
    ['funding','Publica convocatorias, evalúa postulaciones y registra resoluciones de subvención.'],
    ['monitoring','Programa avances y verifica el informe final y el acta de tesis financiadas.'],
    ['jornadas','Programa exposiciones, asigna evaluadores, registra asistencia y consolida resultados.'],
    ['research-notices','Consulta fechas límite y actividades que esperan atención.'],
    ['research-reports','Consulta el cumplimiento anual y exporta el reporte.'],
    ['research-profile','Consulta los datos de la cuenta de demostración.'],
  ];
  const deadlineItems = [
    ...evaluations.map(item => ({title:'Evaluar ' + item.thesisId,date:data.calls.find(call => call.id === item.callId)?.due,page:'funding'})),
    ...data.milestones.filter(item => item.state !== 'Conforme').map(item => {
      const grant = data.applications.find(app => app.id === item.grantId);
      return {title:item.kind + (grant ? ' · ' + grant.thesisId : ''),date:item.due,page:'monitoring'};
    }),
    ...presentations.map(item => ({title:item.title,date:item.scheduled?.replace('T',' '),page:'jornadas'})),
  ].filter(item => item.date).sort((a,b) => a.date.localeCompare(b.date));
  const list = items => items.length ? '<ul class="dash-recent">' + items.map(item =>
    '<li><div><strong>' + escapeHtml(item.title) + '</strong><small>' + escapeHtml(item.date) + '</small>' +
    (item.date.slice(0,10) < todayInPeru() ? '<span class="badge badge-warning">Fecha pasada</span>' : '') + '</div>' +
    go(item.page,'Abrir módulo') + '</li>').join('') + '</ul>' : '<p>No hay fechas pendientes registradas.</p>';
  if (view === 'dashboard') {
    main.innerHTML = `<section class="student-hero"><div><p>Pre-Grado · Psicología</p><h1 tabindex="-1">Panel de Investigación</h1>
      <p>Gestiona convocatorias, subvenciones y el seguimiento de la investigación.</p></div>${go('funding','Abrir financiamiento')}</section>
      ${counters}<section class="panel"><h2>Fechas y plazos por atender</h2>${list(deadlineItems.slice(0,5))}</section>
      <section class="panel"><h2>Funciones de Investigación</h2><div class="student-services">
      ${services.map(([page,description]) => '<div>' + go(page,researchPages[page]) + '<p>' + description + '</p></div>').join('')}</div></section>`;
  } else if (view === 'research-notices') {
    main.innerHTML = '<h1 tabindex="-1">Pendientes y plazos</h1>' + counters + '<section class="panel"><h2>Agenda de Investigación</h2>' + list(deadlineItems) + '</section>';
  } else if (view === 'research-reports') {
    const current = todayInPeru().slice(0,4);
    const years = [...new Set([current,...data.applications.map(item => item.submitted?.slice(0,4)),...data.jornadas.flatMap(item => item.presentations.map(entry => entry.scheduled?.slice(0,4)))].filter(Boolean))].sort().reverse();
    const year = years.includes(researchYear) ? researchYear : current;
    const indicators = researchIndicators(data,year);
    main.innerHTML = `<h1 tabindex="-1">Reportes e indicadores</h1><section class="panel">
      <label>Año <select id="research-year">${years.map(value => '<option' + (year === value ? ' selected' : '') + '>' + escapeHtml(value) + '</option>').join('')}</select></label>
      <div class="table"><table><thead><tr><th>Indicador</th><th>Cumplieron</th><th>Total</th><th>Resultado</th></tr></thead>
      <tbody>${indicators.map(([code,label,n,d,pct]) => '<tr><td><strong>' + label + '</strong><br>' + code + '</td><td>' + n + '</td><td>' + d + '</td><td>' + pct + '</td></tr>').join('')}</tbody></table></div>
      <div class="actions"><button id="research-csv">Exportar CSV</button></div></section>`;
    document.querySelector('#research-year').onchange = event => { researchYear = event.target.value; renderResearch(view); };
    document.querySelector('#research-csv').onclick = () => downloadSecretaryCsv([['Año','Código','Indicador','Cumplieron','Total','Resultado'],...indicators.map(row => [year,...row])],'investigacion-' + year + '.csv');
  } else {
    main.innerHTML = '<h1 tabindex="-1">Mi perfil</h1><section class="panel"><p>Perfil activo: Investigación</p><p>Cuenta de demostración: investigacion@demo.test</p></section>';
  }
  main.querySelectorAll('[data-research-page]').forEach(button => button.onclick = () => navigate(button.dataset.researchPage));
}
