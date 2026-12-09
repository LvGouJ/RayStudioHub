'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const bundle = require('../scripts/build-mobile-bundle');
const ROOT = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(ROOT, name), 'utf8');
const ANDROID = 'apps/android/app/src/main/';
const HARMONY = 'apps/harmonyos/';
const kotlin = read(ANDROID + 'java/com/raystudio/hub/MainActivity.kt');
const arkts = read(HARMONY + 'entry/src/main/ets/pages/Index.ets');

function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    assert.equal(entry.isSymbolicLink(), false, '不允许符号链接');
    return entry.isDirectory() ? files(file) : [file];
  });
}

function run(args) {
  return spawnSync(process.execPath, ['scripts/build-mobile-bundle.js', ...args], {
    cwd: ROOT, encoding: 'utf8', timeout: 30000, windowsHide: true
  });
}

test('同步九个项目的双端运行时，字节一致、参数生效、check 只读且拒绝缺失/过期/多余文件', () => {
  // Preserve existing developer bundles even when testing a stale directory.
  const snapshots = new Map();
  for (const relative of Object.values(bundle.TARGETS)) {
    const directory = path.join(ROOT, relative);
    snapshots.set(directory, fs.existsSync(directory) ? files(directory).map(file => [path.relative(directory, file), fs.readFileSync(file)]) : null);
  }
  try {
    const result = run(['--target', 'all']);
    assert.equal(result.status, 0, result.stderr);
    const expected = bundle.inventory();
    for (const [name, bytes] of expected) {
      assert.doesNotMatch(bytes.toString('utf8'), /[A-Za-z]:[\\/]Users[\\/]|\/(?:Users|home)\/[^/\s]+\//i, name);
    }
    for (const relative of Object.values(bundle.TARGETS)) {
      const directory = path.join(ROOT, relative);
      const actual = files(directory);
      assert.equal(actual.length, expected.size);
      assert.deepEqual(fs.readdirSync(directory).sort(), [...bundle.STUDIOS].sort());
      for (const file of actual) {
        const name = path.relative(directory, file).split(path.sep).join('/');
        assert.ok(!/(^|\/)(tests|scripts|README\.md|\.[^/]*)(\/|$)/.test(name));
        assert.ok(fs.readFileSync(file).equals(expected.get(name)), name);
      }
      for (const studio of bundle.STUDIOS) {
        const html = read(path.relative(ROOT, path.join(directory, studio, 'index.html')));
        for (const match of html.matchAll(/(?:src|href)=["'](\.\.\/[^"'#?]+)["']/g)) {
          assert.ok(fs.existsSync(path.resolve(directory, studio, match[1])), match[1]);
        }
      }
    }
    assert.equal(run(['--check']).status, 0);
    const android = path.join(ROOT, bundle.TARGETS.android);
    const harmony = path.join(ROOT, bundle.TARGETS.harmonyos);
    const target = path.join(android, 'RayStudioHub/index.html');
    fs.appendFileSync(target, '\n<!-- stale -->', 'utf8');
    const stale = fs.readFileSync(target);
    assert.notEqual(run(['--target', 'android', '--check']).status, 0);
    assert.ok(fs.readFileSync(target).equals(stale), '--check 必须只读');
    assert.equal(run(['--target', 'harmonyos']).status, 0);
    assert.ok(fs.readFileSync(target).equals(stale), '单端同步不能更改另一端');
    assert.equal(run(['--target', 'android']).status, 0);
    fs.mkdirSync(path.join(android, '.git'));
    assert.notEqual(run(['--target', 'android', '--check']).status, 0);
    fs.mkdirSync(path.join(harmony, 'RayStudioHub/tests'));
    fs.writeFileSync(path.join(harmony, 'RayStudioHub/tests/forbidden.js'), '');
    assert.notEqual(run(['--target', 'harmonyos', '--check']).status, 0);
    assert.equal(run(['--target', 'all']).status, 0);
    fs.unlinkSync(target);
    assert.notEqual(run(['--check']).status, 0);
    assert.notEqual(run(['--target', 'unknown']).status, 0);
    assert.notEqual(run(['--target']).status, 0);
    assert.notEqual(run(['--unexpected']).status, 0);
  } finally {
    for (const [directory, snapshot] of snapshots) {
      fs.rmSync(directory, { force: true, recursive: true });
      if (snapshot) for (const [name, bytes] of snapshot) {
        const file = path.join(directory, name);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, bytes);
      }
    }
  }
});

