const collections = new Set(['unheval-expedientes-v1','unheval-financiamiento-v1','unheval-seguimiento-v1','unheval-jornadas-v1','unheval-publicaciones-v1','unheval-tramites-v1','unheval-laboratorio-v1','unheval-centros-v1','unheval-sabatico-v1']);
const json = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});

async function fetchCollection(request, db, owner, collection, origin) {
  if (request.method === 'GET') {
    const {results} = await db.prepare(`
      SELECT c.revision, p.payload
      FROM demo_collections c JOIN demo_chunks p USING (owner_id, collection, revision)
      WHERE c.owner_id = ? AND c.collection = ? ORDER BY p.position
    `).bind(owner,collection).all();
    return json({revision:results[0]?.revision ?? null,value:results.map(item => item.payload).join('') || null});
  }
  if (request.method !== 'PUT') return json({error:'Método no admitido.'},405);
  if (request.headers.get('Origin') !== origin) return json({error:'Origen no autorizado.'},403);
  const limit = 8 * 1024 * 1024;
  if (Number(request.headers.get('Content-Length')) > limit) return json({error:'Se superó el tamaño permitido para esta sección.'},413);
  const body = await request.text();
  if (new TextEncoder().encode(body).length > limit) return json({error:'Se superó el tamaño permitido para esta sección.'},413);
  let input;
  try { input = JSON.parse(body); } catch { return json({error:'Datos inválidos.'},400); }
  const {revision:expected,value} = input ?? {};
  const valid = collection === 'unheval-financiamiento-v1'
    ? Array.isArray(value?.calls) && Array.isArray(value?.applications)
    : Array.isArray(value);
  if (!valid || (expected !== null && (typeof expected !== 'string' || expected.length !== 36))) return json({error:'Datos inválidos.'},400);

  const payload = JSON.stringify(value).replace(/[\uD800-\uDFFF]/g, unit => '\\u' + unit.charCodeAt(0).toString(16));
  const revision = crypto.randomUUID();
  const change = expected === null
    ? db.prepare('INSERT INTO demo_collections VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(owner,collection,revision)
    : db.prepare('UPDATE demo_collections SET revision = ? WHERE owner_id = ? AND collection = ? AND revision = ?').bind(revision,owner,collection,expected);
  const statements = [change];
  for (let start = 0, position = 0; start < payload.length; start += 200000, position++) {
    statements.push(db.prepare(`
      INSERT INTO demo_chunks (owner_id, collection, revision, position, payload)
      SELECT owner_id, collection, revision, ?, ? FROM demo_collections
      WHERE owner_id = ? AND collection = ? AND revision = ?
    `).bind(position,payload.slice(start,start + 200000),owner,collection,revision));
  }
  statements.push(db.prepare(`
    DELETE FROM demo_chunks WHERE owner_id = ? AND collection = ? AND revision != ?
      AND EXISTS (SELECT 1 FROM demo_collections WHERE owner_id = ? AND collection = ? AND revision = ?)
  `).bind(owner,collection,revision,owner,collection,revision));
  const [result] = await db.batch(statements);
  return result.meta.changes ? json({revision}) : json({error:'Hay cambios de otro navegador. Recarga la página antes de guardar.'},409);
}

export default {
  async fetch(request,env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/pilot/')) {
      try { return await pilotApi(request,env,url); }
      catch (error) {
        if (error instanceof PilotError) return json({error:error.message},error.status);
        console.error('Error de persistencia en piloto',error.name);
        return json({error:'El espacio piloto no está disponible temporalmente.'},503);
      }
    }
    if (url.pathname.startsWith('/api/records/')) {
      const owner = request.headers.get('oai-authenticated-user-id');
      if (!owner) return json({error:'Inicia sesión en el sitio privado.'},401);
      const collection = url.pathname.slice('/api/records/'.length);
      if (!collections.has(collection)) return json({error:'Sección desconocida.'},404);
      try {
        return await fetchCollection(request,env.DB,owner,collection,url.origin);
      } catch (error) {
        console.error(error.message);
        return json({error:'No se pudo acceder a la base de datos.'},503);
      }
    }
    const asset = Object.hasOwn(assets,url.pathname) && assets[url.pathname];
    if (!asset || !['GET','HEAD'].includes(request.method)) return new Response('Página no encontrada',{status:404});
    const body = asset.base64 ? Uint8Array.from(atob(asset.base64), char => char.charCodeAt(0)) : asset.body;
    return new Response(request.method === 'HEAD' ? null : body,{headers:{
      'Content-Type':asset.base64 ? asset.type : asset.type+'; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"default-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'self'",
    }});
  }
};
