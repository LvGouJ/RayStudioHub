import { UIAbility } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';

export default class EntryAbility extends UIAbility {
  onWindowStageCreate(windowStage: window.WindowStage): void {
    // Keep the default system safe areas; Web never expands under system bars.
    windowStage.getMainWindowSync().setWindowLayoutFullScreen(false);
    windowStage.loadContent('pages/Index');
  }
}
