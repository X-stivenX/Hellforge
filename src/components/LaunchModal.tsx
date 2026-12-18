import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpFromLine,
  BookmarkPlus,
  CornerDownLeft,
  Hand,
  Keyboard,
  Maximize2,
  Minimize2,
  MousePointer,
  Pause,
  RotateCw,
  Settings2,
  Terminal,
  X,
} from 'lucide-react';
import { ExtraModButton, LauncherState, RenderMode, SaveGame } from '../types/launcher';
import {
  DOOM_WEAPON_WHEEL_SLOTS,
  buildAutoexecCfg,
  isSaveCompatibleWithIwad,
} from '../data/defaults';
import { getStoredIwadBytes, getStoredModBytes, getStoredSaveBytes } from '../utils/idbStorage';
import {
  dispatchDoomKeyEvent,
  dispatchDoomMouseMove,
  resetVirtualDoomMouse,
  setVirtualTouchPointerLock,
} from '../utils/keyMap';
import {
  getCoreButtonShapeClasses,
  getExtraButtonShapeClasses,
  resolveExtraButtonShape,
} from '../utils/buttonShape';
import { AltFireScopeIcon, BulletFireIcon, WeaponWheelIcon } from './HudIcons';
import {
  WeaponWheel,
  WeaponWheelGeometry,
  WeaponWheelHandle,
  computeWeaponWheelGeometry,
  resolveWeaponWheelSlot,
} from './WeaponWheel';

interface LaunchModalProps {
  state: LauncherState;
  launchArgs: string[];
  latestProfileSave: SaveGame | null;
  onQuickSaveSnapshot: (bytes: Uint8Array | null, fileName?: string) => Promise<void>;
  onSetRenderMode?: (mode: RenderMode) => void;
  onClearSaveSelection?: () => void;
  onClose: () => void;
}

interface EmscriptenFsHandle {
  mkdir: (path: string) => void;
  mkdirTree?: (path: string) => void;
  chdir?: (path: string) => void;
  cwd?: () => string;
  symlink?: (oldpath: string, newpath: string) => void;
  mount?: (type: unknown, opts: Record<string, unknown>, mountpoint: string) => void;
  syncfs?: (populate: boolean, callback: (err: unknown) => void) => void;
  filesystems?: { IDBFS?: unknown; MEMFS?: unknown };
  analyzePath?: (path: string) => { exists: boolean };
  readdir?: (path: string) => string[];
  readFile?: (path: string) => Uint8Array;
  stat?: (path: string) => { size: number; mtime: Date | number };
  writeFile: (path: string, data: Uint8Array | string) => void;
}

interface GzdoomModuleHandle {
  noInitialRun?: boolean;
  canvas: HTMLCanvasElement;
  FS?: EmscriptenFsHandle;
  locateFile?: (path: string) => string;
  print?: (text: string) => void;
  printErr?: (text: string) => void;
  onAbort?: (what: unknown) => void;
  quit?: (status: number, toThrow: unknown) => void;
  onRuntimeInitialized?: () => void;
  setStatus?: (text: string) => void;
  callMain: (args: string[]) => void;
  pauseMainLoop?: () => void;
  resumeMainLoop?: () => void;
}

declare global {
  interface Window {
    Module?: GzdoomModuleHandle;
    FS?: EmscriptenFsHandle;
    __hfGzdoomBooted?: boolean;
    __hfGzdoomScriptLoaded?: boolean;
    __hfTargetCanvasSize?: { width: number; height: number } | null;
  }
}

const ERRNO_DESCRIPTIONS: Record<number, string> = {
  1: 'EPERM (Operación no permitida)',
  2: 'ENOENT (Archivo o directorio no encontrado)',
  5: 'EIO (Error de entrada/salida)',
  9: 'EBADF (Descriptor inválido)',
  13: 'EACCES (Permiso denegado)',
  17: 'EEXIST (El archivo o directorio ya existe)',
  20: 'EEXIST / ENOTDIR (Ya existe o ruta inválida)',
  21: 'EISDIR (Es un directorio)',
  22: 'EINVAL (Argumento o ruta inválida)',
  28: 'ENOSPC (Sin espacio en memoria MEMFS)',
  44: 'ENOENT (Archivo o ruta no encontrada en MEMFS)',
};

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function makeDirSafe(fs: EmscriptenFsHandle, dirPath: string) {
  if (typeof fs.mkdirTree === 'function') {
    fs.mkdirTree(dirPath);
    return;
  }
  const segments = dirPath.split('/').filter(Boolean);
  let cursor = '';
  for (const segment of segments) {
    cursor += `/${segment}`;
    try {
      if (fs.analyzePath?.(cursor)?.exists) continue;
      fs.mkdir(cursor);
    } catch (err) {
      const errno = (err as { errno?: number })?.errno;
      if (errno !== 17 && errno !== 20) {
        throw err;
      }
    }
  }
}

function formatEngineError(err: unknown, step: string, stderrLines: string[]): string {
  const errObj = err as { name?: string; message?: string; errno?: number; stack?: string } | null;
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : String(err ?? 'Error desconocido');
  const errno = typeof errObj?.errno === 'number' ? errObj.errno : undefined;
  const errnoInfo =
    errno !== undefined
      ? `errno=${errno} (${ERRNO_DESCRIPTIONS[errno] || 'Error Emscripten FS'})`
      : '';
  const nameInfo = errObj?.name ? `[${errObj.name}]` : '';
  const tailStderr = stderrLines.slice(-4).join(' | ');
  const parts = [
    `Paso: ${step}`,
    [nameInfo, rawMessage, errnoInfo].filter(Boolean).join(' · '),
    tailStderr ? `Stderr: ${tailStderr}` : '',
  ].filter(Boolean);
  return parts.join('\n');
}

function probeMaxVertexUniformVectors(): number | null {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      (probeCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (probeCanvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return null;
    const maxUniforms = gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS) as number;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return typeof maxUniforms === 'number' && Number.isFinite(maxUniforms) ? maxUniforms : null;
  } catch {
    return null;
  }
}

function isShaderFailureText(text: string): boolean {
  return /MAX_VERTEX_UNIFORM|Init Shader|Link Shader|Compile Shader|uniforms count exceeds|GLSL|WebGL/i.test(
    text
  );
}

function buildSafeGzdoomIni(
  rawIni: string,
  opts: {
    targetW: number;
    targetH: number;
  }
): string {
  const safeGlobalHeader = [
    '[GlobalSettings]',
    'gl_es=true',
    'gles_force_glsl_v100=true',
    'gles_max_lights_per_surface=4',
    'gles_glsl_precision=0',
    'gl_light_shadowmap=false',
    'gl_light_models=false',
    'gl_lights=false',
    'gl_dynlight_shader=false',
    'r_dynlights=false',
    'gl_ssao=0',
    'gl_bloom=false',
    'gl_lens=false',
    'gl_fxaa=0',
    'gl_multisample=0',
    'gl_menu_blur=0',
    'gl_texture_filter=0',
    'gl_texture_filter_anisotropic=1',
    'vid_vsync=false',
    'vid_fps=0',
    'vid_scalemode=0',
    'vid_scalefactor=1',
    'cl_maxdecals=64',
    'vid_preferbackend=1',
    'vid_rendermode=4',
    'saveloadconfirmation=false',
    'quicksavenum=0',
    'save_dir=/saves',
  ].join('\n');

  if (!rawIni.trim()) {
    return [
      '[FileSearch.Directories]',
      'Path=/',
      'Path=/hellforge',
      '',
      '[SoundfontSearch.Directories]',
      'Path=/soundfonts',
      '',
      safeGlobalHeader,
      `vid_defwidth=${opts.targetW}`,
      `vid_defheight=${opts.targetH}`,
      `win_w=${opts.targetW}`,
      `win_h=${opts.targetH}`,
      'vid_fullscreen=false',
      '',
    ].join('\n');
  }

  const patched = rawIni
    .replace('[FileSearch.Directories]\n', '[FileSearch.Directories]\nPath=/\nPath=/hellforge\n')
    .replace('[SoundfontSearch.Directories]\n', '[SoundfontSearch.Directories]\nPath=/soundfonts\n')
    .replace(/saveloadconfirmation=(true|false)/g, 'saveloadconfirmation=false')
    .replace(/quicksavenum=-?\d+/g, 'quicksavenum=0')
    .replace(/gl_es=(true|false)/g, 'gl_es=true')
    .replace(/gl_light_shadowmap=(true|false)/g, 'gl_light_shadowmap=false')
    .replace(/gl_light_models=(true|false)/g, 'gl_light_models=false')
    .replace(/gl_lights=(true|false)/g, 'gl_lights=false')
    .replace(/gl_dynlight_shader=(true|false)/g, 'gl_dynlight_shader=false')
    .replace(/r_dynlights=(true|false)/g, 'r_dynlights=false')
    .replace(/gl_bloom=(true|false)/g, 'gl_bloom=false')
    .replace(/gl_ssao=\d+/g, 'gl_ssao=0')
    .replace(/gl_multisample=\d+/g, 'gl_multisample=0')
    .replace(/gl_menu_blur=-?\d+/g, 'gl_menu_blur=0')
    .replace(/gl_texture_filter=\d+/g, 'gl_texture_filter=0')
    .replace(/vid_vsync=(true|false)/g, 'vid_vsync=false')
    .replace(/vid_fps=(true|false|\d+)/g, 'vid_fps=0')
    .replace(/vid_scalemode=\d+/g, 'vid_scalemode=0')
    .replace(/vid_scalefactor=[\d.]+/g, 'vid_scalefactor=1')
    .replace(/cl_maxdecals=\d+/g, 'cl_maxdecals=64')
    .replace(/vid_preferbackend=\d+/g, 'vid_preferbackend=1')
    .replace(/vid_rendermode=\d+/g, 'vid_rendermode=4')
    .replace(/vid_defwidth=\d+/g, `vid_defwidth=${opts.targetW}`)
    .replace(/vid_defheight=\d+/g, `vid_defheight=${opts.targetH}`)
    .replace(/win_w=\d+/g, `win_w=${opts.targetW}`)
    .replace(/win_h=\d+/g, `win_h=${opts.targetH}`)
    .replace(/save_dir=.*/g, 'save_dir=/saves')
    .replace('[GlobalSettings]\n', `${safeGlobalHeader}\n`);

  return patched;
}

