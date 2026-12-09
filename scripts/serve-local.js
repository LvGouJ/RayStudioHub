'use strict';

// Zero-dependency localhost server for same-origin desktop usage (127.0.0.1 only).
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { STUDIOS } = require('./build-mobile-bundle');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 4173;
const STUDIO_SET = new Set(STUDIOS);
const ALLOWED_ROOT_ENTRY = new Set(['index.html', 'styles.css', 'favicon.svg', 'src']);
const SKIP_NAMES = new Set(['tests', 'scripts', 'README.md', '.git']);

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.md': 'text/markdown; charset=utf-8'
});

const SECURITY_HEADERS = Object.freeze({
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'"
});

function parseArgs(argv) {
  let port = DEFAULT_PORT;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--port' || arg === '-p') {
      const next = argv[++i];
      const parsed = Number(next);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
        throw new Error('无效端口：' + String(next) + '（请指定 0-65535 的整数）');
      }
      port = parsed;
    } else if (arg === '--help' || arg === '-h') {
      return { help: true, port: port };
    } else {
      throw new Error('未知参数：' + arg + '。用法：node scripts/serve-local.js [--port 4173]');
    }
  }
  return { help: false, port: port };
}

function assertNoSymlinkPath(baseDir, relativeParts) {
  let current = baseDir;
  for (const part of relativeParts) {
    current = path.join(current, part);
    if (!fs.existsSync(current)) return null;
    if (fs.lstatSync(current).isSymbolicLink()) return false;
  }
  return current;
}

function resolveSafePath(rawUrlPath, rootDir = ROOT) {
  if (typeof rawUrlPath !== 'string') return { status: 400, reason: 'Bad Request' };
  const pathname = rawUrlPath.split(/[?#]/)[0];
  if (pathname === '/') return { redirect: '/studios/RayStudioHub/index.html' };
  if (pathname === '/index.html') {
    const target = assertNoSymlinkPath(rootDir, ['index.html']);
    if (target === false) return { status: 403, reason: 'Forbidden' };
    if (!target || !fs.statSync(target).isFile()) return { status: 404, reason: 'Not Found' };
    return { file: target, ext: '.html' };
  }
  if (/%(?:2f|5c|25)/i.test(pathname)) return { status: 403, reason: 'Forbidden' };

  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch (_) {
    return { status: 400, reason: 'Bad Request' };
  }
  if (!/^\/[A-Za-z0-9_./-]+$/.test(decoded)) return { status: 403, reason: 'Forbidden' };

  const parts = decoded.slice(1).split('/');
  if (parts.some(function (p) { return !p || p === '.' || p === '..' || p.startsWith('.') || SKIP_NAMES.has(p); })) {
    return { status: 403, reason: 'Forbidden' };
  }
  if (parts[0] === 'README.md' && parts.length === 1) {
    const readme = assertNoSymlinkPath(rootDir, ['README.md']);
    if (readme === false) return { status: 403, reason: 'Forbidden' };
    if (!readme || !fs.statSync(readme).isFile()) return { status: 404, reason: 'Not Found' };
    return { file: readme, ext: '.md' };
  }
  if (parts[0] !== 'studios' || parts.length < 3) return { status: 403, reason: 'Forbidden' };
  if (!STUDIO_SET.has(parts[1])) return { status: 403, reason: 'Forbidden' };
  if (!ALLOWED_ROOT_ENTRY.has(parts[2])) return { status: 403, reason: 'Forbidden' };
  if (parts[2] !== 'src' && parts.length !== 3) return { status: 403, reason: 'Forbidden' };

  const resolved = assertNoSymlinkPath(rootDir, parts);
  if (resolved === false) return { status: 403, reason: 'Forbidden' };
  if (!resolved) return { status: 404, reason: 'Not Found' };
  const stat = fs.statSync(resolved);
  if (!stat.isFile()) return { status: 404, reason: 'Not Found' };

  return { file: resolved, ext: path.extname(resolved).toLowerCase() };
}

function createServer(rootDir = ROOT) {
  return http.createServer(function (req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', 'Allow': 'GET, HEAD' });
      res.end('Method Not Allowed');
      return;
    }
    const outcome = resolveSafePath(req.url || '/', rootDir);
    if (outcome.redirect) {
      res.writeHead(302, { 'Location': outcome.redirect, 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
    if (!outcome.file) {
      res.writeHead(outcome.status || 404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(outcome.reason || 'Not Found');
      return;
    }
    const headers = Object.assign({
      'Content-Type': MIME_TYPES[outcome.ext] || 'application/octet-stream'
    }, SECURITY_HEADERS);
    res.writeHead(200, headers);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(outcome.file).pipe(res);
  });
}

function startServer(options = {}) {
  const host = options.host || DEFAULT_HOST;
  const port = options.port !== undefined ? options.port : DEFAULT_PORT;
  const rootDir = options.rootDir || ROOT;
  const server = createServer(rootDir);
  return new Promise(function (resolve, reject) {
    server.once('error', reject);
    server.listen(port, host, function () {
      server.removeListener('error', reject);
      const addr = server.address();
      resolve({ server: server, host: host, port: addr && typeof addr === 'object' ? addr.port : port });
    });
  });
}

if (require.main === module) {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }
  if (opts.help) {
    console.log('用法：node scripts/serve-local.js [--port 4173]\n在 127.0.0.1 固定端口启动零依赖同源本地服务（端口占用直接退出报错）。');
    return;
  }
  startServer({ host: DEFAULT_HOST, port: opts.port }).then(function (started) {
    const baseUrl = 'http://' + started.host + ':' + started.port;
    console.log('RayStudioHub 本机同源服务已启动：');
    console.log('  总门户：' + baseUrl + '/studios/RayStudioHub/index.html');
    console.log('  引导页：' + baseUrl + '/index.html');
    console.log('按 Ctrl+C 停止服务。');
  }).catch(function (error) {
    if (error && error.code === 'EADDRINUSE') {
      console.error('端口 ' + opts.port + ' 已被占用。为保证浏览器 localStorage 同源地址稳定，脚本不会自动切换端口；请关闭占用进程或显式使用 --port 指定端口。');
    } else {
      console.error('启动失败：' + (error ? error.message : '未知错误'));
    }
    process.exitCode = 1;
  });
}

module.exports = { DEFAULT_HOST, DEFAULT_PORT, resolveSafePath, createServer, startServer, parseArgs };
