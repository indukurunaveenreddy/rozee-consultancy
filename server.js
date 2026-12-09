'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { URL } = require('node:url');
const { createDatabase, getDefaultDataDir } = require('./src/db');
const { createApiHandler } = require('./src/routes');

const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.csv': 'text/csv; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
};

/**
 * Generates a per-request cryptographic CSP nonce.
 * @returns {string}
 */
function generateNonce() {
  return crypto.randomBytes(16).toString('base64');
}

/**
 * Applies baseline security response headers to static and HTML documents.
 * @param {import('node:http').ServerResponse} res
 * @param {string | null} nonce
 */
function setSecurityHeaders(res, nonce) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), geolocation=(), microphone=()'
  );
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Vary', 'Sec-Fetch-Dest, Sec-Fetch-Mode, Sec-Fetch-Site');

  if (nonce) {
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        `script-src 'self' 'nonce-${nonce}' 'report-sample'`,
        "style-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "frame-ancestors 'none'",
        "form-action 'self'",
        "require-trusted-types-for 'script'",
      ].join('; ')
    );
  }
}

/**
 * Resolves a request path cleanly onto PUBLIC_DIR, returning null on traversal.
 * @param {string} pathname
 * @returns {string | null}
 */
function resolveStaticFile(pathname) {
  if (pathname === '/' || pathname === '/index.html') {
    return path.join(PUBLIC_DIR, 'index.html');
  }

  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }

  const relative = decoded.replace(/^[/\\]+/, '');
  const fullPath = path.resolve(PUBLIC_DIR, relative);
  if (fullPath !== PUBLIC_DIR && !fullPath.startsWith(PUBLIC_DIR + path.sep)) {
    return null;
  }
  if (fullPath === PUBLIC_DIR) {
    return null;
  }
  return fullPath;
}

/**
 * Creates the HTTP server and attaches SQLite database + routes.
 * @param {{ dbPath?: string, resumesDir?: string, photosDir?: string, filesDir?: string, directImagesDir?: string }} [options]
 */
function createAppServer(options = {}) {
  const db = createDatabase(options.dbPath);
  const defaultDataDir = getDefaultDataDir();
  const resumesDir =
    options.resumesDir ||
    (options.dbPath === ':memory:'
      ? path.join(os.tmpdir(), 'rozee-test-resumes')
      : path.join(defaultDataDir, 'resumes'));
  const photosDir =
    options.photosDir ||
    (options.dbPath === ':memory:'
      ? path.join(os.tmpdir(), 'rozee-test-photos')
      : path.join(defaultDataDir, 'vacancy-photos'));
  const filesDir =
    options.filesDir ||
    (options.dbPath === ':memory:'
      ? path.join(os.tmpdir(), 'rozee-test-files')
      : path.join(defaultDataDir, 'vacancy-files'));
  const directImagesDir =
    options.directImagesDir ||
    (options.dbPath === ':memory:'
      ? path.join(os.tmpdir(), 'rozee-test-direct-images')
      : path.join(defaultDataDir, 'direct-images'));
  const apiHandler = createApiHandler(db, {
    resumesDir,
    photosDir,
    filesDir,
    directImagesDir,
  });

  const server = http.createServer(async (req, res) => {
    try {
      const parsedUrl = new URL(req.url || '/', 'http://localhost');
      const pathname = parsedUrl.pathname;

      if (pathname === '/healthz' && (req.method === 'GET' || req.method === 'HEAD')) {
        setSecurityHeaders(res, null);
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ ok: true }));
        return;
      }

      if (pathname.startsWith('/api/')) {
        await apiHandler(req, res);
        return;
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, {
          'Content-Type': 'text/plain; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end('Method Not Allowed');
        return;
      }

      const filePath = resolveStaticFile(pathname);
      if (!filePath) {
        res.writeHead(403, {
          'Content-Type': 'text/plain; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end('Forbidden');
        return;
      }

      let stat;
      try {
        stat = fs.statSync(filePath);
      } catch {
        stat = null;
      }

      if (!stat || !stat.isFile()) {
        res.writeHead(404, {
          'Content-Type': 'text/plain; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end('Not Found');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const mimeType = MIME_TYPES[ext] || 'application/octet-stream';

      if (ext === '.html') {
        const nonce = generateNonce();
        const htmlTemplate = fs.readFileSync(filePath, 'utf8');
        const renderedHtml = htmlTemplate.replace(/__CSP_NONCE__/g, nonce);
        setSecurityHeaders(res, nonce);
        res.writeHead(200, {
          'Content-Type': mimeType,
          'Cache-Control': 'no-store',
        });
        if (req.method === 'HEAD') {
          res.end();
        } else {
          res.end(renderedHtml);
        }
        return;
      }

      setSecurityHeaders(res, null);
      res.writeHead(200, {
        'Content-Type': mimeType,
        'Content-Length': String(stat.size),
        'Cache-Control': 'no-cache',
      });
      if (req.method === 'HEAD') {
        res.end();
      } else {
        fs.createReadStream(filePath)
          .on('error', () => {
            if (!res.headersSent) res.writeHead(500);
            res.end();
          })
          .pipe(res);
      }
    } catch (err) {
      console.error('[Server Error]', err);
      if (!res.headersSent) {
        res.writeHead(500, {
          'Content-Type': 'text/plain; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
        });
      }
      res.end('Internal Server Error');
    }
  });

  server.on('close', () => {
    try {
      db.close();
    } catch {
      // Ignore double close
    }
  });

  return { server, db };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '0.0.0.0';
  const { server } = createAppServer();

  server.listen(port, host, () => {
    if (host === '0.0.0.0' || host === '::') {
      console.log(`Rozee Consultancy portal running at http://127.0.0.1:${port}`);
      const nets = os.networkInterfaces();
      for (const ifaceList of Object.values(nets)) {
        for (const iface of ifaceList || []) {
          if (iface.family === 'IPv4' && !iface.internal) {
            console.log(`Network URL for visitors: http://${iface.address}:${port}`);
          }
        }
      }
    } else {
      console.log(`Rozee Consultancy portal running at http://${host}:${port}`);
    }
  });
}

module.exports = {
  createAppServer,
};
