// Kleine webserver op de repo-map voor de tests (zoals GitHub Pages: map -> index.html, juiste content-types).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const SOORTEN = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.zip': 'application/zip',
};

export async function startWebserver(map) {
  const server = createServer(async (req, res) => {
    const pad = path.join(map, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!pad.startsWith(map)) { res.writeHead(403).end(); return; }
    try {
      const isMap = (await stat(pad)).isDirectory();
      if (isMap && !req.url.split('?')[0].endsWith('/')) {
        // Zoals GitHub Pages: /app -> /app/
        res.writeHead(301, { location: req.url.replace(/(\?|$)/, '/$1') }).end();
        return;
      }
      const doel = isMap ? path.join(pad, 'index.html') : pad;
      const inhoud = await readFile(doel);
      res.writeHead(200, { 'content-type': SOORTEN[path.extname(doel)] || 'application/octet-stream' }).end(inhoud);
    } catch { res.writeHead(404).end('niet gevonden'); }
  });
  await new Promise((klaar) => server.listen(0, '127.0.0.1', klaar));
  return { server, basis: `http://127.0.0.1:${server.address().port}/` };
}
