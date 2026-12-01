const publicationKey = 'unheval-publicaciones-v1';
const publicationRecords = () => JSON.parse(storedValue(publicationKey) || '[]');
const journals = ['Revista de Investigación Psicológica Valdizana', 'Revista de la Segunda Especialidad'];
const publicationStages = ['Recibido','En revisión por pares','Con observaciones','Aceptado','En maquetación','Publicado'];

const editionIsOpen = edition => !edition.closes || todayInPeru() <= edition.closes;
function renderPublications(view = 'publicaciones') {
  const editor = role === 'Editorial';
  const editions = publicationRecords();
  const statusFilters = {
    'editorial-reception':[publicationStages[0]],
    'editorial-review':publicationStages.slice(1,3),
    'editorial-production':publicationStages.slice(3,5),
    'editorial-published':[publicationStages[5],'No aceptado'],
  };
  const visibleEditions = editor && statusFilters[view] ? editions.map(edition => ({...edition,manuscripts:edition.manuscripts.filter(item => statusFilters[view].includes(item.stage))})).filter(edition => edition.manuscripts.length) : editions;
  const heading = editor ? editorialPages[view] : 'Publicaciones de investigación';
  main.innerHTML = `
    <h1 tabindex="-1">${heading}</h1>
    <p>Manuscritos y seguimiento editorial · M4.1.4.FP</p>
    ${editor && view === 'publicaciones' ? `<section class="panel"><h2>Programar edición</h2><form id="create-edition">
      <label>Revista<select name="journal">${journals.map(journal => '<option>' + journal + '</option>').join('')}</select></label>
      <label>Semestre<select name="term"><option>I</option><option>II</option></select></label>
      <label>Año<input type="number" name="year" min="2020" max="2100" value="${todayInPeru().slice(0,4)}" required></label>
      <label>Artículos programados<input type="number" name="planned" min="1" max="1000" required></label>
      <label>Cierre de convocatoria (opcional)<input type="date" name="closes"></label><button>Guardar edición</button><p class="error" role="alert"></p>
    </form></section>` : ''}
    ${visibleEditions.length ? visibleEditions.map(edition => editionCard(edition,editor,view)).join('') : '<section class="panel"><p>No hay registros para mostrar en esta etapa.</p></section>'}`;
  bindPublication(document.querySelector('#create-edition'), (data, current) => {
    const journal = data.get('journal');
    const term = data.get('term');
    const year = Number(data.get('year'));
    const planned = Number(data.get('planned'));
    if (!journals.includes(journal) || !['I','II'].includes(term) || !Number.isInteger(year) || year < 2020 || year > 2100 || !Number.isInteger(planned) || planned < 1 || planned > 1000) throw new Error('Revisa la revista, el semestre y la meta.');
    const period = year + '-' + term;
    if (current.some(item => item.journal === journal && item.period === period)) throw new Error('Ya existe una edición de esta revista para el semestre.');
    const closes = String(data.get('closes') || '');
    if (closes && closes < todayInPeru()) throw new Error('El cierre de la convocatoria debe ser hoy o posterior.');
    current.push({id:crypto.randomUUID(),journal,period,planned,closes,manuscripts:[]});
  });
  main.querySelectorAll('[data-edition]').forEach(form => bindPublication(form, async (data,current) => {
    const edition = current.find(item => item.id === form.dataset.edition);
    const title = data.get('title').trim();
    if (!edition || !title) throw new Error('Escribe el título del manuscrito.');
    if (!editionIsOpen(edition)) throw new Error('La convocatoria ya cerró.');
    const file = await manuscriptFile(data.get('file'));
    edition.manuscripts.push({id:crypto.randomUUID(),title,stage:publicationStages[0],file,version:1,history:[event('Manuscrito recibido')]});
  }));
  main.querySelectorAll('[data-manuscript]').forEach(form => bindPublication(form, async (data,current) => {
    const manuscript = current.flatMap(item => item.manuscripts).find(item => item.id === form.dataset.manuscript);
    if (!manuscript) throw new Error('El manuscrito ya no está disponible.');
    if (!editor && manuscript.stage === publicationStages[2]) {
      const revised = await manuscriptFile(data.get('file'));
      (manuscript.priorVersions ||= []).push({version:manuscript.version,file:manuscript.file});
      manuscript.file = revised;
      manuscript.version++;
      manuscript.stage = publicationStages[1];
      manuscript.history.push(event('Corrección recibida'));
      return;
    }
    const index = publicationStages.indexOf(manuscript.stage);
    const outcome = data.get('outcome');
    const note = String(data.get('note') || '').trim();
    if (index === 0) {
      const checks = String(data.get('checks') || '').trim();
      if (!checks || !note) throw new Error('Registra la verificación editorial y los revisores asignados.');
      manuscript.screening = checks;
      manuscript.reviewers = note;
      manuscript.stage = publicationStages[1];
      manuscript.history.push(event('Verificación editorial registrada',checks));
    } else if (index === 1) {
      if (!note || !['observar','aceptar','rechazar'].includes(outcome)) throw new Error('Registra la decisión y el dictamen.');
      const opinion = data.get('opinion');
      if (opinion?.name) {
        (manuscript.opinions ||= []).push({version:manuscript.version,file:await manuscriptFile(opinion)});
      }
      manuscript.stage = outcome === 'observar' ? publicationStages[2] : outcome === 'aceptar' ? publicationStages[3] : 'No aceptado';
    } else if (index === 3) {
      manuscript.stage = publicationStages[4];
    } else if (index === 4) {
      if (!note) throw new Error('Registra el DOI, enlace o referencia editorial.');
      const preparation = String(data.get('preparation') || '').trim();
      if (!preparation) throw new Error('Registra la conformidad de maquetación y traducción, si aplica.');
      manuscript.published = todayInPeru();
      manuscript.reference = note;
      manuscript.history.push(event('Preparación editorial verificada',preparation));
      manuscript.stage = publicationStages[5];
    } else {
      throw new Error('La etapa actual no admite esta acción.');
    }
    manuscript.history.push(event(manuscript.stage, note));
  }));
  main.querySelectorAll('[data-publication-file]').forEach(button => {
    button.onclick = () => {
      const manuscript = editions.flatMap(item => item.manuscripts).find(item => item.id === button.dataset.publicationFile);
      if (manuscript) {
        const opinion = button.dataset.opinion;
        if (opinion !== undefined) {
          const file = manuscript.opinions?.[Number(opinion)]?.file;
          if (file) download(file);
          return;
        }
        const version = button.dataset.version;
        const file = version ? manuscript.priorVersions?.find(item => String(item.version) === version)?.file : manuscript.file;
        if (file) download(file);
      }
    };
  });
}

