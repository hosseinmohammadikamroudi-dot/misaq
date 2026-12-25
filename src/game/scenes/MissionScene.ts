import Phaser from 'phaser';
import { appEvents } from '../../core/eventBus';
import { BALANCE, MISSION } from '../../core/gameData';
import { isWalkable, isDoorOpen } from '../../sim/grid';
import { isoDiamond } from '../../sim/iso';
import { computeVisionPolygon } from '../../sim/los';
import {
  buildHudSnapshot,
  createMissionState,
  hasCancellable,
  stepMission,
} from '../../sim/mission';
import type {
  Cell,
  GuardMode,
  GuardRuntime,
  MissionCommand,
  MissionEvent,
  MissionStartPayload,
  MissionState,
  Point,
  TargetRuntime,
} from '../../sim/types';
import type { SoundCue } from '../audio';
import { gameAudio } from '../audio';
import type { MisaqDebugApi } from '../debug';
import { drawStaticMap } from '../mapArt';
import {
  CAMERA_ZOOM_MAX,
  CAMERA_ZOOM_MIN,
  CAMERA_ZOOM_START,
  DOOR_HEIGHT,
  TILE_H,
  TILE_W,
  WORLD_BOUNDS,
  WORLD_CENTER,
  cellCenterWorld,
  gridCircleToWorld,
  gridPointToWorld,
  worldToGrid,
} from '../view';

function fillPoly(
  g: Phaser.GameObjects.Graphics,
  points: readonly Point[],
  closeShape = true,
  closePath = true,
): void {
  g.fillPoints(points as unknown as Phaser.Math.Vector2[], closeShape, closePath);
}

function strokePoly(
  g: Phaser.GameObjects.Graphics,
  points: readonly Point[],
  closeShape = true,
  closePath = true,
): void {
  g.strokePoints(points as unknown as Phaser.Math.Vector2[], closeShape, closePath);
}

/** نگاشت رویداد شبیه‌سازی به نشانهٔ صوتی؛ گام‌های عادی صدا ندارند تا صحنه شلوغ نشود. */
function eventSoundCue(event: MissionEvent): SoundCue | null {
  switch (event.type) {
    case 'card-taken':
      return 'card';
    case 'door-opened':
      return 'door';
    case 'evidence-taken':
      return 'evidence';
    case 'target-executed':
      return 'execute';
    case 'guard-down':
      return 'takedown';
    case 'alarm':
    case 'body-found':
      return 'alarm';
    case 'alarm-local':
      return 'alarm-local';
    case 'fusebox':
      return 'fusebox';
    case 'captured':
      return 'capture';
    case 'soft-fail':
      return 'fail';
    case 'won':
      return 'win';
    case 'noise':
      return event.kind === 'step' ? null : 'noise';
    default:
      return null;
  }
}

const HUD_INTERVAL = 0.1;
const PAN_SPEED = 620;
const TERMINAL_DELAY_MS = 240;
const DRAG_THRESHOLD_PX = 3;
const PAN_CODES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

const GUARD_MODE_FA: Record<GuardMode, string> = {
  PATROL: 'گشت',
  SUSPICIOUS: 'مشکوک',
  INVESTIGATE: 'بررسی',
  SEARCH: 'جست‌وجو',
  CHASE: 'تعقیب',
};

const GUARD_MODE_COLOR: Record<GuardMode, number> = {
  PATROL: 0x52bdb5,
  SUSPICIOUS: 0xf0b45a,
  INVESTIGATE: 0xf0b45a,
  SEARCH: 0xd6333f,
  CHASE: 0xff6b75,
};

const GUARD_MODE_CSS: Record<GuardMode, string> = {
  PATROL: '#8fd8d2',
  SUSPICIOUS: '#f0b45a',
  INVESTIGATE: '#f0b45a',
  SEARCH: '#ff8a92',
  CHASE: '#ffb3b8',
};

const GUARD_CONE: Record<GuardMode, { color: number; alpha: number; edge: number }> = {
  PATROL: { color: 0x52bdb5, alpha: 0.075, edge: 0.34 },
  SUSPICIOUS: { color: 0xf0b45a, alpha: 0.12, edge: 0.46 },
  INVESTIGATE: { color: 0xf0b45a, alpha: 0.11, edge: 0.42 },
  SEARCH: { color: 0xd6333f, alpha: 0.14, edge: 0.48 },
  CHASE: { color: 0xd6333f, alpha: 0.19, edge: 0.62 },
};

const COLORS = {
  teal: 0x52bdb5,
  tealDeep: 0x2e8a85,
  amber: 0xf0b45a,
  amberDeep: 0xd08a2e,
  red: 0xd6333f,
  redHot: 0xff6b75,
  blood: 0xb3202a,
  bone: 0xece4d3,
  boneDim: 0x9aa6b5,
  guardBody: 0x8e9caf,
  guardHead: 0xd6c7ae,
  playerBody: 0xece4d3,
  targetBody: 0xd08a2e,
  targetHead: 0xf2d4a2,
  shadow: 0x05080c,
  dark: 0x0b0d12,
} as const;

/** بردار جهت نگاه در دستگاه ایزومتریک (۰ = شرق شبکه، ۹۰ = جنوب شبکه). */
function facingWorld(deg: number): Point {
  const r = (deg * Math.PI) / 180;
  const x = Math.cos(r) - Math.sin(r);
  const y = (Math.cos(r) + Math.sin(r)) * 0.5;
  const len = Math.hypot(x, y) || 1;
  return { x: x / len, y: y / len };
}

/** نقطهٔ روی دایرهٔ صفحه‌ای (برای کمان پیشرفت). */
function circlePoints(cx: number, cy: number, radius: number, from: number, to: number, steps = 20): Point[] {
  const points: Point[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = from + ((to - from) * i) / steps;
    points.push({ x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius });
  }
  return points;
}

/**
 * صحنهٔ مأموریت «باران بندر»: نقشهٔ ایزومتریک، مخروط‌های دید، موجودیت‌ها،
 * ورودی ماوس/صفحه‌کلید، دوربین دستی و پل رویداد با HUD/store.
 * منطق بازی کاملاً در `src/sim` است؛ این صحنه فقط ورودی را به فرمان و وضعیت را به تصویر ترجمه می‌کند.
 */
export class MissionScene extends Phaser.Scene {
  private state: MissionState | null = null;
  private meta: { runId: number; callsign: string } | null = null;
  private startPayload: MissionStartPayload = {
    runId: 0,
    callsign: 'کاوه',
    checkpoint: null,
    targetName: MISSION.targetName,
  };

  private staticLayer?: Phaser.GameObjects.Graphics;
  private dynamicLayer?: Phaser.GameObjects.Graphics;
  private labels = new Map<string, Phaser.GameObjects.Text>();
  private labelTouched = new Set<string>();

