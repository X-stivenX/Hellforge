import {
  ControllerBinding,
  CoreHudLayouts,
  ExtraModButton,
  LauncherState,
  SaveGame,
  TouchLayoutRect,
  TouchPosition,
} from '../types/launcher';

export const DEFAULT_DPAD_LAYOUT: TouchLayoutRect = {
  x: 16,
  y: 72,
  scale: 1,
  opacity: 0.85,
};

export const DEFAULT_FIRE_LAYOUT: TouchLayoutRect = {
  x: 84,
  y: 66,
  scale: 1.15,
  opacity: 0.9,
};

export const DEFAULT_ALT_FIRE_LAYOUT: TouchLayoutRect = {
  x: 71,
  y: 50,
  scale: 0.95,
  opacity: 0.85,
};

export const DEFAULT_JUMP_LAYOUT: TouchLayoutRect = {
  x: 91,
  y: 41,
  scale: 0.9,
  opacity: 0.85,
};

export const DEFAULT_USE_LAYOUT: TouchLayoutRect = {
  x: 70,
  y: 80,
  scale: 0.9,
  opacity: 0.85,
};

export const DEFAULT_OK_LAYOUT: TouchLayoutRect = {
  x: 50,
  y: 16,
  scale: 0.9,
  opacity: 0.85,
};

export const DEFAULT_WEAPONS_LAYOUT: TouchLayoutRect = {
  x: 14,
  y: 38,
  scale: 0.95,
  opacity: 0.88,
};

export const DOOM_WEAPON_WHEEL_SLOTS = [
  { slot: 1, key: '1', short: 'Puño', label: 'Puño / Motosierra' },
  { slot: 2, key: '2', short: 'Pistola', label: 'Pistola' },
  { slot: 3, key: '3', short: 'Escopeta', label: 'Escopeta' },
  { slot: 4, key: '4', short: 'Chaingun', label: 'Ametralladora' },
  { slot: 5, key: '5', short: 'Cohetes', label: 'Lanzacohetes' },
  { slot: 6, key: '6', short: 'Plasma', label: 'Plasma' },
  { slot: 7, key: '7', short: 'BFG', label: 'BFG 9000' },
] as const;

export const DEFAULT_CORE_HUD_LAYOUTS: CoreHudLayouts = {
  joystick: DEFAULT_DPAD_LAYOUT,
  fire: DEFAULT_FIRE_LAYOUT,
  altFire: DEFAULT_ALT_FIRE_LAYOUT,
  jump: DEFAULT_JUMP_LAYOUT,
  use: DEFAULT_USE_LAYOUT,
  ok: DEFAULT_OK_LAYOUT,
  weapons: DEFAULT_WEAPONS_LAYOUT,
};

export const DEFAULT_LOOK_SENSITIVITY = 1.6;

export function defaultLayoutForPosition(position: TouchPosition): TouchLayoutRect {
  switch (position) {
    case 'Sup. Izquierda':
      return { x: 14, y: 20, scale: 0.95, opacity: 0.85 };
    case 'Inf. Izquierda':
      return { x: 34, y: 80, scale: 0.95, opacity: 0.85 };
    case 'Sup. Derecha':
      return { x: 74, y: 22, scale: 0.95, opacity: 0.85 };
    case 'Der. Centro':
      return { x: 89, y: 21, scale: 0.95, opacity: 0.85 };
    case 'Inf. Derecha':
    default:
      return { x: 58, y: 78, scale: 0.95, opacity: 0.85 };
  }
}

export const DEFAULT_BINDINGS: ControllerBinding[] = [
  { id: 'bind-alt', action: 'Disparo Alt.', command: '+altattack', buttonLabel: 'L2 / LT' },
  { id: 'bind-use', action: 'Interactuar', command: '+use', buttonLabel: 'A / Cruz' },
  { id: 'bind-weap', action: 'Cambiar Arma', command: 'weapnext', buttonLabel: 'Y / Triáng.' },
  { id: 'bind-map', action: 'Automapa', command: 'togglemap', buttonLabel: 'Select' },
];

