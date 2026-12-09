'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const serverMod = require('../scripts/serve-local');
const { STUDIOS } = require('../scripts/build-mobile-bundle');

const ROOT = path.resolve(__dirname, '..');

function requestRaw(port, reqPath, method = 'GET') {
  return new Promise(function (resolve, reject) {
    const req = http.request({
      host: '127.0.0.1',
      port: port,
      path: reqPath,
      method: method
    }, function (res) {
      const chunks = [];
      res.on('data', function (c) { chunks.push(c); });
      res.on('end', function () {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8')
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

test('serve-local 提供根引导页、门户跳转、9 工坊资源并设置安全响应头', async function () {
  const started = await serverMod.startServer({ host: '127.0.0.1', port: 0, rootDir: ROOT });
  try {
    const port = started.port;
    const rootRedirect = await requestRaw(port, '/');
    assert.equal(rootRedirect.status, 302);
    assert.equal(rootRedirect.headers.location, '/studios/RayStudioHub/index.html');

    const rootEntry = await requestRaw(port, '/index.html');
    assert.equal(rootEntry.status, 200);
    assert.match(rootEntry.headers['content-type'], /^text\/html/);
    assert.equal(rootEntry.headers['x-content-type-options'], 'nosniff');
    assert.match(rootEntry.body, /RayStudioHub/);

    for (const studio of STUDIOS) {
      const res = await requestRaw(port, '/studios/' + studio + '/index.html');
      assert.equal(res.status, 200, studio);
      assert.match(res.headers['content-security-policy'], /default-src 'self'/);
    }

    const jsRes = await requestRaw(port, '/studios/RayStudioHub/src/backup.js');
    assert.equal(jsRes.status, 200);
    assert.match(jsRes.headers['content-type'], /^application\/javascript/);

    const headRes = await requestRaw(port, '/studios/RayStudioHub/index.html', 'HEAD');
    assert.equal(headRes.status, 200);
    assert.equal(headRes.body, '');
  } finally {
    await new Promise(function (resolve) { started.server.close(resolve); });
  }
});

test('serve-local 拒绝路径穿越、编码分隔符、隐藏文件、测试脚本、外部文件与非 GET/HEAD 方法', async function () {
  const started = await serverMod.startServer({ host: '127.0.0.1', port: 0, rootDir: ROOT });
  try {
    const port = started.port;
    const blockedPaths = [
      '/../package.json',
      '/studios/../package.json',
      '/studios/RayStudioHub/tests/hub.test.js',
      '/studios/RayStudioHub/scripts/auditAll.js',
      '/studios/RayStudioHub/README.md',
      '/studios/RayStudioHub/src%2fhub.js',
      '/studios/RayStudioHub/src%5chub.js',
      '/studios/RayStudioHub/%252e%252e/index.html',
      '/.git/HEAD',
      '/package.json',
      '/apps/android/BUILD_ANDROID.md',
      '/studios/UnknownStudio/index.html'
    ];
    for (const target of blockedPaths) {
      const res = await requestRaw(port, target);
      assert.equal(res.status, 403, target + ' got ' + res.status);
    }

    const missingRes = await requestRaw(port, '/studios/RayStudioHub/src/not-found.js');
    assert.equal(missingRes.status, 404);

    const postRes = await requestRaw(port, '/index.html', 'POST');
    assert.equal(postRes.status, 405);
  } finally {
    await new Promise(function (resolve) { started.server.close(resolve); });
  }
});

test('serve-local 在端口被占用时直接报错退出，不静默漂移端口', async function () {
  const occupied = await serverMod.startServer({ host: '127.0.0.1', port: 0, rootDir: ROOT });
  try {
    const cli = spawnSync(process.execPath, ['scripts/serve-local.js', '--port', String(occupied.port)], {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 10000,
      windowsHide: true
    });
    assert.notEqual(cli.status, 0);
    assert.match(cli.stderr, /已被占用/);
  } finally {
    await new Promise(function (resolve) { occupied.server.close(resolve); });
  }
});
