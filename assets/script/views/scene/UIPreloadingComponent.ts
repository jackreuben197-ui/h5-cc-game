import {
  autoBindEvents,
  bindEvent,
  unBindEventsAll,
} from "../../core/decorator/DataBind";
import { traceClass } from "../../core/decorator/LogTrace";
import ccviewData, { CCViewData } from "../../data/system/CCViewData";
import AssetManager, {
  BUNDLE_RESOURCES,
  DynamicLoadDefinition,
  PreloadDefinition,
  PreloadParams,
} from "../loader/AssetManager";

const { ccclass, property, menu } = cc._decorator;

function isDynamicLoad(
  item: PreloadDefinition | DynamicLoadDefinition,
): item is DynamicLoadDefinition {
  return (item as DynamicLoadDefinition).AsyncFunc !== undefined;
}

const TEXT_BOTTOM_PORTRAIT = 1404;
const TEXT_BOTTOM_WIDE = 960;
const BAR_WIDTH_PORTRAIT = 900;
const BAR_WIDTH_WIDE = 1400;
const MIN_PROGRESS_DURATION = 2;

const ANIM_STAGE_WIDTH = 852;
const ANIM_STAGE_HEIGHT = 1846;
const MARK_BASE_Y = 192;
const MARK_FLOAT_Y = 0.011 * ANIM_STAGE_HEIGHT;
const ANIM_DURATION = 4.8;
const ORBIT_ROT = -0.332;
const BAR_HEIGHT = 12;
const FLARE_WIDTH_RATIO = 0.24;

@ccclass
@traceClass()
@menu("Scene/UIPreloadingComponent")
export default class UIPreloadingComponent extends cc.Component {
  /**
   * 节点|组件 定义
   */
  @property(cc.ProgressBar)
  progress_bar: cc.ProgressBar = null;
  @property(cc.Label)
  progress_label: cc.Label = null;
  @property(cc.Label)
  progress_desc: cc.Label = null;
  @property({ type: cc.Sprite, displayName: "背景 Sprite" })
  bg_sprite: cc.Sprite = null;
  @property({ type: cc.SpriteFrame, displayName: "竖屏背景" })
  bg_portrait: cc.SpriteFrame = null;
  @property({ type: cc.SpriteFrame, displayName: "宽屏(PC)背景" })
  bg_wide: cc.SpriteFrame = null;
  @property({ type: cc.Node, displayName: "进度区域" })
  progress_node: cc.Node = null;
  @property({ type: cc.Node, displayName: "进度条底" })
  progress_track: cc.Node = null;
  @property({ type: cc.Node, displayName: "动效舞台容器" })
  anim_node: cc.Node = null;
  @property({ type: cc.Node, displayName: "主标动效容器" })
  mark_node: cc.Node = null;
  @property({ type: cc.Sprite, displayName: "星球主体" })
  planet_sprite: cc.Sprite = null;
  @property({ type: cc.Sprite, displayName: "星球增亮层" })
  planet_glow: cc.Sprite = null;
  @property({ type: cc.Node, displayName: "轨道光点" })
  orbiter_node: cc.Node = null;
  @property({ type: cc.Node, displayName: "字标星光" })
  wordmark_light: cc.Node = null;
  @property({ type: cc.Node, displayName: "扫光裁剪区域" })
  flare_clip: cc.Node = null;
  @property({ type: cc.Node, displayName: "扫光节点" })
  flare_node: cc.Node = null;
  //上一次进度
  private prevPercent: number = 0;
  private shownPercent: number = 0;
  private resolveShownComplete: (() => void) | null = null;
  private asset_count: number = 0;
  private animElapsed: number = 0;
  private currentBarWidth: number = BAR_WIDTH_PORTRAIT;

  protected onEnable(): void {
    autoBindEvents(this, { ccviewData: ccviewData });
    this.applyAnimationFrame(this.animElapsed);
  }

  protected onDisable(): void {
    unBindEventsAll(this);
  }

  @bindEvent(CCViewData.FRAME_SIZE_UPDATE, {
    dataSource: "ccviewData",
    initPriority: 20,
  })
  private onFrameSizeUpdate(): void {
    this.fitBackground();
  }