test('Android 清单、SDK、Java、版本、自适应图标和唯一直接依赖完整', () => {
  const manifest = read(ANDROID + 'AndroidManifest.xml');
  assert.doesNotMatch(manifest, /<uses-permission\b|android\.permission\.INTERNET/);
  for (const attr of ['usesCleartextTraffic="false"', 'allowBackup="false"', 'label="@string/app_name"', 'exported="true"']) assert.ok(manifest.includes(attr));
  const gradle = read('apps/android/app/build.gradle.kts');
  for (const setting of ['compileSdk = 34', 'targetSdk = 34', 'minSdk = 26', 'versionCode = 300', 'versionName = "3.0.0"', 'jvmTarget = "17"']) assert.ok(gradle.includes(setting));
  assert.equal((gradle.match(/JavaVersion.VERSION_17/g) || []).length, 2);
  assert.deepEqual([...gradle.matchAll(/implementation\("([^"]+)"\)/g)].map(m => m[1]), ['androidx.activity:activity:1.9.3']);
  assert.match(read('apps/android/build.gradle.kts'), /8\.5\.2/);
  assert.match(read('apps/android/build.gradle.kts'), /1\.9\.24/);
  assert.match(read('apps/android/settings.gradle.kts'), /rootProject.name = "RayStudioHub"/);
  for (const name of ['ic_launcher', 'ic_launcher_round']) {
    const icon = read(ANDROID + `res/mipmap-anydpi-v26/${name}.xml`);
    for (const match of icon.matchAll(/@drawable\/([a-z_]+)/g)) assert.ok(fs.existsSync(path.join(ROOT, ANDROID, 'res/drawable', match[1] + '.xml')));
  }
  assert.match(read(ANDROID + 'res/values/strings.xml'), /RayStudioHub/);
});

test('Android 虚拟源、拦截、文件导入导出、返回与 API 分级安全区齐全', () => {
  assert.match(kotlin, /const val ORIGIN = "https:\/\/raystudiohub\.local"/);
  assert.match(kotlin, /\$ORIGIN\/RayStudioHub\/index\.html/);
  for (const token of ['shouldInterceptRequest', 'shouldOverrideUrlLoading', 'assets.open("web/$cleanPath")', '"UTF-8"', 'uri.encodedAuthority != "raystudiohub.local"', 'it == ".."', '%(?:2f|5c|25)', 'OnBackPressedCallback', 'webView.goBack()', 'onShowFileChooser', 'ACTION_OPEN_DOCUMENT', 'ACTION_CREATE_DOCUMENT', '@JavascriptInterface', 'onReceiveValue(null)', 'setOnApplyWindowInsetsListener', 'WindowInsets.Type.systemBars()', 'systemWindowInsetBottom', 'Build.VERSION.SDK_INT >= 30']) assert.ok(kotlin.includes(token), token);
  for (const setting of ['javaScriptEnabled = true', 'domStorageEnabled = true', 'databaseEnabled = true', 'mediaPlaybackRequiresUserGesture = false', 'allowFileAccess = false', 'allowContentAccess = true']) assert.ok(kotlin.includes(setting));
  assert.doesNotMatch(kotlin, /handler\.proceed\(|androidx\.webkit|ViewCompat/);
  assert.match(kotlin, /connect-src blob: data:;/, '导出桥 fetch 必须允许两种本地 URL');
});

// Execute the actual small ArkTS URL validator, erasing only its scalar types.
function harmonyValidator() {
  const declarations = arkts.slice(arkts.indexOf('const ORIGIN'), arkts.indexOf('function mime'))
    .replace(/:\s*string\[\]/g, '').replace(/:\s*string\s*\|\s*undefined/g, '').replace(/:\s*string/g, '');
  return vm.runInNewContext(declarations + '\ncleanPath');
}

test('鸿蒙实际路径校验拒绝外链、伪域、穿越、编码分隔符、隐藏目录与非运行时路径', () => {
  const clean = harmonyValidator();
  const origin = 'https://raystudiohub.local';
  for (const studio of bundle.STUDIOS) {
    assert.equal(clean(origin + '/' + studio + '/index.html?x=1#part'), studio + '/index.html');
    assert.equal(clean(origin + '/' + studio + '/src/labs/chart.js'), studio + '/src/labs/chart.js');
  }
  for (const suffix of ['/../index.html', '/MathAtelier/../index.html', '/MathAtelier/%2e%2e/index.html', '/MathAtelier/%252e%252e/index.html', '/MathAtelier/src%2fapp.js', '/MathAtelier/src%5capp.js', '/MathAtelier//index.html', '/MathAtelier/.hidden', '/MathAtelier/tests/test.js', '/MathAtelier/src/tests/x.js', '/MathAtelier/README.md', '/Other/index.html', '/MathAtelier/index.html/extra', '/MathAtelier/src/%.js', '/MathAtelier/src/a\\b.js']) assert.equal(clean(origin + suffix), undefined, suffix);
  for (const url of ['http://raystudiohub.local/RayStudioHub/index.html', 'https://raystudiohub.local.evil/RayStudioHub/index.html', 'https://user@raystudiohub.local/RayStudioHub/index.html', 'https://raystudiohub.local:443/RayStudioHub/index.html', 'file:///index.html', 'javascript:alert(1)', 'https://example.com/']) assert.equal(clean(url), undefined, url);
});

test('鸿蒙 NEXT JSON5 配置合法、API12 Stage 与虚拟源一致、资源引用完整且无网络权限', () => {
  const configs = files(path.join(ROOT, HARMONY)).filter(file => /\.(json5|json)$/.test(file) && !file.includes(path.sep + 'rawfile' + path.sep));
  for (const file of configs) assert.doesNotThrow(() => JSON.parse(fs.readFileSync(file, 'utf8')), path.relative(ROOT, file));
  const profile = JSON.parse(read(HARMONY + 'build-profile.json5'));
  assert.equal(profile.app.products[0].compatibleSdkVersion, '5.0.0(12)');
  assert.equal(profile.app.products[0].runtimeOS, 'HarmonyOS');
  assert.deepEqual(profile.app.signingConfigs, []);
  const app = JSON.parse(read(HARMONY + 'AppScope/app.json5')).app;
  assert.equal(app.bundleName, 'com.raystudio.hub');
  assert.equal(app.versionCode, 3000000);
  assert.equal(app.versionName, '3.0.0');
  const module = JSON.parse(read(HARMONY + 'entry/src/main/module.json5')).module;
  assert.equal(module.requestPermissions, undefined);
  assert.equal(module.mainElement, 'EntryAbility');
  assert.equal(JSON.parse(read(HARMONY + 'entry/build-profile.json5')).apiType, 'stageMode');
  assert.deepEqual(JSON.parse(read(HARMONY + 'entry/src/main/resources/base/profile/main_pages.json')).src, ['pages/Index']);
  assert.ok(fs.existsSync(path.join(ROOT, HARMONY, 'AppScope/resources/base/media/app_icon.svg')));
  assert.match(read(HARMONY + 'entry/src/main/ets/entryability/EntryAbility.ets'), /loadContent\('pages\/Index'\)/);
  assert.match(arkts, /src: ORIGIN \+ '\/RayStudioHub\/index\.html'/);
  for (const token of ['@kit.ArkWeb', '@kit.AbilityKit', '@kit.CoreFileKit', '@kit.ArkUI', '.onInterceptRequest', '.onLoadIntercept', '.onShowFileSelector', 'DocumentViewPicker', 'handleFileList([])', "getRawFileContentSync('web/' + path)", "setResponseEncoding('UTF-8')", 'onBackPress()', 'controller.accessBackward()', 'controller.backward()']) assert.ok(arkts.includes(token), token);
});

test('Android 导出桥捕获脱离 DOM 的 blob/data 下载，保留文件名和原生失败提示', async () => {
  const script = kotlin.match(/private val EXPORT_SCRIPT = """\n([\s\S]*?)\n"""\.trimIndent\(\)/)[1];
  const calls = [], listeners = {};
  class Anchor { click() { calls.push('browser'); } }
  class Reader {
    readAsDataURL() { this.result = 'data:application/json;base64,e30='; this.onload(); }
  }
  const sandbox = { window: {}, HTMLAnchorElement: Anchor, FileReader: Reader,
    document: { addEventListener: (type, listener) => { listeners[type] = listener; } },
    fetch: async url => ({ blob: async () => ({ size: url.includes('large') ? 30 * 1024 * 1024 : 2 }) }),
    RayNative: { save: (...args) => calls.push(args), failed: () => calls.push('failed') } };
  vm.runInNewContext(script, sandbox);
  async function flush() { await new Promise(resolve => setImmediate(resolve)); }
  for (const href of ['blob:https://raystudiohub.local/one', 'data:application/json;base64,e30=']) {
    const anchor = new Anchor(); anchor.href = href; anchor.download = '全站.json'; anchor.click();
    await flush();
    assert.deepEqual(calls.pop(), ['data:application/json;base64,e30=', '全站.json']);
  }
  const anchor = new Anchor(); anchor.href = 'blob:large'; anchor.click(); await flush();
  assert.equal(calls.pop(), 'failed');
  anchor.href = 'https://raystudiohub.local/MathAtelier/index.html'; anchor.click();
  assert.equal(calls.pop(), 'browser');
  assert.equal(typeof listeners.click, 'function');
});

test('公开文件无个人路径/敏感密钥，bundle 与缓存均被忽略，CI 构建顺序和版本固定', () => {
  const publicFiles = ['README.md', 'SECURITY.md', 'LICENSE', '.gitignore',
    ...['scripts', 'tests', 'apps', '.github'].flatMap(dir => files(path.join(ROOT, dir)).filter(file => !/[/\\](?:web|build|\.gradle|oh_modules|\.hvigor)[/\\]/.test(file)))];
  const forbidden = [/[A-Za-z]:[\\/]Users[\\/]/i, /\/(?:Users|home)\/[^/\s]+\//,
    new RegExp(['177', '24'].join('')), /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    /gh[pousr]_[A-Za-z0-9]{30,}/, /AKIA[0-9A-Z]{16}/, /github_pat_[A-Za-z0-9_]{30,}/];
  for (const file of publicFiles) {
    const source = fs.readFileSync(path.resolve(ROOT, file), 'utf8');
    for (const pattern of forbidden) assert.doesNotMatch(source, pattern, path.relative(ROOT, path.resolve(ROOT, file)));
  }
  const ignored = read('.gitignore').split(/\r?\n/);
  for (const target of Object.values(bundle.TARGETS)) assert.ok(ignored.includes(target + '/'));
  for (const entry of ['apps/android/.gradle/', 'apps/android/build/', 'apps/android/app/build/', 'apps/android/local.properties', 'apps/harmonyos/oh_modules/', 'apps/harmonyos/.hvigor/', 'apps/harmonyos/build/', 'apps/harmonyos/entry/build/', 'node_modules/', '*.log', '.DS_Store']) assert.ok(ignored.includes(entry), entry);
  const workflow = read('.github/workflows/ci-and-android-apk.yml');
  for (const token of ['branches: [main]', 'pull_request:', 'workflow_dispatch:', 'contents: read', 'needs: verify', "node-version: '22'", "java-version: '17'", 'distribution: temurin', 'gradle/actions/setup-gradle@v4', "gradle-version: '8.7'", 'platforms;android-34', 'build-tools;34.0.0', 'gradle --no-daemon assembleDebug', 'RayStudioHub-android-debug', 'app-debug.apk', 'node studios/RayStudioHub/scripts/auditAll.js', 'node --test tests/*.test.js']) assert.ok(workflow.includes(token), token);
  assert.doesNotMatch(workflow, /gradlew|contents:\s*write/);
});
