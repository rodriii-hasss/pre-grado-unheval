const main = document.querySelector('#main');
const sidebar = document.querySelector('#sidebar');
const logout = document.querySelector('#logout');
const menuToggle = document.querySelector('#menu-toggle');
const mobileMenu = window.matchMedia('(max-width: 700px)');
let sidebarCollapsed = false;
function setMenuOpen(open) {
  menuToggle.setAttribute('aria-expanded', String(open));
  sidebar.classList.toggle('nav-open', mobileMenu.matches && open);
  document.body.classList.toggle('sidebar-collapsed', !mobileMenu.matches && !open);
}
menuToggle.onclick = () => {
  if (mobileMenu.matches) setMenuOpen(menuToggle.getAttribute('aria-expanded') !== 'true');
  else {
    sidebarCollapsed = !sidebarCollapsed;
    setMenuOpen(!sidebarCollapsed);
  }
};
mobileMenu.addEventListener('change', () => setMenuOpen(!mobileMenu.matches && !sidebarCollapsed));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && mobileMenu.matches && menuToggle.getAttribute('aria-expanded') === 'true') {
    setMenuOpen(false);
    menuToggle.focus();
  }
});
const states = ['Por revisar', 'Observado', 'Validado', 'Derivado'];
const academicStates = ['Observado por Asesoría', 'Conforme para Jurado', 'Sustentación programada', 'Sustentado'];
const accounts = {
  'estudiante@demo.test': 'Estudiante',
  'secretaria@demo.test': 'Secretaría',
  'asesoria@demo.test': 'Asesoría',
  'jurado@demo.test': 'Jurado',
  'investigacion@demo.test': 'Investigación',
  'editorial@demo.test': 'Editorial',
  'laboratorio@demo.test': 'Laboratorio',
  'posgrado@demo.test': 'Posgrado',
  'departamento@demo.test': 'Departamento Académico',
};
const demoPassword = 'Demo2026!';
const sessionKey = 'unheval-demo-account';
const key = 'unheval-expedientes-v1';
let role = accountRole(sessionStorage.getItem(sessionKey));
let selected = '';
let page = 'dashboard';
const escapeHtml = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
const records = () => {
  const effects = approvedProcedureEffects();
  return JSON.parse(storedValue(key) || '[]').map(record => {
    const approvals = effects.get(record.id);
    return approvals ? {...record,title:approvals.title?.value || record.title,approvals} : record;
  });
};
function save(list) {
  return saveValue(key, JSON.stringify(list.map(({approvals,...record}) => record)));
}
function event(label, note = '') {
  const now = new Date();
  return {label,note,actor:role,timestamp:now.toISOString(),at:now.toLocaleString('es-PE',{timeZone:'America/Lima'})};
}
function accountRole(email) {
  return Object.hasOwn(accounts, email) ? accounts[email] : '';
}
logout.onclick = () => {
  sessionStorage.removeItem(sessionKey);
  role = '';
  selected = '';
  render();
  document.querySelector('#login-email').focus();
};
document.querySelector('#sidebar-logout').onclick = () => logout.click();
function renderLogin() {
  main.innerHTML = `
    <div class="login-layout">
      <section class="login-intro" aria-labelledby="portal-title">
        <img class="login-cover" src="/psicologia-unheval.webp" alt="Pabellón de Psicología de la UNHEVAL de fachada curva" width="960" height="640">
        <div class="login-copy">
          <div class="login-brand"><img src="/psicologia-emblema.webp" alt="Emblema de la Facultad de Psicología" width="92" height="92"><div><strong>UNHEVAL</strong><span>Universidad Nacional Hermilio Valdizán</span></div></div>
          <div>
            <h1 id="portal-title">Pre-Grado</h1>
            <h2 class="login-project-subtitle">Gestión de tesis e investigación</h2>
            <p>Facultad de Psicología</p>
          </div>
          <a class="login-credit" href="https://dondeestudiar.pe/universidad-nacional-hermilio-valdizan/" target="_blank" rel="noopener noreferrer">Pabellón de Psicología · Fuente</a>
        </div>
      </section>
      <section class="panel login-panel" aria-labelledby="login-title">
        <div class="login-card-content">
        <div class="login-form-heading">
          <span class="login-cap" aria-hidden="true"><i></i></span>
          <h2 id="login-title">Iniciar sesión</h2>
          <p>Accede al portal de Pre-Grado.</p>
          <a href="/piloto.html">Espacio piloto con identidad verificada</a>
        </div>
        <form id="login">
          <label>Correo electrónico<input id="login-email" name="email" type="email" autocomplete="username" placeholder="correo@demo.test" required></label>
          <label for="login-password">Contraseña</label>
          <div class="password-field"><input id="login-password" name="password" type="password" autocomplete="current-password" required><button id="toggle-password" class="secondary" type="button" aria-controls="login-password" aria-pressed="false">Mostrar</button></div>
          <button type="submit">Ingresar</button>
          <p class="error" id="login-error" role="alert"></p>
        </form>
        <details>
          <summary>Cuentas de demostración</summary>
          <p>Contraseña de prueba: <code>${demoPassword}</code></p>
          <div class="demo-accounts">${Object.entries(accounts).map(([email, label]) =>
            '<button type="button" class="secondary" data-demo="' + email + '">' + label + '</button>'
          ).join('')}</div>
        </details>
        </div>
      </section>
    </div>`;
  const form = document.querySelector('#login');
  const emailField = form.elements.email;
  const passwordField = form.elements.password;
  const error = document.querySelector('#login-error');
  const toggle = document.querySelector('#toggle-password');
  toggle.onclick = () => {
    const visible = passwordField.type === 'password';
    passwordField.type = visible ? 'text' : 'password';
    toggle.textContent = visible ? 'Ocultar' : 'Mostrar';
    toggle.setAttribute('aria-pressed', String(visible));
  };
  main.querySelectorAll('[data-demo]').forEach(button => {
    button.onclick = () => {
      emailField.value = button.dataset.demo;
      passwordField.value = demoPassword;
      error.textContent = '';
      emailField.focus();
    };
  });
  form.onsubmit = event => {
    event.preventDefault();
    const email = emailField.value.trim().toLowerCase();
    const nextRole = accountRole(email);
    if (!nextRole || passwordField.value !== demoPassword) {
      error.textContent = 'El correo o la contraseña de demostración son incorrectos.';
      passwordField.focus();
      return;
    }
    sessionStorage.setItem(sessionKey, email);
    role = nextRole;
    page = 'dashboard';
    selected = '';
    render();
  };
}
const iconPaths = {
  dashboard:'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  records:'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6',
  payments:'M3 6h18v12H3zM3 10h18m-14 4h3',
  tramites:'M8 5H5v16h14V5h-3M8 3h8v4H8zM8 12l1 1 2-2m2 1h3m-8 5 1 1 2-2m2 1h3',
  documentos:'M3 7h7l2 2h9v11H3zM3 7V5h7l2 2h7v2',
  notificaciones:'M5 17h14l-2-3V9a5 5 0 0 0-10 0v5l-2 3zm5 3a2 2 0 0 0 4 0',
  calendario:'M4 6h16v14H4zM8 3v6m8-6v6M4 10h16m-12 4h2m4 0h2m-8 3h2',
  reportes:'M5 20v-5h3v5m2 0V10h3v10m2 0V5h3v15',
  auditoria:'M12 3l8 4v5c0 4-4 7-8 9-4-2-8-5-8-9V7zM8 12l3 3 5-6',
  perfil:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM5 21v-2a7 7 0 0 1 14 0v2',
  review:'M5 4h14v16H5zM8 8h8m-8 4h3m-3 4h8',
  check:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0zM7 12l3 3 7-7',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v6l4 2',
  teamwork:'M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-5 8v-2a5 5 0 0 1 10 0v2M4 12a2 2 0 1 1 0-4m16 4a2 2 0 1 0 0-4M2 18v-1a3 3 0 0 1 3-3m17 4v-1a3 3 0 0 0-3-3',
  tools:'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z',
};
function dashboardIcon(name) {
  const aliases = {funding:'payments',monitoring:'tramites',jornadas:'calendario',publicaciones:'records',lab:'tools',services:'tools',observations:'review',integracion:'tools'};
  const key = aliases[name] || name.split('-').at(-1);
  const suffix = {profile:'perfil',reports:'reportes',calendar:'calendario',documents:'documentos',notices:'notificaciones',reception:'records'};
  const path = iconPaths[key] || iconPaths[suffix[key]] || iconPaths.records;
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';
}

