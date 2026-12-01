const jornadasKey = 'unheval-jornadas-v1';
const jornadasRecords = () => JSON.parse(storedValue(jornadasKey) || '[]');
const localSchedule = value => value.replace('T', ' ');
const modalities = ['Docente', 'Semillero', 'Proyecto especial'];

function jornadaTotals(jornadas, year) {
  const entries = jornadas.flatMap(jornada => jornada.presentations);
  const scheduled = entries.filter(entry => entry.modality === 'Docente' && entry.scheduled.startsWith(year + '-'));
  const onTime = scheduled.filter(entry => entry.evaluation?.actual === entry.scheduled && entry.evaluation.conditions).length;
  return {scheduled: scheduled.length, onTime};
}

let jornadaYear = '';
function renderJornadas() {
  const jornadas = jornadasRecords();
  if (role !== 'Investigación') {
    const published = jornadas.filter(jornada => jornada.announcement);
    main.innerHTML = '<h1 tabindex="-1">Jornadas de investigación</h1>' + (published.length ? published.map(jornada =>
      '<section class="panel"><h2>' + escapeHtml(jornada.title) + '</h2><p>' + escapeHtml(jornada.announcement) + '</p><ul>' +
      jornada.presentations.map(item => '<li>' + escapeHtml(item.title) + ' · ' + escapeHtml(localSchedule(item.scheduled)) + ' · ' + escapeHtml(item.venue) + '</li>').join('') + '</ul></section>'
    ).join('') : '<p>Aún no se han difundido jornadas.</p>');
    return;
  }
  const currentYear = todayInPeru().slice(0,4);
  const years = [...new Set([currentYear, ...jornadas.flatMap(item => item.presentations.map(entry => entry.scheduled.slice(0,4)))])].sort().reverse();
  const year = years.includes(jornadaYear) ? jornadaYear : currentYear;
  const {scheduled, onTime} = jornadaTotals(jornadas, year);
  main.innerHTML = `
    <h1 tabindex="-1">Jornadas de investigación</h1>
    <p>Programa exposiciones, asigna evaluadores y registra asistencia y resultados. · M4.1.3.2.FP</p>
    <section class="panel"><h2>Cumplimiento del programa docente</h2>
      <label>Año <select id="jornada-year">${years.map(value => '<option' + (value === year ? ' selected' : '') + '>' + value + '</option>').join('')}</select></label>
      <p><strong>${scheduled ? Math.round(onTime / scheduled * 100) + '%' : 'Sin datos'}</strong> · ${onTime} de ${scheduled} exposiciones docentes evaluadas conforme al programa.</p>
    </section>
    <section class="panel"><h2>Nueva jornada</h2><form id="jornada-create">
      <label>Nombre de la jornada<input name="title" maxlength="120" required></label>
      <button>Crear jornada</button><p class="error" role="alert"></p>
    </form></section>
    ${jornadas.length ? jornadas.map(jornada => `<section class="panel">
      <h2>${escapeHtml(jornada.title)}</h2>
      ${jornada.announcement ? '<p>' + escapeHtml(jornada.announcement) + '</p>' : ''}
      <details><summary>Difundir jornada</summary><form data-announcement="${jornada.id}"><label>Comunicado<textarea name="announcement" required maxlength="900">${escapeHtml(jornada.announcement || '')}</textarea></label><button>Publicar comunicado en el portal</button><p class="error" role="alert"></p></form></details>
      <p>${jornada.presentations.filter(entry => entry.evaluation).length} de ${jornada.presentations.length} exposiciones evaluadas.</p>
      ${jornada.presentations.slice().sort((a,b) => a.scheduled.localeCompare(b.scheduled)).map(jornadaPresentation).join('')}
      <details><summary>Programar exposición</summary><form data-program-jornada="${jornada.id}">
        <label>Título del informe<input name="title" maxlength="180" required></label>
        <label>Equipo expositor<input name="team" maxlength="180" required></label>
        <label>Modalidad<select name="modality">${modalities.map(value => '<option>' + value + '</option>').join('')}</select></label>
        <label>Fecha y hora de Perú<input name="scheduled" type="datetime-local" required></label>
        <label>Lugar o sala<input name="venue" maxlength="140" required></label>
        <label>Evaluadores<input name="panel" maxlength="250" required></label>
        <button>Agregar al cronograma</button><p class="error" role="alert"></p>
      </form></details>
    </section>`).join('') : ''}`;
  document.querySelector('#jornada-year').onchange = event => { jornadaYear = event.target.value; renderJornadas(); };
  bindJornada(document.querySelector('#jornada-create'), (data, list) => {
    const title = data.get('title').trim();
    if (!title) throw new Error('Escribe el nombre de la jornada.');
    list.push({id:crypto.randomUUID(),title,presentations:[]});
  });
  main.querySelectorAll('[data-announcement]').forEach(form => bindJornada(form, (data,list) => {
    const jornada = list.find(row => row.id === form.dataset.announcement);
    const announcement = data.get('announcement').trim();
    if (!jornada?.presentations.length || !announcement) throw new Error('Programa al menos una exposición y escribe el comunicado.');
    jornada.announcement = announcement;
  }));
  main.querySelectorAll('[data-recognition]').forEach(form => bindJornada(form, (data,list) => {
    const entry = list.flatMap(row => row.presentations).find(row => row.id === form.dataset.recognition);
    const reference = data.get('reference').trim();
    if (!entry?.evaluation || !reference) throw new Error('Registra la evaluación y la referencia de reconocimiento.');
    entry.recognition = {reference,date:todayInPeru()};
  }));
  main.querySelectorAll('[data-program-jornada]').forEach(form => bindJornada(form, (data, list) => {
    const jornada = list.find(item => item.id === form.dataset.programJornada);
    const fields = Object.fromEntries(['title','team','modality','scheduled','venue','panel'].map(name => [name,data.get(name).trim()]));
    if (!jornada || Object.values(fields).some(value => !value) || !modalities.includes(fields.modality) || !Number.isFinite(Date.parse(fields.scheduled + '-05:00'))) throw new Error('Completa el cronograma y la asignación de evaluadores.');
    jornada.presentations.push({id:crypto.randomUUID(),...fields});
    jornadaYear = fields.scheduled.slice(0,4);
  }));
  main.querySelectorAll('[data-jornada-eval]').forEach(form => bindJornada(form, (data, list) => {
    const entry = list.flatMap(jornada => jornada.presentations).find(item => item.id === form.dataset.jornadaEval);
    const actual = data.get('actual');
    const score = Number(data.get('score'));
    const attendance = data.get('attendance').trim();
    const notes = data.get('notes').trim();
    if (!entry || entry.evaluation || !Number.isFinite(Date.parse(actual + '-05:00')) || Date.parse(actual + '-05:00') > Date.now() || !data.get('score') || !Number.isInteger(score) || score < 0 || score > 100 || !attendance || !notes) throw new Error('Registra la fecha efectuada, la asistencia, el puntaje y el sustento.');
    entry.evaluation = {actual,score,attendance,notes,conditions:data.get('conditions') === 'on',recorded:todayInPeru()};
  }));
}

