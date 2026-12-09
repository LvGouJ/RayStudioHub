import { webview } from '@kit.ArkWeb';
import { common } from '@kit.AbilityKit';
import { picker } from '@kit.CoreFileKit';
import { promptAction } from '@kit.ArkUI';

const ORIGIN: string = 'https://raystudiohub.local';
const STUDIOS: string[] = ['MathAtelier', 'ProsodyStudio', 'SciFigLab', 'AlgoTheater',
  'FocusSanctuary', 'StatLab', 'SignalForge', 'PaperCraft', 'RayStudioHub'];

// Validate the raw URL before browser-style dot-segment normalization.
function cleanPath(url: string): string | undefined {
  if (!url.startsWith(ORIGIN + '/')) return undefined;
  const encoded: string = url.substring(ORIGIN.length).split(/[?#]/)[0];
  if (/%(?:2f|5c|25)/i.test(encoded)) return undefined;
  let decoded: string;
  try { decoded = decodeURIComponent(encoded); } catch (_) { return undefined; }
  if (!/^\/[A-Za-z0-9_./-]+$/.test(decoded)) return undefined;
  const parts: string[] = decoded.substring(1).split('/');
  if (parts.some((part: string) => part.length === 0 || part === '.' || part === '..' || part.startsWith('.'))) return undefined;
  if (STUDIOS.indexOf(parts[0]) < 0 || parts.length < 2) return undefined;
  if (['index.html', 'styles.css', 'favicon.svg', 'src'].indexOf(parts[1]) < 0) return undefined;
  if (parts[1] !== 'src' && parts.length !== 2) return undefined;
  if (parts.some((part: string) => ['tests', 'scripts', 'README.md'].indexOf(part) >= 0)) return undefined;
  return parts.join('/');
}

function mime(path: string): string {
  const extension: string = path.substring(path.lastIndexOf('.') + 1).toLowerCase();
  switch (extension) {
    case 'html': return 'text/html';
    case 'css': return 'text/css';
    case 'js': return 'application/javascript';
    case 'json': return 'application/json';
    case 'svg': return 'image/svg+xml';
    case 'png': return 'image/png';
    case 'jpg': case 'jpeg': return 'image/jpeg';
    case 'wav': return 'audio/wav';
    case 'mp3': return 'audio/mpeg';
    default: return 'application/octet-stream';
  }
}

@Entry
@Component
struct Index {
  private controller: webview.WebviewController = new webview.WebviewController();

  private intercept(url: string, method: string): WebResourceResponse {
    const response: WebResourceResponse = new WebResourceResponse();
    response.setResponseEncoding('UTF-8');
    response.setResponseMimeType('text/plain');
    response.setResponseCode(403);
    response.setReasonMessage('Forbidden');
    response.setResponseData('Blocked');
    const path: string | undefined = cleanPath(url);
    if (path === undefined || method !== 'GET') return response;
    try {
      // Dynamic equivalent of $rawfile('web/<Studio>/...'); keep all bytes intact,
      // including SVG, images and audio. No file:// origin or frontend rewriting.
      const context: common.UIAbilityContext = getContext(this) as common.UIAbilityContext;
      const bytes: Uint8Array = context.resourceManager.getRawFileContentSync('web/' + path);
      response.setResponseData(bytes.buffer as ArrayBuffer);
      response.setResponseMimeType(mime(path));
      response.setResponseHeader([
        { headerKey: 'X-Content-Type-Options', headerValue: 'nosniff' },
        { headerKey: 'Cache-Control', headerValue: 'no-store' },
        { headerKey: 'Content-Security-Policy', headerValue: "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src blob: data:; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'" }
      ]);
      response.setResponseCode(200);
      response.setReasonMessage('OK');
    } catch (_) {
      response.setResponseCode(404);
      response.setReasonMessage('Not Found');
      response.setResponseData('Not Found');
    }
    return response;
  }

  onBackPress(): boolean {
    if (this.controller.accessBackward()) {
      this.controller.backward();
      return true;
    }
    return false; // Let the system close the root page.
  }

  build() {
    Column() {
      Web({ src: ORIGIN + '/RayStudioHub/index.html', controller: this.controller })
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .databaseAccess(true)
        .fileAccess(false)
        .mediaPlayGestureAccess(false)
        .onInterceptRequest((event) => {
          if (!event) return new WebResourceResponse();
          return this.intercept(event.request.getRequestUrl(), event.request.getRequestMethod());
        })
        .onLoadIntercept((event) => {
          if (!event) return true;
          return cleanPath(event.data.getRequestUrl()) === undefined;
        })
        .onShowFileSelector((event) => {
          if (!event) return false;
          const result: FileSelectorResult = event.result;
          const options: picker.DocumentSelectOptions = new picker.DocumentSelectOptions();
          options.maxSelectNumber = 1;
          const context: common.UIAbilityContext = getContext(this) as common.UIAbilityContext;
          const documentPicker: picker.DocumentViewPicker = new picker.DocumentViewPicker(context);
          documentPicker.select(options).then((uris: string[]) => {
            result.handleFileList(uris);
          }).catch(() => {
            result.handleFileList([]);
            promptAction.showToast({ message: '未选择导入文件' });
          });
          return true;
        })
        .onDownloadStart(() => {
          promptAction.showToast({ message: '此鸿蒙壳暂不保存网页下载，请在桌面端导出档案' });
        })
        .width('100%')
        .height('100%')
    }
    .width('100%')
    .height('100%')
  }
}