export const DEFAULT_EXTRA_BUTTONS: ExtraModButton[] = [
  {
    id: 'extra-kick',
    name: 'Patada',
    command: '+user1',
    keyBinding: 'K',
    position: 'Inf. Derecha',
    gamepadHint: 'Mando: L1',
    active: true,
    layout: { x: 58, y: 78, scale: 0.95, opacity: 0.85 },
  },
  {
    id: 'extra-reload',
    name: 'Recarga',
    command: '+reload',
    keyBinding: 'R',
    position: 'Der. Centro',
    gamepadHint: 'Mando: X',
    active: true,
    layout: { x: 89, y: 21, scale: 0.95, opacity: 0.85 },
  },
  {
    id: 'extra-grenade',
    name: 'Granadas',
    command: '+user2',
    keyBinding: 'G',
    position: 'Sup. Derecha',
    gamepadHint: 'Mando: R1',
    active: true,
    layout: { x: 74, y: 22, scale: 0.95, opacity: 0.85 },
  },
];

// Initial state MUST start completely empty (0 IWADs, 0 Mods, 0 Saves)
export const EMPTY_LAUNCHER_STATE: LauncherState = {
  iwads: [],
  selectedIwadFile: null,
  mods: [],
  saves: [],
  selectedSaveFile: null,
  bindings: DEFAULT_BINDINGS,
  extraButtons: DEFAULT_EXTRA_BUTTONS,
  dpadLayout: DEFAULT_DPAD_LAYOUT,
  fireLayout: DEFAULT_FIRE_LAYOUT,
  altFireLayout: DEFAULT_ALT_FIRE_LAYOUT,
  altFireEnabled: true,
  jumpLayout: DEFAULT_JUMP_LAYOUT,
  useLayout: DEFAULT_USE_LAYOUT,
  okLayout: DEFAULT_OK_LAYOUT,
  okEnabled: true,
  weaponsLayout: DEFAULT_WEAPONS_LAYOUT,
  weaponsEnabled: true,
  hapticEnabled: true,
  lookSensitivity: DEFAULT_LOOK_SENSITIVITY,
  renderMode: 'gles_lite',
  btConnected: true,
};

const GAMEPAD_TO_GZDOOM_KEY: Record<string, string> = {
  'L1 / LB': 'pad_lb',
  'R1 / RB': 'pad_rb',
  'L2 / LT': 'pad_lt',
  'R2 / RT': 'pad_rt',
  'A / Cruz': 'pad_a',
  'B / Círc.': 'pad_b',
  'X / Cuad.': 'pad_x',
  'Y / Triáng.': 'pad_y',
  'Select': 'pad_back',
  'Start': 'pad_start',
  'D-Pad Arriba': 'pad_dpup',
  'D-Pad Abajo': 'pad_dpdown',
  'D-Pad Izq.': 'pad_dpleft',
  'D-Pad Der.': 'pad_dpright',
  'L3': 'pad_ls',
  'R3': 'pad_rs',
};

function toGzdoomKey(label: string): string {
  if (GAMEPAD_TO_GZDOOM_KEY[label]) {
    return GAMEPAD_TO_GZDOOM_KEY[label];
  }
  return label.toLowerCase().replace(/[^a-z0-9_]+/g, '_');
}

function toGzdoomKeyName(rawKey: string): string {
  const upper = rawKey.trim().toUpperCase();
  if (upper === 'CONTROL' || upper === 'CTRL') return 'ctrl';
  if (upper === ' ') return 'space';
  if (upper === 'ARROWUP') return 'uparrow';
  if (upper === 'ARROWDOWN') return 'downarrow';
  if (upper === 'ARROWLEFT') return 'leftarrow';
  if (upper === 'ARROWRIGHT') return 'rightarrow';
  return rawKey.trim().toLowerCase();
}

export function isSaveCompatibleWithIwad(
  save: SaveGame | undefined,
  iwadFile: string | null
): boolean {
  if (!save || !iwadFile) return false;
  if (save.sizeLabel === 'Perfil') return false;
  return save.iwadFile.trim().toUpperCase() === iwadFile.trim().toUpperCase();
}

/**
 * Builds the real GZDoom launch argument list.
 * CRITICAL RULE: The selected IWAD is ONLY passed via `-iwad` and NEVER included in `-file`.
 * `-file` strictly contains active mods/PWADs in exact load order (preserving .pk3/.wad/.pk7/.deh).
 * `-loadgame` is ONLY included when an explicit save is selected AND compatible with the IWAD.
 */
