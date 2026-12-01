const monitoringKey = 'unheval-seguimiento-v1';
const monitoringRecords = () => JSON.parse(storedValue(monitoringKey) || '[]');

function renderMonitoring() {
  const staff = role === 'Investigación';
  const grants = fundingRecords().applications.filter(item => item.resolution);
  const theses = records();
  const milestones = monitoringRecords();
  main.innerHTML = `
    <h1 tabindex="-1">Seguimiento e informe final</h1>
    <p>Tesis con subvención registrada · Referencias M4.1.2.FP y M4.1.3.1.FP</p>
    ${grants.length ? grants.map(grant => {
      const thesis = theses.find(item => item.id === grant.thesisId);
      const own = milestones.filter(item => item.grantId === grant.id);
      const final = own.find(item => item.kind === 'Informe final y acta');
      const progress = own.filter(item => item !== final);
      return `<section class="panel">
        <h2>${escapeHtml(thesis?.title || grant.thesisId)}</h2>
        <p>${escapeHtml(grant.thesisId)} · Resolución ${escapeHtml(grant.resolution)}</p>
        <h3>Avances</h3>
        ${progress.length ? progress.map(item => monitoringCard(item, staff)).join('') : '<p>Sin entregas programadas.</p>'}
        ${staff && !final ? `<form data-plan="${grant.id}">
          <h3>Programar entrega</h3>
          <label>Tipo<select name="kind"><option>Informe de avance</option><option>Informe final y acta</option></select></label>
          <label>Fecha límite<input type="date" name="due" required></label>
          <button>Programar</button><p class="error" role="alert"></p>
        </form>` : ''}
        <h3>Cierre del financiamiento</h3>
        ${final ? monitoringCard(final, staff) : '<p>Sin informe final programado.</p>'}
      </section>`;
    }).join('') : '<section class="panel"><p>Las tesis con una resolución de subvención registrada aparecerán aquí.</p><button id="open-funding">Ir a Financiamiento</button></section>'}`;
  const funding = document.querySelector('#open-funding');
  if (funding) funding.onclick = () => navigate('funding');
  main.querySelectorAll('[data-plan]').forEach(form => bindMonitoring(form, (data, items) => {
    const kind = data.get('kind');
    const due = data.get('due');
    const grantId = form.dataset.plan;
    const existing = items.filter(item => item.grantId === grantId);
    if (!['Informe de avance', 'Informe final y acta'].includes(kind) || !due || due < todayInPeru()) throw new Error('Elige un tipo de entrega y una fecha límite vigente.');
    if (existing.some(item => item.kind === 'Informe final y acta')) throw new Error('Ya se programó el informe final.');
    if (kind === 'Informe final y acta' && existing.some(item => item.state !== 'Conforme')) throw new Error('Da conformidad a los avances pendientes antes de programar el informe final.');
    items.push({id:crypto.randomUUID(),grantId,kind,due,state:'Por presentar',history:[event('Entrega programada')]});
  }));
  main.querySelectorAll('[data-deliver]').forEach(form => bindMonitoring(form, async (data, items) => {
    const item = items.find(row => row.id === form.dataset.deliver);
    if (!item || !['Por presentar','Observado'].includes(item.state)) throw new Error('La entrega ya se encuentra en revisión.');
    const files = [data.get('report')];
    if (item.kind === 'Informe final y acta') files.push(data.get('minutes'));
    for (const file of files) {
      if (!file || file.size > 750 * 1024 || !file.name.toLowerCase().endsWith('.pdf') || await file.slice(0, 5).text() !== '%PDF-') throw new Error('Adjunta los PDF solicitados, de hasta 750 KB cada uno.');
    }
    const documents = await Promise.all(files.map(read));
    Object.assign(item,{documents,submitted:todayInPeru(),state:'Por verificar'});
    item.history.push(event('Documentos enviados'));
  }));
  main.querySelectorAll('[data-monitor-review]').forEach(form => bindMonitoring(form, (data, items) => {
    const item = items.find(row => row.id === form.dataset.monitorReview);
    const state = data.get('decision');
    const note = data.get('note').trim();
    if (!item || item.state !== 'Por verificar' || !['Conforme','Observado'].includes(state) || !note) throw new Error('Registra una decisión y su sustento.');
    item.state = state;
    item.history.push(event(state === 'Conforme' ? 'Investigación dio conformidad' : 'Investigación devolvió la entrega', note));
  }));
  main.querySelectorAll('[data-monitor-file]').forEach(button => {
    button.onclick = () => {
      const item = milestones.find(row => row.id === button.dataset.monitorFile);
      const file = item?.documents[Number(button.dataset.index)];
      if (file) download(file);
    };
  });
}

function bindMonitoring(form, update) {
  form.onsubmit = async submission => {
    submission.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const before = storedValue(monitoringKey);
      const items = monitoringRecords();
      await update(new FormData(form), items);
      if (storedValue(monitoringKey) !== before) throw new Error('Se registraron cambios en otra pestaña. Vuelve a abrir esta sección.');
      await saveValue(monitoringKey,JSON.stringify(items));
      renderMonitoring();
    } catch (error) {
      form.querySelector('.error').textContent = error.name === 'QuotaExceededError' ? 'No queda espacio en el navegador para estos archivos.' : error.message;
    } finally { button.disabled = false; }
  };
}

function monitoringCard(item, staff) {
  const final = item.kind === 'Informe final y acta';
  const canDeliver = !staff && ['Por presentar','Observado'].includes(item.state);
  return `<article class="panel">
    <h4>${item.kind} · <span class="badge">${item.state}</span></h4>
    <p>Fecha límite: ${item.due}${item.submitted ? ' · Presentado: ' + item.submitted + (item.submitted <= item.due ? ' (dentro del plazo)' : ' (fuera del plazo)') : ''}</p>
    ${item.documents ? '<div class="actions">' + item.documents.map((file, index) =>
      '<button class="secondary" data-monitor-file="' + item.id + '" data-index="' + index + '">Descargar ' + (index ? 'acta' : 'informe') + '</button>'
    ).join('') + '</div>' : ''}
    ${canDeliver ? `<form data-deliver="${item.id}"><label>Informe en PDF<input type="file" name="report" required accept=".pdf,application/pdf"></label>
      ${final ? '<label>Acta de sustentación en PDF<input type="file" name="minutes" required accept=".pdf,application/pdf"></label>' : ''}
      <p>Hasta 750 KB por archivo.</p><button>Enviar documentos</button><p class="error" role="alert"></p></form>` : ''}
    ${staff && item.state === 'Por verificar' ? `<form data-monitor-review="${item.id}"><label>Decisión<select name="decision"><option>Conforme</option><option>Observado</option></select></label>
      <label>Sustento<textarea name="note" maxlength="600" required></textarea></label><button>Registrar verificación</button><p class="error" role="alert"></p></form>` : ''}
    <details><summary>Historial</summary><ol class="history">${item.history.map(action => '<li>' + escapeHtml(action.label) + ' · ' + escapeHtml(action.at) + (action.note ? '<br>' + escapeHtml(action.note) : '') + '</li>').join('')}</ol></details>
  </article>`;
}
