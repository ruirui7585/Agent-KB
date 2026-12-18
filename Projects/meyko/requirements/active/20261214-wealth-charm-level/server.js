const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT_DIR = __dirname;
const ANNOTATIONS_FILE = path.join(ROOT_DIR, 'annotations.json');
const PORT = Number(process.env.PORT) || 4403;
const IS_READONLY = process.env.VERCEL === '1' || process.env.PROTOTYPE_READONLY === '1';

function readAnnotations() {
  try {
    if (!fs.existsSync(ANNOTATIONS_FILE)) return {};
    return JSON.parse(fs.readFileSync(ANNOTATIONS_FILE, 'utf8'));
  } catch (_err) {
    return {};
  }
}

function writeAnnotations(data) {
  fs.writeFileSync(ANNOTATIONS_FILE, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
};

const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
  const pathname = decodeURIComponent(parsedUrl.pathname);

  if (pathname === '/api/annotations' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(readAnnotations()));
    return;
  }

  if (pathname === '/api/annotations' && req.method === 'POST') {
    if (IS_READONLY) {
      res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Read-only environment' }));
      return;
    }
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 2 * 1024 * 1024) req.destroy();
    });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body || '{}');
        writeAnnotations(parsed && typeof parsed === 'object' ? parsed : {});
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, savedAt: new Date().toISOString() }));
      } catch (_err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
      }
    });
    return;
  }

  const relPath = pathname === '/' ? '/tapd-prd.html' : pathname;
  const safePath = path.normalize(path.join(ROOT_DIR, relPath));
  if (!safePath.startsWith(ROOT_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(safePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(safePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(safePath).pipe(res);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`MEYKO Wealth & Charm Level TAPD PRD running at http://127.0.0.1:${PORT}/`);
});
