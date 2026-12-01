const pilotRoles = new Set(['estudiante','secretaria','asesoria','jurado']);
class PilotError extends Error {
  constructor(status,message) { super(message); this.status = status; }
}
const pilotFail = (status,message) => { throw new PilotError(status,message); };
const cleanEmail = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const pilotText = (value,max) => typeof value === 'string' && value.trim().length <= max ? value.trim() : '';
const pilotNow = () => new Date().toISOString();

async function pilotIdentity(request,env) {
  const email = cleanEmail(request.headers.get('oai-authenticated-user-email'));
  if (!request.headers.get('oai-authenticated-user-id') || !email) pilotFail(401,'Inicia sesión en el sitio para continuar.');
  if (email === cleanEmail(env.PILOT_ADMIN_EMAIL)) return {email,role:'admin'};
  const record = await env.DB.prepare('SELECT role FROM pilot_users WHERE email = ? AND enabled = 1').bind(email).first();
  if (!record) pilotFail(403,'Esta cuenta aún no está habilitada para el espacio piloto.');
  return {email,role:record.role};
}
async function pilotBody(request,url,max=6000) {
  if (request.headers.get('Origin') !== url.origin) pilotFail(403,'Origen no autorizado.');
  if (Number(request.headers.get('Content-Length')) > max) pilotFail(413,'El envío supera el límite.');
  const raw = await request.text();
  if (raw.length > max) pilotFail(413,'El envío supera el límite.');
  try { return JSON.parse(raw) || {}; } catch { return pilotFail(400,'Datos inválidos.'); }
}
const pilotCaseColumns = 'id,student,title,adviser,jury,state,revision,updated_at';
const pilotAccess = {
  estudiante:'student = ?', asesoria:"adviser = ? AND state IN ('En asesoría','Observado por Asesoría','Para jurado','Cerrado')", jurado:"jury = ? AND state IN ('Para jurado','Cerrado')", admin:'1 = 1', secretaria:'1 = 1',
};
function pilotScope(identity) {
  return [pilotAccess[identity.role], ['admin','secretaria'].includes(identity.role) ? [] : [identity.email]];
}
async function pilotApi(request,env,url) {
  const who = await pilotIdentity(request,env);
  const db = env.DB;
  const path = url.pathname.slice('/api/pilot/'.length);
  if (path === 'me' && request.method === 'GET') return json(who);
  if (path === 'alerts' && request.method === 'GET') {
    if (!['admin','secretaria'].includes(who.role)) pilotFail(403,'La bitácora de alertas corresponde a Secretaría y Administración.');
    const {results} = await db.prepare('SELECT case_id,recipient,created_at FROM pilot_jury_alerts ORDER BY created_at DESC,case_id LIMIT 150').bind().all();
    return json(results.map(row => ({
      ...row,channel:'Correo',status:'Simulada',subject:'Tesis pendiente de revisión',
      message:'Tiene un expediente asignado para revisión en Pre-Grado UNHEVAL. Ingrese al panel de Jurado para consultar el expediente y registrar su evaluación.',
    })));
  }
  if (path === 'users') {
    if (who.role !== 'admin') pilotFail(403,'Solo Administración gestiona las cuentas.');
    if (request.method === 'GET') {
      const {results} = await db.prepare('SELECT email,role,enabled FROM pilot_users ORDER BY email').bind().all();
      return json(results);
    }
    if (request.method === 'PUT') {
      const data = await pilotBody(request,url);
      const email = cleanEmail(data.email);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || email === who.email || !pilotRoles.has(data.role) || typeof data.enabled !== 'boolean') {
        pilotFail(400,'Revisa el correo, el rol y el estado de la cuenta.');
      }
      await db.prepare('INSERT INTO pilot_users VALUES (?,?,?) ON CONFLICT(email) DO UPDATE SET role=excluded.role,enabled=excluded.enabled')
        .bind(email,data.role,Number(data.enabled)).run();
      return json({ok:true});
    }
  }
  const [scope,args] = pilotScope(who);
  if (path === 'cases' && request.method === 'GET') {
    const {results} = await db.prepare('SELECT ' + pilotCaseColumns + ' FROM pilot_cases WHERE ' + scope + ' ORDER BY updated_at DESC LIMIT 150').bind(...args).all();
    return json(results);
  }
  if (path === 'cases' && request.method === 'POST') {
    if (who.role !== 'estudiante') pilotFail(403,'Esta acción corresponde a Estudiante.');
    const {title} = await pilotBody(request,url);
    const valid = pilotText(title,180);
    if (!valid) pilotFail(400,'Escribe el título de la tesis.');
    const id = crypto.randomUUID();
    await db.prepare('INSERT INTO pilot_cases (id,student,title,state,actor,note,updated_at) VALUES (?,?,?,?,?,?,?)')
      .bind(id,who.email,valid,'Recibido',who.email,'Expediente creado',pilotNow()).run();
    return json({id},201);
  }
  const route = path.match(/^cases\/([a-f0-9-]{36})(?:\/(assign|decision|documents)(?:\/([a-f0-9-]{36}))?)?$/);
  if (!route) return json({error:'Ruta no disponible.'},404);
  const [,id,action,documentId] = route;
  const record = await db.prepare('SELECT ' + pilotCaseColumns + ' FROM pilot_cases WHERE id = ? AND ' + scope).bind(id,...args).first();
  if (!record) pilotFail(404,'Expediente no disponible.');
  if (!action && request.method === 'GET') {
    const [history,documents] = await db.batch([
      db.prepare('SELECT actor,state,note,at FROM pilot_events WHERE case_id=? ORDER BY id DESC').bind(id),
      db.prepare('SELECT id,kind,name,at FROM pilot_documents WHERE case_id=? ORDER BY at DESC').bind(id),
    ]);
    return json({record,history:history.results,documents:documents.results});
  }
  if (action === 'documents' && documentId && request.method === 'GET') {
    const doc = await db.prepare('SELECT name,bytes FROM pilot_documents WHERE id=? AND case_id=?').bind(documentId,id).first();
    if (!doc) pilotFail(404,'Documento no disponible.');
    return new Response(Uint8Array.from(atob(doc.bytes), ch => ch.charCodeAt(0)),{headers:{
      'Cache-Control':'no-store','Content-Type':'application/pdf','X-Content-Type-Options':'nosniff',
      'Content-Disposition':"attachment; filename*=UTF-8''" + encodeURIComponent(doc.name).replace(/'/g,'%27'),
    }});
  }
  if (action === 'documents' && !documentId && request.method === 'POST') {
    const data = await pilotBody(request,url,1100000);
    const name = pilotText(data.name,180);
    const {kind,bytes} = data;
    const isStudent = who.role === 'estudiante' && ['Recibido','Observado','Observado por Asesoría'].includes(record.state) && ['Borrador','Comprobante'].includes(kind);
    const isJury = who.role === 'jurado' && record.state === 'Para jurado' && kind === 'Acta';
    if (!isStudent && !isJury) pilotFail(403,'No puedes adjuntar ese documento en esta etapa.');
    if (!/\.pdf$/i.test(name) || typeof bytes !== 'string' || bytes.length > 1024000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(bytes)) pilotFail(400,'Adjunta un PDF de hasta 750 KB.');
    let decoded;
    try { decoded = atob(bytes); } catch { pilotFail(400,'Archivo inválido.'); }
    if (!decoded.startsWith('%PDF-')) pilotFail(400,'El archivo debe ser PDF.');
    const at = pilotNow();
    const result = await db.batch([
      db.prepare('INSERT INTO pilot_documents SELECT ?,id,?,?,?,? FROM pilot_cases WHERE id=? AND revision=? AND ' + scope)
        .bind(crypto.randomUUID(),kind,name,bytes,at,id,record.revision,...args),
      db.prepare('UPDATE pilot_cases SET revision=revision+1,actor=?,note=?,updated_at=? WHERE id=? AND revision=? AND ' + scope)
        .bind(who.email,'Documento adjunto: '+kind,at,id,record.revision,...args),
    ]);
    if (!result[0].meta.changes) pilotFail(409,'El expediente cambió. Actualiza y vuelve a intentar.');
    return json({ok:true},201);
  }
  if (action === 'assign' && request.method === 'PUT') {
    if (!['admin','secretaria'].includes(who.role)) pilotFail(403,'La asignación corresponde a Administración o Secretaría.');
    const data = await pilotBody(request,url);
    const adviser = cleanEmail(data.adviser);
    const jury = cleanEmail(data.jury);
    for (const [email,role] of [[adviser,'asesoria'],[jury,'jurado']]) {
      if (!email) continue;
      const enabled = await db.prepare('SELECT 1 AS ok FROM pilot_users WHERE email=? AND role=? AND enabled=1').bind(email,role).first();
      if (!enabled) pilotFail(400,'La cuenta asignada debe estar habilitada con el rol correspondiente.');
    }
    const result = await db.prepare('UPDATE pilot_cases SET adviser=?,jury=?,actor=?,note=?,updated_at=?,revision=revision+1 WHERE id=? AND revision=?')
      .bind(adviser || null,jury || null,who.email,'Asignaciones actualizadas',pilotNow(),id,record.revision).run();
    if (!result.meta.changes) pilotFail(409,'El expediente cambió. Actualiza y vuelve a intentar.');
    return json({ok:true});
  }
  if (action === 'decision' && request.method === 'PUT') {
    const data = await pilotBody(request,url);
    const note = pilotText(data.note,900);
    const transitions = {
      estudiante:{Observado:['Recibido'],'Observado por Asesoría':['En asesoría']},secretaria:{Recibido:['Observado','En asesoría']},
      asesoria:{'En asesoría':['Observado por Asesoría','Para jurado']},jurado:{'Para jurado':['Cerrado']},
    };
    if (!transitions[who.role]?.[record.state]?.includes(data.state) || !note) pilotFail(400,'La decisión no corresponde a esta etapa o falta el sustento.');
    if (data.state === 'En asesoría' && !record.adviser) pilotFail(400,'Asigna un asesor antes de derivar.');
    if (data.state === 'Para jurado' && !record.jury) pilotFail(400,'Solicita la asignación de jurado antes de continuar.');
    if (['En asesoría','Cerrado'].includes(data.state)) {
      const {results} = await db.prepare('SELECT DISTINCT kind FROM pilot_documents WHERE case_id=?').bind(id).all();
      const kinds = new Set(results.map(item => item.kind));
      if (data.state === 'Cerrado' ? !kinds.has('Acta') : !kinds.has('Borrador') || !kinds.has('Comprobante')) pilotFail(400,'Adjunta los documentos requeridos para esta etapa.');
    }
    const result = await db.prepare('UPDATE pilot_cases SET state=?,actor=?,note=?,updated_at=?,revision=revision+1 WHERE id=? AND revision=? AND ' + scope)
      .bind(data.state,who.email,note,pilotNow(),id,record.revision,...args).run();
    if (!result.meta.changes) pilotFail(409,'El expediente cambió. Actualiza y vuelve a intentar.');
    return json({ok:true});
  }
  return json({error:'Acción no disponible.'},405);
}
