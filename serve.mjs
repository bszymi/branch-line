// Tiny static server for local play: npm start, then open http://localhost:5199
// It listens on this computer only, and hands out the game's own files and nothing else in the folder.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url)), port = Number(process.env.PORT) || 5199;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const served = ['index.html', 'js', 'css', 'vendor'];
// The browser is told to accept nothing from anywhere else: no other scripts, no connections, no framing.
const headers = {
  'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cross-origin-opener-policy': 'same-origin',
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};
createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = normalize(join(root, path === '/' ? 'index.html' : path)), [top, ...rest] = file.slice(root.length).split(sep);
    if (!file.startsWith(root) || !served.includes(top) || rest.some(p => p.startsWith('.')) || !types[extname(file)] || !['GET', 'HEAD'].includes(req.method)) throw 0;
    const body = await readFile(file);
    res.writeHead(200, { ...headers, 'content-type': `${types[extname(file)]}; charset=utf-8` }).end(body);
  } catch { res.writeHead(404, headers).end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`Branch Line is running at http://localhost:${port}`));
