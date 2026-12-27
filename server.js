// Local or self-hosted server. Vercel does not use this file.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import ask from './api/ask.js';
const files = {
  '/': ['index.html', 'text/html'], '/setup.html': ['setup.html', 'text/html'],
  '/qrcode.js': ['qrcode.js', 'text/javascript'], '/icon.svg': ['icon.svg', 'image/svg+xml'],
};
http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (path === '/api/ask') return ask(req, res);
  const f = files[path];
  if (!f) { res.statusCode = 404; return res.end('Not found'); }
  res.setHeader('Content-Type', f[1] + '; charset=utf-8');
  res.end(await readFile(new URL('./public/' + f[0], import.meta.url)));
}).listen(process.env.PORT || 3000, () => console.log('Lens Ask on port', process.env.PORT || 3000));