  private queued: MissionCommand[] = [];
  private staticSignature = '';
  private hudAccumulator = 0;
  private hudDirty = true;
  private terminalHandled = false;

  private camX = WORLD_CENTER.x;
  private camY = WORLD_CENTER.y;
  private camZoom = CAMERA_ZOOM_START;

  private hoverCell: Cell | null = null;
  private pointerInside = false;
  private dragCandidate: { x: number; y: number } | null = null;
  private dragging = false;
  private dragX = 0;
  private dragY = 0;

  private pressedKeys = new Set<string>();
  private shiftHeld = false;
  private tabHeld = false;
  private reduceMotion = false;

  private appUnsubscribers: Array<() => void> = [];
  private hook?: MisaqDebugApi;

  constructor() {
    super('Mission');
  }

  init(data: MissionStartPayload): void {
    this.startPayload = data;
    this.state = null;
    this.meta = null;
    this.queued = [];
    this.staticSignature = '';
    this.hudAccumulator = 0;
    this.hudDirty = true;
    this.terminalHandled = false;
    this.hoverCell = null;
    this.pointerInside = false;
    this.dragCandidate = null;
    this.dragging = false;
    this.pressedKeys.clear();
    this.shiftHeld = false;
    this.tabHeld = false;
    this.appUnsubscribers = [];
    this.hook = undefined;
  }

  create(): void {
    const payload = this.startPayload;
    this.state = createMissionState(MISSION, BALANCE, payload.checkpoint);
    this.meta = { runId: payload.runId, callsign: payload.callsign || 'کاوه' };
    this.hudDirty = true;
    this.terminalHandled = false;
    this.staticSignature = '';
    this.hudAccumulator = 0;
    this.hoverCell = null;
    this.pointerInside = false;
    this.dragCandidate = null;
    this.dragging = false;
    this.pressedKeys.clear();
    this.shiftHeld = false;
    this.tabHeld = false;
    this.camX = WORLD_CENTER.x;
    this.camY = WORLD_CENTER.y;
    this.camZoom = CAMERA_ZOOM_START;
    this.reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // اطمینان از تازه‌بودن مرزهای بوم برای تبدیل درست مختصات ماوس/لمس.
    this.scale.refresh();
    const cam = this.cameras.main;
    cam.setBackgroundColor('#091720');
    cam.setZoom(this.camZoom);
    cam.centerOn(this.camX, this.camY);

    this.staticLayer = this.add.graphics().setDepth(0);
    this.dynamicLayer = this.add.graphics().setDepth(10);
    this.labels = new Map();
    this.labelTouched = new Set();
    this.syncStatic(true);

    this.input.mouse?.disableContextMenu();
    this.input.on('pointerdown', this.onPointerDown);
    this.input.on('pointermove', this.onPointerMove);
    this.input.on('pointerup', this.onPointerUp);
    this.input.on('pointerupoutside', this.onPointerUp);
    this.input.on('gameout', this.onGameOut);
    this.input.on('wheel', this.onWheel);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);

