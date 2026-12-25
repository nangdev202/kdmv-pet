// Tiny local server for the demo. It strips TypeScript types on the fly, so there is no build step.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const roots = { '/three/': resolve(here, '../../node_modules/three'), '/': resolve(here) };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.ts': 'text/javascript' };

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost').pathname;
    const [prefix, root] = Object.entries(roots).find(([p]) => url.startsWith(p));
    const file = resolve(root, url.slice(prefix.length) || 'demo.html');
    if (!file.startsWith(root + sep) || !types[extname(file)]) throw new Error('not served');
    let body = await readFile(file, 'utf8');
    if (extname(file) === '.ts') body = stripTypeScriptTypes(body);
    response.writeHead(200, { 'content-type': `${types[extname(file)]}; charset=utf-8` }).end(body);
  } catch {
    response.writeHead(404).end('Not found');
  }
});
server.listen(Number(process.env.PORT) || 8123, '127.0.0.1', () => {
  console.log(`Behavior demo: http://127.0.0.1:${server.address().port}`);
});
