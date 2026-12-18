import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUpFromLine,
  Check,
  CornerDownLeft,
  Hand,
  Move,
  RotateCcw,
  X,
} from 'lucide-react';
import { CoreHudLayouts, ExtraModButton, TouchLayoutRect } from '../types/launcher';
import { DEFAULT_CORE_HUD_LAYOUTS, defaultLayoutForPosition } from '../data/defaults';
import {
  getCoreButtonShapeClasses,
  getExtraButtonShapeClasses,
  resolveCoreButtonShape,
  resolveExtraButtonShape,
} from '../utils/buttonShape';
import { AltFireScopeIcon, BulletFireIcon, WeaponWheelIcon } from './HudIcons';
import { ButtonShapeSelector } from './VisualKeyPicker';

interface TouchHudEditorProps {
  coreLayouts: CoreHudLayouts;
  altFireEnabled: boolean;
  okEnabled: boolean;
  weaponsEnabled: boolean;
  extraButtons: ExtraModButton[];
  onSaveLayout: (
    nextCore: CoreHudLayouts,
    nextButtons: ExtraModButton[],
    nextFlags?: {
      altFireEnabled: boolean;
      okEnabled: boolean;
      weaponsEnabled: boolean;
    }
  ) => void;
  onClose: () => void;
}

type CoreControlKey = keyof CoreHudLayouts;

const CORE_META: Record<
  CoreControlKey,
  { label: string; shortLabel: string; subtitle: string }
> = {
  joystick: {
    label: 'Joystick Movimiento',
    shortLabel: 'Joystick',
    subtitle: 'Solo movimiento (W/A/S/D) · Sin disparo central',
  },
  fire: {
    label: 'Disparo (FIRE)',
    shortLabel: 'FIRE',
    subtitle: 'Tocar para disparar (+attack) y deslizar para apuntar',
  },
  altFire: {
    label: 'Alt-Fire / Mira',
    shortLabel: 'ALT',
    subtitle: 'Disparo secundario (+altattack) con rotación de cámara',
  },
  jump: {
    label: 'Salto',
    shortLabel: 'SALTO',
    subtitle: 'Comando +jump · Tecla Space',
  },
  use: {
    label: 'Usar / Abrir',
    shortLabel: 'USAR',
    subtitle: 'Comando +use · Tecla E',
  },
  ok: {
    label: 'Botón OK',
    shortLabel: 'OK',
    subtitle: 'Confirmar menús · Tecla Enter (activable/apagable)',
  },
  weapons: {
    label: 'Rueda Armas (1-7)',
    shortLabel: 'ARMAS',
    subtitle: 'Menú radial 1-7 por deslizamiento (activable/apagable)',
  },
};