    this.appUnsubscribers = [
      appEvents.on('mission:start', this.onMissionStart),
      appEvents.on('mission:stop', this.onMissionStop),
      appEvents.on('mission:command', this.onCommand),
    ];
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.onShutdown);

    if (import.meta.env.DEV) this.installDebugHook();

    this.applyCamera();
    this.emitHud();
    this.drawFrame(0);
  }

  update(time: number, delta: number): void {
    if (!this.state) return;
    const state = this.state;
    const dt = Math.min(Math.max(delta, 0) / 1000, 0.05);

    if (!this.terminalHandled) {
      this.panCamera(dt);
      this.updateHoverCell();

      const commands = this.queued.splice(0);
      if (commands.length > 0) this.hudDirty = true;

      stepMission(state, commands, dt);

      if (state.events.length > 0) this.flushEvents();
      if (state.status !== 'running') this.handleTerminal();

      this.hudAccumulator += dt;
      if (!this.terminalHandled && (this.hudDirty || this.hudAccumulator >= HUD_INTERVAL)) {
        this.hudDirty = false;
        this.hudAccumulator = 0;
        this.emitHud();
      }
      this.syncStatic(false);
    }

    this.applyCamera();
    this.drawFrame(time / 1000);
    this.updateLabels(time / 1000);
  }

  /* ---------- چرخهٔ رویدادها و قلاب دیباگ ---------- */

  private onCommand = (command: MissionCommand): void => {
    if (!this.state || this.terminalHandled || !this.sys?.game) return;
    this.queued.push(command);
    this.hudDirty = true;
  };

  private onMissionStart = (payload: MissionStartPayload): void => {
    if (!this.sys?.game) return;
    // اگر صحنه هنوز فعال است (مثلاً «ادامه» پیش از بازگشت به Boot)، مستقیم restart می‌کنیم.
    if (this.scene.isActive()) this.scene.restart(payload);
  };

  private onMissionStop = (): void => {
    if (!this.sys?.game) return;
    if (this.scene.isActive()) this.scene.start('Boot');
  };

  private flushEvents(): void {
    if (!this.state) return;
    const events = this.state.events.splice(0);
    for (const event of events) {
      const cue = eventSoundCue(event);
      if (cue) gameAudio.play(cue);
      appEvents.emit('mission:event', event as MissionEvent);
    }
  }

  private handleTerminal(): void {
    if (this.terminalHandled) return;
    this.terminalHandled = true;
    this.pressedKeys.clear();
    this.shiftHeld = false;
    this.tabHeld = false;
    this.dragging = false;
    this.dragCandidate = null;
    this.hoverCell = null;
    this.time.delayedCall(TERMINAL_DELAY_MS, () => {
      if (this.scene.isActive()) this.scene.start('Boot');
    });
  }

  private emitHud(): void {
    if (!this.state || !this.meta) return;
    appEvents.emit('mission:hud', buildHudSnapshot(this.state, this.meta));
  }

  private syncStatic(force: boolean): void {
    const state = this.state;
    if (!state || !this.staticLayer) return;
    const signature = `${state.dockDark ? '1' : '0'}|${state.grid.openDoors.join(';')}`;
    if (!force && signature === this.staticSignature) return;
    this.staticSignature = signature;
    drawStaticMap(this.staticLayer, state.grid, state.mission, state.dockDark);
  }

  private debugPlacePlayer(col: number, row: number): boolean {
    const state = this.state;
    if (!state || state.status !== 'running' || this.terminalHandled) return false;
    if (col < 0 || row < 0 || col >= state.grid.cols || row >= state.grid.rows) return false;
    if (!isWalkable(state.grid, col, row)) return false;
    state.player.pos = { x: col + 0.5, y: row + 0.5 };
    state.player.path = [];
    state.player.pendingInteraction = null;
    state.player.action = null;
    state.player.moving = false;
    this.hudDirty = true;
    return true;
  }

  private debugFocusPlayer(): void {
    const state = this.state;
    if (!state) return;
    const world = gridPointToWorld(state.player.pos.x, state.player.pos.y);
    this.camX = world.x;
    this.camY = world.y;
    this.clampCamera();
    this.applyCamera();
  }

  private worldToClient(wx: number, wy: number): { x: number; y: number } {
    const cam = this.cameras.main;
    const canvas = this.game.canvas;
    const rect = canvas.getBoundingClientRect();
    const sx = (wx - this.camX) * this.camZoom + cam.width / 2;
    const sy = (wy - this.camY) * this.camZoom + cam.height / 2;
    const scaleX = rect.width / (cam.width || 1);
    const scaleY = rect.height / (cam.height || 1);
    return { x: rect.left + sx * scaleX, y: rect.top + sy * scaleY };
  }

  private installDebugHook(): void {
    const api: MisaqDebugApi = {
      getState: () =>
        this.state ? (JSON.parse(JSON.stringify(this.state)) as MissionState) : null,
      cellToClient: (col, row) => this.worldToClient(cellCenterWorld(col, row).x, cellCenterWorld(col, row).y),
      gridToClient: (x, y) => {
        const world = gridPointToWorld(x, y);
        return this.worldToClient(world.x, world.y);
      },
      placePlayer: (col, row) => this.debugPlacePlayer(col, row),
      focusPlayer: () => this.debugFocusPlayer(),
    };
    this.hook = api;
    window.__misaq = api;
  }

  /* ---------- چرخهٔ حیات و ورودی صفحه‌کلید ---------- */

  private onShutdown = (): void => {
    this.events.off(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown);
    this.events.off(Phaser.Scenes.Events.DESTROY, this.onShutdown);
    for (const unsubscribe of this.appUnsubscribers) unsubscribe();
    this.appUnsubscribers = [];

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.scale?.off(Phaser.Scale.Events.RESIZE, this.onResize, this);

    if (this.input) {
      this.input.off('pointerdown', this.onPointerDown);
      this.input.off('pointermove', this.onPointerMove);
      this.input.off('pointerup', this.onPointerUp);
      this.input.off('pointerupoutside', this.onPointerUp);
      this.input.off('gameout', this.onGameOut);
      this.input.off('wheel', this.onWheel);
    }

    if (this.hook && window.__misaq === this.hook) delete window.__misaq;
    this.hook = undefined;
    this.labels.clear();
    this.labelTouched.clear();
    this.staticLayer = undefined;
    this.dynamicLayer = undefined;
    this.state = null;
    this.meta = null;
  }

  private onResize(): void {
    this.clampCamera();
    this.applyCamera();
  }

  private isDialogOpen(): boolean {
    return document.querySelector('[role="dialog"], [role="alertdialog"]') !== null;
  }

  private isUiTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    if (target.closest('[role="dialog"], [role="alertdialog"]')) return true;
    return (
      target.closest('button, a, input, select, textarea, [role="button"], [contenteditable="true"]') !==
      null
    );
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (!this.state || this.terminalHandled) return;
    if (this.isUiTarget(event.target)) return;

    const code = event.code;
    if (event.key === 'Tab') {
      event.preventDefault();
      if (event.repeat) return;
      this.tabHeld = true;
      this.queued.push({ type: 'setVision', show: true });
      this.hudDirty = true;
      return;
    }

    if (code === 'Space') {
      event.preventDefault();
      if (event.repeat) return;
      this.queued.push({ type: 'togglePause' });
      this.hudDirty = true;
      return;
    }

    if (event.key === 'Shift') {
      if (event.repeat) return;
      this.shiftHeld = true;
      this.queued.push({ type: 'setCrouch', crouched: true });
      this.hudDirty = true;
      return;
    }

    if (code === 'Digit1' || code === 'Numpad1' || event.key === '1' || event.key === '۱') {
      event.preventDefault();
      if (event.repeat) return;
      this.queued.push({ type: 'selectNoisemaker' });
      this.hudDirty = true;
      return;
    }

    if (event.key === 'Escape') {
      if (event.repeat) return;
      event.preventDefault();
      if (hasCancellable(this.state)) {
        this.queued.push({ type: 'cancel' });
        this.hudDirty = true;
      } else {
        appEvents.emit('mission:menu-request', { paused: this.state.paused });
      }
      return;
    }

    if (PAN_CODES.has(code)) {
      if (code.startsWith('Arrow')) event.preventDefault();
      this.pressedKeys.add(code);
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    if (!this.state) return;

    if (event.key === 'Tab' && this.tabHeld) {
      this.tabHeld = false;
      if (!this.terminalHandled) {
        this.queued.push({ type: 'setVision', show: false });
        this.hudDirty = true;
      }
      return;
    }

    if (event.key === 'Shift' && this.shiftHeld) {
      this.shiftHeld = false;
      if (!this.terminalHandled) {
        this.queued.push({ type: 'setCrouch', crouched: false });
        this.hudDirty = true;
      }
      return;
    }

    if (PAN_CODES.has(event.code)) this.pressedKeys.delete(event.code);
  };

  private onWindowBlur = (): void => {
    this.pressedKeys.clear();
    this.dragging = false;
    this.dragCandidate = null;
    this.pointerInside = false;
    this.hoverCell = null;
    const state = this.state;
    if (!state || this.terminalHandled) {
      this.shiftHeld = false;
      this.tabHeld = false;
      return;
    }
    if (this.shiftHeld) this.queued.push({ type: 'setCrouch', crouched: false });
    if (this.tabHeld) this.queued.push({ type: 'setVision', show: false });
    this.shiftHeld = false;
    this.tabHeld = false;
    this.hudDirty = true;
  };

  private onVisibilityChange = (): void => {
    if (!document.hidden) return;
    this.pressedKeys.clear();
    this.dragging = false;
    this.dragCandidate = null;
    this.pointerInside = false;
    this.hoverCell = null;
    const state = this.state;
    if (!state || this.terminalHandled) return;
    if (this.shiftHeld) this.queued.push({ type: 'setCrouch', crouched: false });
    if (this.tabHeld) this.queued.push({ type: 'setVision', show: false });
    this.shiftHeld = false;
    this.tabHeld = false;
    if (!state.paused) this.queued.push({ type: 'togglePause' });
    this.hudDirty = true;
  };

  /* ---------- دوربین و ماوس ---------- */

  private clampCamera(): void {
    const cam = this.cameras.main;
    const halfW = cam.width / (2 * this.camZoom);
    const halfH = cam.height / (2 * this.camZoom);
    const { minX, maxX, minY, maxY } = WORLD_BOUNDS;
    if (maxX - minX <= halfW * 2) this.camX = (minX + maxX) / 2;
    else this.camX = Phaser.Math.Clamp(this.camX, minX + halfW, maxX - halfW);
    if (maxY - minY <= halfH * 2) this.camY = (minY + maxY) / 2;
    else this.camY = Phaser.Math.Clamp(this.camY, minY + halfH, maxY - halfH);
  }

  private applyCamera(): void {
    const cam = this.cameras.main;
    cam.setZoom(this.camZoom);
    cam.centerOn(this.camX, this.camY);
  }

  private panCamera(dt: number): void {
    if (this.pressedKeys.size === 0 || this.isDialogOpen()) return;
    let dx = 0;
    let dy = 0;
    const keys = this.pressedKeys;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) dx -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) dx += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) dy -= 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) dy += 1;
    if (dx === 0 && dy === 0) return;
    const len = Math.hypot(dx, dy) || 1;
    const step = (PAN_SPEED * dt) / this.camZoom;
    this.camX += (dx / len) * step;
    this.camY += (dy / len) * step;
    this.clampCamera();
  }

  private pointerWorld(pointer: Phaser.Input.Pointer): Point {
    const cam = this.cameras.main;
    return {
      x: this.camX + (pointer.x - cam.width / 2) / this.camZoom,
      y: this.camY + (pointer.y - cam.height / 2) / this.camZoom,
    };
  }

  private cellFromPointer(pointer: Phaser.Input.Pointer): Cell | null {
    const state = this.state;
    if (!state) return null;
    const cam = this.cameras.main;
    if (pointer.x < 0 || pointer.y < 0 || pointer.x > cam.width || pointer.y > cam.height) return null;
    const world = this.pointerWorld(pointer);
    const grid = worldToGrid(world.x, world.y);
    const col = Math.floor(grid.col);
    const row = Math.floor(grid.row);
    if (col < 0 || row < 0 || col >= state.grid.cols || row >= state.grid.rows) return null;
    return { col, row };
  }

  private updateHoverCell(): void {
    const state = this.state;
    if (!state || this.terminalHandled || !this.pointerInside) {
      this.hoverCell = null;
      return;
    }
    this.hoverCell = this.cellFromPointer(this.input.activePointer);
  }

  private onPointerDown = (pointer: Phaser.Input.Pointer): void => {
    const state = this.state;
    if (!state || this.terminalHandled) return;
    this.pointerInside = true;

    // دکمهٔ میانی: شروع کشیدن دوربین
    if (pointer.button === 1 || pointer.middleButtonDown()) {
      this.dragging = true;
      this.dragCandidate = null;
      this.dragX = pointer.x;
      this.dragY = pointer.y;
      return;
    }

    // دکمهٔ راست: لغو در صورت وجود کار قابل لغو، وگرنه منوی توقف
    if (pointer.button === 2 || pointer.rightButtonDown()) {
      if (hasCancellable(state)) {
        this.queued.push({ type: 'cancel' });
        this.hudDirty = true;
      } else {
        appEvents.emit('mission:menu-request', { paused: state.paused });
      }
      return;
    }

    if (pointer.button !== 0) return;
    const cell = this.cellFromPointer(pointer);
    if (!cell) return;
    if (state.noisemakerSelected) {
      this.queued.push({
        type: 'noisemakerClick',
        pos: { x: cell.col + 0.5, y: cell.row + 0.5 },
      });
    } else {
      this.queued.push({ type: 'click', cell });
    }
    this.hudDirty = true;
  };

  private onPointerMove = (pointer: Phaser.Input.Pointer): void => {
    const cam = this.cameras.main;
    this.pointerInside =
      pointer.x >= 0 && pointer.y >= 0 && pointer.x <= cam.width && pointer.y <= cam.height;

    if (this.dragging) {
      const dx = pointer.x - this.dragX;
      const dy = pointer.y - this.dragY;
      this.dragX = pointer.x;
      this.dragY = pointer.y;
      this.camX -= dx / this.camZoom;
      this.camY -= dy / this.camZoom;
      this.clampCamera();
      this.applyCamera();
      return;
    }

    if (this.dragCandidate) {
      const moved = Math.hypot(pointer.x - this.dragCandidate.x, pointer.y - this.dragCandidate.y);
      if (moved >= DRAG_THRESHOLD_PX) {
        this.dragging = true;
        this.dragX = pointer.x;
        this.dragY = pointer.y;
        this.dragCandidate = null;
      }
    }
  };

  private onPointerUp = (): void => {
    this.dragging = false;
    this.dragCandidate = null;
  };

  private onGameOut = (): void => {
    this.pointerInside = false;
    this.hoverCell = null;
    this.dragging = false;
    this.dragCandidate = null;
  };

  private onWheel = (
    pointer: Phaser.Input.Pointer,
    _currentlyOver: Phaser.GameObjects.GameObject[],
    _dx: number,
    dy: number,
  ): void => {
    if (!this.state || this.terminalHandled || this.isDialogOpen()) return;
    if (!dy) return;
    const next = Phaser.Math.Clamp(
      this.camZoom * (dy > 0 ? 0.9 : 1 / 0.9),
      CAMERA_ZOOM_MIN,
      CAMERA_ZOOM_MAX,
    );
    if (Math.abs(next - this.camZoom) < 1e-4) return;
    const cam = this.cameras.main;
    const anchorWorld = this.pointerWorld(pointer);
    this.camZoom = next;
    // نقطهٔ زیر نشانگر ماوس را ثابت نگه می‌داریم.
    this.camX = anchorWorld.x - (pointer.x - cam.width / 2) / next;
    this.camY = anchorWorld.y - (pointer.y - cam.height / 2) / next;
    this.clampCamera();
    this.applyCamera();
  };

  /* ---------- رسم لایهٔ پویا ---------- */

  private drawFrame(time: number): void {
    const state = this.state;
    const g = this.dynamicLayer;
    if (!state || !g) return;

    g.clear();
    this.drawVisionCones(g);
    this.drawVisionAids(g);
    this.drawExtractionPulse(g, time);
    this.drawNoiseBursts(g);
    this.drawPendingNoises(g, time);
    if (state.noisemakerSelected) this.drawAimPreview(g);
    this.drawBodies(g);
    this.drawCameraDevice(g, time);
    this.drawEntities(g, time);
    if (!state.noisemakerSelected) this.drawHoverCell(g);
    this.drawPendingMarker(g, time);
    this.drawRain(g, time);
  }

  private fillVisionCone(
    g: Phaser.GameObjects.Graphics,
    origin: Point,
    facing: number,
    fov: number,
    range: number,
    color: number,
    alpha: number,
    edgeAlpha: number,
  ): void {
    const state = this.state;
    if (!state) return;
    const polygon = computeVisionPolygon(state.grid, origin, facing, fov, range, 26);
    const world = polygon.map((point) => gridPointToWorld(point.x, point.y));
    g.fillStyle(color, alpha);
    fillPoly(g, world, true, true);
    g.lineStyle(1.5, color, edgeAlpha);
    strokePoly(g, world, true, true);
  }

  private drawVisionCones(g: Phaser.GameObjects.Graphics): void {
    const state = this.state;
    if (!state) return;

    for (const guard of state.guards) {
      if (guard.down) continue;
      const style = GUARD_CONE[guard.mode];
      this.fillVisionCone(
        g,
        guard.pos,
        guard.facing,
        BALANCE.vision.fov,
        BALANCE.vision.range,
        style.color,
        style.alpha,
        style.edge,
      );
    }

    const target = state.target;
    if (target.active && !target.executed) {
      this.fillVisionCone(
        g,
        target.pos,
        target.facing,
        BALANCE.target.fov,
        BALANCE.target.range,
        COLORS.amberDeep,
        0.06,
        0.24,
      );
    }

    const cam = state.camera;
    if (!cam.disabled) {
      const alerted = cam.alertedUntil > state.time;
      const color = alerted ? COLORS.red : COLORS.amber;
      this.fillVisionCone(
        g,
        cam.pos,
        cam.angle,
        BALANCE.camera.fov,
        BALANCE.camera.range,
        color,
        0.045 + cam.fill * 0.15,
        0.26 + cam.fill * 0.45,
      );
    }
  }

  private drawRoute(
    g: Phaser.GameObjects.Graphics,
    waypoints: ReadonlyArray<{ col: number; row: number }>,
    color: number,
    alpha: number,
  ): void {
    if (waypoints.length === 0) return;
    const points = waypoints.map((wp) => gridPointToWorld(wp.col + 0.5, wp.row + 0.5));
    if (points.length > 1) {
      g.lineStyle(1.5, color, alpha);
      strokePoly(g, points, true, true);
    }
    for (const point of points) {
      const diamond = isoDiamond(point.x, point.y, 14, 7);
      g.fillStyle(color, alpha * 0.8);
      fillPoly(g, diamond, true, true);
      g.lineStyle(1, 0x0b0d12, 0.7);
      strokePoly(g, diamond, true, true);
    }
  }

  private drawVisionAids(g: Phaser.GameObjects.Graphics): void {
    const state = this.state;
    if (!state || !state.showVision) return;

    for (const guard of state.guards) {
      if (guard.down) continue;
      this.drawRoute(g, guard.waypoints, COLORS.teal, 0.55);
      const near = gridCircleToWorld(
        guard.pos.x,
        guard.pos.y,
        BALANCE.vision.nearSenseRadius,
        28,
      );
      g.fillStyle(COLORS.teal, 0.035);
      fillPoly(g, near, true, true);
      g.lineStyle(1.5, COLORS.teal, 0.36);
      strokePoly(g, near, true, true);

      // مسیر جست‌وجوی فعلی گارد (در صورت وجود)
      if (guard.path.length > 1) {
        const pathPts = [
          gridPointToWorld(guard.pos.x, guard.pos.y),
          ...guard.path.map((c) => gridPointToWorld(c.col + 0.5, c.row + 0.5)),
        ];
        g.lineStyle(2, GUARD_MODE_COLOR[guard.mode], 0.42);
        strokePoly(g, pathPts, false, false);
      }
    }

    const target = state.target;
    if (target.active && !target.executed) {
      this.drawRoute(g, target.waypoints, COLORS.amber, 0.4);
    }

    if (!state.camera.disabled) {
      const range = gridCircleToWorld(
        state.camera.pos.x,
        state.camera.pos.y,
        BALANCE.camera.range,
        36,
      );
      g.lineStyle(1.5, COLORS.amber, 0.2);
      strokePoly(g, range, true, true);
      const current = gridCircleToWorld(
        state.camera.pos.x,
        state.camera.pos.y,
        BALANCE.camera.range * 0.5,
        28,
      );
      g.lineStyle(1, COLORS.amber, 0.12);
      strokePoly(g, current, true, true);
    }
  }

  private drawExtractionPulse(g: Phaser.GameObjects.Graphics, time: number): void {
    const state = this.state;
    if (!state || !state.targetDone) return;
    const zone = state.mission.extractionZone;
    const poly = [
      gridPointToWorld(zone.colMin, zone.rowMin),
      gridPointToWorld(zone.colMax + 1, zone.rowMin),
      gridPointToWorld(zone.colMax + 1, zone.rowMax + 1),
      gridPointToWorld(zone.colMin, zone.rowMax + 1),
    ];
    const pulse = this.reduceMotion ? 0.55 : 0.45 + 0.25 * Math.sin(time * 4);
    g.fillStyle(COLORS.teal, 0.045 + pulse * 0.05);
    fillPoly(g, poly, true, true);
    g.lineStyle(2.5, COLORS.teal, pulse);
    strokePoly(g, poly, true, true);

    const ex = cellCenterWorld(state.mission.extraction.col, state.mission.extraction.row);
    const diamond = isoDiamond(ex.x, ex.y, TILE_W * 0.74, TILE_H * 0.74);
    g.lineStyle(2, 0xffffff, pulse * 0.7);
    strokePoly(g, diamond, true, true);
  }

  private drawNoiseBursts(g: Phaser.GameObjects.Graphics): void {
    const state = this.state;
    if (!state) return;

    for (const burst of state.noiseBursts) {
      const life =
        burst.kind === 'noisemaker' ? 1.1 : burst.kind === 'impact' ? 0.7 : 0.36;
      const age = state.time - burst.startTime;
      if (age < 0 || age > life) continue;
      const k = age / life;
      const color =
        burst.kind === 'noisemaker'
          ? COLORS.amber
          : burst.kind === 'impact'
            ? COLORS.bone
            : COLORS.teal;
      const radius = Math.max(0.14, burst.radius * (0.22 + 0.78 * Math.min(1, k / 0.48)));
      const alpha =
        (1 - k) * (burst.kind === 'noisemaker' ? 0.58 : burst.kind === 'impact' ? 0.42 : 0.26);
      const ring = gridCircleToWorld(burst.pos.x, burst.pos.y, radius, 36);
      if (burst.kind === 'noisemaker') {
        g.fillStyle(color, alpha * 0.12);
        fillPoly(g, ring, true, true);
      }
      const width = burst.kind === 'noisemaker' ? 2.5 : 1.5;
      g.lineStyle(width, color, alpha);
      strokePoly(g, ring, true, true);
      if (burst.kind === 'noisemaker') {
        const inner = gridCircleToWorld(burst.pos.x, burst.pos.y, radius * 0.55, 28);
        g.lineStyle(1.5, color, alpha * 0.45);
        strokePoly(g, inner, true, true);
      }
    }
  }

  private drawPendingNoises(g: Phaser.GameObjects.Graphics, time: number): void {
    const state = this.state;
    if (!state) return;
    const fuse = BALANCE.player.noisemakerFuse || 1;

    for (const pending of state.pendingNoises) {
      const w = gridPointToWorld(pending.pos.x, pending.pos.y);
      const remaining = Math.max(0, pending.triggerAt - state.time);
      const progress = Math.min(1, Math.max(0, 1 - remaining / fuse));
      const blink = this.reduceMotion ? 0.65 : 0.5 + 0.5 * Math.sin(time * 18);
      g.fillStyle(COLORS.shadow, 0.45);
      g.fillEllipse(w.x, w.y + 3, 22, 10);
      g.lineStyle(1.5, COLORS.amber, 0.5 + 0.35 * blink);
      g.strokeCircle(w.x, w.y - 2, 9 + 3 * blink);
      g.fillStyle(COLORS.amber, 0.95);
      g.fillCircle(w.x, w.y - 2, 4);

      // نوار پیشرفت فیوز
      const barW = 30;
      g.fillStyle(COLORS.dark, 0.88);
      g.fillRect(w.x - barW / 2 - 1, w.y - 26, barW + 2, 6);
      g.fillStyle(COLORS.amber, 1);
      g.fillRect(w.x - barW / 2, w.y - 25, barW * progress, 4);
    }
  }

  private drawAimPreview(g: Phaser.GameObjects.Graphics): void {
    const state = this.state;
    if (!state) return;
    const player = state.player;
    const origin = gridPointToWorld(player.pos.x, player.pos.y);

    // حلقهٔ انتخاب‌شدن طعمه + برد مجاز ۵ خانه
    g.lineStyle(2, COLORS.amber, 0.72);
    g.strokeEllipse(origin.x, origin.y + 1, 36, 18);
    const range = gridCircleToWorld(
      player.pos.x,
      player.pos.y,
      BALANCE.player.noisemakerRange,
      40,
    );
    g.fillStyle(COLORS.amber, 0.03);
    fillPoly(g, range, true, true);
    g.lineStyle(1.5, COLORS.amber, 0.36);
    strokePoly(g, range, true, true);

    const cell = this.hoverCell;
    if (!cell) return;
    const tx = cell.col + 0.5;
    const ty = cell.row + 0.5;
    const dist = Math.hypot(tx - player.pos.x, ty - player.pos.y);
    const inRange = dist <= BALANCE.player.noisemakerRange + 1e-6;
    const color = inRange ? COLORS.teal : COLORS.red;
    const targetWorld = gridPointToWorld(tx, ty);

    const noise = gridCircleToWorld(tx, ty, BALANCE.player.noisemakerNoise, 36);
    g.fillStyle(color, 0.025);
    fillPoly(g, noise, true, true);
    g.lineStyle(1.5, color, 0.24);
    strokePoly(g, noise, true, true);

    g.lineStyle(1.5, color, 0.35);
    g.lineBetween(origin.x, origin.y, targetWorld.x, targetWorld.y);

    const center = cellCenterWorld(cell.col, cell.row);
    const diamond = isoDiamond(center.x, center.y, TILE_W * 0.86, TILE_H * 0.86);
    g.fillStyle(color, 0.15);
    fillPoly(g, diamond, true, true);
    g.lineStyle(2, color, 0.92);
    strokePoly(g, diamond, true, true);
    g.fillStyle(color, 0.95);
    g.fillCircle(center.x, center.y, 4.5);
  }

  private drawHoverCell(g: Phaser.GameObjects.Graphics): void {
    const state = this.state;
    const cell = this.hoverCell;
    if (!state || !cell || this.terminalHandled) return;
    const walkable = isWalkable(state.grid, cell.col, cell.row);
    const color = walkable ? COLORS.teal : COLORS.boneDim;
    const center = cellCenterWorld(cell.col, cell.row);
    const diamond = isoDiamond(center.x, center.y, TILE_W * 0.86, TILE_H * 0.86);
    g.fillStyle(color, walkable ? 0.06 : 0.025);
    fillPoly(g, diamond, true, true);
    g.lineStyle(1.5, color, walkable ? 0.5 : 0.28);
    strokePoly(g, diamond, true, true);
  }

  private pendingTargetWorld(): Point | null {
    const state = this.state;
    if (!state) return null;
    const pending = state.player.pendingInteraction;
    if (!pending) return null;
    if (pending === 'target') {
      return gridPointToWorld(state.target.pos.x, state.target.pos.y);
    }
    if (pending.startsWith('guard:')) {
      const guard = state.guards.find((g) => g.id === pending.slice('guard:'.length));
      return guard ? gridPointToWorld(guard.pos.x, guard.pos.y) : null;
    }
    if (pending.startsWith('interactable:')) {
      const item = state.interactables.find((i) => i.id === pending.slice('interactable:'.length));
      return item ? cellCenterWorld(item.col, item.row) : null;
    }
    if (pending.startsWith('hide:')) {
      const spot = state.hideSpots.find((s) => s.id === pending.slice('hide:'.length));
      return spot ? cellCenterWorld(spot.col, spot.row) : null;
    }
    if (pending === 'extract') {
      return cellCenterWorld(state.mission.extraction.col, state.mission.extraction.row);
    }
    return null;
  }

  private drawPendingMarker(g: Phaser.GameObjects.Graphics, time: number): void {
    if (this.terminalHandled) return;
    const world = this.pendingTargetWorld();
    if (!world) return;
    const pulse = this.reduceMotion ? 0.62 : 0.55 + 0.25 * Math.sin(time * 8);
    const diamond = isoDiamond(world.x, world.y, TILE_W * 0.72, TILE_H * 0.72);
    g.fillStyle(COLORS.amber, 0.08);
    fillPoly(g, diamond, true, true);
    g.lineStyle(2, COLORS.amber, pulse);
    strokePoly(g, diamond, true, true);
    const inner = isoDiamond(world.x, world.y, TILE_W * 0.34, TILE_H * 0.34);
    g.lineStyle(1.5, COLORS.amber, pulse * 0.8);
    strokePoly(g, inner, true, true);
  }

  private drawRain(g: Phaser.GameObjects.Graphics, time: number): void {
    if (this.reduceMotion) return;
    const cam = this.cameras.main;
    const width = cam.width / this.camZoom;
    const height = cam.height / this.camZoom;
    const left = this.camX - width / 2;
    const top = this.camY - height / 2;
    g.lineStyle(1, 0xcfe8f0, 0.11);
    for (let i = 0; i < 42; i += 1) {
      const baseX = left + (((i * 211 + 37) % 431) / 431) * width;
      const speed = 0.085 + (i % 5) * 0.012;
      const fall = (time * speed + i * 0.137) % 1;
      const drift = fall * 46 - 23;
      const y = top + fall * height;
      g.lineBetween(baseX + drift, y, baseX + drift - 5, y + 15);
    }
  }

  /* ---------- موجودیت‌ها، اجسام و برچسب‌ها ---------- */

  private drawBodyAt(g: Phaser.GameObjects.Graphics, pos: Point, bodyColor: number): void {
    const w = gridPointToWorld(pos.x, pos.y);
    g.lineStyle(2, COLORS.red, 0.45);
    g.strokeEllipse(w.x, w.y + 1, 31, 15);
    g.fillStyle(COLORS.blood, 0.24);
    g.fillEllipse(w.x, w.y + 1, 31, 15);
    g.fillStyle(0x3c1218, 0.97);
    g.fillEllipse(w.x, w.y - 1, 27, 13);
    g.fillStyle(bodyColor, 0.72);
    g.fillCircle(w.x - 7, w.y - 3, 5.8);
    g.lineStyle(1.5, 0x0b0d12, 0.75);
    g.strokeEllipse(w.x, w.y - 1, 27, 13);
    g.strokeCircle(w.x - 7, w.y - 3, 5.8);
  }

  private drawBodies(g: Phaser.GameObjects.Graphics): void {
    const state = this.state;
    if (!state) return;
    for (const body of state.bodies) {
      if (body.hidden) continue;
      this.drawBodyAt(g, body.pos, body.kind === 'target' ? COLORS.targetBody : COLORS.guardBody);
    }
    if (state.target.executed && !state.bodies.some((b) => b.kind === 'target')) {
      this.drawBodyAt(g, state.target.pos, COLORS.targetBody);
    }
  }

  private drawCameraDevice(g: Phaser.GameObjects.Graphics, _time: number): void {
    const state = this.state;
    if (!state) return;
    const cam = state.camera;
    const w = gridPointToWorld(cam.pos.x, cam.pos.y);
    const alerted = cam.alertedUntil > state.time;
    const color = cam.disabled ? 0x596472 : alerted ? COLORS.red : COLORS.amber;
    const dir = facingWorld(cam.angle);

    g.fillStyle(COLORS.shadow, 0.45);
    g.fillEllipse(w.x, w.y + 2, 26, 12);
    if (alerted && !cam.disabled) {
      const pulse = this.reduceMotion ? 0.5 : 0.35 + 0.35 * Math.sin(state.time * 14);
      g.lineStyle(2, COLORS.red, pulse);
      g.strokeEllipse(w.x, w.y + 2, 36, 18);
    }

    const body = isoDiamond(w.x, w.y - 11, 32, 16);
    g.fillStyle(color, cam.disabled ? 0.55 : 1);
    fillPoly(g, body, true, true);
    g.lineStyle(1.5, COLORS.dark, 0.9);
    strokePoly(g, body, true, true);
    g.fillStyle(COLORS.dark, 0.95);
    g.fillCircle(w.x + dir.x * 4.5, w.y - 11 + dir.y * 4.5, 3.6);
    g.fillStyle(COLORS.bone, cam.disabled ? 0.35 : 0.85);
    g.fillCircle(w.x + dir.x * 4.5, w.y - 11 + dir.y * 4.5, 1.4);

    if (!cam.disabled && (cam.fill > 0.01 || alerted)) {
      const barW = 36;
      g.fillStyle(COLORS.dark, 0.88);
      g.fillRect(w.x - barW / 2 - 1, w.y - 33, barW + 2, 6);
      g.fillStyle(alerted ? COLORS.redHot : COLORS.amber, 1);
      g.fillRect(w.x - barW / 2, w.y - 32, barW * Math.max(0, Math.min(1, cam.fill)), 4);
    }
  }

  private drawUnitMarker(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    facingDeg: number,
    bodyColor: number,
    headColor: number,
    accentColor: number,
    crouched: boolean,
    ringAlpha: number,
  ): void {
    const dir = facingWorld(facingDeg);
    const perp = { x: -dir.y, y: dir.x };

    // سایه و حلقهٔ زمین
    g.fillStyle(COLORS.shadow, 0.46);
    g.fillEllipse(x, y + 6, 32, 14);
    g.fillStyle(accentColor, ringAlpha * 0.16);
    g.fillEllipse(x, y + 5, 30, 14);
    g.lineStyle(2, accentColor, ringAlpha);
    g.strokeEllipse(x, y + 5, 30, 14);

    // پیکان جهت نگاه روی زمین
    const tip = { x: x + dir.x * 23, y: y + 3 + dir.y * 20 };
    const left = {
      x: x + dir.x * 13 + perp.x * 5,
      y: y + 3 + dir.y * 11 + perp.y * 5,
    };
    const right = {
      x: x + dir.x * 13 - perp.x * 5,
      y: y + 3 + dir.y * 11 - perp.y * 5,
    };
    g.fillStyle(accentColor, 0.92);
    g.fillTriangle(tip.x, tip.y, left.x, left.y, right.x, right.y);

    // بدن و سر
    const bodyY = y - (crouched ? 3 : 8);
    const bodyW = crouched ? 22 : 17;
    const bodyH = crouched ? 15 : 22;
    g.fillStyle(bodyColor, 1);
    g.fillEllipse(x, bodyY, bodyW, bodyH);
    g.lineStyle(1.5, COLORS.dark, 0.8);
    g.strokeEllipse(x, bodyY, bodyW, bodyH);

    const headY = bodyY - (crouched ? 8 : 13);
    const headX = x + dir.x * 2;
    g.fillStyle(headColor, 1);
    g.fillCircle(headX, headY, 5.5);
    g.lineStyle(1.25, COLORS.dark, 0.85);
    g.strokeCircle(headX, headY, 5.5);
  }

  private drawAttentionBar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    attention: number,
    color: number,
  ): void {
    const width = 26;
    const clamped = Math.max(0, Math.min(1, attention));
    g.fillStyle(COLORS.dark, 0.86);
    g.fillRect(x - width / 2 - 1, y - 42, width + 2, 6);
    g.fillStyle(color, 1);
    g.fillRect(x - width / 2, y - 41, width * clamped, 4);
  }

  private drawEntities(g: Phaser.GameObjects.Graphics, _time: number): void {
    const state = this.state;
    if (!state) return;

    type Actor =
      | { kind: 'guard'; depth: number; guard: GuardRuntime }
      | { kind: 'target'; depth: number; target: TargetRuntime }
      | { kind: 'player'; depth: number };

    const actors: Actor[] = [];
    for (const guard of state.guards) {
      if (guard.down) continue;
      actors.push({ kind: 'guard', depth: guard.pos.x + guard.pos.y, guard });
    }
    if (state.target.active && !state.target.executed) {
      actors.push({
        kind: 'target',
        depth: state.target.pos.x + state.target.pos.y,
        target: state.target,
      });
    }
    actors.push({
      kind: 'player',
      depth: state.player.pos.x + state.player.pos.y,
    });
    actors.sort((a, b) => a.depth - b.depth);

    for (const actor of actors) {
      if (actor.kind === 'guard') {
        const guard = actor.guard;
        const w = gridPointToWorld(guard.pos.x, guard.pos.y);
        const modeColor = GUARD_MODE_COLOR[guard.mode];
        const calm = guard.mode === 'PATROL';
        this.drawUnitMarker(
          g,
          w.x,
          w.y,
          guard.facing,
          COLORS.guardBody,
          COLORS.guardHead,
          modeColor,
          false,
          calm ? 0.55 : 0.95,
        );
        if (guard.attention > 0.02) {
          this.drawAttentionBar(g, w.x, w.y, guard.attention, modeColor);
        }
      } else if (actor.kind === 'target') {
        const target = actor.target;
        const w = gridPointToWorld(target.pos.x, target.pos.y);
        this.drawUnitMarker(
          g,
          w.x,
          w.y,
          target.facing,
          COLORS.targetBody,
          COLORS.targetHead,
          0xf0b45a,
          false,
          0.95,
        );
        // کیف مدارک حسابدار
        g.fillStyle(0x2a2118, 0.95);
        g.fillRect(w.x - 15, w.y - 10, 7, 9);
        g.lineStyle(1, COLORS.amber, 0.9);
        g.strokeRect(w.x - 15, w.y - 10, 7, 9);
      } else {
        const player = state.player;
        const w = gridPointToWorld(player.pos.x, player.pos.y);
        const selected = state.noisemakerSelected;
        this.drawUnitMarker(
          g,
          w.x,
          w.y,
          player.facing,
          COLORS.playerBody,
          0xf7f0e2,
          selected ? COLORS.amber : COLORS.teal,
          player.crouched,
          selected ? 0.95 : 0.78,
        );

        // حلقهٔ پیشرفت کنش جاری (خنثی‌سازی/اجرا/دفتر/فیوز/استخراج)
        const action = player.action;
        if (action) {
          const progress = Math.max(0.02, Math.min(1, action.elapsed / action.duration));
          const cx = w.x;
          const cy = w.y - 8;
          g.lineStyle(4.5, COLORS.dark, 0.72);
          g.strokeCircle(cx, cy, 25);
          g.lineStyle(3.5, COLORS.teal, 0.96);
          const arc = circlePoints(cx, cy, 25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress, 28);
          strokePoly(g, arc, false, false);
        }
      }
    }
  }

  private showLabel(
    key: string,
    text: string,
    x: number,
    y: number,
    color: string,
    alpha: number,
    size = 12,
  ): void {
    let label = this.labels.get(key);
    if (!label) {
      label = this.add
        .text(0, 0, text, {
          fontFamily: 'Vazirmatn, Tahoma, sans-serif',
          fontStyle: 'bold',
          fontSize: `${size}px`,
          color,
          stroke: '#0b0d12',
          strokeThickness: 4,
          align: 'center',
        })
        .setOrigin(0.5, 1)
        .setDepth(20)
        .setResolution(2);
      this.labels.set(key, label);
    }
    if (label.text !== text) label.setText(text);
    if (label.style.color !== color) label.setColor(color);
    label.setPosition(x, y);
    if (label.alpha !== alpha) label.setAlpha(alpha);
    if (!label.visible) label.setVisible(true);
    this.labelTouched.add(key);
  }

  private updateLabels(time: number): void {
    const state = this.state;
    if (!state) return;
    const mission = state.mission;
    this.labelTouched.clear();

    for (const item of state.interactables) {
      const w = cellCenterWorld(item.col, item.row);
      this.showLabel(
        `int:${item.id}`,
        item.used ? `${item.label} · انجام شد` : item.label,
        w.x,
        w.y - 15,
        item.used ? '#707a86' : '#ece4d3',
        item.used ? 0.5 : 0.95,
      );
    }

    for (const spot of state.hideSpots) {
      const w = cellCenterWorld(spot.col, spot.row);
      const occupied = spot.occupiedBodies > 0;
      this.showLabel(
        `hide:${spot.id}`,
        occupied ? `مخفیگاه · ${spot.label} · پنهان` : `مخفیگاه · ${spot.label}`,
        w.x,
        w.y - 14,
        occupied ? '#52bdb5' : '#8b96a3',
        occupied ? 0.9 : 0.78,
      );
    }

    const ex = cellCenterWorld(mission.extraction.col, mission.extraction.row);
    const exPulse = this.reduceMotion ? 0.92 : 0.82 + 0.18 * Math.sin(time * 4);
    this.showLabel(
      'extract',
      state.targetDone ? 'حصار ساحلی · استخراج' : 'حصار ساحلی',
      ex.x,
      ex.y - 16,
      state.targetDone ? '#52bdb5' : '#8f9aa7',
      state.targetDone ? exPulse : 0.82,
      13,
    );

    for (const door of mission.doors) {
      const open = isDoorOpen(state.grid, door.col, door.row);
      const w = cellCenterWorld(door.col, door.row);
      this.showLabel(
        `door:${door.id}`,
        open ? 'درِ کارتی · باز' : 'درِ کارتی دفتر',
        w.x,
        w.y - DOOR_HEIGHT - 24,
        open ? '#52bdb5' : '#f0b45a',
        0.92,
      );
    }

    const camW = gridPointToWorld(state.camera.pos.x, state.camera.pos.y);
    const camAlerted = state.camera.alertedUntil > state.time;
    this.showLabel(
      'camera',
      state.camera.disabled ? 'دوربین · خاموش' : camAlerted ? 'دوربین · هشدار' : 'دوربین',
      camW.x,
      camW.y - 40,
      state.camera.disabled ? '#707a86' : camAlerted ? '#ffb3b8' : '#f0b45a',
      0.88,
    );

    const target = state.target;
    if (target.active && !target.executed) {
      const w = gridPointToWorld(target.pos.x, target.pos.y);
      this.showLabel('entity:target', target.name, w.x, w.y - 46, '#f0b45a', 0.96, 13);
    }

    for (const guard of state.guards) {
      if (guard.down) continue;
      const w = gridPointToWorld(guard.pos.x, guard.pos.y);
      this.showLabel(
        `entity:${guard.id}`,
        `${guard.name} · ${GUARD_MODE_FA[guard.mode]}`,
        w.x,
        w.y - 50,
        GUARD_MODE_CSS[guard.mode],
        guard.mode === 'PATROL' ? 0.88 : 1,
      );
    }

    const player = state.player;
    const pw = gridPointToWorld(player.pos.x, player.pos.y);
    this.showLabel(
      'entity:player',
      this.meta?.callsign ?? 'مأمور',
      pw.x,
      pw.y - (player.crouched ? 36 : 44),
      '#ece4d3',
      0.95,
    );

    for (const [key, label] of this.labels) {
      if (!this.labelTouched.has(key) && label.visible) label.setVisible(false);
    }
  }
}
