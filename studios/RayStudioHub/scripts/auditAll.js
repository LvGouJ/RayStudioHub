'use strict';
// Read-only auditor: all child processes run syntax checks or project tests.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const PROJECTS = ['MathAtelier', 'ProsodyStudio', 'SciFigLab', 'AlgoTheater', 'FocusSanctuary', 'StatLab', 'SignalForge', 'PaperCraft', 'RayStudioHub'];
const BASE = path.resolve(__dirname, '..', '..');
function walk(directory, extension) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(function (entry) {
    const file = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error('不允许符号链接：' + file);
    return entry.isDirectory() ? walk(file, extension) : entry.isFile() && file.endsWith(extension) ? [file] : [];
  }).sort();
}
function run(args, cwd) {
  return spawnSync(process.execPath, args, { cwd: cwd, encoding: 'utf8', timeout: 120000, maxBuffer: 16 * 1024 * 1024, windowsHide: true, env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' } });
}
function decodeReference(value) {
  return value.replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&apos;|&#39;/gi, "'").replace(/&#x([0-9a-f]+);/gi, function (_, n) { return String.fromCodePoint(parseInt(n, 16)); }).replace(/&#([0-9]+);/g, function (_, n) { return String.fromCodePoint(Number(n)); });
}
function localReference(file, reference, errors) {
  const value = decodeReference(reference.trim());
  if (!value || value.startsWith('#')) return;
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(value)) {
    // Embedded data needs no file, but remote/absolute schemes are not offline assets.
    if (!/^data:/i.test(value)) errors.push(path.basename(file) + '：非离线引用 ' + value);
    return;
  }
  const clean = value.split(/[?#]/)[0];
  if (!clean) return;
  let target;
  try { target = path.resolve(path.dirname(file), decodeURIComponent(clean)); }
  catch (_) { errors.push(path.basename(file) + '：无效路径编码 ' + value); return; }
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) errors.push(path.basename(file) + '：资源缺失 ' + value);
}
function checkAssets(directory) {
  const errors = [];
  ['index.html', 'styles.css'].forEach(function (name) {
    const file = path.join(directory, name);
    if (!fs.existsSync(file)) { errors.push(name + '：文件缺失'); return; }
    const source = fs.readFileSync(file, 'utf8');
    if (/https?:\/\//i.test(source)) errors.push(name + '：包含外部 URL');
    if (/\btype\s*=\s*(?:["']\s*module\s*["']|module\b)/i.test(source)) errors.push(name + '：包含 module 脚本');
    if (/@import\b/i.test(source)) errors.push(name + '：包含 @import');
    if (name.endsWith('.html')) {
      const markup = source.replace(/<!--[\s\S]*?-->/g, '');
      const tags = markup.match(/<[a-z][^>]*>/gi) || [];
      tags.forEach(function (tag) {
        const refs = /\b(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
        let match; while ((match = refs.exec(tag))) localReference(file, match[1] ?? match[2] ?? match[3], errors);
        const srcset = /\bsrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
        while ((match = srcset.exec(tag))) (match[1] ?? match[2]).split(',').forEach(function (item) { localReference(file, item.trim().split(/\s+/)[0], errors); });
      });
    }
    const urls = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/gi;
    let match; while ((match = urls.exec(source))) localReference(file, match[1] ?? match[2] ?? match[3], errors);
  });
  return errors;
}
function parseTestCounts(output) {
  function count(label) { const matches = Array.from(output.matchAll(new RegExp('^# ' + label + '\\s+(\\d+)\\s*$', 'gm'))); return matches.length ? Number(matches[matches.length - 1][1]) : null; }
  return { tests: count('tests'), pass: count('pass'), fail: count('fail'), skipped: count('skipped'), cancelled: count('cancelled'), todo: count('todo') };
}
function auditProject(base, name) {
  const directory = path.join(base, name), errors = [];
  const result = { name: name, syntax: 0, syntaxTotal: 0, assets: false, counts: null, ok: false, errors: errors };
  if (!fs.existsSync(directory)) { errors.push('项目目录缺失'); return result; }
  try {
    const files = ['src', 'scripts', 'tests'].flatMap(function (dir) { return walk(path.join(directory, dir), '.js'); });
    result.syntaxTotal = files.length;
    if (!files.length) errors.push('未找到 JavaScript 文件');
    files.forEach(function (file) {
      const check = run(['--check', file], directory);
      if (check.status === 0 && !check.error) result.syntax++;
      else errors.push('语法失败 ' + path.relative(directory, file) + '\n' + (check.error ? check.error.message : check.stderr.trim()));
    });
    const assetErrors = checkAssets(directory); result.assets = assetErrors.length === 0; errors.push(...assetErrors);
    const testDirectory = path.join(directory, 'tests');
    const tests = fs.existsSync(testDirectory) ? fs.readdirSync(testDirectory).filter(function (file) { return file.endsWith('.test.js') && fs.statSync(path.join(testDirectory, file)).isFile(); }).sort().map(function (file) { return path.join(testDirectory, file); }) : [];
    if (!tests.length) errors.push('没有 tests/*.test.js，无法确认测试通过');
    else {
      // Explicit file arguments avoid shell glob differences on Windows.
      const test = run(['--test', '--test-reporter=tap'].concat(tests), directory);
      const output = (test.stdout || '') + '\n' + (test.stderr || '');
      result.counts = parseTestCounts(output);
      const c = result.counts;
      if (test.status !== 0 || test.error || c.tests === null || c.pass !== c.tests || c.tests < 1 || c.fail !== 0 || c.skipped !== 0 || c.cancelled !== 0 || c.todo !== 0) {
        errors.push('测试未达到 100% 通过' + (test.error ? '：' + test.error.message : '') + '\n' + output.trim());
      }
    }
  } catch (error) { errors.push(error.message); }
  result.ok = errors.length === 0;
  return result;
}
function displayWidth(text) { return Array.from(String(text)).reduce(function (n, c) { return n + (/[^\u0000-\u00ff]/.test(c) ? 2 : 1); }, 0); }
function pad(text, width) { return text + ' '.repeat(Math.max(0, width - displayWidth(text))); }
function main() {
  console.log('\nRayStudioHub · 全站离线体检\n目录：' + BASE + '\n');
  const results = PROJECTS.map(function (name) { return auditProject(BASE, name); });
  const widths = [19, 12, 12, 16, 8];
  function row(values) { console.log(values.map(function (v, i) { return pad(String(v), widths[i]); }).join(' │ ')); }
  row(['项目', 'JS 语法', '离线资源', '测试 通过/总数', '结论']);
  console.log('─'.repeat(83));
  results.forEach(function (r) { row([r.name, r.syntax + '/' + r.syntaxTotal, r.assets ? '通过' : '失败', r.counts ? r.counts.pass + '/' + r.counts.tests : '未通过', r.ok ? '通过' : '失败']); });
  results.filter(function (r) { return !r.ok; }).forEach(function (r) { console.log('\n[' + r.name + ']\n' + r.errors.join('\n')); });
  const ok = results.every(function (r) { return r.ok; });
  const passed = results.filter(function (r) { return r.ok; }).length;
  console.log('\n' + (ok ? results.length + '/' + results.length + ' 项目全部通过。' : passed + '/' + results.length + ' 项目通过；请处理以上问题后重新体检。'));
  process.exitCode = ok ? 0 : 1;
  return results;
}
function checkStudioLinks() {
  return PROJECTS.filter(function (name) { return name !== 'RayStudioHub'; }).map(function (name) {
    const relative = '../' + name + '/index.html';
    const file = path.resolve(__dirname, '..', relative);
    return { path: relative, exists: fs.existsSync(file) && fs.statSync(file).isFile() };
  });
}
module.exports = { PROJECTS: PROJECTS, walk: walk, checkAssets: checkAssets, parseTestCounts: parseTestCounts, auditProject: auditProject, checkStudioLinks: checkStudioLinks, main: main };
if (require.main === module) {
  if (process.argv.includes('--links-only')) console.log(JSON.stringify(checkStudioLinks()));
  else main();
}