  private fitBackground(): void {
    const sprite = this.bg_sprite;
    if (!sprite) return;
    const wide = ccviewData.isWideLayout;
    const sf = wide ? this.bg_wide : this.bg_portrait;
    if (!sf) return;
    sprite.spriteFrame = sf;
    const node = sprite.node;
    const texW = sf.getOriginalSize().width;
    const texH = sf.getOriginalSize().height;
    const vs = cc.view.getVisibleSize();
    const targetW = vs.width || 1242;
    const targetH = vs.height || 2688;
    if (!texW || !texH || !targetW || !targetH) return;
    const widget = node.getComponent(cc.Widget);
    const scale = Math.max(targetW / texW, targetH / texH);
    const exactMatch = Math.abs(texW / texH - targetW / targetH) < 0.01;
    if (exactMatch) {
      if (widget) widget.enabled = true;
      node.setScale(1, 1);
    } else {
      if (widget) widget.enabled = false;
      node.setContentSize(texW, texH);
      node.setScale(scale, scale);
    }
    if (this.anim_node) {
      const bgRenderedH = exactMatch ? targetH : texH * scale;
      const animScale = bgRenderedH / ANIM_STAGE_HEIGHT;
      this.anim_node.setScale(animScale, animScale);
      this.anim_node.y = wide ? (-103.2 / 1440) * bgRenderedH : 0;
    }
    const textBottom = wide ? TEXT_BOTTOM_WIDE : TEXT_BOTTOM_PORTRAIT;
    this.layoutProgress(wide, (texH / 2 - textBottom) * scale);
  }

  private layoutProgress(wide: boolean, anchorY: number): void {
    if (!this.progress_node) return;
    this.progress_node.y = anchorY;
    const width = wide ? BAR_WIDTH_WIDE : BAR_WIDTH_PORTRAIT;
    this.currentBarWidth = width;
    const half = width / 2;
    if (this.progress_bar) {
      this.progress_bar.node.width = width;
      this.progress_bar.node.x = -half;
      this.progress_bar.totalLength = width;
    }
    if (this.progress_track) {
      this.progress_track.width = width;
      this.progress_track.x = half;
    }
    if (this.flare_node) {
      this.flare_node.width = FLARE_WIDTH_RATIO * width;
    }
    this.syncFlareClip(this.shownPercent);
    if (this.progress_desc) this.progress_desc.node.x = -half;
    if (this.progress_label) this.progress_label.node.x = half;
  }

  private syncFlareClip(progress: number): void {
    if (!this.flare_clip) return;
    const clamped = Math.max(0, Math.min(1, progress));
    this.flare_clip.width = this.currentBarWidth * clamped;
    this.flare_clip.height = BAR_HEIGHT;
  }

  private applyAnimationFrame(elapsedSec: number): void {
    const t =
      (((elapsedSec % ANIM_DURATION) + ANIM_DURATION) % ANIM_DURATION) /
      ANIM_DURATION;
    const phase = t * Math.PI * 2;

    if (this.mark_node) {
      this.mark_node.y = MARK_BASE_Y + MARK_FLOAT_Y * Math.sin(phase);
      this.mark_node.angle = -0.9 * Math.sin(phase + 0.4);
      this.mark_node.setScale(1 + 0.012 * Math.sin(phase - 0.4));
    }

    const brightness = 1.02 + 0.075 * Math.sin(phase + 0.25);
    if (this.planet_sprite) {
      const c = brightness < 1 ? Math.round(brightness * 255) : 255;
      this.planet_sprite.node.color = cc.color(c, c, c);
    }
    if (this.planet_glow) {
      this.planet_glow.node.opacity =
        brightness > 1 ? Math.min(255, Math.round((brightness - 1) * 255)) : 0;
    }

    const angle = phase + 1.1;
    if (this.orbiter_node) {
      const x0 = 331 * Math.cos(angle);
      const y0 = 76 * Math.sin(angle);
      const svgX = 414 + x0 * Math.cos(ORBIT_ROT) - y0 * Math.sin(ORBIT_ROT);
      const svgY = 755 + x0 * Math.sin(ORBIT_ROT) + y0 * Math.cos(ORBIT_ROT);
      this.orbiter_node.setPosition(
        svgX - ANIM_STAGE_WIDTH / 2,
        ANIM_STAGE_HEIGHT / 2 - MARK_BASE_Y - svgY,
      );
      this.orbiter_node.opacity = Math.round(
        (0.34 + (0.45 * (1 + Math.sin(angle))) / 2) * 255,
      );
    }

    if (this.wordmark_light) {
      this.wordmark_light.opacity = Math.round(
        (0.11 + (0.26 * (1 + Math.sin(phase + 1.1))) / 2) * 255,
      );
    }

    if (this.flare_node) {
      const flareWidth = FLARE_WIDTH_RATIO * this.currentBarWidth;
      const sweep = (t * 2) % 1;
      const flareLeft = (4.1 * sweep - 0.68) * flareWidth;
      this.flare_node.x = flareLeft + flareWidth / 2;
    }
  }

