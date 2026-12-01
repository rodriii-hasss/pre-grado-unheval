const studentStages = ['Secretaría','Asesoría','Jurado','Sustentación'];
const studentActions = [
  ['records','Mis expedientes','Consulta tu borrador, tu comprobante y el historial de revisión.'],
  ['tramites','Trámites administrativos','Presenta solicitudes y revisa sus decisiones.'],
  ['funding','Financiamiento','Consulta convocatorias y postulaciones de subvención.'],
  ['monitoring','Seguimiento e informe final','Revisa entregas de tesis financiadas y sus plazos.'],
  ['publicaciones','Publicaciones','Envía manuscritos y consulta sus dictámenes.'],
];

function studentAgenda(theses) {
  const ids = new Set(theses.map(record => record.id));
  const requests = procedures().filter(row => ids.has(row.thesis));
  const grants = fundingRecords().applications.filter(row => row.resolution && ids.has(row.thesisId));
  const grantIds = new Set(grants.map(row => row.id));
  const milestones = monitoringRecords().filter(row => grantIds.has(row.grantId));
  const corrections = [
    ...theses.filter(row => [states[1],academicStates[0]].includes(row.state)).map(row => ({
      title:row.title,code:row.id,action:'Corregir expediente',note:row.history?.at(-1)?.note,id:row.id,
    })),
    ...requests.filter(row => row.state === 'Observado').map(row => ({
      title:row.type,code:row.id,action:'Subsanar trámite',note:row.history?.at(-1)?.note,page:'tramites',
    })),
    ...milestones.filter(row => row.state === 'Observado').map(row => ({
      title:row.kind,code:grants.find(grant => grant.id === row.grantId).thesisId,action:'Corregir entrega',note:row.history?.at(-1)?.note,page:'monitoring',
    })),
  ];
  const deadlines = milestones.filter(row => ['Por presentar','Observado'].includes(row.state)).map(row => ({
    title:row.kind,date:row.due,code:grants.find(grant => grant.id === row.grantId).thesisId,page:'monitoring',
  }));
  for (const row of theses.filter(row => row.state === academicStates[2])) {
    const schedule = jurySchedule(row);
    if (schedule) deadlines.push({title:'Sustentación',date:schedule.slice(0,10),code:row.id,id:row.id,time:schedule.slice(11,16)});
  }
  deadlines.sort((a,b)=>a.date.localeCompare(b.date));
  return {requests,corrections,deadlines};
}

function renderStudentDashboard(theses) {
  const {requests,corrections,deadlines} = studentAgenda(theses);
  const completed = theses.filter(row => row.state === academicStates[3]).length;
  const today = todayInPeru();
  const countOpen = requests.filter(row => !['Aprobado','Rechazado'].includes(row.state)).length;
  const cards = [['Expedientes',theses.length],['Pendientes de corregir',corrections.length],['Trámites abiertos',countOpen],['Sustentados',completed]];
  main.innerHTML = `
    <section class="student-hero">
      <div><p>Pre-Grado · Psicología</p><h1 tabindex="-1">Panel del estudiante</h1><p>Consulta qué paso sigue en tu titulación.</p></div>
      <button id="student-new" class="secondary">Nuevo expediente</button>
    </section>
    <div class="tiles dash-tiles">${cards.map(([label,count]) => '<div class="tile"><span>' + label + '</span><b>' + count + '</b></div>').join('')}</div>
    <div class="dash-content">
      <section class="panel">
        <h2>Requieren tu atención</h2>
        ${corrections.length ? '<ul class="dash-recent">' + corrections.map(item => `<li>
          <div><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.code)}</small>${item.note ? '<p class="student-note">' + escapeHtml(item.note) + '</p>' : ''}</div>
          ${item.id ? studentRecordButton(item.id,item.action) : studentPageButton(item.page,item.action)}
        </li>`).join('') + '</ul>' : '<p>No tienes observaciones pendientes.</p>'}
      </section>
      <section class="panel">
        <h2>Fechas y plazos</h2>
        ${deadlines.length ? '<ul class="dash-recent">' + deadlines.map(item => `<li>
          <div><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.code)} · ${escapeHtml(item.date)}${item.time ? ' a las ' + escapeHtml(item.time) + ' (Perú)' : ''}</small>
          ${item.date < today ? '<span class="badge badge-warning">Fecha pasada</span>' : ''}</div>
          ${item.id ? studentRecordButton(item.id,'Ver detalle') : studentPageButton(item.page,'Ver entrega')}
        </li>`).join('') + '</ul>' : '<p>Aún no tienes entregas ni sustentaciones programadas.</p>'}
      </section>
    </div>
    <section class="panel"><h2>Avance de mis expedientes</h2>
      ${theses.length ? '<div class="student-progress">' + theses.slice().reverse().map(studentProgress).join('') + '</div>' :
        '<p>Para iniciar, prepara el borrador de tu tesis y el comprobante de derecho de pago en PDF.</p>' + studentPageButton('records','Ver formulario')}
    </section>
    <section class="panel"><h2>Servicios del estudiante</h2><div class="student-services">
      ${studentActions.map(([page,label,description]) => '<div>' + studentPageButton(page,label) + '<p>' + description + '</p></div>').join('')}
    </div></section>`;
  document.querySelector('#student-new').onclick = () => {
    navigate('records');
    document.querySelector('#upload input')?.focus();
  };
  main.querySelectorAll('[data-student-page]').forEach(button => button.onclick = () => navigate(button.dataset.studentPage));
  bindRows();
}

function studentRecordButton(id,label) {
  return '<button class="secondary" data-expediente="' + escapeHtml(id) + '">' + label + '</button>';
}
function studentPageButton(page,label) {
  return '<button class="secondary" data-student-page="' + page + '">' + label + '</button>';
}
function studentProgress(record) {
  const state = record.state;
  const stage = [states[0],states[1],states[2]].includes(state) ? 0
    : [states[3],academicStates[0]].includes(state) ? 1
    : state === academicStates[1] ? 2 : 3;
  const finished = state === academicStates[3];
  const latest = record.history?.at(-1);
  return `<article class="student-expediente">
    <div class="dash-heading"><div><h3>${escapeHtml(record.title)}</h3><p>${escapeHtml(record.id)} · ${escapeHtml(state)}</p></div>${studentRecordButton(record.id,'Ver expediente')}</div>
    <ol class="student-steps">${studentStages.map((label,index) => {
      const status = index < stage || finished ? 'Completada' : index === stage ? 'En curso' : 'Pendiente';
      return '<li data-stage="' + status + '"><strong>' + label + '</strong><span>' + status + '</span></li>';
    }).join('')}</ol>
    <p>Derecho de pago: <strong>${escapeHtml(paymentState(record))}</strong></p>
    ${latest ? '<p class="student-note">Último movimiento: ' + escapeHtml(latest.label) + ' · ' + escapeHtml(latest.at) + '</p>' : ''}
  </article>`;
}
