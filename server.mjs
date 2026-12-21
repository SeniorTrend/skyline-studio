import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readBrowserModule } from './scripts/browserModules.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${port}`);
    let relPath = decodeURIComponent(reqUrl.pathname);
    if (relPath === '/ribbon' || relPath === '/ribbon/') {
      res.writeHead(302, { Location: `/ribbon.html${reqUrl.search || ''}` });
      res.end();
      return;
    }
    if (relPath === '/') relPath = '/index.html';

    const resolved = path.resolve(__dirname, `.${relPath}`);
    if (!resolved.startsWith(__dirname + path.sep) && resolved !== __dirname) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    const data = ext === '.js' ? await readBrowserModule(resolved) : await fs.readFile(resolved);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

function getLanUrls() {
  const urls = [];
  const nets = os.networkInterfaces();
  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const net of entries) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push(`http://${net.address}:${port}`);
      }
    }
  }
  return urls;
}

server.listen(port, host, () => {
  console.log(`Skyline Studio listening on ${host}:${port}`);
  console.log(`  Local:   http://127.0.0.1:${port}`);
  const lanUrls = getLanUrls();
  if (lanUrls.length > 0) {
    for (const url of lanUrls) {
      console.log(`  Network: ${url}`);
    }
  } else {
    console.log('  Network: (no non-internal IPv4 interface detected)');
  }
});
