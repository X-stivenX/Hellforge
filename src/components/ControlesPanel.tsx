import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Crosshair,
  Download,
  FileCode2,
  Move,
  Pencil,
  PlusCircle,
  Trash2,
  X,
} from 'lucide-react';
import {
  ButtonShape,
  ControllerBinding,
  CoreHudLayouts,
  ExtraModButton,
  RenderMode,
  TouchPosition,
} from '../types/launcher';
import { defaultLayoutForPosition } from '../data/defaults';
import { resolveExtraButtonShape } from '../utils/buttonShape';
import { TouchHudEditor } from './TouchHudEditor';
import { ButtonShapeSelector, VisualKeyPicker } from './VisualKeyPicker';

interface ControlesPanelProps {
  bindings: ControllerBinding[];
  extraButtons: ExtraModButton[];
  coreLayouts: CoreHudLayouts;
  altFireEnabled: boolean;
  okEnabled: boolean;
  weaponsEnabled: boolean;
  hapticEnabled: boolean;
  lookSensitivity: number;
  renderMode: RenderMode;
  btConnected: boolean;
  autoexecContent: string;
  onToggleBt: () => void;
  onToggleAltFire: () => void;
  onToggleOkButton: () => void;
  onToggleWeaponsButton: () => void;
  onToggleHaptic: () => void;
  onUpdateLookSensitivity: (val: number) => void;
  onChangeRenderMode: (mode: RenderMode) => void;
  onUpdateBinding: (id: string, buttonLabel: string) => void;
  onToggleExtraButton: (id: string) => void;
  onUpdateExtraButtonKey: (id: string, keyBinding: string) => void;
  onUpdateExtraButton: (id: string, patch: Partial<ExtraModButton>) => void;
  onAddExtraButton: (btn: Omit<ExtraModButton, 'id'>) => void;
  onRemoveExtraButton: (id: string) => void;
  onSaveTouchLayout: (
    nextCore: CoreHudLayouts,
    nextButtons: ExtraModButton[],
    nextFlags?: {
      altFireEnabled: boolean;
      okEnabled: boolean;
      weaponsEnabled: boolean;
    }
  ) => void;
}

const TOUCH_POSITIONS: TouchPosition[] = [
  'Inf. Derecha',
  'Der. Centro',
  'Sup. Derecha',
  'Inf. Izquierda',
  'Sup. Izquierda',
];

const QUICK_GAMEPAD_BUTTONS = [
  'L1 / LB',
  'R1 / RB',
  'L2 / LT',
  'R2 / RT',
  'A / Cruz',
  'B / Círc.',
  'X / Cuad.',
  'Y / Triáng.',
  'Select',
  'Start',
  'D-Pad Arriba',
];

const GAMEPAD_INDEX_LABELS: Record<number, string> = {
  0: 'A / Cruz',
  1: 'B / Círc.',
  2: 'X / Cuad.',
  3: 'Y / Triáng.',
  4: 'L1 / LB',
  5: 'R1 / RB',
  6: 'L2 / LT',
  7: 'R2 / RT',
  8: 'Select',
  9: 'Start',
  10: 'L3',
  11: 'R3',
  12: 'D-Pad Arriba',
  13: 'D-Pad Abajo',
  14: 'D-Pad Izq.',
  15: 'D-Pad Der.',
};

const SHAPE_LABELS: Record<ButtonShape, string> = {
  circle: 'Círculo',
  rounded: 'Cuadrado',
  pill: 'Pastilla',
};