function render() {
  sidebar.hidden = !role;
  menuToggle.hidden = !role;
  setMenuOpen(!mobileMenu.matches && !sidebarCollapsed);
  document.body.classList.toggle('signed-in',Boolean(role));
  main.classList.toggle('dashboard-view', Boolean(role) && page === 'dashboard' && !selected);
  document.querySelector('#account').hidden = !role;
  const noticeButton = document.querySelector('#header-notices');
  noticeButton.hidden = role !== 'Secretaría';
  if (role === 'Secretaría') {
    const {reviews,routing,openRequests} = secretaryDashboardData(records(),procedures());
    const pending = reviews.length + routing.length + openRequests.length;
    noticeButton.innerHTML = dashboardIcon('notificaciones') + (pending ? '<span class="notice-count">' + pending + '</span>' : '');
    noticeButton.setAttribute('aria-label','Notificaciones de Secretaría · ' + pending + ' pendientes');
    noticeButton.onclick = () => navigate('notificaciones');
  }
  document.querySelector('#avatar').textContent = role.charAt(0);
  document.querySelector('#role').textContent = role;
  const nav = document.querySelector('#nav');
  const label = role === 'Estudiante' ? 'Mis expedientes' : 'Expedientes';
  nav.innerHTML = role ? '<button data-page="dashboard">Inicio</button><button data-page="records">' + label + '</button>' : '';
  if (role === 'Investigación') nav.innerHTML = '<button data-page="dashboard">Inicio</button>' + researchMenu();
  if (role === 'Estudiante') nav.insertAdjacentHTML('beforeend', '<button data-page="funding">Financiamiento</button>');
  if (role === 'Estudiante') nav.insertAdjacentHTML('beforeend', '<button data-page="monitoring">Seguimiento e informe final</button>');
  const publicationsMenu = '<button data-page="publicaciones">Publicaciones</button>';
  if (role === 'Editorial') nav.innerHTML = '<button data-page="dashboard">Inicio</button>' + editorialMenu();
  if (role === 'Estudiante') nav.insertAdjacentHTML('beforeend', publicationsMenu);
  if (role === 'Secretaría') nav.insertAdjacentHTML('beforeend', secretaryMenu());
  if (role === 'Estudiante') nav.insertAdjacentHTML('beforeend', '<button data-page="tramites">Trámites</button>');
  if (role === 'Asesoría') nav.insertAdjacentHTML('beforeend', adviserMenu());
  if (role === 'Jurado') nav.insertAdjacentHTML('beforeend', juryMenu());
  if (Object.hasOwn(serviceRoles,role)) nav.innerHTML = '<button data-page="dashboard">Inicio</button><button data-page="services">' + serviceRoles[role] + '</button>';
  if (role === 'Estudiante') nav.insertAdjacentHTML('beforeend','<button data-page="lab">Laboratorio</button><button data-page="jornadas">Jornadas de investigación</button>');
  nav.querySelectorAll('[data-page]').forEach(button => {
    if (button.dataset.page === page && !selected) button.setAttribute('aria-current', 'page');
    const destination = button.dataset.page;
    button.insertAdjacentHTML('afterbegin', '<span class="nav-icon">' + dashboardIcon(destination) + '</span>');
    button.onclick = () => navigate(button.dataset.page);
  });
  if (!role) return renderLogin();
  if (role === 'Laboratorio' || (role === 'Estudiante' && page === 'lab')) return renderLab();
  if (role === 'Posgrado') return renderCenters();
  if (role === 'Departamento Académico') return renderSabbatical();
  if (page === 'tramites' && ['Secretaría','Estudiante'].includes(role)) return renderProcedures();
  if (role === 'Secretaría' && page === 'payments') return renderSecretaryPayments(records());
  if (role === 'Secretaría' && Object.hasOwn(secretaryPages,page)) return renderSecretaryPage(page);
  if (role === 'Editorial') return renderEditorial(page);
  if (page === 'publicaciones' && role === 'Estudiante') return renderPublications();
  if (page === 'jornadas' && ['Investigación','Estudiante'].includes(role)) return renderJornadas();
  if (page === 'monitoring') return renderMonitoring();
  if (page === 'funding' && ['Investigación','Estudiante'].includes(role)) return renderFunding();
  if (role === 'Investigación') return renderResearch(page);
  const list = records();
  const entry = scopedRecords(list).find(record => record.id === selected);
  if (entry) return detail(entry);
  if (role === 'Asesoría' && (page === 'dashboard' || Object.hasOwn(adviserPages,page))) return renderAdviser(page,scopedRecords(list));
  if (role === 'Jurado' && (page === 'dashboard' || Object.hasOwn(juryPages,page))) return renderJury(page,scopedRecords(list));
  if (page === 'dashboard' && role === 'Estudiante') return renderStudentDashboard(list);
  if (page === 'dashboard' && role === 'Secretaría') return renderSecretaryDashboard(list);
  if (page === 'dashboard') return renderDashboard(scopedRecords(list));
  if (role === 'Estudiante') {
    main.innerHTML = '<h1>Mis expedientes</h1><p>Envía tus documentos y revisa las decisiones de Secretaría.</p>' + table(list) + '<section class="panel"><h2>Nuevo expediente</h2>' + form() + '</section>';
    bindForm();
    bindRows();
    return;
  }
  if (role === 'Asesoría' || role === 'Jurado') {
    main.innerHTML = '<h1>Bandeja de ' + role + '</h1><section class="panel"><h2>Expedientes de tesis</h2>' + table(scopedRecords(list)) + '</section>';
    bindRows();
    return;
  }
  const summary = [['Por revisar','▤'],['Observados','!'],['Validados','✓'],['Derivados','↗']];
  const steps = [['Recepción','▤'],['Revisión','⌕'],['Validación','✓'],['Derivación','↗']];
  main.innerHTML = `
    <div class="dash-heading"><div><h1 tabindex="-1">Bandeja de Secretaría</h1><p>Revisa el borrador y el comprobante de cada expediente.</p></div><button id="find-record">Ver expedientes</button></div>
    <div class="tiles secretary-tiles">${summary.map(([label,icon], index) => `
      <div class="tile"><span class="state-icon" aria-hidden="true">${icon}</span><div><b>${list.filter(record => record.state === states[index] || (index === 3 && academicStates.includes(record.state))).length}</b><span>${label}</span></div></div>`
    ).join('')}</div>
    <section class="panel secretary-panel"><div class="table-heading"><h2>Expedientes de tesis</h2><div class="toolbar"><input type="search" id="search" placeholder="Buscar expediente" aria-label="Buscar expediente"><select id="filter" aria-label="Filtrar por estado"><option value="">Todos los estados</option>${states.map(state => '<option>' + state + '</option>').join('')}</select></div></div><div id="results"></div></section>
    <section class="panel secretary-panel"><h2>Flujo del expediente</h2><ol class="flow-steps">${steps.map(([label,icon]) => '<li><span aria-hidden="true">' + icon + '</span><strong>' + label + '</strong></li>').join('')}</ol></section>`;
  document.querySelector('#find-record').onclick = () => document.querySelector('#search').focus();
  function refresh() {
    const query = document.querySelector('#search').value.trim().toLowerCase();
    const state = document.querySelector('#filter').value;
    document.querySelector('#results').innerHTML = table(list.filter(record => (!state || record.state === state || (state === states[3] && academicStates.includes(record.state))) && ([record.id,record.title,record.student?.name,record.student?.code].join(' ')).toLowerCase().includes(query)));
    bindRows();
    main.querySelectorAll('[data-document]').forEach(button => {
      button.onclick = () => {
        const record = list.find(item => item.id === button.dataset.record);
        const document = record?.[button.dataset.document];
        if (document) download(document);
      };
    });
  }
  document.querySelector('#search').oninput = refresh;
  document.querySelector('#filter').onchange = refresh;
  refresh();
}
function navigate(destination) {
  page = destination;
  selected = '';
  render();
  const heading = main.querySelector('h1');
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({preventScroll:true});
    heading.scrollIntoView?.({block:'nearest'});
  }
}
function scopedRecords(list) {
  if (role === 'Jurado') return list.filter(record => academicStates.slice(1).includes(record.state));
  if (role === 'Asesoría') return list.filter(record => [states[3], ...academicStates].includes(record.state));
  return list;
}
function renderDashboard(list) {
  const count = (...values) => list.filter(record => values.includes(record.state)).length;
  const indicators = {
    Jurado: [
      ['Por programar', count(academicStates[1])],
      ['Sustentaciones programadas', count(academicStates[2])],
      ['Resultados registrados', count(academicStates[3])],
    ],
  };
  const groups = [...states, ...academicStates].map(state => [state, count(state)]).filter(([, total]) => total > 0);
  const recent = list.slice().reverse().slice(0, 5);
  main.innerHTML = `
    <section class="dash-heading">
      <div><h1 tabindex="-1">Panel de ${role}</h1><p>Resumen de expedientes y su estado actual.</p></div>
      <button id="open-records">Ver expedientes</button>
    </section>
    <div class="tiles dash-tiles">
      ${[['Total de expedientes', list.length], ...indicators[role]].map(([label, total]) =>
        '<div class="tile"><span>' + label + '</span><b>' + total + '</b></div>'
      ).join('')}
    </div>
    <div class="dash-content">
      <section class="panel"><h2>Expedientes por estado</h2>
        ${groups.length ? '<ul class="state-chart">' + groups.map(([state, total]) =>
          '<li><div><span>' + state + '</span><strong>' + total + '</strong></div><progress aria-label="' + state + '" value="' + total + '" max="' + list.length + '"></progress></li>'
        ).join('') + '</ul>' : '<p>Aún no hay expedientes para este perfil.</p>'}
      </section>
      <section class="panel"><h2>Expedientes recientes</h2>
        ${recent.length ? '<ul class="dash-recent">' + recent.map(record =>
          '<li><div><strong>' + escapeHtml(record.title) + '</strong><small>' + escapeHtml(record.id) + ' · ' + escapeHtml(record.state) + '</small></div><button class="secondary" data-expediente="' + escapeHtml(record.id) + '">Ver detalle</button></li>'
        ).join('') + '</ul>' : '<p>' + (role === 'Estudiante' ? 'Cuando envíes tu primer expediente, aparecerá aquí.' : 'Los expedientes que lleguen a tu bandeja aparecerán aquí.') + '</p>'}
      </section>
    </div>`;
  document.querySelector('#open-records').onclick = () => navigate('records');
  bindRows();
}
function paymentState(record) {
  if (record.payment) return record.payment.state;
  return [states[2], states[3], ...academicStates].includes(record.state) ? 'Validado' : 'Pendiente';
}
function table(list) {
  if (!list.length) return '<p class="empty-records">No hay expedientes para mostrar.</p>';
  const secretary = role === 'Secretaría';
  return `<div class="table"><table><thead><tr><th>Expediente</th><th>Título de tesis</th>${secretary ? '<th>Estudiante</th><th>Borrador</th><th>Comprobante</th>' : ''}
    <th>Estado</th><th>Derecho de pago</th><th>Acción</th></tr></thead><tbody>
    ${list.map(record => {
      const id = escapeHtml(record.id);
      const variant = record.state === states[1] || record.state === academicStates[0] ? 'warning' : record.state === states[2] ? 'success' : record.state === states[0] ? 'pending' : 'forwarded';
      const file = (key,label) => record[key] ? '<button class="document-link" data-record="' + id + '" data-document="' + key + '">' + label + '</button>' : 'Sin archivo';
      return `<tr><td><strong class="record-code">${id}</strong></td><td>${escapeHtml(record.title)}</td>
        ${secretary ? '<td>' + escapeHtml(record.student?.name || 'Sin registrar') + '</td><td>' + file('draft','Borrador PDF') + '</td><td>' + file('receipt','Comprobante PDF') + '</td>' : ''}
        <td><span class="badge badge-${variant}">${escapeHtml(record.state)}</span></td><td>${escapeHtml(paymentState(record))}</td>
        <td><button class="${secretary && record.state === states[0] ? '' : 'secondary'}" data-expediente="${id}">${secretary && record.state === states[0] ? 'Revisar' : 'Ver detalle'}</button></td></tr>`;
    }).join('')}</tbody></table></div>`;
}
function bindRows() {
  main.querySelectorAll('[data-expediente]').forEach(button => button.onclick = () => { page = 'records'; selected = button.dataset.expediente; render(); });
}
function form(entry) {
  const destination = entry?.state === academicStates[0] ? 'Asesoría' : 'Secretaría';
  const preservePayment = destination === 'Asesoría' || (entry && paymentState(entry) === 'Validado');
  const input = (name,label,value,limit) => '<label>' + label + '<input name="' + name + '" required maxlength="' + limit + '" value="' + escapeHtml(value || '') + '"></label>';
  const receiptField = preservePayment ? '<p>Se conserva el comprobante validado por Secretaría.</p>' : `
    <fieldset><legend>Derecho de pago</legend>
      ${input('operation','Número de operación o recibo',entry?.payment?.operation,60)}
      <label>Fecha de pago<input type="date" name="paid" max="${todayInPeru()}" required value="${escapeHtml(entry?.payment?.paid || '')}"></label>
      <label>Monto pagado (S/)<input type="number" name="amount" min="0.01" max="999999.99" step="0.01" required value="${escapeHtml(entry?.payment?.amount || '')}"></label>
      <label>Comprobante en PDF<input type="file" name="receipt" required accept=".pdf,application/pdf"></label>
    </fieldset>`;
  return '<form id="upload">' + input('student','Nombres y apellidos',entry?.student?.name,140)
    + input('code','Código universitario',entry?.student?.code,30)
    + input('title','Título de la tesis',entry?.title,180)
    + '<label>Borrador en PDF<input type="file" name="draft" required accept=".pdf,application/pdf"></label>'
    + receiptField + '<p>Hasta 750 KB por documento.</p><button>Enviar a ' + destination + '</button><p id="form-error" class="error" role="alert"></p></form>';
}
function read(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({name:file.name, data:reader.result.split(',')[1]});
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
function bindForm(entry) {
  const form = document.querySelector('#upload');
  form.onsubmit = async submit => {
    submit.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const data = new FormData(form);
      const title = data.get('title').trim();
      const files = [data.get('draft')];
      if (data.has('receipt')) files.push(data.get('receipt'));
      const student = {name:data.get('student').trim(),code:data.get('code').trim()};
      if (!title || !student.name || !student.code) throw new Error('Completa tus datos y el título de la tesis.');
      const paymentDetails = data.has('receipt') ? {operation:data.get('operation').trim(),paid:data.get('paid'),amount:Number(data.get('amount'))} : null;
      if (paymentDetails && (!paymentDetails.operation || !paymentDetails.paid || paymentDetails.paid > todayInPeru() || !Number.isFinite(paymentDetails.amount) || paymentDetails.amount <= 0)) {
        throw new Error('Revisa el número de operación, el monto y la fecha del pago.');
      }
      for (const file of files) {
        if (file.size > 750 * 1024 || !file.name.toLowerCase().endsWith('.pdf') || await file.slice(0,5).text() !== '%PDF-') throw new Error('Adjunta los PDF solicitados, de hasta 750 KB cada uno.');
      }
      const [draft, newReceipt] = await Promise.all(files.map(read));
      const list = records();
      const current = list.find(record => record.id === entry?.id);
      if (entry && ![states[1], academicStates[0]].includes(current?.state)) throw new Error('El expediente cambió de estado. Vuelve a abrirlo.');
      const id = entry?.id || 'TESIS-' + crypto.randomUUID().slice(0,8).toUpperCase();
      const receipt = newReceipt || current.receipt;
      const payment = newReceipt ? {state:'Pendiente', ...paymentDetails} : {state:paymentState(current), ...current.payment};
      const priorDrafts = current?.draft ? [...(current.priorDrafts || []),{version:current.version || 1,file:current.draft}] : [];
      const record = {...current,id,title,student,priorDrafts,draft,receipt,payment,received:current?.received || todayInPeru(),version:(current?.version || (current ? 1 : 0)) + 1,state:current?.state === academicStates[0] ? states[3] : states[0],history:[...(current?.history || []), event(current ? 'Corrección reenviada' : 'Expediente enviado')]};
      await save([...list.filter(item => item.id !== id), record]);
      selected = id;
      render();
    } catch (error) {
      document.querySelector('#form-error').textContent = error.name === 'QuotaExceededError' ? 'El navegador se quedó sin espacio para guardar los documentos.' : error.message || 'No se pudieron leer los archivos.';
    } finally { button.disabled = false; }
  };
}
function download(doc) {
  const bytes = Uint8Array.from(atob(doc.data), character => character.charCodeAt(0));
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([bytes], {type:'application/pdf'}));
  link.download = doc.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function detail(entry) {
  const pending = role === 'Secretaría' && entry.state === states[0];
  const validated = role === 'Secretaría' && entry.state === states[2];
  const correction = role === 'Estudiante' && [states[1], academicStates[0]].includes(entry.state);
  const payment = paymentState(entry);
  const paymentInfo = entry.payment?.operation ? '<p>Operación: <strong>' + escapeHtml(entry.payment.operation) + '</strong> · Fecha: ' + escapeHtml(entry.payment.paid) + ' · Monto: ' + soles(entry.payment.amount) + '</p>' : '';
  const intake = '<section class="panel"><h2>Recepción del expediente</h2><p>Estudiante: ' + escapeHtml(entry.student?.name || 'Sin registrar') + ' · Código: ' + escapeHtml(entry.student?.code || 'Sin registrar') + '</p><p>Recepción: ' + escapeHtml(entry.received || entry.history?.[0]?.at || 'Sin registrar') + ' · Versión del borrador: ' + (entry.version || 1) + '</p></section>';
  const routing = entry.routing ? '<section class="panel"><h2>Derivación</h2><p>Destino: Asesoría · Referencia: ' + escapeHtml(entry.routing.reference) + ' · Fecha: ' + escapeHtml(entry.routing.at) + '</p>' + (entry.routing.note ? '<p>' + escapeHtml(entry.routing.note) + '</p>' : '') + '</section>' : '';
  const paymentPanel = '<section class="panel"><h2>Derecho de pago</h2><p>Estado del comprobante: <span class="badge">' + escapeHtml(payment) + '</span></p>' + paymentInfo + '<button id="receipt">Descargar comprobante</button>' +
    (pending && payment !== 'Validado' ? '<div class="actions"><button id="approve-payment">Validar pago</button><button id="observe-payment" class="secondary">Observar pago</button></div><label>Motivo de observación del pago<textarea id="payment-note" maxlength="600"></textarea></label><p class="error" id="payment-error" role="alert"></p>' : '') + '</section>';
  main.innerHTML = '<button id="back" class="secondary">Volver a expedientes</button><h1>' + escapeHtml(entry.title) + '</h1><p>' + escapeHtml(entry.id) + ' · <span class="badge">' + escapeHtml(entry.state) + '</span></p>' + intake + '<section class="panel"><h2>Documentos enviados</h2><div class="actions"><button id="draft">Descargar borrador</button></div></section>' + paymentPanel +
    (pending || validated ? '<section class="panel"><h2>Decisión de Secretaría</h2>' + (pending ? '<label>Motivo de observación<textarea id="note" maxlength="600"></textarea></label><div class="actions"><button id="observe" class="secondary">Devolver con observaciones</button><button id="validate">Validar borrador y expediente</button></div>' : '<label>Referencia de derivación<input id="route-reference" maxlength="80"></label><label>Indicaciones para Asesoría<textarea id="route-note" maxlength="600"></textarea></label><button id="transfer">Derivar a Asesoría</button>') + '<p id="decision-error" class="error" role="alert"></p></section>' : '') +
    routing + '<section class="panel"><h2>Historial</h2><ol class="history">' + entry.history.map(item => '<li><strong>' + escapeHtml(item.label) + '</strong> · ' + escapeHtml(item.at) + (item.review ? '<br>Versión ' + escapeHtml(item.review.version) + ' · ' + escapeHtml(item.review.section) : '') + (item.note ? '<br>' + escapeHtml(item.note) : '') + '</li>').join('') + '</ol></section>' +
    (correction ? '<section class="panel"><h2>Enviar corrección</h2>' + form(entry) + '</section>' : '');
  document.querySelector('#back').onclick = () => { selected = ''; render(); };
  document.querySelector('#draft').onclick = () => download(entry.draft);
  document.querySelector('#receipt').onclick = () => download(entry.receipt);
  async function move(state,label,note = '', updatedPayment, derivation, review, hearing) {
    const list = records();
    const current = list.find(record => record.id === entry.id);
    if (!current || current.state !== entry.state) return render();
    current.state = state;
    if (updatedPayment) current.payment = {...current.payment,state:updatedPayment};
    if (derivation) current.routing = derivation;
    if (hearing) current.hearing = {...current.hearing,...hearing};
    const action = event(label,note);
    if (review) action.review = review;
    current.history.push(action);
    try {
      await save(list);
      render();
    } catch (error) {
      document.querySelector('#database-status').textContent = error.message;
    }
  }
  if (pending && payment !== 'Validado') {
    document.querySelector('#approve-payment').onclick = () => move(states[0], 'Secretaría validó el derecho de pago', '', 'Validado');
    document.querySelector('#observe-payment').onclick = () => {
      const note = document.querySelector('#payment-note').value.trim();
      if (!note) {
        document.querySelector('#payment-error').textContent = 'Escribe por qué se observó el comprobante.';
        return;
      }
      move(states[1], 'Secretaría observó el derecho de pago', note, 'Observado');
    };
  }
  if (pending) {
    document.querySelector('#observe').onclick = () => {
      const note = document.querySelector('#note').value.trim();
      if (!note) { document.querySelector('#decision-error').textContent = 'Escribe el motivo de la observación.'; return; }
      move(states[1], 'Secretaría devolvió el expediente', note);
    };
    document.querySelector('#validate').onclick = () => {
      if (paymentState(records().find(record => record.id === entry.id) || entry) !== 'Validado') {
        document.querySelector('#decision-error').textContent = 'Valida primero el derecho de pago.';
        return;
      }
      move(states[2], 'Secretaría validó el borrador y el expediente');
    };
  }
  if (validated) document.querySelector('#transfer').onclick = () => {
    const reference = document.querySelector('#route-reference').value.trim() || entry.id;
    const note = document.querySelector('#route-note').value.trim();
    move(states[3], 'Secretaría derivó el expediente a Asesoría', reference + (note ? ' · ' + note : ''), undefined, {reference,note,at:todayInPeru()});
  };
  if (correction) bindForm(entry);
  if (role === 'Asesoría' && entry.state === states[3]) {
    decision(adviserReviewFields(), (data, action) => {
      const review = adviserReview(data, action, entry);
      const observed = review.outcome === 'Observado';
      return move(academicStates[observed ? 0 : 1], observed ? 'Asesoría devolvió el expediente' : 'Asesoría dio su conformidad', review.note, undefined, undefined, review);
    });
  }
  if (entry.priorDrafts?.length) {
    main.insertAdjacentHTML('beforeend','<section class="panel"><h2>Versiones anteriores del borrador</h2><div class="actions">' +
      entry.priorDrafts.map(({version},index) => '<button class="secondary" data-draft-version="' + index + '">Descargar versión ' + escapeHtml(version) + '</button>').join('') +
      '</div></section>');
    main.querySelectorAll('[data-draft-version]').forEach(button => button.onclick = () => download(entry.priorDrafts[Number(button.dataset.draftVersion)].file));
  }
  if (entry.approvals) {
    main.insertAdjacentHTML('beforeend','<section class="panel"><h2>Trámites aprobados</h2><ul class="history">' +
      Object.values(entry.approvals).map(item => '<li>' + escapeHtml(item.label) + ' · ' + escapeHtml(item.value) + ' · ' + escapeHtml(item.procedure) + '</li>').join('') +
      '</ul></section>');
  }
  renderJurySummary(entry);
  if (role === 'Jurado') bindJuryDecision(entry, decision, move);

  function decision(fields, apply) {
    main.insertAdjacentHTML('beforeend', '<section class="panel"><h2>Decisión de ' + role + '</h2><form id="academic-decision">' + fields + '<p class="error" role="alert"></p></form></section>');
    const form = document.querySelector('#academic-decision');
    form.onsubmit = async event => {
      event.preventDefault();
      if (event.submitter) event.submitter.disabled = true;
      try {
        await apply(new FormData(form), event.submitter?.value);
      } catch (error) {
        form.querySelector('.error').textContent = error.message;
      } finally {
        if (event.submitter) event.submitter.disabled = false;
      }
    };
  }
}
loadDatabase().then(() => {
  render();
  offerLocalImport();
}).catch(error => {
  main.textContent = error.message;
});