export function TouchHudEditor({
  coreLayouts,
  altFireEnabled,
  okEnabled,
  weaponsEnabled,
  extraButtons,
  onSaveLayout,
  onClose,
}: TouchHudEditorProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [draftCore, setDraftCore] = useState<CoreHudLayouts>(coreLayouts);
  const [draftButtons, setDraftButtons] = useState<ExtraModButton[]>(extraButtons);
  const [draftAltFireEnabled, setDraftAltFireEnabled] = useState<boolean>(altFireEnabled);
  const [draftOkEnabled, setDraftOkEnabled] = useState<boolean>(okEnabled);
  const [draftWeaponsEnabled, setDraftWeaponsEnabled] = useState<boolean>(weaponsEnabled);
  const [selectedId, setSelectedId] = useState<string>('fire');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });

  // Only show active extra mod buttons; disabled switches stay hidden from editor & game
  const visibleExtraButtons = useMemo(
    () => draftButtons.filter((b) => b.active),
    [draftButtons]
  );

  const allCoreKeys: CoreControlKey[] = [
    'joystick',
    'fire',
    'altFire',
    'jump',
    'use',
    'ok',
    'weapons',
  ];

  const isCoreKey = (id: string): id is CoreControlKey =>
    id === 'joystick' ||
    id === 'fire' ||
    id === 'altFire' ||
    id === 'jump' ||
    id === 'use' ||
    id === 'ok' ||
    id === 'weapons';

  const selectedButton = isCoreKey(selectedId)
    ? null
    : visibleExtraButtons.find((b) => b.id === selectedId) || null;

  const currentRect: TouchLayoutRect = isCoreKey(selectedId)
    ? draftCore[selectedId]
    : selectedButton?.layout ?? draftCore.fire;

  const startDrag = (id: string, rect: TouchLayoutRect, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const stage = stageRef.current;
    if (!stage) return;

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const bounds = stage.getBoundingClientRect();
    const pointerXPct = ((e.clientX - bounds.left) / bounds.width) * 100;
    const pointerYPct = ((e.clientY - bounds.top) / bounds.height) * 100;

    dragOffsetRef.current = {
      dx: pointerXPct - rect.x,
      dy: pointerYPct - rect.y,
    };
    setSelectedId(id);
    setDraggingId(id);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingId) return;
    const stage = stageRef.current;
    if (!stage) return;

    const bounds = stage.getBoundingClientRect();
    const rawX = ((e.clientX - bounds.left) / bounds.width) * 100 - dragOffsetRef.current.dx;
    const rawY = ((e.clientY - bounds.top) / bounds.height) * 100 - dragOffsetRef.current.dy;

    const clampedX = Math.round(Math.min(95, Math.max(5, rawX)) * 10) / 10;
    const clampedY = Math.round(Math.min(93, Math.max(7, rawY)) * 10) / 10;

    if (isCoreKey(draggingId)) {
      setDraftCore((prev) => ({
        ...prev,
        [draggingId]: { ...prev[draggingId], x: clampedX, y: clampedY },
      }));
    } else {
      setDraftButtons((prev) =>
        prev.map((b) =>
          b.id === draggingId ? { ...b, layout: { ...b.layout, x: clampedX, y: clampedY } } : b
        )
      );
    }
  };

  const stopDrag = (e: React.PointerEvent) => {
    if (!draggingId) return;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    setDraggingId(null);
  };

  const updateSelectedProp = (patch: Partial<TouchLayoutRect>) => {
    if (isCoreKey(selectedId)) {
      setDraftCore((prev) => ({
        ...prev,
        [selectedId]: { ...prev[selectedId], ...patch },
      }));
    } else {
      setDraftButtons((prev) =>
        prev.map((b) =>
          b.id === selectedId ? { ...b, layout: { ...b.layout, ...patch } } : b
        )
      );
    }
  };

  const handleReset = () => {
    setDraftCore(DEFAULT_CORE_HUD_LAYOUTS);
    setDraftAltFireEnabled(true);
    setDraftOkEnabled(true);
    setDraftWeaponsEnabled(true);
    setDraftButtons((prev) =>
      prev.map((b) => ({
        ...b,
        layout: defaultLayoutForPosition(b.position),
      }))
    );
  };

  const handleSave = () => {
    onSaveLayout(draftCore, draftButtons, {
      altFireEnabled: draftAltFireEnabled,
      okEnabled: draftOkEnabled,
      weaponsEnabled: draftWeaponsEnabled,
    });
    onClose();
  };

  const isToggleableCore =
    selectedId === 'ok' || selectedId === 'altFire' || selectedId === 'weapons';
  const toggleableValue =
    selectedId === 'ok'
      ? draftOkEnabled
      : selectedId === 'weapons'
      ? draftWeaponsEnabled
      : draftAltFireEnabled;
  const handleToggleSelectedCore = () => {
    if (selectedId === 'ok') setDraftOkEnabled((v) => !v);
    if (selectedId === 'altFire') setDraftAltFireEnabled((v) => !v);
    if (selectedId === 'weapons') setDraftWeaponsEnabled((v) => !v);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hud-editor-title"
      className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center safe-area-inset-all lg:p-4 w-screen h-[100dvh] overflow-hidden"
    >
      <div className="w-full h-full lg:h-auto lg:max-w-6xl lg:max-h-[94dvh] lg:rounded-[6px] bg-surface-container lg:border lg:border-outline-variant overflow-hidden flex flex-col compact-landscape:flex-row shadow-2xl">
        {/* Top Header (Hidden in compact-landscape; shown inside right sidebar instead) */}
        <div className="px-3 py-2 bg-surface-container-lowest border-b border-outline-variant flex items-center justify-between gap-2 shrink-0 compact-landscape:hidden">
          <div className="flex items-center gap-2 min-w-0">
            <Move className="w-4 h-4 text-secondary shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="hud-editor-title"
                className="font-title text-[14px] sm:text-[15px] font-bold text-on-surface uppercase truncate"
              >
                Editor HUD Táctil
              </h2>
              <p className="hidden sm:block font-body text-[11px] text-on-surface-variant truncate">
                Arrastra cada botón, ajusta tamaño, opacidad o activa/apaga OK y ALT-FIRE.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar editor HUD"
            className="w-8 h-8 inline-flex items-center justify-center rounded-[4px] bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Wide & Clean Interactive Drag Stage */}
        <div className="flex-1 min-w-0 min-h-0 p-1.5 sm:p-2.5 bg-surface-container-low flex items-center justify-center overflow-hidden">
          <div
            ref={stageRef}
            onPointerMove={handlePointerMove}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
            className="relative w-full h-full lg:aspect-[16/9] lg:h-auto max-h-full rounded-[4px] bg-surface-container-lowest border border-outline-variant overflow-hidden select-none touch-none"
          >
            {/* Tactical Alignment Grid */}
            <div
              className="absolute inset-0 pointer-events-none opacity-25"
              style={{
                backgroundImage:
                  'linear-gradient(to right, #5B403D 1px, transparent 1px), linear-gradient(to bottom, #5B403D 1px, transparent 1px)',
                backgroundSize: '10% 10%',
              }}
            />

            {/* Right Half Free-Look Camera Zone Indicator */}
            <div className="absolute inset-y-0 right-0 w-1/2 border-l border-dashed border-secondary/35 bg-secondary-container/[0.04] pointer-events-none">
              <span className="absolute top-2 right-2.5 font-mono text-[9px] text-secondary/70 uppercase tracking-wider">
                Zona Cámara Libre
              </span>
            </div>

            {/* Center Crosshair */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-5 h-5 border border-secondary/45 rounded-full flex items-center justify-center">
                <div className="w-1 h-1 bg-secondary rounded-full" />
              </div>
            </div>

            {/* 1. Analog Movement Joystick */}
            <div
              onPointerDown={(e) => startDrag('joystick', draftCore.joystick, e)}
              style={{
                left: `${draftCore.joystick.x}%`,
                top: `${draftCore.joystick.y}%`,
                transform: `translate(-50%, -50%) scale(${draftCore.joystick.scale})`,
                opacity: draftCore.joystick.opacity,
              }}
              className={`absolute w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing ${
                selectedId === 'joystick'
                  ? 'ring-2 ring-secondary bg-secondary-container/15 border-2 border-secondary'
                  : 'border-2 border-outline-variant/80 bg-surface-container/45'
              }`}
            >
              <span className="absolute top-1.5 font-mono text-[8px] text-on-surface-variant">W</span>
              <span className="absolute bottom-1.5 font-mono text-[8px] text-on-surface-variant">S</span>
              <span className="absolute left-2 font-mono text-[8px] text-on-surface-variant">A</span>
              <span className="absolute right-2 font-mono text-[8px] text-on-surface-variant">D</span>
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-surface-container-high/90 border-2 border-secondary/80 flex items-center justify-center shadow-inner">
                <span className="font-mono text-[8px] font-bold text-secondary">MOVE</span>
              </div>
            </div>

            {/* 2. Primary FIRE Button */}
            <button
              type="button"
              onPointerDown={(e) => startDrag('fire', draftCore.fire, e)}
              style={{
                left: `${draftCore.fire.x}%`,
                top: `${draftCore.fire.y}%`,
                transform: `translate(-50%, -50%) scale(${draftCore.fire.scale})`,
                opacity: draftCore.fire.opacity,
              }}
              className={`absolute ${getCoreButtonShapeClasses(draftCore.fire.shape, 'primary')} flex items-center justify-center cursor-grab active:cursor-grabbing shadow-lg ${
                selectedId === 'fire'
                  ? 'bg-primary-container text-on-primary-container border-2 border-secondary ring-2 ring-secondary/70 z-20'
                  : 'bg-primary-container/90 text-on-primary-container border-2 border-outline z-10'
              }`}
            >
              <BulletFireIcon className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
              <span className="font-mono text-[8px] font-bold tracking-wider">FIRE</span>
            </button>

            {/* 3. Optional Secondary ALT-FIRE Button */}
            {draftAltFireEnabled && (
              <button
                type="button"
                onPointerDown={(e) => startDrag('altFire', draftCore.altFire, e)}
                style={{
                  left: `${draftCore.altFire.x}%`,
                  top: `${draftCore.altFire.y}%`,
                  transform: `translate(-50%, -50%) scale(${draftCore.altFire.scale})`,
                  opacity: draftCore.altFire.opacity,
                }}
                className={`absolute ${getCoreButtonShapeClasses(draftCore.altFire.shape, 'secondary')} flex items-center justify-center gap-0.5 cursor-grab active:cursor-grabbing shadow-md ${
                  selectedId === 'altFire'
                    ? 'bg-secondary-container text-on-secondary-container border-2 border-primary ring-2 ring-secondary/70 z-20'
                    : 'bg-surface-container-high/90 text-secondary border-2 border-secondary/70 z-10'
                }`}
              >
                <AltFireScopeIcon className="w-4 h-4 shrink-0" />
                <span className="font-mono text-[7px] font-bold">ALT</span>
              </button>
            )}

            {/* 4. Jump Button */}
            <button
              type="button"
              onPointerDown={(e) => startDrag('jump', draftCore.jump, e)}
              style={{
                left: `${draftCore.jump.x}%`,
                top: `${draftCore.jump.y}%`,
                transform: `translate(-50%, -50%) scale(${draftCore.jump.scale})`,
                opacity: draftCore.jump.opacity,
              }}
              className={`absolute ${getCoreButtonShapeClasses(draftCore.jump.shape, 'secondary')} flex items-center justify-center cursor-grab active:cursor-grabbing ${
                selectedId === 'jump'
                  ? 'bg-secondary-container text-on-secondary-container border-2 border-primary ring-2 ring-secondary/70 z-20'
                  : 'bg-surface-container/85 text-on-surface border border-outline-variant z-10'
              }`}
            >
              <ArrowUpFromLine className="w-4 h-4 shrink-0" />
              <span className="font-mono text-[7px] font-bold">SALTO</span>
            </button>

            {/* 5. Use / Interact Button */}
            <button
              type="button"
              onPointerDown={(e) => startDrag('use', draftCore.use, e)}
              style={{
                left: `${draftCore.use.x}%`,
                top: `${draftCore.use.y}%`,
                transform: `translate(-50%, -50%) scale(${draftCore.use.scale})`,
                opacity: draftCore.use.opacity,
              }}
              className={`absolute ${getCoreButtonShapeClasses(draftCore.use.shape, 'secondary')} flex items-center justify-center cursor-grab active:cursor-grabbing ${
                selectedId === 'use'
                  ? 'bg-secondary-container text-on-secondary-container border-2 border-primary ring-2 ring-secondary/70 z-20'
                  : 'bg-surface-container/85 text-secondary border border-secondary/60 z-10'
              }`}
            >
              <Hand className="w-4 h-4 shrink-0" />
              <span className="font-mono text-[7px] font-bold">USAR</span>
            </button>

            {/* 6. Independent OK / Confirm Button */}
            {draftOkEnabled && (
              <button
                type="button"
                onPointerDown={(e) => startDrag('ok', draftCore.ok, e)}
                style={{
                  left: `${draftCore.ok.x}%`,
                  top: `${draftCore.ok.y}%`,
                  transform: `translate(-50%, -50%) scale(${draftCore.ok.scale})`,
                  opacity: draftCore.ok.opacity,
                }}
                className={`absolute ${getCoreButtonShapeClasses(draftCore.ok.shape, 'secondary')} flex items-center justify-center cursor-grab active:cursor-grabbing ${
                  selectedId === 'ok'
                    ? 'bg-secondary-container text-on-secondary-container border-2 border-primary ring-2 ring-secondary/70 z-20'
                    : 'bg-surface-container/85 text-secondary border border-secondary/75 z-10'
                }`}
              >
                <CornerDownLeft className="w-4 h-4 shrink-0" />
                <span className="font-mono text-[7px] font-bold">OK</span>
              </button>
            )}

            {/* 7. Radial Weapons Wheel Button (ARMAS) */}
            {draftWeaponsEnabled && (
              <button
                type="button"
                onPointerDown={(e) => startDrag('weapons', draftCore.weapons, e)}
                style={{
                  left: `${draftCore.weapons.x}%`,
                  top: `${draftCore.weapons.y}%`,
                  transform: `translate(-50%, -50%) scale(${draftCore.weapons.scale})`,
                  opacity: draftCore.weapons.opacity,
                }}
                className={`absolute ${getCoreButtonShapeClasses(draftCore.weapons.shape, 'secondary')} flex items-center justify-center cursor-grab active:cursor-grabbing ${
                  selectedId === 'weapons'
                    ? 'bg-secondary-container text-on-secondary-container border-2 border-primary ring-2 ring-secondary/70 z-20'
                    : 'bg-surface-container/85 text-secondary border-2 border-secondary/70 z-10'
                }`}
              >
                <WeaponWheelIcon className="w-4 h-4 shrink-0" />
                <span className="font-mono text-[7px] font-bold">ARMAS</span>
              </button>
            )}

            {/* 8. Active Extra Mod Buttons ONLY */}
            {visibleExtraButtons.map((btn) => {
              const isSelected = selectedId === btn.id;
              const shape = resolveExtraButtonShape(btn.layout.shape);
              return (
                <button
                  key={btn.id}
                  type="button"
                  onPointerDown={(e) => startDrag(btn.id, btn.layout, e)}
                  style={{
                    left: `${btn.layout.x}%`,
                    top: `${btn.layout.y}%`,
                    transform: `translate(-50%, -50%) scale(${btn.layout.scale})`,
                    opacity: btn.layout.opacity,
                  }}
                  className={`absolute ${getExtraButtonShapeClasses(shape, true)} font-label text-[10px] sm:text-[11px] font-bold uppercase tracking-wider cursor-grab active:cursor-grabbing transition-shadow ${
                    isSelected
                      ? 'bg-secondary-container text-on-secondary-container border-2 border-primary ring-2 ring-secondary/60 z-20'
                      : 'bg-secondary-container/80 text-on-secondary-container border border-secondary z-10'
                  }`}
                >
                  {shape === 'pill' ? (
                    `${btn.name} [${btn.keyBinding}]`
                  ) : (
                    <>
                      <span className="max-w-full truncate text-[9px]">{btn.name}</span>
                      <span className="font-mono text-[8px] opacity-85">[{btn.keyBinding}]</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Compact Inspector Bar (Right Sidebar in Landscape / Bottom Bar in Portrait & Desktop) */}
        <aside className="px-3 py-2.5 compact-landscape:w-[244px] compact-landscape:shrink-0 compact-landscape:h-full compact-landscape:border-l compact-landscape:border-t-0 bg-surface-container border-t border-outline-variant flex flex-col justify-between gap-2 shrink-0 max-h-[46dvh] compact-landscape:max-h-none overflow-hidden">
          {/* Compact Sidebar Title in Landscape */}
          <div className="hidden compact-landscape:flex items-center justify-between gap-2 pb-1.5 border-b border-outline-variant shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <Move className="w-3.5 h-3.5 text-secondary shrink-0" aria-hidden="true" />
              <span className="font-title text-[13px] font-bold text-on-surface uppercase truncate">
                Editor HUD
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar editor HUD"
              className="w-7 h-7 inline-flex items-center justify-center rounded-[4px] bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Scrollable Control Picker + Sliders */}
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-2.5 compact-landscape:gap-2 pr-0.5">
            {/* Control Chips */}
            <div className="flex flex-wrap items-center gap-1">
              {allCoreKeys.map((key) => {
                const isOff =
                  (key === 'ok' && !draftOkEnabled) ||
                  (key === 'altFire' && !draftAltFireEnabled) ||
                  (key === 'weapons' && !draftWeaponsEnabled);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedId(key)}
                    className={`px-2 py-1 rounded-[4px] font-mono text-[10px] border transition-colors whitespace-nowrap ${
                      selectedId === key
                        ? 'bg-secondary-container text-on-secondary-container border-secondary font-bold'
                        : isOff
                        ? 'bg-surface-container-lowest/50 text-outline border-outline-variant/60 line-through'
                        : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:border-secondary'
                    }`}
                  >
                    {CORE_META[key].shortLabel}
                  </button>
                );
              })}

              {visibleExtraButtons.map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setSelectedId(btn.id)}
                  className={`px-2 py-1 rounded-[4px] font-mono text-[10px] border transition-colors whitespace-nowrap ${
                    selectedId === btn.id
                      ? 'bg-secondary-container text-on-secondary-container border-secondary font-bold'
                      : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:border-secondary'
                  }`}
                >
                  {btn.name} ({btn.keyBinding})
                </button>
              ))}
            </div>

            {/* Selected Info + Optional On/Off Switch (for OK and ALT-FIRE) */}
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-outline-variant/50">
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-mono text-[10px] text-on-surface-variant">
                  <span className="font-bold text-on-surface truncate">
                    {isCoreKey(selectedId)
                      ? CORE_META[selectedId].label
                      : selectedButton?.name}
                  </span>
                  <span className="text-secondary tabular-nums shrink-0">
                    X:{Math.round(currentRect.x)}% Y:{Math.round(currentRect.y)}%
                  </span>
                </div>
                <div className="font-mono text-[9px] text-outline truncate">
                  {isCoreKey(selectedId)
                    ? CORE_META[selectedId].subtitle
                    : `${selectedButton?.command} · Tecla ${selectedButton?.keyBinding}`}
                </div>
              </div>

              {isToggleableCore && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={toggleableValue}
                  aria-label={`Mostrar ${CORE_META[selectedId as CoreControlKey].shortLabel} en HUD`}
                  onClick={handleToggleSelectedCore}
                  className={`px-2 py-1 rounded-[4px] border font-mono text-[10px] font-bold shrink-0 ${
                    toggleableValue
                      ? 'bg-secondary-container text-on-secondary-container border-secondary'
                      : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                  }`}
                >
                  {toggleableValue ? 'ON' : 'OFF'}
                </button>
              )}
            </div>

            {/* Compact Sliders */}
            <div className="grid grid-cols-2 compact-landscape:grid-cols-1 gap-2.5 compact-landscape:gap-1.5">
              <label className="flex flex-col gap-0.5">
                <div className="flex justify-between font-mono text-[10px] text-on-surface-variant">
                  <span>Tamaño</span>
                  <span className="text-secondary tabular-nums">
                    {Math.round(currentRect.scale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.65}
                  max={1.75}
                  step={0.05}
                  value={currentRect.scale}
                  onChange={(e) => updateSelectedProp({ scale: parseFloat(e.target.value) })}
                  className="accent-secondary-container cursor-pointer h-4"
                />
              </label>

              <label className="flex flex-col gap-0.5">
                <div className="flex justify-between font-mono text-[10px] text-on-surface-variant">
                  <span>Opacidad</span>
                  <span className="text-secondary tabular-nums">
                    {Math.round(currentRect.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={1}
                  step={0.05}
                  value={currentRect.opacity}
                  onChange={(e) => updateSelectedProp({ opacity: parseFloat(e.target.value) })}
                  className="accent-secondary-container cursor-pointer h-4"
                />
              </label>
            </div>

            {/* Button Shape Picker (applies to every button except the movement joystick) */}
            {selectedId !== 'joystick' && (
              <div className="flex flex-col gap-1 pt-1 border-t border-outline-variant/50">
                <span className="font-mono text-[10px] text-on-surface-variant">
                  Forma del botón
                </span>
                <ButtonShapeSelector
                  compact
                  value={
                    isCoreKey(selectedId)
                      ? resolveCoreButtonShape(currentRect.shape)
                      : resolveExtraButtonShape(currentRect.shape)
                  }
                  onChange={(shape) => updateSelectedProp({ shape })}
                />
              </div>
            )}
          </div>

          {/* Always-Visible Pinned Footer Actions */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant shrink-0">
            <button
              type="button"
              onClick={handleReset}
              className="px-2.5 py-2 rounded-[4px] bg-surface-container-high border border-outline-variant hover:border-secondary font-mono text-[11px] text-on-surface inline-flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5 text-secondary shrink-0" />
              <span className="compact-landscape:hidden">Restablecer</span>
              <span className="hidden compact-landscape:inline">Reset</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="flex-1 compact-landscape:flex-1 sm:flex-initial px-3 py-2 rounded-[4px] bg-secondary-container text-on-secondary-container border border-secondary hover:bg-primary-container hover:text-on-primary-container font-label text-[12px] font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>Guardar</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