export function ControlesPanel({
  bindings,
  extraButtons,
  coreLayouts,
  altFireEnabled,
  okEnabled,
  weaponsEnabled,
  hapticEnabled,
  lookSensitivity,
  renderMode,
  btConnected,
  autoexecContent,
  onToggleBt,
  onToggleAltFire,
  onToggleOkButton,
  onToggleWeaponsButton,
  onToggleHaptic,
  onUpdateLookSensitivity,
  onChangeRenderMode,
  onUpdateBinding,
  onToggleExtraButton,
  onUpdateExtraButtonKey,
  onUpdateExtraButton,
  onAddExtraButton,
  onRemoveExtraButton,
  onSaveTouchLayout,
}: ControlesPanelProps) {
  const [listeningBindingId, setListeningBindingId] = useState<string | null>(null);
  const [listeningExtraKeyId, setListeningExtraKeyId] = useState<string | null>(null);
  const [editingExtraId, setEditingExtraId] = useState<string | null>(null);
  const [showHudEditor, setShowHudEditor] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [btnName, setBtnName] = useState('');
  const [btnCmd, setBtnCmd] = useState('');
  const [btnKey, setBtnKey] = useState('F');
  const [btnShape, setBtnShape] = useState<ButtonShape>('rounded');
  const [btnPos, setBtnPos] = useState<TouchPosition>('Inf. Derecha');
  const [btnGamepad, setBtnGamepad] = useState('');
  const [showCfgModal, setShowCfgModal] = useState(false);
  const [copiedCfg, setCopiedCfg] = useState(false);

  const activeExtraCount = extraButtons.filter((b) => b.active).length;

  useEffect(() => {
    if (!listeningBindingId) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      if (e.key === 'Escape') {
        setListeningBindingId(null);
        return;
      }
      const keyLabel =
        e.key === ' '
          ? 'Space'
          : e.key.length === 1
          ? e.key.toUpperCase()
          : e.key;
      onUpdateBinding(listeningBindingId, keyLabel);
      setListeningBindingId(null);
    };

    window.addEventListener('keydown', handleKeyDown);

    let rafId = 0;
    const pollGamepad = () => {
      const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const gp of gamepads) {
        if (!gp) continue;
        const pressedIdx = gp.buttons.findIndex((b) => b.pressed);
        if (pressedIdx !== -1) {
          const label = GAMEPAD_INDEX_LABELS[pressedIdx] || `Botón ${pressedIdx}`;
          onUpdateBinding(listeningBindingId, label);
          setListeningBindingId(null);
          return;
        }
      }
      rafId = requestAnimationFrame(pollGamepad);
    };
    rafId = requestAnimationFrame(pollGamepad);

    const timeout = window.setTimeout(() => {
      setListeningBindingId(null);
    }, 8000);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      cancelAnimationFrame(rafId);
      clearTimeout(timeout);
    };
  }, [listeningBindingId, onUpdateBinding]);

  useEffect(() => {
    if (!listeningExtraKeyId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      if (e.key === 'Escape') {
        setListeningExtraKeyId(null);
        return;
      }
      const keyName =
        e.key === ' '
          ? 'Space'
          : e.key.length === 1
          ? e.key.toUpperCase()
          : e.key;
      onUpdateExtraButtonKey(listeningExtraKeyId, keyName);
      setListeningExtraKeyId(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [listeningExtraKeyId, onUpdateExtraButtonKey]);

  const handleCreateButton = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = btnName.trim() || 'Linterna';
    const cleanCmd = btnCmd.trim() || '+user3';
    const cleanKey = btnKey.trim() || 'F';

    onAddExtraButton({
      name: cleanName,
      command: cleanCmd,
      keyBinding: cleanKey,
      position: btnPos,
      gamepadHint: btnGamepad.trim() ? `Mando: ${btnGamepad.trim()}` : 'Táctil',
      active: true,
      layout: { ...defaultLayoutForPosition(btnPos), shape: btnShape },
      isCustom: true,
    });
    setBtnName('');
    setBtnCmd('');
    setBtnKey('F');
    setBtnShape('rounded');
    setBtnPos('Inf. Derecha');
    setBtnGamepad('');
    setShowNewForm(false);
  };

  const handleCopyAutoexec = async () => {
    try {
      await navigator.clipboard.writeText(autoexecContent);
      setCopiedCfg(true);
      setTimeout(() => setCopiedCfg(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownloadAutoexec = () => {
    const blob = new Blob([autoexecContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'autoexec.cfg';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section
      role="tabpanel"
      id="panel-controles"
      aria-labelledby="tab-controles"
      className="flex flex-col gap-6 pb-8"
    >
      {/* Prominent Button: Editar Posición en Pantalla */}
      <button
        type="button"
        onClick={() => setShowHudEditor(true)}
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-[6px] bg-secondary-container text-on-secondary-container border border-secondary hover:bg-primary-container hover:text-on-primary-container transition-colors duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary active:scale-95"
      >
        <Move className="w-4 h-4" aria-hidden="true" />
        <span className="font-label text-[14px] leading-[18px] tracking-[0.8px] font-bold uppercase">
          Editar Posición en Pantalla
        </span>
      </button>

      {/* COD Mobile Freelook & Dual-Fire Configuration */}
      <div className="rounded-[6px] bg-surface-container border border-outline-variant p-3.5 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Crosshair className="w-4 h-4 text-secondary shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-title text-[14px] font-bold text-on-surface uppercase truncate">
                Cámara Libre y Disparo COD Mobile
              </h2>
              <p className="font-body text-[11px] text-on-surface-variant">
                Joystick izquierdo de movimiento; mitad derecha y disparo rotan la cámara.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-outline-variant/60">
          <div className="min-w-0">
            <span className="font-body text-[13px] font-semibold text-on-surface block">
              Botón Disparo Secundario / Mira (ALT-FIRE)
            </span>
            <span className="font-mono text-[11px] text-on-surface-variant">
              +altattack · Dispara y apunta al deslizar
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={altFireEnabled}
            aria-label="Activar botón Disparo Secundario ALT-FIRE"
            onClick={onToggleAltFire}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-[4px] border p-1 transition-colors duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
              altFireEnabled
                ? 'bg-secondary-container border-secondary'
                : 'bg-surface-container-lowest border-outline-variant'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-[2px] transition-transform duration-100 ease-out ${
                altFireEnabled
                  ? 'translate-x-5 bg-on-secondary-container'
                  : 'translate-x-0 bg-on-surface-variant'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-outline-variant/60">
          <div className="min-w-0">
            <span className="font-body text-[13px] font-semibold text-on-surface block">
              Botón Táctil OK (Confirmar / Enter)
            </span>
            <span className="font-mono text-[11px] text-on-surface-variant">
              Botón independiente movible y redimensionable en el HUD
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={okEnabled}
            aria-label="Mostrar botón táctil OK en pantalla"
            onClick={onToggleOkButton}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-[4px] border p-1 transition-colors duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
              okEnabled
                ? 'bg-secondary-container border-secondary'
                : 'bg-surface-container-lowest border-outline-variant'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-[2px] transition-transform duration-100 ease-out ${
                okEnabled
                  ? 'translate-x-5 bg-on-secondary-container'
                  : 'translate-x-0 bg-on-surface-variant'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-outline-variant/60">
          <div className="min-w-0">
            <span className="font-body text-[13px] font-semibold text-on-surface block">
              Rueda Radial de Armas (Slots 1–7)
            </span>
            <span className="font-mono text-[11px] text-on-surface-variant">
              Botón táctil ARMAS · Mantén y desliza para cambiar (Digit1–7)
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={weaponsEnabled}
            aria-label="Mostrar botón táctil ARMAS en pantalla"
            onClick={onToggleWeaponsButton}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-[4px] border p-1 transition-colors duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
              weaponsEnabled
                ? 'bg-secondary-container border-secondary'
                : 'bg-surface-container-lowest border-outline-variant'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-[2px] transition-transform duration-100 ease-out ${
                weaponsEnabled
                  ? 'translate-x-5 bg-on-secondary-container'
                  : 'translate-x-0 bg-on-surface-variant'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-outline-variant/60">
          <div className="min-w-0">
            <span className="font-body text-[13px] font-semibold text-on-surface block">
              Vibración Háptica en Rueda de Armas
            </span>
            <span className="font-mono text-[11px] text-on-surface-variant">
              Pulso corto (10 ms) al cambiar de sector radial
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={hapticEnabled}
            aria-label="Activar vibración háptica"
            onClick={onToggleHaptic}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-[4px] border p-1 transition-colors duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
              hapticEnabled
                ? 'bg-secondary-container border-secondary'
                : 'bg-surface-container-lowest border-outline-variant'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-[2px] transition-transform duration-100 ease-out ${
                hapticEnabled
                  ? 'translate-x-5 bg-on-secondary-container'
                  : 'translate-x-0 bg-on-surface-variant'
              }`}
            />
          </button>
        </div>

        <label className="flex flex-col gap-1.5 pt-2 border-t border-outline-variant/60">
          <div className="flex items-center justify-between font-mono text-[11px] text-on-surface-variant">
            <span>Sensibilidad Cámara Táctil</span>
            <span className="text-secondary font-semibold tabular-nums">
              {lookSensitivity.toFixed(1)}x
            </span>
          </div>
          <input
            type="range"
            min={0.5}
            max={3.5}
            step={0.1}
            value={lookSensitivity}
            onChange={(e) => onUpdateLookSensitivity(parseFloat(e.target.value))}
            className="accent-secondary-container cursor-pointer"
          />
        </label>
      </div>

      {/* Renderizador WebGL2 / OpenGL ES Mínimo (Móvil <= 256 Vertex Uniforms) */}
      <div className="rounded-[6px] bg-surface-container border border-outline-variant p-3.5 flex flex-col gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Cpu className="w-4 h-4 text-secondary shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="font-title text-[14px] font-bold text-on-surface uppercase truncate">
              Renderizado WebGL2 Móvil
            </h2>
            <p className="font-body text-[11px] text-on-surface-variant">
              Modo único seguro OpenGL ES mínimo compatible con WebGL2 (&le;256 uniforms).
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onChangeRenderMode('gles_lite')}
          aria-pressed={renderMode === 'gles_lite'}
          className="px-3 py-2 rounded-[4px] border text-left transition-colors bg-secondary-container/25 border-secondary text-on-surface"
        >
          <div className="font-mono text-[11px] font-bold uppercase text-secondary">
            WebGL2 / OpenGL ES Mínimo (640x360)
          </div>
          <div className="font-body text-[11px] leading-[15px] mt-0.5">
            vid_rendermode 4 (GLES2) · gl_multisample 0 · gl_lights 0 · vid_vsync 0 · vid_fps 0
          </div>
        </button>
      </div>

      {/* Section 1: Mapeo de Mando */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-1 min-w-0">
            <h2 className="font-title text-[15px] leading-[20px] tracking-[0.4px] font-bold text-on-surface uppercase">
              Mapeo de Mando
            </h2>
            <p className="font-body text-[12px] leading-[16px] tracking-[0.1px] text-on-surface-variant">
              Toca un botón físico para reasignar su comando.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleBt}
            className={`font-mono text-[11px] leading-[14px] tracking-[0.5px] font-semibold px-2 py-1 rounded-[2px] border shrink-0 whitespace-nowrap transition-colors ${
              btConnected
                ? 'bg-surface-container-high text-secondary border-outline-variant'
                : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
            }`}
          >
            {btConnected ? 'BT CONECTADO' : 'BT DESCONECTADO'}
          </button>
        </div>

        <div className="w-full rounded-[6px] bg-surface-container border border-outline-variant overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-container-high border-b border-outline-variant">
              <tr>
                <th scope="col" className="px-3 py-2">
                  <span className="font-mono text-[11px] leading-[14px] tracking-[0.5px] font-semibold text-on-surface-variant uppercase">
                    Acción
                  </span>
                </th>
                <th scope="col" className="px-3 py-2">
                  <span className="font-mono text-[11px] leading-[14px] tracking-[0.5px] font-semibold text-on-surface-variant uppercase">
                    Comando
                  </span>
                </th>
                <th scope="col" className="px-3 py-2 text-right">
                  <span className="font-mono text-[11px] leading-[14px] tracking-[0.5px] font-semibold text-on-surface-variant uppercase">
                    Botón Mando
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {bindings.map((binding, idx) => {
                const isListening = listeningBindingId === binding.id;
                return (
                  <tr key={binding.id}>
                    <td className="px-3 py-3">
                      <span className="font-body text-[14px] leading-[20px] text-on-surface">
                        {binding.action}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span className="font-mono text-[11px] leading-[14px] font-semibold text-on-surface-variant">
                        {binding.command}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setListeningBindingId(isListening ? null : binding.id)
                        }
                        className={`font-mono text-[12px] leading-[16px] font-medium px-2.5 py-1.5 rounded-[2px] bg-surface-container-lowest border transition-colors whitespace-nowrap min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
                          isListening
                            ? 'border-secondary text-primary'
                            : idx === bindings.length - 1
                            ? 'border-outline-variant text-on-surface hover:border-secondary'
                            : 'border-outline-variant text-secondary hover:border-secondary'
                        }`}
                      >
                        {isListening ? 'Pulsa botón...' : binding.buttonLabel}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {listeningBindingId && (
          <div className="p-3 rounded-[6px] bg-surface-container-high border border-secondary-container flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold text-secondary uppercase">
                Pulsa una tecla / botón de mando o elige uno rápido:
              </span>
              <button
                type="button"
                onClick={() => setListeningBindingId(null)}
                className="font-mono text-[11px] text-on-surface-variant hover:text-on-surface"
              >
                Cancelar
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_GAMEPAD_BUTTONS.map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    onUpdateBinding(listeningBindingId, label);
                    setListeningBindingId(null);
                  }}
                  className="px-2 py-1 rounded-[2px] bg-surface-container-lowest border border-outline-variant hover:border-secondary font-mono text-[11px] text-on-surface"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Section 2: Botones Extra de Mods */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-1 min-w-0">
            <h2 className="font-title text-[15px] leading-[20px] tracking-[0.4px] font-bold text-on-surface uppercase">
              Botones Extra de Mods
            </h2>
            <p className="font-body text-[12px] leading-[16px] tracking-[0.1px] text-on-surface-variant">
              Los botones apagados se ocultan del editor y del juego.
            </p>
          </div>
          <span
            id="extra-buttons-count"
            className="font-mono text-[11px] leading-[14px] tracking-[0.5px] font-semibold tabular-nums px-2 py-1 rounded-[2px] bg-primary-container text-on-primary-container border border-outline shrink-0 whitespace-nowrap"
          >
            {activeExtraCount} ACTIVOS
          </span>
        </div>

        <div id="extra-buttons-list" className="flex flex-col gap-2">
          {extraButtons.length === 0 ? (
            <div className="p-4 rounded-[6px] bg-surface-container border border-dashed border-outline-variant text-center font-body text-[13px] text-on-surface-variant">
              No hay botones extra creados. Pulsa «+ Crear Nuevo Botón» para añadir uno.
            </div>
          ) : (
            extraButtons.map((btn) => {
              const isRemappingKey = listeningExtraKeyId === btn.id;
              const isEditing = editingExtraId === btn.id;
              const currentShape = resolveExtraButtonShape(btn.layout.shape);
              return (
                <article
                  key={btn.id}
                  className={`p-3 rounded-[6px] bg-surface-container border flex flex-col gap-2.5 transition-opacity ${
                    isEditing ? 'border-secondary-container' : 'border-outline-variant'
                  } ${btn.active ? 'opacity-100' : 'opacity-65'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <h3 className="font-title text-[15px] leading-[20px] tracking-[0.4px] font-bold text-on-surface truncate">
                          {btn.name}
                        </h3>
                        <span className="font-mono text-[11px] leading-[14px] font-semibold px-1.5 py-0.5 rounded-[2px] bg-surface-container-highest text-secondary shrink-0">
                          {btn.command}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] leading-[15px] text-on-surface-variant tabular-nums truncate">
                        {btn.active
                          ? `X:${Math.round(btn.layout.x)}% Y:${Math.round(btn.layout.y)}% · ${Math.round(btn.layout.scale * 100)}%`
                          : 'Oculto en pantalla'}
                        {' · '}
                        {SHAPE_LABELS[currentShape]}
                        {' · '}
                        {btn.gamepadHint}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingExtraId(isEditing ? null : btn.id);
                          setListeningExtraKeyId(null);
                        }}
                        aria-label={`Editar botón ${btn.name}`}
                        title="Editar tecla, comando y forma"
                        className={`w-8 h-8 inline-flex items-center justify-center rounded-[2px] border transition-colors ${
                          isEditing
                            ? 'bg-secondary-container text-on-secondary-container border-secondary'
                            : 'bg-surface-container-low text-on-surface-variant hover:text-secondary border-outline-variant hover:border-secondary'
                        }`}
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setListeningExtraKeyId(isRemappingKey ? null : btn.id)
                        }
                        title="Reasignar tecla enviada al motor"
                        className={`px-2 py-1 rounded-[2px] border font-mono text-[11px] transition-colors ${
                          isRemappingKey
                            ? 'bg-secondary-container text-on-secondary-container border-secondary'
                            : 'bg-surface-container-lowest text-secondary border-outline-variant hover:border-secondary'
                        }`}
                      >
                        {isRemappingKey ? 'Tecla...' : btn.keyBinding}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (editingExtraId === btn.id) setEditingExtraId(null);
                          if (listeningExtraKeyId === btn.id) setListeningExtraKeyId(null);
                          onRemoveExtraButton(btn.id);
                        }}
                        aria-label={`Eliminar botón ${btn.name}`}
                        title={`Eliminar botón ${btn.name} permanentemente`}
                        className="w-8 h-8 inline-flex items-center justify-center rounded-[2px] bg-surface-container-low text-on-surface-variant hover:text-error border border-outline-variant hover:border-error/60 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={btn.active}
                        aria-label={`Mostrar botón ${btn.name} en pantalla`}
                        onClick={() => onToggleExtraButton(btn.id)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-[4px] border p-1 transition-colors duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
                          btn.active
                            ? 'bg-secondary-container border-secondary'
                            : 'bg-surface-container-lowest border-outline-variant'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 rounded-[2px] transition-transform duration-100 ease-out ${
                            btn.active
                              ? 'translate-x-5 bg-on-secondary-container'
                              : 'translate-x-0 bg-on-surface-variant'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="pt-2.5 border-t border-outline-variant/70 flex flex-col gap-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div className="flex flex-col gap-1">
                          <label className="font-mono text-[10px] font-semibold text-on-surface-variant uppercase">
                            Nombre
                          </label>
                          <input
                            type="text"
                            value={btn.name}
                            onChange={(e) =>
                              onUpdateExtraButton(btn.id, { name: e.target.value })
                            }
                            className="w-full rounded-[4px] bg-surface-container-lowest border border-outline-variant px-2.5 py-1.5 font-body text-[13px] text-on-surface focus:border-secondary focus:outline-none"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="font-mono text-[10px] font-semibold text-on-surface-variant uppercase">
                            Comando GZDoom
                          </label>
                          <input
                            type="text"
                            value={btn.command}
                            onChange={(e) =>
                              onUpdateExtraButton(btn.id, { command: e.target.value })
                            }
                            className="w-full rounded-[4px] bg-surface-container-lowest border border-outline-variant px-2.5 py-1.5 font-mono text-[12px] text-secondary focus:border-secondary focus:outline-none"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="font-mono text-[10px] font-semibold text-on-surface-variant uppercase">
                            Tecla Motor GZDoom
                          </label>
                          <input
                            type="text"
                            value={btn.keyBinding}
                            onChange={(e) =>
                              onUpdateExtraButton(btn.id, { keyBinding: e.target.value })
                            }
                            className="w-full rounded-[4px] bg-surface-container-lowest border border-outline-variant px-2.5 py-1.5 font-mono text-[12px] text-on-surface focus:border-secondary focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col gap-1">
                        <span className="font-mono text-[10px] font-semibold text-on-surface-variant uppercase">
                          Forma del botón
                        </span>
                        <ButtonShapeSelector
                          compact
                          value={currentShape}
                          onChange={(shape) =>
                            onUpdateExtraButton(btn.id, {
                              layout: { ...btn.layout, shape },
                            })
                          }
                        />
                      </div>

                      <div className="flex flex-col gap-1">
                        <span className="font-mono text-[10px] font-semibold text-on-surface-variant uppercase">
                          Selector visual de tecla / comando
                        </span>
                        <VisualKeyPicker
                          selectedKey={btn.keyBinding}
                          selectedCommand={btn.command}
                          onSelectKey={(k) =>
                            onUpdateExtraButton(btn.id, { keyBinding: k })
                          }
                          onSelectCommand={(cmd) =>
                            onUpdateExtraButton(btn.id, { command: cmd })
                          }
                        />
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setEditingExtraId(null)}
                          className="px-3 py-1.5 rounded-[4px] bg-secondary-container text-on-secondary-container border border-secondary font-mono text-[11px] font-bold uppercase"
                        >
                          Listo
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>

        {listeningExtraKeyId && (
          <div className="p-3 rounded-[6px] bg-surface-container-high border border-secondary-container flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold text-secondary uppercase">
                Pulsa una tecla física o toca una en la cuadrícula:
              </span>
              <button
                type="button"
                onClick={() => setListeningExtraKeyId(null)}
                className="font-mono text-[11px] text-on-surface-variant hover:text-on-surface shrink-0"
              >
                Cancelar
              </button>
            </div>
            <VisualKeyPicker
              selectedKey={
                extraButtons.find((b) => b.id === listeningExtraKeyId)?.keyBinding ?? ''
              }
              onSelectKey={(k) => {
                onUpdateExtraButtonKey(listeningExtraKeyId, k);
                setListeningExtraKeyId(null);
              }}
            />
          </div>
        )}

        {/* Inline Creation Form */}
        {showNewForm && (
          <form
            id="new-button-form"
            onSubmit={handleCreateButton}
            className="p-3 rounded-[6px] bg-surface-container-high border border-secondary-container flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-title text-[15px] font-bold text-secondary uppercase">
                Nuevo Botón de Mod
              </h3>
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                aria-label="Cerrar formulario"
                className="w-8 h-8 inline-flex items-center justify-center rounded-[4px] text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="btn-name-input"
                className="font-mono text-[11px] font-semibold text-on-surface-variant uppercase"
              >
                Nombre del botón
              </label>
              <input
                id="btn-name-input"
                type="text"
                value={btnName}
                onChange={(e) => setBtnName(e.target.value)}
                placeholder="Ej. Linterna / Abrir"
                className="w-full rounded-[4px] bg-surface-container-lowest border border-outline-variant px-3 py-2 font-body text-[14px] text-on-surface focus:border-secondary focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="btn-cmd-input"
                  className="font-mono text-[11px] font-semibold text-on-surface-variant uppercase"
                >
                  Comando GZDoom
                </label>
                <input
                  id="btn-cmd-input"
                  type="text"
                  value={btnCmd}
                  onChange={(e) => setBtnCmd(e.target.value)}
                  placeholder="Ej. +user3"
                  className="w-full rounded-[4px] bg-surface-container-lowest border border-outline-variant px-3 py-2 font-mono text-[12px] text-secondary focus:border-secondary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="btn-key-input"
                  className="font-mono text-[11px] font-semibold text-on-surface-variant uppercase"
                >
                  Tecla Motor GZDoom
                </label>
                <input
                  id="btn-key-input"
                  type="text"
                  value={btnKey}
                  onChange={(e) => setBtnKey(e.target.value)}
                  placeholder="Ej. F / Space / Control"
                  className="w-full rounded-[4px] bg-surface-container-lowest border border-outline-variant px-3 py-2 font-mono text-[12px] text-on-surface focus:border-secondary focus:outline-none"
                />
              </div>
            </div>

            {/* Visual Key & Mod Command Picker */}
            <div className="flex flex-col gap-1.5">
              <span className="font-mono text-[11px] font-semibold text-on-surface-variant uppercase">
                Selector visual de teclas / comandos
              </span>
              <VisualKeyPicker
                selectedKey={btnKey}
                selectedCommand={btnCmd}
                onSelectKey={setBtnKey}
                onSelectCommand={setBtnCmd}
              />
            </div>

            {/* Button Shape Selector */}
            <div className="flex flex-col gap-1.5">
              <span className="font-mono text-[11px] font-semibold text-on-surface-variant uppercase">
                Forma del botón
              </span>
              <ButtonShapeSelector value={btnShape} onChange={setBtnShape} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="btn-pos-select"
                  className="font-mono text-[11px] font-semibold text-on-surface-variant uppercase"
                >
                  Posición inicial
                </label>
                <select
                  id="btn-pos-select"
                  value={btnPos}
                  onChange={(e) => setBtnPos(e.target.value as TouchPosition)}
                  className="w-full rounded-[4px] bg-surface-container-lowest border border-outline-variant px-3 py-2 font-body text-[14px] text-on-surface focus:border-secondary focus:outline-none"
                >
                  {TOUCH_POSITIONS.map((pos) => (
                    <option key={pos} value={pos}>
                      {pos}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="btn-gp-input"
                  className="font-mono text-[11px] font-semibold text-on-surface-variant uppercase"
                >
                  Atajo mando (opcional)
                </label>
                <input
                  id="btn-gp-input"
                  type="text"
                  value={btnGamepad}
                  onChange={(e) => setBtnGamepad(e.target.value)}
                  placeholder="Ej. R3 / L3"
                  className="w-full rounded-[4px] bg-surface-container-lowest border border-outline-variant px-3 py-2 font-mono text-[12px] text-on-surface focus:border-secondary focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-[4px] bg-secondary-container text-on-secondary-container border border-secondary hover:bg-primary-container hover:text-on-primary-container transition-colors duration-100 ease-out font-label text-[14px] font-bold uppercase tracking-wider"
            >
              Guardar Botón
            </button>
          </form>
        )}

        {!showNewForm && (
          <button
            id="open-new-btn-form"
            type="button"
            onClick={() => setShowNewForm(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-[6px] bg-surface-container-high text-on-surface border border-outline-variant transition-colors duration-100 ease-out hover:bg-surface-bright hover:border-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary active:scale-95"
          >
            <PlusCircle className="w-4 h-4 text-secondary" aria-hidden="true" />
            <span className="font-label text-[14px] leading-[18px] tracking-[0.8px] font-bold">
              + Crear Nuevo Botón
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowCfgModal(true)}
          className="w-full lg:hidden inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[6px] bg-surface-container-low text-on-surface-variant border border-outline-variant hover:border-secondary hover:text-on-surface transition-colors"
        >
          <FileCode2 className="w-4 h-4 text-secondary" aria-hidden="true" />
          <span className="font-mono text-[12px] font-semibold">
            Ver / Exportar autoexec.cfg
          </span>
        </button>
      </div>

      {/* Visual Touch HUD Editor Modal */}
      {showHudEditor && (
        <TouchHudEditor
          coreLayouts={coreLayouts}
          altFireEnabled={altFireEnabled}
          okEnabled={okEnabled}
          weaponsEnabled={weaponsEnabled}
          extraButtons={extraButtons}
          onSaveLayout={onSaveTouchLayout}
          onClose={() => setShowHudEditor(false)}
        />
      )}

      {/* autoexec.cfg Modal */}
      {showCfgModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="autoexec-modal-title"
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-3 sm:p-4"
        >
          <div className="w-full max-w-lg max-h-[92dvh] rounded-[6px] bg-surface-container border border-outline-variant p-4 flex flex-col gap-3 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-outline-variant pb-2">
              <h3
                id="autoexec-modal-title"
                className="font-title text-[15px] font-bold text-on-surface uppercase"
              >
                autoexec.cfg Generado
              </h3>
              <button
                type="button"
                onClick={() => setShowCfgModal(false)}
                aria-label="Cerrar diálogo"
                className="w-8 h-8 inline-flex items-center justify-center rounded-[4px] bg-surface-container-high text-on-surface-variant hover:text-on-surface border border-outline-variant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <pre className="p-3 rounded-[4px] bg-surface-container-lowest border border-outline-variant font-mono text-[11px] leading-[16px] text-on-surface overflow-x-auto max-h-72">
              {autoexecContent}
            </pre>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopyAutoexec}
                className="py-2 px-3 rounded-[4px] bg-surface-container-high text-on-surface border border-outline-variant hover:border-secondary font-mono text-[12px] inline-flex items-center justify-center gap-1.5"
              >
                {copiedCfg ? (
                  <Check className="w-3.5 h-3.5 text-secondary" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-secondary" />
                )}
                <span>{copiedCfg ? 'Copiado' : 'Copiar'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadAutoexec}
                className="py-2 px-3 rounded-[4px] bg-secondary-container text-on-secondary-container border border-secondary font-mono text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Descargar .cfg</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
