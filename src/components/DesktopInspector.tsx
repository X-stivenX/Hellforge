import React, { useState } from 'react';
import {
  ArrowUpFromLine,
  Check,
  Copy,
  CornerDownLeft,
  Download,
  FolderOpen,
  Hand,
  Move,
  Play,
  RotateCcw,
  Terminal,
} from 'lucide-react';
import { LauncherState } from '../types/launcher';
import {
  getCoreButtonShapeClasses,
  getExtraButtonShapeClasses,
  resolveExtraButtonShape,
} from '../utils/buttonShape';
import { AltFireScopeIcon, BulletFireIcon } from './HudIcons';

interface DesktopInspectorProps {
  state: LauncherState;
  launchArgs: string[];
  autoexecContent: string;
  onLaunch: () => void;
  onOpenHudEditor: () => void;
  onClearAllData: () => void;
}

export function DesktopInspector({
  state,
  launchArgs,
  autoexecContent,
  onLaunch,
  onOpenHudEditor,
  onClearAllData,
}: DesktopInspectorProps) {
  const [copiedCli, setCopiedCli] = useState(false);
  const [copiedCfg, setCopiedCfg] = useState(false);

  const hasIwad = Boolean(state.selectedIwadFile);
  const cliCommand = hasIwad
    ? `gzdoom ${launchArgs.join(' ')}`
    : 'Selecciona o importa un IWAD (.wad) para generar el comando';
  const activeMods = state.mods.filter(
    (m) => m.active && m.file.toLowerCase() !== (state.selectedIwadFile || '').toLowerCase()
  );
  const activeButtons = state.extraButtons.filter((b) => b.active);

  const handleCopyCli = async () => {
    if (!hasIwad) return;
    try {
      await navigator.clipboard.writeText(cliCommand);
      setCopiedCli(true);
      setTimeout(() => setCopiedCli(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyCfg = async () => {
    try {
      await navigator.clipboard.writeText(autoexecContent);
      setCopiedCfg(true);
      setTimeout(() => setCopiedCfg(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadCfg = () => {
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
    <aside
      aria-label="Inspector técnico de lanzamiento"
      className="hidden lg:flex flex-col gap-5 sticky top-6 self-start"
    >
      {/* Card 1: Argumentos reales de ejecución GZDoom */}
      <div className="rounded-[6px] bg-surface-container border border-outline-variant p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-secondary" aria-hidden="true" />
            <h2 className="font-title text-[15px] font-bold text-on-surface uppercase">
              Argumentos de Lanzamiento (-iwad / -file)
            </h2>
          </div>
          <button
            type="button"
            disabled={!hasIwad}
            onClick={handleCopyCli}
            className="px-2.5 py-1 rounded-[4px] bg-surface-container-high border border-outline-variant hover:border-secondary disabled:opacity-45 font-mono text-[11px] text-on-surface inline-flex items-center gap-1.5 transition-colors"
          >
            {copiedCli ? (
              <Check className="w-3.5 h-3.5 text-secondary" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-secondary" />
            )}
            <span>{copiedCli ? 'Copiado' : 'Copiar CLI'}</span>
          </button>
        </div>

        <div className="p-3 rounded-[4px] bg-surface-container-lowest border border-outline-variant font-mono text-[12px] leading-[18px] text-secondary break-all">
          {cliCommand}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[12px] font-mono text-on-surface-variant">
          <span className="inline-flex items-center gap-1.5">
            <FolderOpen className="w-3.5 h-3.5 text-outline" aria-hidden="true" />
            <span>GZDoom WASM + IndexedDB</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{activeMods.length} mods en -file</span>
          </span>
          <button
            type="button"
            disabled={!hasIwad}
            onClick={onLaunch}
            className="px-3 py-1.5 rounded-[4px] bg-primary-container text-on-primary-container border border-outline hover:bg-secondary-container hover:text-on-secondary-container disabled:opacity-45 font-label text-[12px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ejecutar GZDoom</span>
          </button>
        </div>
      </div>

      {/* Card 2: Vista previa en tiempo real de las coordenadas del HUD táctil COD Mobile */}
      <div className="rounded-[6px] bg-surface-container border border-outline-variant p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-title text-[15px] font-bold text-on-surface uppercase">
            HUD Táctil COD Mobile (16:9)
          </h2>
          <button
            type="button"
            onClick={onOpenHudEditor}
            className="px-2.5 py-1 rounded-[4px] bg-secondary-container text-on-secondary-container border border-secondary hover:bg-primary-container hover:text-on-primary-container font-mono text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Move className="w-3 h-3" />
            <span>Editar Posición</span>
          </button>
        </div>

        <div className="relative w-full aspect-video rounded-[4px] bg-surface-container-lowest border border-outline-variant overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,87,8,0.12)_0%,rgba(12,14,18,0.95)_75%)]" />

          {/* Right half camera pad zone */}
          <div className="absolute inset-y-0 right-0 w-1/2 border-l border-dashed border-secondary/25 pointer-events-none">
            <span className="absolute top-2 right-2.5 font-mono text-[9px] text-secondary/60 uppercase">
              Cámara Libre
            </span>
          </div>

          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-4 h-4 border border-secondary/40 rounded-full flex items-center justify-center">
              <div className="w-1 h-1 bg-secondary rounded-full" />
            </div>
          </div>

          {/* Left Analog Movement Joystick */}
          <div
            style={{
              left: `${state.dpadLayout.x}%`,
              top: `${state.dpadLayout.y}%`,
              transform: `translate(-50%, -50%) scale(${state.dpadLayout.scale * 0.72})`,
              opacity: state.dpadLayout.opacity,
            }}
            className="absolute w-24 h-24 rounded-full border-2 border-outline-variant/80 bg-surface-container/45 flex items-center justify-center pointer-events-none"
          >
            <div className="w-9 h-9 rounded-full bg-surface-container-high border border-secondary/80 flex items-center justify-center">
              <span className="font-mono text-[8px] font-bold text-secondary">MOVE</span>
            </div>
          </div>

          {/* Primary FIRE */}
          <div
            style={{
              left: `${state.fireLayout.x}%`,
              top: `${state.fireLayout.y}%`,
              transform: `translate(-50%, -50%) scale(${state.fireLayout.scale * 0.72})`,
              opacity: state.fireLayout.opacity,
            }}
            className={`absolute ${getCoreButtonShapeClasses(state.fireLayout.shape, 'primary')} bg-primary-container/90 border-2 border-outline text-on-primary-container flex items-center justify-center pointer-events-none`}
          >
            <BulletFireIcon className="w-5 h-5" />
          </div>

          {/* Optional ALT-FIRE */}
          {state.altFireEnabled && (
            <div
              style={{
                left: `${state.altFireLayout.x}%`,
                top: `${state.altFireLayout.y}%`,
                transform: `translate(-50%, -50%) scale(${state.altFireLayout.scale * 0.72})`,
                opacity: state.altFireLayout.opacity,
              }}
              className={`absolute ${getCoreButtonShapeClasses(state.altFireLayout.shape, 'secondary')} bg-surface-container-high/90 border border-secondary text-secondary flex items-center justify-center pointer-events-none`}
            >
              <AltFireScopeIcon className="w-4 h-4" />
            </div>
          )}

          {/* Jump */}
          <div
            style={{
              left: `${state.jumpLayout.x}%`,
              top: `${state.jumpLayout.y}%`,
              transform: `translate(-50%, -50%) scale(${state.jumpLayout.scale * 0.72})`,
              opacity: state.jumpLayout.opacity,
            }}
            className={`absolute ${getCoreButtonShapeClasses(state.jumpLayout.shape, 'secondary')} bg-surface-container/85 border border-outline-variant text-on-surface flex items-center justify-center pointer-events-none`}
          >
            <ArrowUpFromLine className="w-3.5 h-3.5" />
          </div>

          {/* Use */}
          <div
            style={{
              left: `${state.useLayout.x}%`,
              top: `${state.useLayout.y}%`,
              transform: `translate(-50%, -50%) scale(${state.useLayout.scale * 0.72})`,
              opacity: state.useLayout.opacity,
            }}
            className={`absolute ${getCoreButtonShapeClasses(state.useLayout.shape, 'secondary')} bg-surface-container/85 border border-secondary/60 text-secondary flex items-center justify-center pointer-events-none`}
          >
            <Hand className="w-3.5 h-3.5" />
          </div>

          {/* Independent OK */}
          {state.okEnabled && (
            <div
              style={{
                left: `${state.okLayout.x}%`,
                top: `${state.okLayout.y}%`,
                transform: `translate(-50%, -50%) scale(${state.okLayout.scale * 0.72})`,
                opacity: state.okLayout.opacity,
              }}
              className={`absolute ${getCoreButtonShapeClasses(state.okLayout.shape, 'secondary')} bg-surface-container/85 border border-secondary/75 text-secondary flex items-center justify-center pointer-events-none`}
            >
              <CornerDownLeft className="w-3.5 h-3.5" />
            </div>
          )}

          {/* Active Extra Mod Buttons */}
          {activeButtons.map((btn) => {
            const shape = resolveExtraButtonShape(btn.layout.shape);
            return (
              <div
                key={btn.id}
                style={{
                  left: `${btn.layout.x}%`,
                  top: `${btn.layout.y}%`,
                  transform: `translate(-50%, -50%) scale(${btn.layout.scale * 0.78})`,
                  opacity: btn.layout.opacity,
                }}
                className={`absolute ${getExtraButtonShapeClasses(shape, true)} bg-secondary-container/80 border border-secondary text-on-secondary-container font-mono text-[10px] font-bold pointer-events-none`}
              >
                {shape === 'pill' ? (
                  `${btn.name} [${btn.keyBinding}]`
                ) : (
                  <>
                    <span className="max-w-full truncate text-[9px]">{btn.name}</span>
                    <span className="text-[8px] opacity-85">[{btn.keyBinding}]</span>
                  </>
                )}
              </div>
            );
          })}

          <div className="absolute bottom-0 inset-x-0 h-5 bg-black/70 border-t border-outline-variant/60 px-3 flex items-center justify-between font-mono text-[10px] text-on-surface-variant">
            <span>{state.selectedIwadFile || 'SIN IWAD'}</span>
            <span>{state.selectedSaveFile || 'NUEVA PARTIDA'}</span>
          </div>
        </div>
      </div>

      {/* Card 3: autoexec.cfg generado en tiempo real */}
      <div className="rounded-[6px] bg-surface-container border border-outline-variant p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-title text-[15px] font-bold text-on-surface uppercase">
            autoexec.cfg
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyCfg}
              className="px-2.5 py-1 rounded-[4px] bg-surface-container-high border border-outline-variant hover:border-secondary font-mono text-[11px] text-on-surface inline-flex items-center gap-1 transition-colors"
            >
              {copiedCfg ? (
                <Check className="w-3 h-3 text-secondary" />
              ) : (
                <Copy className="w-3 h-3 text-secondary" />
              )}
              <span>{copiedCfg ? 'Copiado' : 'Copiar'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCfg}
              className="px-2.5 py-1 rounded-[4px] bg-secondary-container text-on-secondary-container border border-secondary hover:bg-primary-container hover:text-on-primary-container font-mono text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
            >
              <Download className="w-3 h-3" />
              <span>Guardar .cfg</span>
            </button>
          </div>
        </div>

        <pre className="p-3 rounded-[4px] bg-surface-container-lowest border border-outline-variant font-mono text-[11px] leading-[16px] text-on-surface-variant overflow-x-auto max-h-56">
          {autoexecContent}
        </pre>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClearAllData}
            className="inline-flex items-center gap-1.5 font-mono text-[11px] text-on-surface-variant hover:text-error transition-colors"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Vaciar biblioteca IndexedDB</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