  setProgress(progress: number) {
    this.prevPercent = Math.min(Math.max(progress, this.prevPercent), 1);
  }

  private resetProgress(): void {
    this.prevPercent = 0;
    this.shownPercent = 0;
    this.renderProgress(0);
  }

  private renderProgress(progress: number): void {
    this.progress_bar.progress = progress;
    this.syncFlareClip(progress);
    this.setLabel(`${(progress * 100) ^ 0}%`);
  }

  private waitShownComplete(): Promise<void> {
    if (this.shownPercent >= 1) return Promise.resolve();
    return new Promise((resolve) => (this.resolveShownComplete = resolve));
  }

  protected update(dt: number): void {
    this.animElapsed = (this.animElapsed + dt) % ANIM_DURATION;
    this.applyAnimationFrame(this.animElapsed);

    if (this.shownPercent >= this.prevPercent) return;
    this.shownPercent = Math.min(
      this.prevPercent,
      this.shownPercent + dt / MIN_PROGRESS_DURATION,
    );
    this.renderProgress(this.shownPercent);
    if (this.shownPercent >= 1 && this.resolveShownComplete) {
      const resolve = this.resolveShownComplete;
      this.resolveShownComplete = null;
      resolve();
    }
  }

  setLabel(content: string) {
    this.progress_label.string = content;
  }

  setDesc(content: string) {
    this.progress_desc.string = content;
  }

  async onShow(param: PreloadParams) {
    this.resetProgress();
    const definitions = param.preloadDefinition;
    const fractions: number[] = definitions.map(() => 0);
    const report = (index: number, fraction: number) => {
      if (param.stopProgress) return;
      fractions[index] = Math.max(fractions[index], Math.min(fraction, 1));
      const percent =
        fractions.reduce((sum, f) => sum + f, 0) / fractions.length;
      this.setProgress(percent);
    };
    try {
      const parallelTasks: Promise<void>[] = [];
      const sequentialDefinitions: { def: PreloadDefinition; index: number }[] =
        [];
      for (let i = 0; i < definitions.length; i++) {
        const definition = definitions[i];
        if (isDynamicLoad(definition)) {
          // 发现异步函数，立刻触发执行（开始并行），并收集它的 Promise
          parallelTasks.push(definition.AsyncFunc().then(() => report(i, 1)));
        } else {
          // 发现普通资源，先存起来，等下统一走串行流程
          sequentialDefinitions.push({ def: definition, index: i });
        }
      }
      const runSequentialQueue = async () => {
        for (const item of sequentialDefinitions) {
          // 在这个独立的轨道里，普通资源一个接一个地 await 乖乖排队
          await this.loadResources(item.def, (fraction) =>
            report(item.index, fraction),
          );
        }
      };
      await Promise.all([...parallelTasks, runSequentialQueue()]);
      if (!param.stopProgress) {
        this.setProgress(1);
        await this.waitShownComplete();
      }
      param.complete?.();
    } catch (e) {
      param.error?.(e instanceof Error ? e : new Error(String(e)));
    }
  }

  private loadResources(
    def: PreloadDefinition,
    onProgress: (fraction: number) => void,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const onComplete = (error: Error, assets: cc.Asset[]) => {
        if (error) {
          this.tracelog.warn(`资源加载失败:${def.bundle}/${def.dir}`);
          reject(error);
          return;
        }
        onProgress(1);
        this.tracelog.info(
          `资源加载完成:${def.bundle}/${def.dir}`,
          assets.length,
        );
        if (def.collection) {
          AssetManager.assetForeach(assets, def.bundle);
        }
        resolve();
      };
      const onLoading = (finish: number, total: number) => {
        this.asset_count = total;
        onProgress(total > 0 ? finish / total : 0);
      };
      if (def.bundle == BUNDLE_RESOURCES) {
        cc.resources.loadDir(def.dir, onLoading, onComplete);
        return;
      }
      cc.assetManager.loadBundle(
        def.bundle,
        (err: Error, bundle: cc.AssetManager.Bundle) => {
          if (err) {
            this.tracelog.warn(`资源加载失败:${def.bundle}/${def.dir}`);
            reject(err);
            return;
          }
          bundle.loadDir(def.dir, onLoading, onComplete);
        },
      );
    });
  }
}
