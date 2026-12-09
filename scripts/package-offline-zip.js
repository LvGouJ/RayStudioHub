'use strict';

// Assemble clean offline release directory, optional zip archive, and SHA-256 checksum.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { inventory } = require('./build-mobile-bundle');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_DIST = path.join(ROOT, 'dist');
const PACKAGE_NAME = 'RayStudioHub-offline';

function stageOfflinePackage(outRoot = DEFAULT_DIST) {
  const files = inventory();
  const stageDir = path.join(path.resolve(outRoot), PACKAGE_NAME);
  fs.rmSync(stageDir, { recursive: true, force: true });
  fs.mkdirSync(stageDir, { recursive: true });

  for (const rootFile of ['index.html', 'README.md', 'LICENSE']) {
    const src = path.join(ROOT, rootFile);
    if (!fs.lstatSync(src).isFile()) throw new Error('缺少根目录发行文件：' + rootFile);
    fs.copyFileSync(src, path.join(stageDir, rootFile));
  }

  for (const [relative, data] of files) {
    const target = path.join(stageDir, 'studios', relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, data);
  }

  return { stageDir: stageDir, fileCount: files.size + 3 };
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function createZipArchive(stageDir, zipPath) {
  fs.rmSync(zipPath, { force: true });
  const parent = path.dirname(stageDir);
  const folder = path.basename(stageDir);
  if (process.platform === 'win32') {
    const cmd = spawnSync('powershell.exe', [
      '-NoProfile',
      '-Command',
      `Compress-Archive -LiteralPath '${stageDir.replace(/'/g, "''")}' -DestinationPath '${zipPath.replace(/'/g, "''")}' -Force`
    ], { encoding: 'utf8', windowsHide: true });
    if (cmd.status !== 0) throw new Error('压缩离线包失败：' + (cmd.stderr || cmd.stdout));
  } else {
    let cmd = spawnSync('zip', ['-rq', zipPath, folder], { cwd: parent, encoding: 'utf8' });
    if (cmd.error || cmd.status !== 0) {
      cmd = spawnSync('python3', [
        '-c',
        'import os,sys,zipfile; root=sys.argv[1]; out=sys.argv[2]; z=zipfile.ZipFile(out,"w",zipfile.ZIP_DEFLATED);\nfor d,_,fs in os.walk(root):\n for f in fs:\n  p=os.path.join(d,f); z.write(p, os.path.relpath(p, os.path.dirname(root)))\nz.close()',
        stageDir,
        zipPath
      ], { encoding: 'utf8' });
      if (cmd.status !== 0) throw new Error('压缩离线包失败：' + (cmd.stderr || cmd.stdout));
    }
  }
  const digest = sha256File(zipPath);
  const checksumPath = zipPath + '.sha256';
  fs.writeFileSync(checksumPath, digest + '  ' + path.basename(zipPath) + '\n', 'utf8');
  return { zipPath: zipPath, checksumPath: checksumPath, sha256: digest };
}

function main(args) {
  let outDir = DEFAULT_DIST;
  let makeZip = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--zip') makeZip = true;
    else if (args[i] === '--out-dir') outDir = path.resolve(args[++i]);
    else throw new Error('用法：node scripts/package-offline-zip.js [--zip] [--out-dir <path>]');
  }
  const staged = stageOfflinePackage(outDir);
  console.log('已生成离线发行目录：' + staged.stageDir + '（共 ' + staged.fileCount + ' 个文件）');
  if (makeZip) {
    const zipPath = path.join(path.resolve(outDir), PACKAGE_NAME + '.zip');
    const result = createZipArchive(staged.stageDir, zipPath);
    console.log('已打包离线压缩包：' + result.zipPath);
    console.log('SHA-256：' + result.sha256);
  }
}

module.exports = { PACKAGE_NAME, stageOfflinePackage, sha256File, createZipArchive };
if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