function bindJornada(form, update) {
  form.onsubmit = async event => {
    event.preventDefault();
    try {
      const list = jornadasRecords();
      update(new FormData(form), list);
      await saveValue(jornadasKey, JSON.stringify(list));
      renderJornadas();
    } catch (error) {
      form.querySelector('.error').textContent = error.message;
    }
  };
}

function jornadaPresentation(entry) {
  const evaluation = entry.evaluation;
  return `<article class="panel"><h3>${escapeHtml(entry.title)} · <span class="badge">${evaluation ? 'Evaluada' : 'Programada'}</span></h3>
    <p>${escapeHtml(entry.team)} · ${entry.modality}</p>
    <p>Programa: ${escapeHtml(localSchedule(entry.scheduled))} · ${escapeHtml(entry.venue)}<br>Evaluadores: ${escapeHtml(entry.panel)}</p>
    ${entry.recognition ? '<p>Reconocimiento: ' + escapeHtml(entry.recognition.reference) + ' · ' + escapeHtml(entry.recognition.date) + '</p>' : ''}
    ${evaluation && !entry.recognition ? '<form data-recognition="' + entry.id + '"><label>Resolución de reconocimiento<input name="reference" maxlength="120" required></label><button>Registrar reconocimiento</button><p class="error" role="alert"></p></form>' : ''}
    ${evaluation ? `<p>Realizada: ${escapeHtml(localSchedule(evaluation.actual))} · Puntaje: ${evaluation.score}/100<br>Asistencia: ${escapeHtml(evaluation.attendance)}<br>Sustento: ${escapeHtml(evaluation.notes)}<br>Registro: ${evaluation.recorded}</p>` : `<details><summary>Registrar evaluación</summary>
      <form data-jornada-eval="${entry.id}">
        <label>Fecha y hora realizada (Perú)<input name="actual" type="datetime-local" required></label>
        <label>Asistencia<textarea name="attendance" maxlength="500" required></textarea></label>
        <label>Puntaje sobre 100<input name="score" type="number" min="0" max="100" step="1" required></label>
        <label>Sustento<textarea name="notes" maxlength="600" required></textarea></label>
        <label class="jornada-check"><input name="conditions" type="checkbox"> Cumplió el lugar y las demás condiciones del programa</label>
        <button>Guardar evaluación</button><p class="error" role="alert"></p>
      </form></details>`}
  </article>`;
}
