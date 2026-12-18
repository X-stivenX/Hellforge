export type TabId = 'mods' | 'partidas' | 'controles';
export type RenderMode = 'gles_lite';
export type ButtonShape = 'circle' | 'rounded' | 'pill';

export interface TouchLayoutRect {
  x: number; // 0..100 (%)
  y: number; // 0..100 (%)
  scale: number; // 0.65..1.75
  opacity: number; // 0.25..1.0
  shape?: ButtonShape;
}

export interface CoreHudLayouts {
  joystick: TouchLayoutRect;
  fire: TouchLayoutRect;
  altFire: TouchLayoutRect;
  jump: TouchLayoutRect;
  use: TouchLayoutRect;
  ok: TouchLayoutRect;
  weapons: TouchLayoutRect;
}

export interface IwadItem {
  id: string;
  name: string;
  file: string;
  sizeLabel: string;
  sizeBytes: number;
  addedAt: number;
}

export type ModFileType = 'PK3' | 'WAD' | 'PK7' | 'DEH';

export interface ModItem {
  id: string;
  name: string;
  file: string;
  type: ModFileType;
  sizeLabel: string;
  sizeBytes: number;
  active: boolean;
  addedAt: number;
}

export type DifficultyCode = 'ITYTD' | 'HNTR' | 'HMP' | 'UV' | 'NM';

export interface SaveGame {
  id: string;
  profileName: string;
  profileKey?: string;
  mapTitle: string;
  difficulty: DifficultyCode;
  dateLabel: string;
  fileName: string;
  sizeLabel: string;
  iwadFile: string;
  modFiles: string[];
  addedAt: number;
  isQuickSave?: boolean;
}

export interface ControllerBinding {
  id: string;
  action: string;
  command: string;
  buttonLabel: string;
}

export type TouchPosition =
  | 'Inf. Derecha'
  | 'Der. Centro'
  | 'Sup. Derecha'
  | 'Inf. Izquierda'
  | 'Sup. Izquierda';

export interface ExtraModButton {
  id: string;
  name: string;
  command: string;
  keyBinding: string;
  position: TouchPosition;
  gamepadHint: string;
  active: boolean;
  layout: TouchLayoutRect;
  isCustom?: boolean;
}

export interface LauncherState {
  iwads: IwadItem[];
  selectedIwadFile: string | null;
  mods: ModItem[];
  saves: SaveGame[];
  selectedSaveFile: string | null;
  bindings: ControllerBinding[];
  extraButtons: ExtraModButton[];
  dpadLayout: TouchLayoutRect; // Movement analog joystick
  fireLayout: TouchLayoutRect; // COD Mobile main fire (+attack)
  altFireLayout: TouchLayoutRect; // COD Mobile optional secondary fire / ADS (+altattack)
  altFireEnabled: boolean;
  jumpLayout: TouchLayoutRect;
  useLayout: TouchLayoutRect;
  okLayout: TouchLayoutRect;
  okEnabled: boolean;
  weaponsLayout: TouchLayoutRect;
  weaponsEnabled: boolean;
  hapticEnabled: boolean;
  lookSensitivity: number;
  renderMode: RenderMode;
  btConnected: boolean;
}