export function buildGzdoomArgs(state: LauncherState): string[] {
  if (!state.selectedIwadFile) {
    return [];
  }

  const args: string[] = ['-iwad', state.selectedIwadFile];

  const iwadLower = state.selectedIwadFile.toLowerCase();
  const activeMods = state.mods.filter(
    (m) => m.active && m.file.toLowerCase() !== iwadLower
  );

  if (activeMods.length > 0) {
    args.push('-file', ...activeMods.map((m) => m.file));
  }

  if (state.selectedSaveFile) {
    const saveMeta = state.saves.find((s) => s.fileName === state.selectedSaveFile);
    if (isSaveCompatibleWithIwad(saveMeta, state.selectedIwadFile)) {
      args.push('-loadgame', state.selectedSaveFile);
    }
  }

  args.push(
    '-savedir',
    '/saves',
    '-exec',
    'autoexec.cfg',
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
    '+gl_lights',
    '0',
    '+gl_dynlight_shader',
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
    '+cl_maxdecals',
    '64'
  );
  return args;
}

export function buildProfileKey(iwadFile: string | null, modFiles: string[]): string {
  const iwad = (iwadFile || 'NO_IWAD').toUpperCase();
  const mods = modFiles.map((m) => m.toLowerCase()).join('|');
  return `${iwad}::${mods}`;
}

export function buildAutoexecCfg(state: LauncherState): string {
  const lines: string[] = [
    '// HELLFORGE GZDoom Auto-Generated Configuration (COD Mobile Dual-Thumb Freelook)',
    '// Ruta Android: /storage/emulated/0/HellforgeDoom/config/autoexec.cfg',
    '',
    '// Renderizador WebGL2 / OpenGL ES mínimo estable (640x360 sin efectos)',
    'vid_preferbackend 1',
    'vid_rendermode 4',
    'gl_es 1',
    'gles_force_glsl_v100 1',
    'gles_max_lights_per_surface 4',
    'gles_glsl_precision 0',
    'gl_multisample 0',
    'gl_bloom 0',
    'gl_ssao 0',
    'gl_lights 0',
    'gl_dynlight_shader 0',
    'r_dynlights 0',
    'gl_light_shadowmap 0',
    'gl_light_models 0',
    'gl_lens 0',
    'gl_fxaa 0',
    'gl_texture_filter 0',
    'gl_texture_filter_anisotropic 1',
    'gl_menu_blur 0',
    'vid_vsync 0',
    'vid_fps 0',
    'cl_maxdecals 64',
    'save_dir "/saves"',
    '',
    '// Cámara libre + Joystick izquierdo (Movimiento) + Disparo COD Mobile',
    'freelook 1',
    'cl_oldfreelooklimit 0',
    'use_mouse 1',
    'm_use_mouse 2',
    'm_yaw 1',
    'm_pitch 1',
    'saveloadconfirmation 0',
    'bind w "+forward"',
    'bind s "+back"',
    'bind a "+moveleft"',
    'bind d "+moveright"',
    'bind uparrow "+forward"',
    'bind downarrow "+back"',
    'bind ctrl "+attack"',
    'bind z "+altattack"',
    'bind e "+use"',
    'bind space "+jump"',
    'bind f6 "quicksave"',
    'bind f9 "quickload"',
    '',
    '// Mapeo de Mando Bluetooth',
  ];

  for (const binding of state.bindings) {
    lines.push(`bind ${toGzdoomKey(binding.buttonLabel)} "${binding.command}" // ${binding.action}`);
  }

  lines.push('', '// Botones Extra de Mods (Táctil / Tecla / Posición)');
  for (const btn of state.extraButtons) {
    const stateTag = btn.active ? 'VISIBLE' : 'OCULTO';
    const keySlug = btn.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_');
    const posStr = `x:${Math.round(btn.layout.x)}%,y:${Math.round(btn.layout.y)}%,scale:${btn.layout.scale.toFixed(2)}`;
    lines.push(`alias hf_${keySlug} "${btn.command}" // [${stateTag}] ${posStr}`);
    if (btn.keyBinding) {
      lines.push(
        `bind ${toGzdoomKeyName(btn.keyBinding)} "${btn.command}" // Tecla táctil: ${btn.name}`
      );
    }
    if (btn.gamepadHint.startsWith('Mando: ')) {
      const gp = btn.gamepadHint.replace('Mando: ', '').trim();
      const matched = Object.keys(GAMEPAD_TO_GZDOOM_KEY).find((k) => k.startsWith(gp));
      const gzKey = matched ? GAMEPAD_TO_GZDOOM_KEY[matched] : gp.toLowerCase();
      lines.push(`bind ${gzKey} "${btn.command}" // ${btn.name}`);
    }
  }

  return lines.join('\n');
}
