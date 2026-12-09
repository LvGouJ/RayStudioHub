'use strict';

// Static runtime mirror. No dependency, build machine path, or frontend rewrite.
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const STUDIOS = Object.freeze(['MathAtelier', 'ProsodyStudio', 'SciFigLab', 'AlgoTheater',
  'FocusSanctuary', 'StatLab', 'SignalForge', 'PaperCraft', 'RayStudioHub']);
const TARGETS = Object.freeze({
  android: 'apps/android/app/src/main/assets/web',
  harmonyos: 'apps/harmonyos/entry/src/main/resources/rawfile/web'
});
const SKIP = new Set(['tests', 'scripts', 'README.md', '.git']);

function walk(directory, prefix = '') {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name.startsWith('.') || SKIP.has(entry.name)) continue;
    const relative = prefix ? prefix + '/' + entry.name : entry.name;
    const absolute = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error('不允许符号链接：' + relative);
    if (entry.isDirectory()) files.push(...walk(absolute, relative));
    else if (entry.isFile()) files.push(relative);
  }
  return files;
}

function inventory() {
  const files = new Map();
  for (const studio of STUDIOS) {
    const source = path.join(ROOT, 'studios', studio);
    for (const name of ['index.html', 'styles.css', 'favicon.svg']) {
      const file = path.join(source, name);
      if (!fs.lstatSync(file).isFile()) throw new Error('缺少运行时普通文件：' + studio + '/' + name);
      files.set(studio + '/' + name, fs.readFileSync(file));
    }
    if (fs.lstatSync(path.join(source, 'src')).isSymbolicLink()) throw new Error('src 目录不允许符号链接');
    for (const name of walk(path.join(source, 'src'))) {
      files.set(studio + '/src/' + name, fs.readFileSync(path.join(source, 'src', name)));
    }
  }
  return files;
}

function assertNoSymlinkSegments(baseDir, targetPath) {
  const relative = path.relative(baseDir, targetPath);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    if (fs.existsSync(targetPath) && fs.lstatSync(targetPath).isSymbolicLink()) throw new Error('目标目录不允许符号链接');
    return;
  }
  let current = baseDir;
  for (const segment of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    if (fs.existsSync(current) && fs.lstatSync(current).isSymbolicLink()) throw new Error('目标目录不允许符号链接');
  }
}

function synchronize(target, check = false, customDestination = null) {
  if (!Object.hasOwn(TARGETS, target)) throw new Error('未知目标');
  const files = inventory(); // Validate all inputs before touching the destination.
  const destination = customDestination ? path.resolve(customDestination) : path.join(ROOT, TARGETS[target]);
  assertNoSymlinkSegments(ROOT, destination);
  if (check) {
    if (!fs.existsSync(destination)) throw new Error(target + ' bundle 不存在，请先同步');
    const actual = walk(destination);
    // Include ignored/hidden entries here: they must never be shipped.
    function assertClean(dir) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.') || SKIP.has(entry.name) || entry.isSymbolicLink()) throw new Error(target + ' bundle 包含非运行时文件');
        if (entry.isDirectory()) assertClean(path.join(dir, entry.name));
      }
    }
    assertClean(destination);
    if (actual.length !== files.size || actual.some(name => !files.has(name) || !fs.readFileSync(path.join(destination, name)).equals(files.get(name)))) {
      throw new Error(target + ' bundle 已过期或包含多余文件');
    }
  } else {
    fs.rmSync(destination, { recursive: true, force: true });
    for (const [name, data] of files) {
      const output = path.join(destination, name);
      fs.mkdirSync(path.dirname(output), { recursive: true });
      fs.writeFileSync(output, data);
    }
  }
  console.log(target + '：' + files.size + ' 个运行时文件' + (check ? '核对通过' : '同步完成'));
}

function main(args) {
  let target = 'all', check = false, outDir = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--check') check = true;
    else if (args[i] === '--target') target = args[++i];
    else if (args[i] === '--out-dir') outDir = args[++i];
    else throw new Error('用法：node scripts/build-mobile-bundle.js [--target all|android|harmonyos] [--check] [--out-dir <path>]');
  }
  if (target !== 'all' && !Object.hasOwn(TARGETS, target)) throw new Error('--target 仅支持 all、android、harmonyos');
  if (outDir && target === 'all') throw new Error('--out-dir 必须搭配单个 --target（android 或 harmonyos）使用');
  for (const name of target === 'all' ? Object.keys(TARGETS) : [target]) synchronize(name, check, outDir);
}
module.exports = { STUDIOS, TARGETS, inventory, synchronize };
if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) {
    // Do not leak filesystem exception paths into build output.
    console.error(error.code ? '资源同步失败（' + error.code + '），请检查仓库资源与目录权限。' : error.message);
    process.exitCode = 1;
  }
}