function editionCard(edition,editor,view) {
  const published = edition.manuscripts.filter(item => item.stage === publicationStages[5]).length;
  return `<section class="panel"><h2>${escapeHtml(edition.journal)}</h2><p>Semestre ${escapeHtml(edition.period)}${edition.closes ? ' · Cierre: ' + escapeHtml(edition.closes) : ''}</p>
    ${editor ? (view === 'publicaciones' ? '<p><strong>' + Math.round(published / edition.planned * 100) + '%</strong> · ' + published + ' de ' + edition.planned + ' artículos programados publicados</p>' : '') : editionIsOpen(edition) ? `<details><summary>Enviar manuscrito</summary>
      <form data-edition="${escapeHtml(edition.id)}"><label>Título<input name="title" maxlength="180" required></label>
      <label>Manuscrito en PDF (hasta 750 KB)<input type="file" name="file" accept=".pdf,application/pdf" required></label>
      <button>Enviar a Editorial</button><p class="error" role="alert"></p></form></details>` : '<p>Convocatoria cerrada.</p>'}
    ${edition.manuscripts.length ? edition.manuscripts.map(item => manuscriptCard(item,editor)).join('') : '<p>Aún no hay manuscritos.</p>'}
  </section>`;
}

function manuscriptCard(item,editor) {
  const actions = {
    'Recibido':'<label>Verificación de directrices y pertinencia temática<textarea name="checks" maxlength="600" required></textarea></label><label>Revisores asignados<textarea name="note" maxlength="600" required></textarea></label><button>Enviar a revisión</button>',
    'En revisión por pares':'<label>Decisión<select name="outcome"><option value="observar">Solicitar corrección</option><option value="aceptar">Aceptar</option><option value="rechazar">No aceptar</option></select></label><label>Dictamen de revisión<textarea name="note" maxlength="600" required></textarea></label><label>Dictamen en PDF (opcional)<input name="opinion" type="file" accept=".pdf,application/pdf"></label><button>Registrar dictamen</button>',
    'Aceptado':'<button>Pasar a maquetación</button>',
    'En maquetación':'<label>Conformidad de maquetación, validación final y traducción si aplica<textarea name="preparation" maxlength="600" required></textarea></label><label>DOI, enlace o referencia editorial<input name="note" maxlength="250" required></label><button>Registrar publicación</button>',
  };
  const fields = editor ? actions[item.stage] : item.stage === publicationStages[2] ? '<label>Versión corregida en PDF (hasta 750 KB)<input type="file" name="file" accept=".pdf,application/pdf" required></label><button>Enviar corrección</button>' : '';
  return `<article class="panel"><h3>${escapeHtml(item.title)} · <span class="badge">${escapeHtml(item.stage)}</span></h3>
    <button class="secondary" data-publication-file="${escapeHtml(item.id)}">Descargar manuscrito · v${item.version}</button>
    ${(item.priorVersions || []).map(({version}) => '<button class="secondary" data-publication-file="' + escapeHtml(item.id) + '" data-version="' + escapeHtml(version) + '">Descargar v' + escapeHtml(version) + '</button>').join(' ')}
    ${(item.opinions || []).map(({version},index) => '<button class="secondary" data-publication-file="' + escapeHtml(item.id) + '" data-opinion="' + index + '">Descargar dictamen · v' + escapeHtml(version) + '</button>').join(' ')}
    ${fields ? '<form data-manuscript="' + escapeHtml(item.id) + '">' + fields + '<p class="error" role="alert"></p></form>' : ''}
    <details><summary>Historial editorial</summary><ol class="history">${item.history.map(action =>
      '<li>' + escapeHtml(action.label) + ' · ' + escapeHtml(action.at) + (action.note ? '<br>' + escapeHtml(action.note) : '') + '</li>'
    ).join('')}</ol></details>
  </article>`;
}