export function LaunchModal({
  state,
  launchArgs,
  latestProfileSave,
  onQuickSaveSnapshot,
  onClearSaveSelection,
  onClose,
}: LaunchModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const joystickRef = useRef<HTMLDivElement | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const fireBtnRef = useRef<HTMLButtonElement | null>(null);
  const altFireBtnRef = useRef<HTMLButtonElement | null>(null);
  const weaponsBtnRef = useRef<HTMLButtonElement | null>(null);
  const keyFlashRef = useRef<HTMLDivElement | null>(null);
  const weaponWheelRef = useRef<WeaponWheelHandle | null>(null);
  const softKeyboardInputRef = useRef<HTMLInputElement | null>(null);

  // Serialized IDBFS sync queue to prevent concurrent FS.syncfs calls
  const fsSyncQueueRef = useRef<Promise<void>>(Promise.resolve());
  const idbfsMountedRef = useRef(false);

  // Snapshot initial launch state so quick saves don't re-trigger WASM boot
  const initialStateRef = useRef(state);

  // Non-reactive ring buffer for console output (zero re-renders during gameplay)
  const consoleLogRef = useRef<string[]>([]);

  // Independent multi-touch pointer trackers
  const joyPointerIdRef = useRef<number | null>(null);
  const heldMoveKeysRef = useRef<Set<string>>(new Set());

  const lookPointerIdRef = useRef<number | null>(null);
  const lookLastPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const firePointerIdRef = useRef<number | null>(null);
  const fireLastPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const altFirePointerIdRef = useRef<number | null>(null);
  const altFireLastPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const weaponsPointerIdRef = useRef<number | null>(null);
  const weaponWheelGeomRef = useRef<WeaponWheelGeometry | null>(null);
  const weaponWheelSlotRef = useRef<number | null>(null);

  const [status, setStatus] = useState<'booting' | 'running' | 'error'>('booting');
  const [statusText, setStatusText] = useState<string>('Inicializando GZDoom WebAssembly...');
  const [bootProgress, setBootProgress] = useState<number>(8);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [consoleLog, setConsoleLog] = useState<string[]>([]);
  const [stateNotice, setStateNotice] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );
  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );
  const [dismissPortraitHint, setDismissPortraitHint] = useState(false);
  const [showGameMenu, setShowGameMenu] = useState(false);
  const [showCliDrawer, setShowCliDrawer] = useState(false);
  const [errorCategory, setErrorCategory] = useState<'shader' | 'save' | 'other'>('other');
  const [failedWithLoadgame, setFailedWithLoadgame] = useState(false);

  const activeButtons = state.extraButtons.filter((b) => b.active);
  const sensitivity = state.lookSensitivity || 1.6;
  const sensitivityRef = useRef(sensitivity);
  sensitivityRef.current = sensitivity;
  const hapticRef = useRef(state.hapticEnabled);
  hapticRef.current = state.hapticEnabled;
  const showCliRef = useRef(showCliDrawer);
  showCliRef.current = showCliDrawer;

  const appendLog = (line: string) => {
    const clean = String(line ?? '').trim();
    if (!clean) return;
    const next = [...consoleLogRef.current.slice(-39), clean];
    consoleLogRef.current = next;
    if (showCliRef.current) {
      setConsoleLog(next.slice(-15));
    }
  };

  const syncIdbfs = (fs: EmscriptenFsHandle | undefined, populate: boolean): Promise<void> => {
    if (!fs || typeof fs.syncfs !== 'function' || !idbfsMountedRef.current) {
      return Promise.resolve();
    }
    const job = fsSyncQueueRef.current.then(
      () =>
        new Promise<void>((resolve) => {
          try {
            fs.syncfs?.(populate, () => resolve());
          } catch {
            resolve();
          }
        })
    );
    fsSyncQueueRef.current = job;
    return job;
  };

  const setKeyFlashDom = (text: string | null) => {
    const el = keyFlashRef.current;
    if (!el) return;
    if (text) {
      el.textContent = text;
      el.classList.remove('hidden');
    } else {
      el.textContent = '';
      el.classList.add('hidden');
    }
  };

  const setFireActiveDom = (active: boolean) => {
    const el = fireBtnRef.current;
    if (!el) return;
    if (active) {
      el.classList.add('bg-secondary-container', 'text-on-secondary-container', 'border-primary', 'ring-4', 'ring-secondary/50');
      el.classList.remove('bg-primary-container/90', 'text-on-primary-container', 'border-outline');
    } else {
      el.classList.remove('bg-secondary-container', 'text-on-secondary-container', 'border-primary', 'ring-4', 'ring-secondary/50');
      el.classList.add('bg-primary-container/90', 'text-on-primary-container', 'border-outline');
    }
  };

  const setAltFireActiveDom = (active: boolean) => {
    const el = altFireBtnRef.current;
    if (!el) return;
    if (active) {
      el.classList.add('bg-secondary-container', 'text-on-secondary-container', 'border-primary', 'ring-2', 'ring-secondary/60');
      el.classList.remove('bg-surface-container-high/85', 'text-secondary', 'border-secondary/75');
    } else {
      el.classList.remove('bg-secondary-container', 'text-on-secondary-container', 'border-primary', 'ring-2', 'ring-secondary/60');
      el.classList.add('bg-surface-container-high/85', 'text-secondary', 'border-secondary/75');
    }
  };

  const setWeaponsActiveDom = (active: boolean) => {
    const el = weaponsBtnRef.current;
    if (!el) return;
    if (active) {
      el.classList.add('bg-secondary-container', 'text-on-secondary-container', 'border-primary', 'ring-2', 'ring-secondary/60');
      el.classList.remove('bg-surface-container/80', 'border-secondary/75', 'text-secondary');
    } else {
      el.classList.remove('bg-secondary-container', 'text-on-secondary-container', 'border-primary', 'ring-2', 'ring-secondary/60');
      el.classList.add('bg-surface-container/80', 'border-secondary/75', 'text-secondary');
    }
  };

  const flashNotice = (msg: string) => {
    setStateNotice(msg);
    window.setTimeout(() => setStateNotice(null), 2200);
  };

  // Track Fullscreen & Landscape Orientation
  useEffect(() => {
    const updateViewportFlags = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      setIsPortrait(window.innerHeight > window.innerWidth);
    };

    document.addEventListener('fullscreenchange', updateViewportFlags);
    window.addEventListener('resize', updateViewportFlags);
    window.addEventListener('orientationchange', updateViewportFlags);

    // Attempt landscape orientation lock (works when browser permits / fullscreen active)
    const orientationApi = screen.orientation as ScreenOrientation & {
      lock?: (orientation: string) => Promise<void>;
      unlock?: () => void;
    };
    orientationApi?.lock?.('landscape')?.catch(() => {});

    return () => {
      document.removeEventListener('fullscreenchange', updateViewportFlags);
      window.removeEventListener('resize', updateViewportFlags);
      window.removeEventListener('orientationchange', updateViewportFlags);
      try {
        orientationApi?.unlock?.();
      } catch {
        // ignore
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    if (window.__hfGzdoomBooted) {
      sessionStorage.setItem('hf_autolaunch', '1');
      window.location.reload();
      return;
    }

    const stderrBuffer: string[] = [];
    let currentStep = 'Inicializando entorno WASM';

    async function bootGzdoomWasm() {
      const bootState = initialStateRef.current;
      const canvas = canvasRef.current;
      if (!canvas) return;

      const selectedIwad = bootState.iwads.find((i) => i.file === bootState.selectedIwadFile);
      if (!selectedIwad) {
        setStatus('error');
        setErrorMsg('No hay ningún archivo IWAD (.wad) seleccionado.');
        return;
      }

      try {
        setStatus('booting');
        setBootProgress(10);
        currentStep = 'Preparando perfil de lanzamiento';
        setStatusText(`Preparando ${selectedIwad.file}...`);
        appendLog(`Perfil seleccionado: ${selectedIwad.file}`);

        // Strict separation: NEVER include the IWAD in -file!
        const iwadLower = selectedIwad.file.toLowerCase();
        const activeMods = bootState.mods.filter(
          (m) => m.active && m.file.toLowerCase() !== iwadLower
        );

        const modEntries = activeMods.map((mod) => ({
          id: mod.id,
          relPath: sanitizeFilename(mod.file),
          originalName: mod.file,
          sizeLabel: mod.sizeLabel,
        }));

        const skipLoadgameSession = sessionStorage.getItem('hf_skip_loadgame') === '1';
        sessionStorage.removeItem('hf_render_fallback');

        let saveMetaToStage: { id: string; relPath: string; fileName: string } | null = null;
        if (bootState.selectedSaveFile && !skipLoadgameSession) {
          const saveMeta = bootState.saves.find((s) => s.fileName === bootState.selectedSaveFile);
          if (saveMeta && isSaveCompatibleWithIwad(saveMeta, selectedIwad.file)) {
            saveMetaToStage = {
              id: saveMeta.id,
              relPath: `/saves/${sanitizeFilename(saveMeta.fileName)}`,
              fileName: saveMeta.fileName,
            };
          } else if (bootState.selectedSaveFile) {
            appendLog(
              `Omitiendo -loadgame (${bootState.selectedSaveFile}): no coincide con IWAD ${selectedIwad.file}.`
            );
          }
        }

        const quickSlotSaveId =
          latestProfileSave && isSaveCompatibleWithIwad(latestProfileSave, selectedIwad.file)
            ? latestProfileSave.id
            : null;

        // Probe mobile WebGL MAX_VERTEX_UNIFORM_VECTORS via throwaway offscreen canvas
        const maxVertexUniforms = probeMaxVertexUniformVectors();
        if (maxVertexUniforms !== null) {
          appendLog(
            `WebGL MAX_VERTEX_UNIFORM_VECTORS=${maxVertexUniforms} · Modo=GLES/WebGL2 mínimo (vid_rendermode 4)`
          );
        }

        // Fixed low internal resolution (640x360) scaled cleanly via CSS object-contain without abrupt resizes
        const targetW = 640;
        const targetH = 360;

        window.__hfTargetCanvasSize = { width: targetW, height: targetH };
        canvas.width = targetW;
        canvas.height = targetH;

        setBootProgress(15);
        currentStep = 'Verificando recursos locales /engine/gzdoom.wasm';
        let rawIni = '';
        try {
          const iniRes = await fetch('/engine/gzdoom.ini', { cache: 'no-store' });
          if (iniRes.ok) {
            rawIni = await iniRes.text();
          }
        } catch {
          // Built-in minimal safe gzdoom.ini fallback will be generated
        }
        const iniText = buildSafeGzdoomIni(rawIni, {
          targetW,
          targetH,
        });

        try {
          const wasmProbe = await fetch('/engine/gzdoom.wasm', { method: 'HEAD' });
          if (!wasmProbe.ok) {
            throw new Error(
              `No se pudo acceder a /engine/gzdoom.wasm (HTTP ${wasmProbe.status} ${wasmProbe.statusText})`
            );
          }
        } catch (probeErr) {
          throw new Error(
            `Fallo de red/CORS al verificar /engine/gzdoom.wasm: ${
              probeErr instanceof Error ? probeErr.message : String(probeErr)
            }`
          );
        }

        if (cancelled) return;

        const autoexecCfgText = buildAutoexecCfg(bootState);
        const iwadRelPath = sanitizeFilename(selectedIwad.file);

        // Relative paths without leading slash '/' inside /hellforge working directory + persistent /saves
        const gzdoomArgs: string[] = ['-iwad', iwadRelPath];
        if (modEntries.length > 0) {
          gzdoomArgs.push('-file', ...modEntries.map((m) => m.relPath));
        }

        // Verify save actually contains payload before adding -loadgame
        let hasValidSavePayload = false;
        if (saveMetaToStage) {
          let probeSave: Uint8Array | null = await getStoredSaveBytes(saveMetaToStage.id);
          hasValidSavePayload = Boolean(probeSave && probeSave.byteLength > 64);
          probeSave = null;
          if (hasValidSavePayload) {
            gzdoomArgs.push('-loadgame', saveMetaToStage.relPath);
          } else {
            appendLog(
              `Omitiendo -loadgame (${saveMetaToStage.fileName}): snapshot sin datos .zds; iniciando mapa limpio.`
            );
            saveMetaToStage = null;
          }
        }

        gzdoomArgs.push(
          '-savedir',
          '/saves',
          '-exec',
          'autoexec.cfg',
          '+vid_fullscreen',
          '0',
          '+vid_defwidth',
          String(targetW),
          '+vid_defheight',
          String(targetH),
          '+vid_preferbackend',
          '1',
          '+vid_rendermode',
          '4',
          '+gl_es',
          '1',
          '+gles_force_glsl_v100',
          '1',
          '+gles_max_lights_per_surface',
          '4',
          '+gles_glsl_precision',
          '0',
          '+gl_lights',
          '0',
          '+gl_dynlight_shader',
          '0',
          '+r_dynlights',
          '0',
          '+gl_bloom',
          '0',
          '+gl_ssao',
          '0',
          '+gl_multisample',
          '0',
          '+gl_texture_filter',
          '0',
          '+vid_vsync',
          '0',
          '+vid_fps',
          '0',
          '+gl_menu_blur',
          '0',
          '+cl_maxdecals',
          '64'
        );

        const usedLoadgame = hasValidSavePayload;
        setFailedWithLoadgame(usedLoadgame);
        let quitTriggered = false;

        const handleEngineFatalFailure = (err: unknown) => {
          quitTriggered = true;
          const formatted = formatEngineError(err, currentStep, stderrBuffer);
          const combined = `${formatted}\n${stderrBuffer.join('\n')}`;

          // Automatic Safe Fallback: -loadgame failed -> Clean launch without -loadgame
          if (
            usedLoadgame &&
            sessionStorage.getItem('hf_skip_loadgame') !== '1'
          ) {
            sessionStorage.setItem('hf_skip_loadgame', '1');
            sessionStorage.setItem('hf_autolaunch', '1');
            setStatus('booting');
            setBootProgress(50);
            setStatusText(
              'Partida guardada incompatible — relanzando limpio sin -loadgame...'
            );
            window.setTimeout(() => window.location.reload(), 120);
            return;
          }

          setErrorCategory(
            isShaderFailureText(combined) ? 'shader' : usedLoadgame ? 'save' : 'other'
          );
          setConsoleLog(consoleLogRef.current.slice(-15));
          setStatus('error');
          setErrorMsg(formatted);
        };

        setBootProgress(20);
        currentStep = 'Inicializando núcleo GZDoom WebAssembly';
        setStatusText('Inicializando núcleo GZDoom WebAssembly...');
        appendLog(`CLI WASM (${targetW}x${targetH}, cwd=/hellforge): gzdoom ${gzdoomArgs.join(' ')}`);

        const runEngineOnRuntime = async () => {
          if (cancelled || !window.Module) return;
          const fs = window.Module.FS || window.FS;
          if (!fs) {
            setStatus('error');
            setErrorMsg('Emscripten FS no está disponible en Module.FS ni en window.FS.');
            return;
          }

          try {
            setBootProgress(56);
            currentStep = 'FS.mkdirTree(/home/web_user/.config/gzdoom)';
            makeDirSafe(fs, '/home/web_user/.config/gzdoom');
            makeDirSafe(fs, '/saves');

            // Mount real Emscripten IDBFS on /saves for IndexedDB save-game persistence
            const idbfs = fs.filesystems?.IDBFS;
            if (idbfs && !idbfsMountedRef.current) {
              try {
                currentStep = 'FS.mount(IDBFS, /saves)';
                fs.mount?.(idbfs, {}, '/saves');
                idbfsMountedRef.current = true;
                setStatusText('Sincronizando partidas guardadas (IDBFS)...');
                await syncIdbfs(fs, true);
                appendLog('IDBFS montado y sincronizado en /saves.');
              } catch (mountErr) {
                const msg = mountErr instanceof Error ? mountErr.message : String(mountErr);
                if (/busy|mounted/i.test(msg)) {
                  idbfsMountedRef.current = true;
                  await syncIdbfs(fs, true);
                } else {
                  appendLog(`Aviso IDBFS (/saves): ${msg}`);
                }
              }
            }

            try {
              if (!fs.analyzePath?.('/home/web_user/.config/gzdoom/savegames')?.exists) {
                fs.symlink?.('/saves', '/home/web_user/.config/gzdoom/savegames');
              }
            } catch {
              // ignore if symlink exists or unsupported
            }

            try {
              if (!fs.analyzePath?.('/Save')?.exists) {
                fs.symlink?.('/saves', '/Save');
              }
            } catch {
              // ignore
            }

            currentStep = 'FS.mkdirTree(/hellforge)';
            makeDirSafe(fs, '/hellforge');

            try {
              if (!fs.analyzePath?.('/hellforge/save')?.exists) {
                fs.symlink?.('/saves', '/hellforge/save');
              }
            } catch {
              // ignore
            }

            currentStep = 'FS.chdir(/hellforge)';
            if (typeof fs.chdir === 'function') {
              fs.chdir('/hellforge');
            }
            const activeCwd = typeof fs.cwd === 'function' ? fs.cwd() : '/hellforge';
            appendLog(`Directorio de trabajo Emscripten: ${activeCwd}`);

            // Expose preloaded /gzdoom.pk3, /brightmaps.pk3, /lights.pk3, etc. inside CWD
            const preloadedAssets = [
              'gzdoom.pk3',
              'brightmaps.pk3',
              'lights.pk3',
              'game_support.pk3',
              'game_widescreen_gfx.pk3',
              'soundfonts',
            ];
            for (const asset of preloadedAssets) {
              try {
                if (
                  fs.analyzePath?.(`/${asset}`)?.exists &&
                  !fs.analyzePath?.(asset)?.exists &&
                  typeof fs.symlink === 'function'
                ) {
                  fs.symlink(`/${asset}`, asset);
                }
              } catch {
                // Non-fatal if already exists or symlink unavailable
              }
            }

            currentStep = 'FS.writeFile(gzdoom.ini)';
            fs.writeFile('/home/web_user/.config/gzdoom/gzdoom.ini', iniText);
            fs.writeFile('gzdoom.ini', iniText);

            currentStep = 'FS.writeFile(autoexec.cfg)';
            fs.writeFile('/home/web_user/.config/gzdoom/autoexec.cfg', `${autoexecCfgText}\n`);
            fs.writeFile('autoexec.cfg', `${autoexecCfgText}\n`);

            // Stream IWAD -> MEMFS once and immediately release JS reference to avoid RAM spikes
            setStatusText(`Montando ${selectedIwad.file} (${selectedIwad.sizeLabel})...`);
            setBootProgress(64);
            currentStep = `FS.writeFile(${iwadRelPath})`;
            let iwadBytes: Uint8Array | null = await getStoredIwadBytes(selectedIwad.id);
            if (cancelled) {
              iwadBytes = null;
              return;
            }
            if (!iwadBytes) {
              throw new Error(`No se encontraron los datos de ${selectedIwad.file} en IndexedDB.`);
            }
            if (!fs.analyzePath?.(iwadRelPath)?.exists) {
              fs.writeFile(iwadRelPath, iwadBytes);
              appendLog(`FS.writeFile(${iwadRelPath}) [${iwadBytes.byteLength} bytes]`);
            }
            iwadBytes = null;

            // Stream each mod one by one into MEMFS once, releasing each temporary ArrayBuffer immediately
            const totalMods = modEntries.length;
            for (let idx = 0; idx < totalMods; idx += 1) {
              const mod = modEntries[idx];
              const pct = 66 + Math.round(((idx + 1) / Math.max(1, totalMods)) * 22);
              setStatusText(`Cargando mod ${idx + 1}/${totalMods}: ${mod.originalName}...`);
              setBootProgress(pct);
              currentStep = `FS.writeFile(${mod.relPath})`;

              let modBytes: Uint8Array | null = await getStoredModBytes(mod.id);
              if (cancelled) {
                modBytes = null;
                return;
              }
              if (modBytes && !fs.analyzePath?.(mod.relPath)?.exists) {
                fs.writeFile(mod.relPath, modBytes);
                appendLog(`FS.writeFile(${mod.relPath}) [${modBytes.byteLength} bytes]`);
              }
              modBytes = null;
            }

            let stagedSaveWritten = false;
            if (saveMetaToStage) {
              setStatusText(`Cargando partida ${saveMetaToStage.fileName}...`);
              setBootProgress(90);
              currentStep = `FS.writeFile(${saveMetaToStage.relPath})`;
              let saveBytes: Uint8Array | null = await getStoredSaveBytes(saveMetaToStage.id);
              if (cancelled) {
                saveBytes = null;
                return;
              }
              if (saveBytes && saveBytes.byteLength > 64) {
                fs.writeFile(saveMetaToStage.relPath, saveBytes);
                fs.writeFile('/saves/save0.zds', saveBytes);
                stagedSaveWritten = true;
                appendLog(`FS.writeFile(${saveMetaToStage.relPath}) [${saveBytes.byteLength} bytes]`);
              }
              saveBytes = null;
            }

            if (quickSlotSaveId && !fs.analyzePath?.('/saves/save0.zds')?.exists) {
              let qsBytes: Uint8Array | null = await getStoredSaveBytes(quickSlotSaveId);
              if (!cancelled && qsBytes && qsBytes.byteLength > 64) {
                fs.writeFile('/saves/save0.zds', qsBytes);
                stagedSaveWritten = true;
                appendLog(`QuickSave slot restaurado (/saves/save0.zds) [${qsBytes.byteLength} bytes]`);
              }
              qsBytes = null;
            }

            if (stagedSaveWritten) {
              await syncIdbfs(fs, false);
            }

            if (cancelled) return;
            setStatusText('Compilando shaders GLES e iniciando motor...');
            setBootProgress(95);
            await new Promise((resolve) => window.setTimeout(resolve, 16));
            if (cancelled) return;

            currentStep = `Module.callMain(${gzdoomArgs.join(' ')})`;
            window.__hfGzdoomBooted = true;
            window.Module.callMain(gzdoomArgs);
            if (quitTriggered || cancelled) return;
            sessionStorage.removeItem('hf_skip_loadgame');
            resetVirtualDoomMouse(canvas);
            setBootProgress(100);
            setStatus('running');
            setStatusText('GZDoom en ejecución');
            canvas.focus();
          } catch (err) {
            if (quitTriggered || cancelled) return;
            const msg = String((err as { message?: string })?.message ?? err ?? '');
            if (msg.includes('unwind') || msg.includes('SimulateInfiniteLoop')) {
              window.__hfGzdoomBooted = true;
              sessionStorage.removeItem('hf_skip_loadgame');
              resetVirtualDoomMouse(canvas);
              setBootProgress(100);
              setStatus('running');
              setStatusText('GZDoom en ejecución');
              canvas.focus();
              return;
            }
            handleEngineFatalFailure(err);
          }
        };

        window.Module = {
          noInitialRun: true,
          canvas,
          locateFile: (file: string) => `/engine/${file}`,
          print: (text: string) => {
            const clean = String(text ?? '').trim();
            if (clean && /fatal|shader|uniform|error|abort/i.test(clean)) {
              stderrBuffer.push(clean);
            }
            appendLog(clean);
          },
          printErr: (text: string) => {
            const clean = String(text ?? '').trim();
            if (clean) stderrBuffer.push(clean);
            appendLog(`[STDERR] ${clean}`);
          },
          onAbort: (what: unknown) => {
            if (cancelled) return;
            handleEngineFatalFailure(
              new Error(`Abort Emscripten: ${String(what ?? 'sin detalle')}`)
            );
          },
          quit: (_exitStatus: number, toThrow: unknown) => {
            if (cancelled || quitTriggered) return;
            quitTriggered = true;
            try {
              window.Module?.pauseMainLoop?.();
            } catch {
              // ignore
            }
            const errDetail =
              typeof toThrow === 'number'
                ? new Error(
                    `Excepción nativa GZDoom (ptr=${toThrow}). Revisa la consola/stderr de abajo.`
                  )
                : toThrow;
            handleEngineFatalFailure(errDetail);
          },
          setStatus: (text: string) => {
            if (!text || cancelled) return;
            const match = text.match(/\((\d+)\s*\/\s*(\d+)\)/);
            if (match) {
              const loaded = Number(match[1]);
              const total = Number(match[2]);
              if (total > 0) {
                const pct = 20 + Math.round((loaded / total) * 35);
                setBootProgress((prev) => Math.max(prev, Math.min(55, pct)));
                const mbDone = (loaded / (1024 * 1024)).toFixed(1);
                const mbTotal = (total / (1024 * 1024)).toFixed(1);
                setStatusText(`Cargando núcleo WASM (${mbDone} / ${mbTotal} MB)...`);
                return;
              }
            }
            setStatusText(text);
          },
          onRuntimeInitialized: () => {
            void runEngineOnRuntime();
          },
          callMain: () => {},
        };

        if (!window.__hfGzdoomScriptLoaded) {
          window.__hfGzdoomScriptLoaded = true;
          const script = document.createElement('script');
          script.src = '/engine/gzdoom.js';
          script.async = true;
          script.onerror = () => {
            if (!cancelled) {
              setStatus('error');
              setErrorMsg(
                'No se pudo cargar el script local /engine/gzdoom.js (error de red o MIME).'
              );
            }
          };
          document.head.appendChild(script);
        } else {
          void runEngineOnRuntime();
        }
      } catch (err) {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(formatEngineError(err, currentStep, stderrBuffer));
        }
      }
    }

    void bootGzdoomWasm();

    return () => {
      cancelled = true;
      window.__hfTargetCanvasSize = null;
      const fs = window.Module?.FS || window.FS;
      void syncIdbfs(fs, false);
      // Release any held virtual keys cleanly on unmount
      const canvas = canvasRef.current;
      for (const k of heldMoveKeysRef.current) {
        dispatchDoomKeyEvent(canvas, 'keyup', k);
      }
      heldMoveKeysRef.current.clear();
      setVirtualTouchPointerLock(canvas, false);
      try {
        window.Module?.pauseMainLoop?.();
      } catch {
        // ignore
      }
    };
  }, []);

  // Periodic & change-detected IDBFS persistence (syncs immediately when .zds files change in /saves)
  useEffect(() => {
    if (status !== 'running') return;

    const getSavesFingerprint = (fs: EmscriptenFsHandle | undefined): string => {
      if (!fs || typeof fs.readdir !== 'function') return '';
      try {
        const entries = (fs.readdir('/saves') ?? []).filter((n) =>
          n.toLowerCase().endsWith('.zds')
        );
        entries.sort();
        return entries
          .map((name) => {
            try {
              const st = fs.stat?.(`/saves/${name}`);
              const mtime =
                st?.mtime instanceof Date
                  ? st.mtime.getTime()
                  : typeof st?.mtime === 'number'
                  ? st.mtime
                  : 0;
              return `${name}:${st?.size ?? 0}:${mtime}`;
            } catch {
              return name;
            }
          })
          .join('|');
      } catch {
        return '';
      }
    };

    const initialFs = window.Module?.FS || window.FS;
    let lastFingerprint = getSavesFingerprint(initialFs);
    let ticks = 0;

    const flushSaves = () => {
      const fs = window.Module?.FS || window.FS;
      void syncIdbfs(fs, false);
    };

    const intervalId = window.setInterval(() => {
      ticks += 1;
      const fs = window.Module?.FS || window.FS;
      const nextFingerprint = getSavesFingerprint(fs);
      if (nextFingerprint !== lastFingerprint || ticks % 3 === 0) {
        lastFingerprint = nextFingerprint;
        void syncIdbfs(fs, false);
      }
    }, 2500);

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushSaves();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', flushSaves);
    window.addEventListener('beforeunload', flushSaves);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', flushSaves);
      window.removeEventListener('beforeunload', flushSaves);
    };
  }, [status]);

  const handleClose = async () => {
    resetVirtualDoomMouse(canvasRef.current);
    const fs = window.Module?.FS || window.FS;
    try {
      await syncIdbfs(fs, false);
    } catch {
      // ignore
    }
    try {
      window.Module?.pauseMainLoop?.();
    } catch {
      // ignore
    }
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    onClose();
  };

  // --- PSP-Style In-Game Save State / Load State ---
  const findNewestZdsInFs = (
    fs: EmscriptenFsHandle
  ): { fullPath: string; fileName: string; bytes: Uint8Array } | null => {
    const dirs = ['/saves', '/Save', '/hellforge/save', '/hellforge'];
    let best: { fullPath: string; fileName: string; mtimeMs: number } | null = null;

    for (const dir of dirs) {
      try {
        const entries = fs.readdir?.(dir) ?? [];
        for (const name of entries) {
          if (!name.toLowerCase().endsWith('.zds')) continue;
          const fullPath = `${dir}/${name}`;
          const st = fs.stat?.(fullPath);
          const mtimeMs =
            st?.mtime instanceof Date
              ? st.mtime.getTime()
              : typeof st?.mtime === 'number'
              ? st.mtime
              : Date.now();
          if (!best || mtimeMs >= best.mtimeMs) {
            best = { fullPath, fileName: name, mtimeMs };
          }
        }
      } catch {
        // Directory may not exist or be empty
      }
    }

    if (!best || typeof fs.readFile !== 'function') return null;
    try {
      const bytes = fs.readFile(best.fullPath);
      return { fullPath: best.fullPath, fileName: best.fileName, bytes };
    } catch {
      return null;
    }
  };

  const handleInGameQuickSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || status !== 'running') return;
    canvas.focus();
    // Trigger GZDoom instant quicksave (F6)
    dispatchDoomKeyEvent(canvas, 'keydown', 'F6');
    window.setTimeout(() => dispatchDoomKeyEvent(canvas, 'keyup', 'F6'), 90);
    flashNotice('Guardando estado...');

    const fs = window.Module?.FS || window.FS;
    let attempts = 0;
    const poll = async () => {
      attempts += 1;
      const found = fs ? findNewestZdsInFs(fs) : null;
      if (found && found.bytes.byteLength > 64) {
        await syncIdbfs(fs, false);
        void onQuickSaveSnapshot(found.bytes, found.fileName);
        flashNotice('Estado guardado ✓');
        return;
      }
      if (attempts < 5) {
        window.setTimeout(() => {
          void poll();
        }, 350);
      } else {
        await syncIdbfs(fs, false);
        void onQuickSaveSnapshot(null);
        flashNotice('Snapshot de perfil guardado ✓');
      }
    };
    window.setTimeout(() => {
      void poll();
    }, 320);
  };

  // Soft-keyboard bridge: opens native mobile keyboard and forwards characters/Backspace/Enter to GZDoom
  const openSoftKeyboard = () => {
    setShowGameMenu(false);
    const input = softKeyboardInputRef.current;
    if (!input) return;
    input.value = '\u200B';
    input.focus({ preventScroll: true });
    try {
      const len = input.value.length;
      input.setSelectionRange(len, len);
    } catch {
      // ignore
    }
  };

  const dispatchTapKey = (rawKey: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    dispatchDoomKeyEvent(canvas, 'keydown', rawKey);
    window.setTimeout(() => dispatchDoomKeyEvent(canvas, 'keyup', rawKey), 35);
  };

  const handleSoftKeyboardChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    const val = el.value;
    if (val.length === 0) {
      dispatchTapKey('Backspace');
    } else {
      const typed = val.replace(/\u200B/g, '');
      for (const ch of typed) {
        dispatchTapKey(ch);
      }
    }
    el.value = '\u200B';
    try {
      el.setSelectionRange(1, 1);
    } catch {
      // ignore
    }
  };

  const handleSoftKeyboardKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      dispatchTapKey('Enter');
      e.currentTarget.blur();
      canvasRef.current?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      dispatchTapKey('Escape');
      e.currentTarget.blur();
      canvasRef.current?.focus();
    } else if (e.key === 'Backspace' && e.currentTarget.value.length <= 1) {
      e.preventDefault();
      dispatchTapKey('Backspace');
    }
  };

  const sendVirtualKey = (type: 'keydown' | 'keyup', rawKey: string, label?: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.focus();
    dispatchDoomKeyEvent(canvas, type, rawKey);
    if (type === 'keydown' && label) {
      setKeyFlashDom(`${label} [${rawKey}]`);
    } else if (type === 'keyup') {
      setKeyFlashDom(null);
    }
  };

  const makeTouchHandlers = (rawKey: string, label?: string) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      sendVirtualKey('keydown', rawKey, label);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      sendVirtualKey('keyup', rawKey);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      sendVirtualKey('keyup', rawKey);
    },
  });

  // --- Left Analog Movement Joystick (Movement ONLY: W / S / A / D) ---
  const syncJoystickKeys = (nx: number, ny: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const deadzone = 0.22;
    const desired = new Set<string>();
    if (ny < -deadzone) desired.add('W');
    if (ny > deadzone) desired.add('S');
    if (nx < -deadzone) desired.add('A');
    if (nx > deadzone) desired.add('D');

    const held = heldMoveKeysRef.current;
    for (const key of held) {
      if (!desired.has(key)) {
        dispatchDoomKeyEvent(canvas, 'keyup', key);
        held.delete(key);
      }
    }
    for (const key of desired) {
      if (!held.has(key)) {
        dispatchDoomKeyEvent(canvas, 'keydown', key);
        held.add(key);
      }
    }
  };

  const updateJoystickFromPointer = (clientX: number, clientY: number) => {
    const el = joystickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = Math.max(24, rect.width * 0.36);

    const rawDx = clientX - cx;
    const rawDy = clientY - cy;
    const dist = Math.hypot(rawDx, rawDy);
    const scaleFactor = dist > maxRadius ? maxRadius / dist : 1;

    const clampedDx = rawDx * scaleFactor;
    const clampedDy = rawDy * scaleFactor;

    // Direct DOM transform avoids React re-render on every touchmove frame
    const layoutScale = initialStateRef.current.dpadLayout.scale || 1;
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = `translate(${clampedDx / layoutScale}px, ${clampedDy / layoutScale}px)`;
    }

    syncJoystickKeys(clampedDx / maxRadius, clampedDy / maxRadius);
  };

  const handleJoystickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    joyPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    canvasRef.current?.focus();
    updateJoystickFromPointer(e.clientX, e.clientY);
  };

  const handleJoystickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    updateJoystickFromPointer(e.clientX, e.clientY);
  };

  const handleJoystickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    joyPointerIdRef.current = null;
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = 'translate(0px, 0px)';
    }
    syncJoystickKeys(0, 0);
  };

  // --- Global Window Pointer Tracking for Continuous 360° Aim Across Any Zone ---
  useEffect(() => {
    const yawGain = 1.15;
    const pitchGain = 0.72;

    const releaseVirtualLockIfIdle = () => {
      if (
        lookPointerIdRef.current === null &&
        firePointerIdRef.current === null &&
        altFirePointerIdRef.current === null
      ) {
        setVirtualTouchPointerLock(canvasRef.current, false);
      }
    };

    const handleGlobalPointerMove = (e: PointerEvent) => {
      const sens = sensitivityRef.current;

      if (lookPointerIdRef.current === e.pointerId) {
        const rawDx = e.clientX - lookLastPosRef.current.x;
        const rawDy = e.clientY - lookLastPosRef.current.y;
        lookLastPosRef.current = { x: e.clientX, y: e.clientY };
        dispatchDoomMouseMove(
          canvasRef.current,
          rawDx * sens * yawGain,
          rawDy * sens * pitchGain
        );
      } else if (firePointerIdRef.current === e.pointerId) {
        const rawDx = e.clientX - fireLastPosRef.current.x;
        const rawDy = e.clientY - fireLastPosRef.current.y;
        fireLastPosRef.current = { x: e.clientX, y: e.clientY };
        dispatchDoomMouseMove(
          canvasRef.current,
          rawDx * sens * yawGain,
          rawDy * sens * pitchGain
        );
      } else if (altFirePointerIdRef.current === e.pointerId) {
        const rawDx = e.clientX - altFireLastPosRef.current.x;
        const rawDy = e.clientY - altFireLastPosRef.current.y;
        altFireLastPosRef.current = { x: e.clientX, y: e.clientY };
        dispatchDoomMouseMove(
          canvasRef.current,
          rawDx * sens * yawGain,
          rawDy * sens * pitchGain
        );
      } else if (weaponsPointerIdRef.current === e.pointerId && weaponWheelGeomRef.current) {
        const geom = weaponWheelGeomRef.current;
        const nextSlot = resolveWeaponWheelSlot(
          e.clientX - geom.centerX,
          e.clientY - geom.centerY
        );
        if (nextSlot !== weaponWheelSlotRef.current) {
          weaponWheelSlotRef.current = nextSlot;
          weaponWheelRef.current?.setSlot(nextSlot);
          if (nextSlot !== null && hapticRef.current) {
            try {
              navigator.vibrate?.(10);
            } catch {
              // ignore unsupported vibrate
            }
          }
        }
      }
    };

    const handleGlobalPointerEnd = (e: PointerEvent) => {
      if (lookPointerIdRef.current === e.pointerId) {
        lookPointerIdRef.current = null;
        releaseVirtualLockIfIdle();
      }
      if (firePointerIdRef.current === e.pointerId) {
        firePointerIdRef.current = null;
        setFireActiveDom(false);
        dispatchDoomKeyEvent(canvasRef.current, 'keyup', 'Control');
        setKeyFlashDom(null);
        releaseVirtualLockIfIdle();
      }
      if (altFirePointerIdRef.current === e.pointerId) {
        altFirePointerIdRef.current = null;
        setAltFireActiveDom(false);
        dispatchDoomKeyEvent(canvasRef.current, 'keyup', 'Z');
        setKeyFlashDom(null);
        releaseVirtualLockIfIdle();
      }
      if (weaponsPointerIdRef.current === e.pointerId) {
        weaponsPointerIdRef.current = null;
        weaponWheelGeomRef.current = null;
        const chosen = weaponWheelRef.current?.close() ?? weaponWheelSlotRef.current;
        weaponWheelSlotRef.current = null;
        setWeaponsActiveDom(false);

        if (e.type === 'pointerup' && chosen !== null) {
          const keyStr = String(chosen);
          const canvas = canvasRef.current;
          canvas?.focus();
          dispatchDoomKeyEvent(canvas, 'keydown', keyStr);
          window.setTimeout(() => dispatchDoomKeyEvent(canvas, 'keyup', keyStr), 80);
          const slotInfo = DOOM_WEAPON_WHEEL_SLOTS.find((s) => s.slot === chosen);
          flashNotice(slotInfo ? `Arma ${slotInfo.slot}: ${slotInfo.short}` : `Arma ${chosen}`);
        }
      }
    };

    const handleWindowBlur = () => {
      if (firePointerIdRef.current !== null) {
        dispatchDoomKeyEvent(canvasRef.current, 'keyup', 'Control');
        setFireActiveDom(false);
        firePointerIdRef.current = null;
      }
      if (altFirePointerIdRef.current !== null) {
        dispatchDoomKeyEvent(canvasRef.current, 'keyup', 'Z');
        setAltFireActiveDom(false);
        altFirePointerIdRef.current = null;
      }
      if (weaponsPointerIdRef.current !== null) {
        weaponsPointerIdRef.current = null;
        weaponWheelGeomRef.current = null;
        weaponWheelSlotRef.current = null;
        weaponWheelRef.current?.close();
        setWeaponsActiveDom(false);
      }
      lookPointerIdRef.current = null;
      setVirtualTouchPointerLock(canvasRef.current, false);
    };

    window.addEventListener('pointermove', handleGlobalPointerMove, { passive: true });
    window.addEventListener('pointerup', handleGlobalPointerEnd);
    window.addEventListener('pointercancel', handleGlobalPointerEnd);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      window.removeEventListener('pointermove', handleGlobalPointerMove);
      window.removeEventListener('pointerup', handleGlobalPointerEnd);
      window.removeEventListener('pointercancel', handleGlobalPointerEnd);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, []);

  // --- Radial Weapon Wheel Trigger (Touch/Hold + Slide to Slots 1-7 + Release) ---
  const handleWeaponsDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const anchorX = rect.left + rect.width / 2;
    const anchorY = rect.top + rect.height / 2;
    const geom = computeWeaponWheelGeometry(anchorX, anchorY);

    weaponsPointerIdRef.current = e.pointerId;
    weaponWheelGeomRef.current = geom;
    weaponWheelSlotRef.current = null;
    weaponWheelRef.current?.open(geom);
    setWeaponsActiveDom(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Global window listener continues tracking
    }
    canvasRef.current?.focus();
  };

  // --- Right-Half Free Camera Touch Pad (Starts tracking on touch, continues across entire screen) ---
  const handleLookPadDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    lookPointerIdRef.current = e.pointerId;
    lookLastPosRef.current = { x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Global window listener continues tracking even if pointer capture is unavailable
    }
    setVirtualTouchPointerLock(canvasRef.current, true);
    canvasRef.current?.focus();
  };

  // --- COD Mobile Primary FIRE Button (Fire + Aim with Same Finger across entire screen) ---
  const handleFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    firePointerIdRef.current = e.pointerId;
    fireLastPosRef.current = { x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Global window listener continues tracking even if pointer capture is unavailable
    }
    setVirtualTouchPointerLock(canvasRef.current, true);
    setFireActiveDom(true);
    sendVirtualKey('keydown', 'Control', 'FIRE');
  };

  // --- COD Mobile Optional Secondary ALT-FIRE / ADS Button (Alt-Fire + Aim across entire screen) ---
  const handleAltFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    altFirePointerIdRef.current = e.pointerId;
    altFireLastPosRef.current = { x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Global window listener continues tracking even if pointer capture is unavailable
    }
    setVirtualTouchPointerLock(canvasRef.current, true);
    setAltFireActiveDom(true);
    sendVirtualKey('keydown', 'Z', 'ALT-FIRE');
  };

  const handleToggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen?.();
      } else {
        const target = shellRef.current || document.documentElement;
        await target.requestFullscreen?.();
        const orientationApi = screen.orientation as ScreenOrientation & {
          lock?: (orientation: string) => Promise<void>;
        };
        orientationApi?.lock?.('landscape')?.catch(() => {});
      }
      canvasRef.current?.focus();
    } catch {
      // Ignore fullscreen denial inside restricted iframes
    }
  };

  const handlePointerLock = async () => {
    try {
      await canvasRef.current?.requestPointerLock?.();
      canvasRef.current?.focus();
    } catch {
      // ignore
    }
  };

  const triggerMenuEscape = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.focus();
      dispatchDoomKeyEvent(canvas, 'keydown', 'Escape');
      window.setTimeout(() => dispatchDoomKeyEvent(canvas, 'keyup', 'Escape'), 90);
      window.setTimeout(() => {
        const fs = window.Module?.FS || window.FS;
        void syncIdbfs(fs, false);
      }, 600);
    }
    setShowGameMenu(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`HELLFORGE · ${state.selectedIwadFile || 'GZDoom WASM'}`}
      className="fixed inset-0 z-50 bg-black w-screen h-[100dvh] overflow-hidden select-none touch-none"
    >
      <div
        ref={shellRef}
        className="relative w-full h-full bg-black overflow-hidden touch-none"
      >
        {/* Full-bleed 100vw x 100dvh GZDoom WebGL2 Canvas (fixed 640x360 internal buffer scaled cleanly by CSS object-contain) */}
        <canvas
          id="canvas"
          ref={canvasRef}
          width={640}
          height={360}
          tabIndex={0}
          onClick={() => {
            canvasRef.current?.focus();
            if (showGameMenu) setShowGameMenu(false);
          }}
          onContextMenu={(e) => e.preventDefault()}
          aria-label="Lienzo de GZDoom WebAssembly"
          className="absolute inset-0 w-full h-full object-contain [image-rendering:auto] bg-black focus:outline-none block"
        />

        {/* Discreet Semi-Transparent Corner Menu Button (Replaces Fixed Top Bar) */}
        <div className="absolute top-[calc(0.625rem+env(safe-area-inset-top,0px))] left-[calc(0.625rem+env(safe-area-inset-left,0px))] z-40 flex flex-col items-start gap-1.5">
          <button
            type="button"
            onClick={() => setShowGameMenu((v) => !v)}
            aria-expanded={showGameMenu}
            aria-label="Abrir menú del juego"
            className="h-9 px-2.5 rounded-[6px] bg-black/45 hover:bg-black/75 border border-white/20 backdrop-blur-sm text-on-surface/90 inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <Settings2 className="w-4 h-4 text-secondary" aria-hidden="true" />
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider">
              Menú
            </span>
          </button>

          {showGameMenu && (
            <div
              role="menu"
              aria-label="Opciones del juego"
              className="w-52 rounded-[6px] bg-surface-container/95 backdrop-blur-md border border-outline-variant shadow-2xl p-1.5 flex flex-col gap-1"
            >
              <div className="px-2 py-1 border-b border-outline-variant/60 flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold text-on-surface truncate uppercase">
                  {state.selectedIwadFile || 'GZDoom'}
                </span>
                <span className="font-mono text-[9px] text-secondary uppercase shrink-0">
                  {status === 'booting'
                    ? 'Cargando'
                    : status === 'running'
                    ? 'Activo'
                    : 'Error'}
                </span>
              </div>

              {status === 'running' && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={triggerMenuEscape}
                    className="w-full px-2.5 py-2 rounded-[4px] hover:bg-surface-container-high text-left font-mono text-[11px] text-on-surface flex items-center gap-2"
                  >
                    <Pause className="w-3.5 h-3.5 text-secondary shrink-0" />
                    <span>ESC (Pausa Doom)</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      handleInGameQuickSave();
                      setShowGameMenu(false);
                    }}
                    className="w-full px-2.5 py-2 rounded-[4px] hover:bg-surface-container-high text-left font-mono text-[11px] text-on-surface flex items-center gap-2"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5 text-secondary shrink-0" />
                    <span>Guardar Estado (F6)</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={openSoftKeyboard}
                    className="w-full px-2.5 py-2 rounded-[4px] hover:bg-surface-container-high text-left font-mono text-[11px] text-on-surface flex items-center gap-2"
                  >
                    <Keyboard className="w-3.5 h-3.5 text-secondary shrink-0" />
                    <span>Teclado</span>
                  </button>
                </>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const nextOpen = !showCliDrawer;
                  if (nextOpen) {
                    setConsoleLog(consoleLogRef.current.slice(-15));
                  }
                  setShowCliDrawer(nextOpen);
                  setShowGameMenu(false);
                }}
                className="w-full px-2.5 py-2 rounded-[4px] hover:bg-surface-container-high text-left font-mono text-[11px] text-on-surface flex items-center gap-2"
              >
                <Terminal className="w-3.5 h-3.5 text-secondary shrink-0" />
                <span>{showCliDrawer ? 'Ocultar CLI / Consola' : 'CLI / Consola'}</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  void handleToggleFullscreen();
                  setShowGameMenu(false);
                }}
                className="w-full px-2.5 py-2 rounded-[4px] hover:bg-surface-container-high text-left font-mono text-[11px] text-on-surface flex items-center gap-2"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5 text-secondary shrink-0" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5 text-secondary shrink-0" />
                )}
                <span>{isFullscreen ? 'Salir pantalla completa' : 'Pantalla completa'}</span>
              </button>

              {status === 'running' && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    void handlePointerLock();
                    setShowGameMenu(false);
                  }}
                  className="hidden lg:flex w-full px-2.5 py-2 rounded-[4px] hover:bg-surface-container-high text-left font-mono text-[11px] text-on-surface items-center gap-2"
                >
                  <MousePointer className="w-3.5 h-3.5 text-secondary shrink-0" />
                  <span>Capturar Ratón</span>
                </button>
              )}

              <div className="pt-1 mt-0.5 border-t border-outline-variant/60">
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleClose}
                  className="w-full px-2.5 py-2 rounded-[4px] bg-primary-container/90 hover:bg-secondary-container text-on-primary-container hover:text-on-secondary-container text-left font-mono text-[11px] font-bold flex items-center gap-2"
                >
                  <X className="w-3.5 h-3.5 shrink-0" />
                  <span>Cerrar juego</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Non-blocking Floating Portrait Orientation Suggestion */}
        {isPortrait && !dismissPortraitHint && (
          <div className="absolute top-[calc(0.625rem+env(safe-area-inset-top,0px))] right-[calc(0.625rem+env(safe-area-inset-right,0px))] z-30 max-w-[230px] px-2.5 py-1.5 rounded-[6px] bg-black/70 backdrop-blur-sm border border-secondary/60 flex items-center gap-2">
            <RotateCw className="w-3.5 h-3.5 text-secondary shrink-0" aria-hidden="true" />
            <span className="font-mono text-[10px] leading-[13px] text-on-surface">
              Gira a horizontal
            </span>
            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="px-1.5 py-0.5 rounded-[3px] bg-secondary-container text-on-secondary-container font-mono text-[9px] font-bold uppercase shrink-0"
            >
              Full
            </button>
            <button
              type="button"
              onClick={() => setDismissPortraitHint(true)}
              aria-label="Ocultar aviso de orientación"
              className="text-on-surface-variant hover:text-on-surface"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {status === 'booting' && (
          <div className="absolute inset-0 bg-black/88 flex items-center justify-center p-4 z-30 safe-area-inset-all">
            <div className="w-full max-w-sm rounded-[6px] bg-surface-container/95 backdrop-blur-md border border-outline-variant p-4 flex flex-col gap-2.5 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <span className="font-title text-[13px] font-bold text-secondary uppercase tracking-wider">
                  HELLFORGE ENGINE
                </span>
                <span className="font-mono text-[11px] font-bold text-on-surface tabular-nums">
                  {bootProgress}%
                </span>
              </div>

              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={bootProgress}
                aria-label="Progreso de carga de GZDoom"
                className="w-full h-1.5 rounded-[2px] bg-surface-container-lowest overflow-hidden border border-outline-variant/60"
              >
                <div
                  style={{ width: `${bootProgress}%` }}
                  className="h-full bg-secondary-container transition-all duration-200 ease-out"
                />
              </div>

              <span className="font-mono text-[11px] text-on-surface truncate">
                {statusText}
              </span>

              <span className="font-mono text-[10px] text-on-surface-variant truncate">
                {state.selectedIwadFile} · {state.mods.filter((m) => m.active).length} mod(s) activos
              </span>
            </div>
          </div>
        )}

        {status === 'error' && (
          <div className="absolute inset-0 bg-black/92 flex flex-col items-center justify-center gap-3 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pl-[calc(1rem+env(safe-area-inset-left,0px))] pr-[calc(1rem+env(safe-area-inset-right,0px))] sm:p-6 text-center z-30 overflow-y-auto">
            <span className="font-title text-[16px] font-bold text-error uppercase">
              Error al iniciar GZDoom WebAssembly
            </span>
            {errorCategory === 'shader' && (
              <p className="font-body text-[12px] text-secondary max-w-xl bg-surface-container border border-secondary/50 rounded-[4px] px-3 py-2">
                Tu GPU móvil reportó un límite en shaders WebGL2. HELLFORGE fuerza{' '}
                <code className="font-mono">gles_force_glsl_v100 1</code>,{' '}
                <code className="font-mono">gl_lights 0</code> y{' '}
                <code className="font-mono">vid_rendermode 4</code> por defecto.
              </p>
            )}
            <pre className="font-mono text-[11px] leading-[16px] text-on-surface-variant max-w-xl whitespace-pre-wrap break-words bg-surface-container-lowest/80 border border-outline-variant rounded-[4px] p-3 text-left">
              {errorMsg}
            </pre>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {failedWithLoadgame && (
                <button
                  type="button"
                  onClick={() => {
                    onClearSaveSelection?.();
                    sessionStorage.setItem('hf_skip_loadgame', '1');
                    sessionStorage.setItem('hf_autolaunch', '1');
                    window.setTimeout(() => window.location.reload(), 60);
                  }}
                  className="px-3.5 py-2 rounded-[4px] bg-surface-container-high text-on-surface border border-outline-variant hover:border-secondary font-mono text-[11px] font-bold uppercase"
                >
                  Lanzar Limpio (sin -loadgame)
                </button>
              )}
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 rounded-[4px] bg-primary-container text-on-primary-container border border-outline font-mono text-[11px] font-bold uppercase"
              >
                Volver al Launcher
              </button>
            </div>
          </div>
        )}

        {stateNotice && (
          <div className="absolute top-[calc(0.625rem+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-[4px] bg-black/75 border border-secondary font-mono text-[11px] text-secondary pointer-events-none z-30">
            {stateNotice}
          </div>
        )}

        <div
          ref={keyFlashRef}
          className="hidden absolute top-[calc(2.5rem+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-[4px] bg-black/75 border border-secondary font-mono text-[11px] text-secondary pointer-events-none z-30"
        />

        {/* Right-Half Free Camera Touch Pad (z-10, underneath action buttons z-20) */}
        {status === 'running' && (
          <div
            onPointerDown={handleLookPadDown}
            aria-label="Pad táctil de cámara libre"
            className="absolute inset-y-0 right-0 w-1/2 z-10 touch-none cursor-crosshair"
          />
        )}

        {/* 1. Left Analog Movement Joystick (W/A/S/D only, NO center FIRE) */}
        {status === 'running' && (
          <div
            ref={joystickRef}
            onPointerDown={handleJoystickDown}
            onPointerMove={handleJoystickMove}
            onPointerUp={handleJoystickUp}
            onPointerCancel={handleJoystickUp}
            aria-label="Joystick analógico de movimiento"
            style={{
              left: `${state.dpadLayout.x}%`,
              top: `${state.dpadLayout.y}%`,
              transform: `translate(-50%, -50%) scale(${state.dpadLayout.scale})`,
              opacity: state.dpadLayout.opacity,
            }}
            className="absolute w-28 h-28 rounded-full border-2 border-outline-variant/75 bg-surface-container/35 backdrop-blur-[2px] flex items-center justify-center z-20 touch-none"
          >
            <span className="absolute top-1.5 font-mono text-[8px] text-on-surface-variant/70 pointer-events-none">
              ▲
            </span>
            <span className="absolute bottom-1.5 font-mono text-[8px] text-on-surface-variant/70 pointer-events-none">
              ▼
            </span>
            <span className="absolute left-2 font-mono text-[8px] text-on-surface-variant/70 pointer-events-none">
              ◀
            </span>
            <span className="absolute right-2 font-mono text-[8px] text-on-surface-variant/70 pointer-events-none">
              ▶
            </span>

            <div
              ref={joyKnobRef}
              className="w-11 h-11 rounded-full bg-surface-container-high/90 border-2 border-secondary/85 shadow-lg pointer-events-none will-change-transform"
            />
          </div>
        )}

        {/* Hidden native text input bridge to summon the mobile soft keyboard */}
        <input
          ref={softKeyboardInputRef}
          type="text"
          inputMode="text"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="done"
          aria-label="Entrada de teclado en pantalla para Doom"
          onChange={handleSoftKeyboardChange}
          onKeyDown={handleSoftKeyboardKeyDown}
          className="fixed bottom-0 left-0 w-px h-px opacity-0 pointer-events-none"
        />

        {/* 2. COD Mobile Primary FIRE Button (+attack + Real-Time Camera Rotation) */}
        {status === 'running' && (
          <button
            ref={fireBtnRef}
            type="button"
            aria-label="Disparar y apuntar"
            onPointerDown={handleFireDown}
            style={{
              left: `${state.fireLayout.x}%`,
              top: `${state.fireLayout.y}%`,
              transform: `translate(-50%, -50%) scale(${state.fireLayout.scale})`,
              opacity: state.fireLayout.opacity,
            }}
            className={`absolute ${getCoreButtonShapeClasses(state.fireLayout.shape, 'primary')} z-20 touch-none flex items-center justify-center shadow-xl border-2 transition-colors bg-primary-container/90 text-on-primary-container border-outline`}
          >
            <BulletFireIcon className="w-6 h-6 shrink-0" />
            <span className="font-mono text-[8px] font-bold tracking-wider">FIRE</span>
          </button>
        )}

        {/* 3. COD Mobile Optional ALT-FIRE / Scope Button (+altattack + Camera Rotation) */}
        {status === 'running' && state.altFireEnabled && (
          <button
            ref={altFireBtnRef}
            type="button"
            aria-label="Disparo secundario y apuntar"
            onPointerDown={handleAltFireDown}
            style={{
              left: `${state.altFireLayout.x}%`,
              top: `${state.altFireLayout.y}%`,
              transform: `translate(-50%, -50%) scale(${state.altFireLayout.scale})`,
              opacity: state.altFireLayout.opacity,
            }}
            className={`absolute ${getCoreButtonShapeClasses(state.altFireLayout.shape, 'secondary')} z-20 touch-none flex items-center justify-center gap-0.5 shadow-lg border-2 transition-colors bg-surface-container-high/85 text-secondary border-secondary/75`}
          >
            <AltFireScopeIcon className="w-4 h-4 shrink-0" />
            <span className="font-mono text-[7px] font-bold">ALT</span>
          </button>
        )}

        {/* 4. Jump Button (+jump) */}
        {status === 'running' && (
          <button
            type="button"
            aria-label="Saltar"
            {...makeTouchHandlers('Space', 'SALTO')}
            style={{
              left: `${state.jumpLayout.x}%`,
              top: `${state.jumpLayout.y}%`,
              transform: `translate(-50%, -50%) scale(${state.jumpLayout.scale})`,
              opacity: state.jumpLayout.opacity,
            }}
            className={`absolute ${getCoreButtonShapeClasses(state.jumpLayout.shape, 'secondary')} z-20 touch-none bg-surface-container/80 border border-outline-variant text-on-surface flex items-center justify-center active:bg-secondary-container active:text-on-secondary-container`}
          >
            <ArrowUpFromLine className="w-4 h-4 shrink-0" />
            <span className="font-mono text-[7px] font-bold">SALTO</span>
          </button>
        )}

        {/* 5. Use / Interact Button (+use) */}
        {status === 'running' && (
          <button
            type="button"
            aria-label="Usar o abrir"
            {...makeTouchHandlers('E', 'USAR')}
            style={{
              left: `${state.useLayout.x}%`,
              top: `${state.useLayout.y}%`,
              transform: `translate(-50%, -50%) scale(${state.useLayout.scale})`,
              opacity: state.useLayout.opacity,
            }}
            className={`absolute ${getCoreButtonShapeClasses(state.useLayout.shape, 'secondary')} z-20 touch-none bg-surface-container/80 border border-secondary/65 text-secondary flex items-center justify-center active:bg-secondary-container active:text-on-secondary-container`}
          >
            <Hand className="w-4 h-4 shrink-0" />
            <span className="font-mono text-[7px] font-bold">USAR</span>
          </button>
        )}

        {/* 6. Independent OK / Confirm Button (Enter) */}
        {status === 'running' && state.okEnabled && (
          <button
            type="button"
            aria-label="Confirmar OK (Enter)"
            {...makeTouchHandlers('Enter', 'OK')}
            style={{
              left: `${state.okLayout.x}%`,
              top: `${state.okLayout.y}%`,
              transform: `translate(-50%, -50%) scale(${state.okLayout.scale})`,
              opacity: state.okLayout.opacity,
            }}
            className={`absolute ${getCoreButtonShapeClasses(state.okLayout.shape, 'secondary')} z-20 touch-none bg-surface-container/80 border border-secondary/75 text-secondary flex items-center justify-center active:bg-secondary-container active:text-on-secondary-container`}
          >
            <CornerDownLeft className="w-4 h-4 shrink-0" />
            <span className="font-mono text-[7px] font-bold">OK</span>
          </button>
        )}

        {/* 7. Radial Weapon Wheel Button (ARMAS -> Slots 1..7) */}
        {status === 'running' && state.weaponsEnabled && (
          <button
            ref={weaponsBtnRef}
            type="button"
            aria-label="Rueda de armas (1-7)"
            onPointerDown={handleWeaponsDown}
            style={{
              left: `${state.weaponsLayout.x}%`,
              top: `${state.weaponsLayout.y}%`,
              transform: `translate(-50%, -50%) scale(${state.weaponsLayout.scale})`,
              opacity: state.weaponsLayout.opacity,
            }}
            className={`absolute ${getCoreButtonShapeClasses(state.weaponsLayout.shape, 'secondary')} z-20 touch-none flex items-center justify-center gap-0.5 shadow-lg border-2 transition-colors bg-surface-container/80 border-secondary/75 text-secondary`}
          >
            <WeaponWheelIcon className="w-4 h-4 shrink-0" />
            <span className="font-mono text-[7px] font-bold">ARMAS</span>
          </button>
        )}

        {/* Radial Weapon Wheel Overlay (Active while holding ARMAS via zero-rerender ref) */}
        {status === 'running' && state.weaponsEnabled && <WeaponWheel ref={weaponWheelRef} />}

        {/* 8. Active Extra Mod Buttons ONLY */}
        {status === 'running' &&
          activeButtons.map((btn: ExtraModButton) => {
            const shape = resolveExtraButtonShape(btn.layout.shape);
            return (
              <button
                key={btn.id}
                type="button"
                style={{
                  left: `${btn.layout.x}%`,
                  top: `${btn.layout.y}%`,
                  transform: `translate(-50%, -50%) scale(${btn.layout.scale})`,
                  opacity: btn.layout.opacity,
                }}
                {...makeTouchHandlers(btn.keyBinding, btn.name)}
                className={`absolute z-20 touch-none ${getExtraButtonShapeClasses(shape)} bg-secondary-container/85 text-on-secondary-container border border-secondary font-label text-[11px] sm:text-[12px] font-bold uppercase tracking-wider shadow-md active:brightness-125`}
              >
                {shape === 'pill' ? (
                  `${btn.name} [${btn.keyBinding}]`
                ) : (
                  <>
                    <span className="max-w-full truncate text-[10px]">{btn.name}</span>
                    <span className="font-mono text-[9px] opacity-90">[{btn.keyBinding}]</span>
                  </>
                )}
              </button>
            );
          })}

        {/* Collapsible Bottom CLI / GZDoom Console Overlay Drawer */}
        {showCliDrawer && (
          <div className="absolute bottom-0 inset-x-0 z-40 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] pl-[calc(0.75rem+env(safe-area-inset-left,0px))] pr-[calc(0.75rem+env(safe-area-inset-right,0px))] sm:px-4 bg-surface-container/95 backdrop-blur-md border-t border-outline-variant flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] text-on-surface-variant uppercase truncate">
                CLI · F6 Save State
              </span>
              <button
                type="button"
                onClick={() => setShowCliDrawer(false)}
                aria-label="Cerrar consola"
                className="w-6 h-6 inline-flex items-center justify-center rounded-[4px] bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <code className="font-mono text-[11px] text-secondary break-all">
              gzdoom {launchArgs.join(' ')}
            </code>
            {consoleLog.length > 0 && (
              <pre className="mt-1 p-2 rounded-[4px] bg-surface-container-lowest border border-outline-variant font-mono text-[10px] leading-[14px] text-on-surface-variant max-h-20 overflow-y-auto">
                {consoleLog.join('\n')}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
