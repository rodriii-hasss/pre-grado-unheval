import {mkdir, readFile, writeFile} from 'node:fs/promises';
const types = {'index.html':'text/html','style.css':'text/css','app.js':'text/javascript','storage.js':'text/javascript','funding.js':'text/javascript','monitoring.js':'text/javascript','jornadas.js':'text/javascript','publicaciones.js':'text/javascript','secretaria.js':'text/javascript','estudiante.js':'text/javascript','asesoria.js':'text/javascript','jurado.js':'text/javascript','investigacion.js':'text/javascript','servicios.js':'text/javascript','piloto.html':'text/html','piloto.js':'text/javascript'};
const assets = Object.fromEntries(await Promise.all(Object.entries(types).map(async ([name,type]) =>
  ['/' + name, {type, body:await readFile('frontend/' + name,'utf8')}]
)));
for (const name of ['book-mark.webp','psicologia-unheval.webp','campus-unheval.webp','psicologia-emblema.webp','panel-fachada.webp']) {
  assets['/' + name] = {type:'image/webp', base64:(await readFile('frontend/' + name)).toString('base64')};
}
assets['/'] = assets['/index.html'];
await mkdir('dist/server',{recursive:true});
await writeFile('dist/server/index.js','const assets = ' + JSON.stringify(assets) + ';\n' + await readFile('backend/worker/piloto.js','utf8') + '\n' + await readFile('backend/worker/index.js','utf8'));