async function manuscriptFile(file) {
  if (!file?.name.toLowerCase().endsWith('.pdf') || file.size > 750 * 1024 || await file.slice(0,5).text() !== '%PDF-') throw new Error('Adjunta un PDF válido de hasta 750 KB.');
  return read(file);
}

function bindPublication(form,update) {
  if (!form) return;
  form.onsubmit = async submission => {
    submission.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const snapshot = storedValue(publicationKey);
      const current = publicationRecords();
      await update(new FormData(form),current);
      if (storedValue(publicationKey) !== snapshot) throw new Error('La sección cambió. Vuelve a abrirla antes de guardar.');
      await saveValue(publicationKey, JSON.stringify(current));
      if (role === 'Editorial') renderEditorial(page);
      else renderPublications();
    } catch (error) {
      form.querySelector('.error').textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
}

const editorialPages = {
  publicaciones:'Ediciones y convocatorias', 'editorial-reception':'Recepción editorial',
  'editorial-review':'Revisión por pares', 'editorial-production':'Maquetación y publicación',
  'editorial-published':'Resultados editoriales', 'editorial-report':'Indicadores y reportes', 'editorial-profile':'Mi perfil',
};
function editorialMenu() {
  return Object.entries(editorialPages).map(([page,label]) => '<button data-page="' + page + '">' + label + '</button>').join('');
}
function editorialReport(editions,period,journal) {
  return editions.filter(edition => (!period || edition.period === period) && (!journal || edition.journal === journal)).map(edition => {
    const published = edition.manuscripts.filter(item => item.stage === publicationStages[5]).length;
    return [edition.journal,edition.period,published,edition.planned,edition.planned ? Math.round(published / edition.planned * 100) + '%' : 'Sin datos'];
  });
}
function renderEditorial(view) {
  if (view === 'dashboard') return renderEditorialDashboard();
  if (view === 'editorial-report') return renderEditorialReport();
  if (view === 'editorial-profile') {
    main.innerHTML = '<h1 tabindex="-1">Mi perfil</h1><section class="panel"><p>Perfil activo: Editorial</p><p>Cuenta de demostración: editorial@demo.test</p></section>';
    return;
  }
  renderPublications(view);
}
function renderEditorialDashboard() {
  const editions = publicationRecords();
  const items = editions.flatMap(edition => edition.manuscripts);
  const stageCount = (...stages) => items.filter(item => stages.includes(item.stage)).length;
  const stats = [
    ['Por verificar',stageCount(publicationStages[0]),'editorial-reception'],
    ['En revisión',stageCount(publicationStages[1]),'editorial-review'],
    ['Esperando corrección',stageCount(publicationStages[2]),'editorial-review'],
    ['En producción',stageCount(...publicationStages.slice(3,5)),'editorial-production'],
    ['Publicados',stageCount(publicationStages[5]),'editorial-published'],
  ];
  main.innerHTML = `<section class="student-hero"><div><p>Pre-Grado · Psicología</p><h1 tabindex="-1">Panel de Editorial</h1>
    <p>Atiende manuscritos y consulta el avance de las ediciones por revista.</p></div><button class="secondary" data-editorial-page="publicaciones">Ver ediciones</button></section>
    <div class="tiles dash-tiles secretary-summary">${stats.map(([label,count,page]) => '<button class="tile" data-editorial-page="' + page + '"><span>' + label + '</span><b>' + count + '</b></button>').join('')}</div>
    <section class="panel"><h2>Funciones de Editorial</h2><div class="student-services">${Object.entries(editorialPages).map(([page,label]) =>
      '<div><button class="secondary" data-editorial-page="' + page + '">' + label + '</button></div>').join('')}</div></section>`;
  main.querySelectorAll('[data-editorial-page]').forEach(button => button.onclick = () => navigate(button.dataset.editorialPage));
}
function renderEditorialReport() {
  const editions = publicationRecords();
  const periods = [...new Set(editions.map(edition => edition.period))].sort().reverse();
  const columns = ['Revista','Semestre','Publicados','Programados','Cumplimiento'];
  const options = list => list.map(value => '<option>' + escapeHtml(value) + '</option>').join('');
  main.innerHTML = `<h1 tabindex="-1">Indicadores y reportes</h1><section class="panel">
    <h2>Publicación de artículos por revista · M4.1.4.FP</h2>
    <div class="audit-filters"><label>Revista<select id="journal-filter"><option value="">Todas</option>${options(journals)}</select></label>
    <label>Semestre<select id="edition-filter"><option value="">Todos</option>${options(periods)}</select></label></div>
    <div id="editorial-report-results"></div><div class="actions"><button id="editorial-csv">Exportar CSV</button></div>
  </section>`;
  const period = document.querySelector('#edition-filter');
  const journal = document.querySelector('#journal-filter');
  const csv = document.querySelector('#editorial-csv');
  const refresh = () => {
    const rows = editorialReport(editions,period.value,journal.value);
    document.querySelector('#editorial-report-results').innerHTML = rows.length ? '<div class="table"><table><thead><tr>' +
      columns.map(label => '<th>' + label + '</th>').join('') + '</tr></thead><tbody>' + rows.map(row =>
      '<tr>' + row.map(value => '<td>' + escapeHtml(value) + '</td>').join('') + '</tr>').join('') +
      '</tbody></table></div>' : '<p>No hay ediciones para los filtros seleccionados.</p>';
    csv.disabled = !rows.length;
    csv.onclick = () => downloadSecretaryCsv([columns,...rows],'editorial-indicadores.csv');
  };
  period.onchange = journal.onchange = refresh;
  refresh();
}
