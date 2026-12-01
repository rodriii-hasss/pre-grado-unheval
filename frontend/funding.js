const fundingKey = 'unheval-financiamiento-v1';
const fundingRecords = () => JSON.parse(storedValue(fundingKey) || '{"calls":[],"applications":[]}');
const todayInPeru = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Lima'}).format(new Date());
const soles = value => new Intl.NumberFormat('es-PE', {style:'currency',currency:'PEN'}).format(value);

function renderFunding() {
  const {calls, applications} = fundingRecords();
  const staff = role === 'Investigación';
  const active = calls.filter(call => todayInPeru() <= call.closes);
  const theses = records();
  const evaluated = applications.filter(app => app.evaluated);
  const onTime = evaluated.filter(app => app.evaluated <= (calls.find(call => call.id === app.callId)?.due || '')).length;
  main.innerHTML = `
    <div class="dash-heading"><div><h1 tabindex="-1">Financiamiento de tesis</h1><p>Convocatorias y subvenciones de la Unidad de Investigación · M4.1.1.1.FP</p></div></div>
    ${staff ? `<div class="tiles dash-tiles">
      <div class="tile">Postulaciones<b>${applications.length}</b></div>
      <div class="tile">Pendientes de evaluación<b>${applications.length - evaluated.length}</b></div>
      <div class="tile">Evaluadas dentro del plazo<b>${applications.length ? Math.round(onTime / applications.length * 100) + '%' : '—'}</b><small>${onTime} de ${applications.length} postulaciones registradas · acumulado de la demo</small></div>
    </div>` : ''}
    <section class="panel"><h2>Convocatorias</h2>
      ${calls.length ? '<ul class="dash-recent">' + calls.map(call => '<li><div><strong>' + escapeHtml(call.title) + '</strong><small>Cierre: ' + call.closes + ' · Evaluación hasta: ' + call.due + ' · Puntaje mínimo: ' + call.minimum + '/100</small>' + (call.bases ? fundingFileButton('bases',call.id,'Descargar bases') : '') + '</div><span class="badge">' + (active.includes(call) ? 'Abierta' : 'Cerrada') + '</span></li>').join('') + '</ul>' : '<p>Aún no hay convocatorias publicadas.</p>'}
      ${staff ? `<form id="fund-call"><h3>Publicar convocatoria</h3>
        <label>Nombre<input name="title" maxlength="120" required></label>
        <label>Fecha de cierre<input name="closes" type="date" required></label>
        <label>Plazo de evaluación<input name="due" type="date" required></label>
        <label>Puntaje mínimo sobre 100<input name="minimum" type="number" min="0" max="100" step="1" required></label>
        <label>Bases de la convocatoria en PDF<input name="bases" type="file" accept=".pdf,application/pdf" required></label><button>Publicar convocatoria</button><p class="error" role="alert"></p>
      </form>` : ''}
    </section>
    ${!staff && active.length && theses.length ? `<section class="panel"><h2>Postular con mi tesis</h2><form id="fund-apply">
      <label>Convocatoria<select name="call" required>${active.map(call => '<option value="' + call.id + '">' + escapeHtml(call.title) + '</option>').join('')}</select></label>
      <label>Expediente<select name="thesis" required>${theses.map(thesis => '<option value="' + escapeHtml(thesis.id) + '">' + escapeHtml(thesis.id + ' · ' + thesis.title) + '</option>').join('')}</select></label>
      <label>Justificación de la solicitud<textarea name="reason" maxlength="1000" required></textarea></label>
      <label>Sustento de la postulación en PDF (según las bases)<input name="support" type="file" accept=".pdf,application/pdf"></label><button>Enviar postulación</button><p class="error" role="alert"></p>
    </form></section>` : ''}
    <section class="panel"><h2>${staff ? 'Bandeja de postulaciones' : 'Mis postulaciones'}</h2>
      ${applications.length ? applications.map(app => fundingCard(app, calls, theses, staff)).join('') : '<p>Aún no hay postulaciones registradas.</p>'}
    </section>`;
  bindFundingForm('#fund-call', async (data, db) => {
    const title = data.get('title').trim();
    const closes = data.get('closes');
    const due = data.get('due');
    const minimum = Number(data.get('minimum'));
    if (!title || closes < todayInPeru() || due < closes || !Number.isInteger(minimum) || minimum < 0 || minimum > 100) {
      throw new Error('Revisa el nombre, las fechas y el puntaje mínimo.');
    }
    db.calls.push({id:crypto.randomUUID(),title,closes,due,minimum,bases:await manuscriptFile(data.get('bases'))});
  });
  bindFundingForm('#fund-apply', async (data, db) => {
    const call = db.calls.find(item => item.id === data.get('call'));
    const thesis = records().find(item => item.id === data.get('thesis'));
    const reason = data.get('reason').trim();
    if (!call || call.closes < todayInPeru() || !thesis || !reason) throw new Error('Selecciona una convocatoria abierta, un expediente e indica el motivo.');
    if (db.applications.some(item => item.callId === call.id && item.thesisId === thesis.id)) throw new Error('El expediente ya está inscrito en esta convocatoria.');
    const file = data.get('support');
    const support = call.bases || file?.name ? await manuscriptFile(file) : null;
    db.applications.push({id:crypto.randomUUID(),callId:call.id,thesisId:thesis.id,reason,support,submitted:todayInPeru()});
  });
  main.querySelectorAll('[data-fund-review]').forEach(form => {
    bindFundingForm(form, (data, db) => {
      const app = db.applications.find(item => item.id === form.dataset.fundReview);
      const call = db.calls.find(item => item.id === app?.callId);
      if (!app || !call || app.evaluated || (call.bases && app.documents !== 'Conforme')) throw new Error('La postulación ya fue evaluada o no está disponible.');
      const score = Number(data.get('score'));
      const result = data.get('result');
      const note = data.get('note').trim();
      if (!Number.isInteger(score) || score < 0 || score > 100 || !note || !['seleccionar','desestimar'].includes(result)) throw new Error('Indica el puntaje, la decisión y su motivo.');
      if (result === 'seleccionar' && score < call.minimum) throw new Error('El puntaje está por debajo del mínimo de la convocatoria.');
      Object.assign(app,{score,note,evaluated:todayInPeru(),selected:result === 'seleccionar'});
    });
  });
  main.querySelectorAll('[data-fund-award]').forEach(form => {
    bindFundingForm(form, async (data, db) => {
      const app = db.applications.find(item => item.id === form.dataset.fundAward);
      const resolution = data.get('resolution').trim();
      const amount = Math.round(Number(data.get('amount')) * 100) / 100;
      if (!app?.selected || app.resolution || !resolution || !Number.isFinite(amount) || amount <= 0) throw new Error('Indica una resolución y un monto mayor que cero para una postulación seleccionada.');
      Object.assign(app,{resolution,amount,awardFile:await manuscriptFile(data.get('award')),awarded:todayInPeru()});
    });
  });
  main.querySelectorAll('[data-fund-docs]').forEach(form => bindFundingForm(form, (data, db) => {
    const app = db.applications.find(item => item.id === form.dataset.fundDocs);
    const documents = data.get('documents');
    const note = data.get('note').trim();
    if (!app?.support || app.evaluated || app.documents === 'Conforme' || !note || !['Conforme','Observada'].includes(documents)) throw new Error('Registra una decisión y su sustento.');
    app.documents = documents;
    (app.documentHistory ||= []).push(event(documents,note));
  }));
  main.querySelectorAll('[data-fund-fix]').forEach(form => bindFundingForm(form, async (data, db) => {
    const app = db.applications.find(item => item.id === form.dataset.fundFix);
    if (!app || app.documents !== 'Observada' || app.evaluated) throw new Error('No hay una observación pendiente.');
    app.support = await manuscriptFile(data.get('support'));
    app.documents = 'Por verificar';
    app.documentHistory.push(event('Subsanación enviada'));
  }));
  main.querySelectorAll('[data-funding-file]').forEach(button => button.onclick = () => {
    const {fundingFile,record} = button.dataset;
    const file = fundingFile === 'bases' ? calls.find(item => item.id === record)?.bases : applications.find(item => item.id === record)?.[fundingFile];
    if (file) download(file);
  });
}

