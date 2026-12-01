import {mkdirSync,readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import worker from '../dist/server/index.js';

const port = Number(process.env.PREGRADO_PORT || 8000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PREGRADO_PORT debe ser un puerto válido.');
const host = '127.0.0.1:' + port;
const origin = 'http://' + host;
const admin = 'admin@local.test';
const account = (process.env.PREGRADO_LOCAL_ACCOUNT || admin).trim().toLowerCase();
if (!/^[^\s@]+@local\.test$/.test(account)) throw new Error('Usa una cuenta de prueba @local.test.');

mkdirSync('base-de-datos/data',{recursive:true});
const sqlite = new DatabaseSync('base-de-datos/data/pregrado.sqlite');
sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000');
sqlite.exec('CREATE TABLE IF NOT EXISTS local_migrations (tag TEXT PRIMARY KEY)');
function transaction(apply) {
  sqlite.exec('BEGIN IMMEDIATE');
  try {
    const result = apply();
    sqlite.exec('COMMIT');
    return result;
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  }
}
const journal = JSON.parse(readFileSync('base-de-datos/migraciones/meta/_journal.json','utf8'));
for (const {tag} of journal.entries) {
  transaction(() => {
    if (sqlite.prepare('SELECT 1 FROM local_migrations WHERE tag = ?').get(tag)) return;
    sqlite.exec(readFileSync('base-de-datos/migraciones/' + tag + '.sql','utf8'));
    sqlite.prepare('INSERT INTO local_migrations VALUES (?)').run(tag);
  });
}

const DB = {
  prepare(sql) {
    return {
      bind(...params) {
        const stmt = sqlite.prepare(sql);
        const all = () => ({results:stmt.all(...params)});
        const run = () => ({meta:stmt.run(...params)});
        return {
          first:() => stmt.get(...params),
          all,run,
          execute:() => stmt.columns().length ? all() : run(),
        };
      },
    };
  },
  batch(statements) { return transaction(() => statements.map(statement => statement.execute())); },
};

const server = createServer(async (req,res) => {
  try {
    if (req.headers.host !== host || !req.url?.startsWith('/') || req.url.startsWith('//')) {
      res.writeHead(403).end('Abre el proyecto desde ' + origin);
      return;
    }
    const method = req.method || 'GET';
    if (!['GET','HEAD','POST','PUT'].includes(method)) {
      res.writeHead(405).end();
      return;
    }
    const headers = new Headers();
    for (const name of ['origin','content-type','content-length']) {
      if (typeof req.headers[name] === 'string') headers.set(name,req.headers[name]);
    }
    // Estas identidades solo se inyectan en el servidor de desarrollo local.
    headers.set('oai-authenticated-user-id','pregrado-local');
    headers.set('oai-authenticated-user-email',account);
    const request = new Request(origin + req.url,{method,headers,
      ...(['POST','PUT'].includes(method) ? {body:req,duplex:'half'} : {}),
    });
    const response = await worker.fetch(request,{DB,PILOT_ADMIN_EMAIL:admin});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error);
    if (!res.headersSent) res.writeHead(500);
    res.end('Error del servidor local.');
  }
});
server.listen(port,'127.0.0.1',() => {
  console.log('Pre-Grado: ' + origin);
  console.log('Piloto: ' + origin + '/piloto.html (' + account + ')');
  console.log('SQLite: base-de-datos/data/pregrado.sqlite');
});
