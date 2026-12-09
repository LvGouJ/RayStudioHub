'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const pkgScript = require('../scripts/package-offline-zip');

const ROOT = path.resolve(__dirname, '..');

test('根目录 index.html 零脚本、零外部请求且所有相对链接存在', function () {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /<script\b/i);
  assert.doesNotMatch(html, /https?:\/\//i);
  for (const match of html.matchAll(/\bhref="([^"#?]+)"/g)) {
    const target = path.resolve(ROOT, match[1]);
    assert.ok(fs.existsSync(target) && fs.statSync(target).isFile(), '根入口链接缺失：' + match[1]);
  }
});

test('package.json 保持零运行时与开发依赖', function () {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.private, true);
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
  assert.equal(pkg.scripts.start, 'node scripts/serve-local.js');
});

test('build-mobile-bundle 支持指定 --out-dir 暂存目录而不污染默认壳目录', function () {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'raystudiohub-bundle-'));
  try {
    const syncOut = spawnSync(process.execPath, ['scripts/build-mobile-bundle.js', '--target', 'android', '--out-dir', tempDir], {
      cwd: ROOT, encoding: 'utf8', windowsHide: true
    });
    assert.equal(syncOut.status, 0, syncOut.stderr);
    const checkOut = spawnSync(process.execPath, ['scripts/build-mobile-bundle.js', '--target', 'android', '--out-dir', tempDir, '--check'], {
      cwd: ROOT, encoding: 'utf8', windowsHide: true
    });
    assert.equal(checkOut.status, 0, checkOut.stderr);
    assert.ok(fs.existsSync(path.join(tempDir, 'RayStudioHub/src/backup.js')));
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('package-offline-zip 生成纯净离线包、SHA-256 校验且不含个人路径或测试文件', function () {
  const tempOut = fs.mkdtempSync(path.join(os.tmpdir(), 'raystudiohub-dist-'));
  try {
    const staged = pkgScript.stageOfflinePackage(tempOut);
    assert.ok(fs.existsSync(path.join(staged.stageDir, 'index.html')));
    assert.ok(fs.existsSync(path.join(staged.stageDir, 'studios/RayStudioHub/index.html')));
    assert.ok(fs.existsSync(path.join(staged.stageDir, 'studios/RayStudioHub/src/backup.js')));
    assert.equal(fs.existsSync(path.join(staged.stageDir, 'studios/RayStudioHub/tests')), false);
    assert.equal(fs.existsSync(path.join(staged.stageDir, 'apps')), false);

    const zipPath = path.join(tempOut, pkgScript.PACKAGE_NAME + '.zip');
    const result = pkgScript.createZipArchive(staged.stageDir, zipPath);
    assert.ok(fs.existsSync(result.zipPath));
    assert.ok(fs.statSync(result.zipPath).size > 1024);
    assert.match(result.sha256, /^[0-9a-f]{64}$/);
    const checksumLine = fs.readFileSync(result.checksumPath, 'utf8');
    assert.match(checksumLine, new RegExp('^' + result.sha256 + '  RayStudioHub-offline\\.zip'));
  } finally {
    fs.rmSync(tempOut, { recursive: true, force: true });
  }
});

test('新增公开文档与模板不含个人路径或敏感凭证', function () {
  const filesToCheck = [
    'README.md',
    'CONTRIBUTING.md',
    'index.html',
    'package.json',
    '.github/PULL_REQUEST_TEMPLATE.md',
    '.github/ISSUE_TEMPLATE/bug_report.yml',
    '.github/ISSUE_TEMPLATE/feature_request.yml',
    '.github/ISSUE_TEMPLATE/config.yml',
    '.github/workflows/release.yml'
  ];
  const forbidden = [
    /[A-Za-z]:[\\/]Users[\\/]/i,
    /\/(?:Users|home)\/[^/\s]+\//,
    new RegExp(['177', '24'].join('')),
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    /gh[pousr]_[A-Za-z0-9]{30,}/
  ];
  for (const rel of filesToCheck) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const pattern of forbidden) {
      assert.doesNotMatch(content, pattern, rel);
    }
  }
});
