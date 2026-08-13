// Dev-only static server that also accepts screenshots back from the page.
// Used to eyeball rendering while iterating. Not part of the shipped game.
//
//   node tools/shotserver.mjs [port]

import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SHOTS = join(ROOT, 'tools', 'shots');
const PORT = Number(process.argv[2] || 5544);

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

await mkdir(SHOTS, { recursive: true });

createServer(async (req, res) => {
  if (req.method === 'POST' && req.url.startsWith('/__shot/')) {
    const name = req.url.slice(8).replace(/[^\w.-]/g, '_');
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks).toString('utf8');
    const b64 = body.replace(/^data:image\/\w+;base64,/, '');
    await writeFile(join(SHOTS, name), Buffer.from(b64, 'base64'));
    res.writeHead(200, { 'access-control-allow-origin': '*' });
    res.end('ok');
    console.log('saved', name);
    return;
  }

  let path = decodeURIComponent(req.url.split('?')[0]);
  if (path === '/') path = '/index.html';
  const file = join(ROOT, normalize(path).replace(/^(\.\.[/\\])+/, ''));
  try {
    const data = await readFile(file);
    res.writeHead(200, {
      'content-type': MIME[extname(file)] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
}).listen(PORT, () => console.log(`dev server on http://localhost:${PORT}`));