function bindFundingForm(target, update) {
  const form = typeof target === 'string' ? document.querySelector(target) : target;
  if (!form) return;
  form.onsubmit = async event => {
    event.preventDefault();
    try {
      const snapshot = storedValue(fundingKey);
      const db = fundingRecords();
      await update(new FormData(form), db);
      if (storedValue(fundingKey) !== snapshot) throw new Error('La sección cambió. Vuelve a abrirla antes de guardar.');
      await saveValue(fundingKey, JSON.stringify(db));
      renderFunding();
    } catch (error) {
      form.querySelector('.error').textContent = error.message;
    }
  };
}

function fundingCard(app, calls, theses, staff) {
  const call = calls.find(item => item.id === app.callId);
  const thesis = theses.find(item => item.id === app.thesisId);
  const status = app.resolution ? 'Subvención registrada' : !app.evaluated ? 'Por evaluar' : app.selected ? 'Seleccionada' : 'No seleccionada';
  return `<article class="panel">
    <h3>${escapeHtml(thesis?.title || app.thesisId)}</h3>
    <p>${escapeHtml(app.thesisId)} · ${escapeHtml(call?.title || '')} · <span class="badge">${status}</span></p>
    <p>Solicitud del ${app.submitted}: ${escapeHtml(app.reason)}</p>
    ${app.evaluated ? '<p>Evaluación del ' + app.evaluated + ' · ' + app.score + '/100 · ' + escapeHtml(app.note) + '</p>' : ''}
    ${app.resolution ? '<p>Resolución ' + escapeHtml(app.resolution) + ' · ' + soles(app.amount) + ' · ' + app.awarded + '</p>' : ''}
    ${app.support ? fundingFileButton('support',app.id,'Descargar sustento') : ''}
    ${app.awardFile ? fundingFileButton('awardFile',app.id,'Descargar resolución') : ''}
    ${(app.documentHistory || []).map(item => '<p>' + escapeHtml(item.label) + ' · ' + escapeHtml(item.note || '') + '</p>').join('')}
    ${staff && app.support && !app.evaluated && !['Conforme','Observada'].includes(app.documents) ? `<form data-fund-docs="${app.id}"><label>Revisión documental<select name="documents"><option>Conforme</option><option>Observada</option></select></label><label>Sustento<textarea name="note" required maxlength="600"></textarea></label><button>Verificar documentos</button><p class="error" role="alert"></p></form>` : ''}
    ${!staff && app.documents === 'Observada' ? `<form data-fund-fix="${app.id}"><label>Sustento corregido en PDF<input type="file" name="support" accept=".pdf,application/pdf" required></label><button>Subsanar documentos</button><p class="error" role="alert"></p></form>` : ''}
    ${staff && !app.evaluated && (!call?.bases || app.documents === 'Conforme') ? `<form data-fund-review="${app.id}"><label>Puntaje sobre 100<input name="score" type="number" min="0" max="100" step="1" required></label>
      <label>Decisión<select name="result"><option value="seleccionar">Seleccionar</option><option value="desestimar">No seleccionar</option></select></label>
      <label>Motivo de la evaluación<textarea name="note" required maxlength="600"></textarea></label>
      <button>Registrar evaluación</button><p class="error" role="alert"></p></form>` : ''}
    ${staff && app.selected && !app.resolution ? `<form data-fund-award="${app.id}"><label>Número de resolución<input name="resolution" required maxlength="100"></label>
      <label>Monto de subvención en soles<input name="amount" type="number" min=".01" step=".01" required></label>
      <label>Resolución en PDF<input name="award" type="file" accept=".pdf,application/pdf" required></label><button>Registrar subvención</button><p class="error" role="alert"></p></form>` : ''}
  </article>`;
}

function fundingFileButton(key,id,label) {
  return '<button class="secondary" data-funding-file="' + key + '" data-record="' + escapeHtml(id) + '">' + label + '</button>';
}
