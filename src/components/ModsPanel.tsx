import React, { useRef } from 'react';
import { ChevronDown, ChevronUp, FolderPlus, Plus, Trash2 } from 'lucide-react';
import { ModItem } from '../types/launcher';

interface ModsPanelProps {
  mods: ModItem[];
  onMoveMod: (id: string, direction: 'up' | 'down') => void;
  onToggleMod: (id: string) => void;
  onUploadModFiles: (files: File[]) => Promise<void>;
  onRemoveMod: (id: string) => void;
}

export function ModsPanel({
  mods,
  onMoveMod,
  onToggleMod,
  onUploadModFiles,
  onRemoveMod,
}: ModsPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeCount = mods.filter((m) => m.active).length;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length > 0) {
      await onUploadModFiles(files);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <section
      role="tabpanel"
      id="panel-mods"
      aria-labelledby="tab-mods"
      className="flex flex-col gap-3 pb-20"
    >
      {/* Section Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-col gap-1 min-w-0">
          <h2 className="font-title text-[15px] leading-[20px] tracking-[0.4px] font-bold text-on-surface uppercase">
            Orden de Carga
          </h2>
          <p className="font-body text-[12px] leading-[16px] tracking-[0.1px] text-on-surface-variant">
            Los archivos inferiores sobrescriben a los superiores.
          </p>
        </div>
        <span
          id="mods-active-count"
          className="font-mono text-[11px] leading-[14px] tracking-[0.5px] font-semibold tabular-nums px-2 py-1 rounded-[2px] bg-primary-container text-on-primary-container border border-outline shrink-0 whitespace-nowrap"
        >
          {activeCount} / {mods.length} ACTIVOS
        </span>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".pk3,.wad,.pk7,.deh,.bex"
        multiple
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Empty State or Mod List */}
      {mods.length === 0 ? (
        <div className="p-6 rounded-[6px] bg-surface-container-low border border-dashed border-outline-variant flex flex-col items-center text-center gap-3">
          <FolderPlus className="w-8 h-8 text-secondary" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <h3 className="font-title text-[15px] font-bold text-on-surface">
              Sin mods cargados
            </h3>
            <p className="font-body text-[12px] text-on-surface-variant max-w-xs">
              Pulsa el botón + para importar archivos .pk3, .wad o .deh reales desde tu dispositivo.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 rounded-[4px] bg-secondary-container text-on-secondary-container border border-secondary font-label text-[13px] font-bold uppercase tracking-wider hover:bg-primary-container hover:text-on-primary-container transition-colors"
          >
            + Importar Mod (.pk3 / .wad)
          </button>
        </div>
      ) : (
        <div id="mod-list" className="flex flex-col gap-2">
          {mods.map((mod, idx) => {
            const orderNum = String(idx + 1).padStart(2, '0');
            return (
              <article
                key={mod.id}
                className={`p-3 rounded-[6px] border border-outline-variant flex items-center justify-between gap-2 transition-colors duration-100 ease-out ${
                  mod.active ? 'bg-surface-container' : 'bg-surface-container-low'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex flex-col items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMoveMod(mod.id, 'up')}
                      aria-label={`Subir orden de carga de ${mod.name}`}
                      className="inline-flex items-center justify-center w-8 h-8 rounded-[2px] bg-surface-container-high text-on-surface border border-outline-variant hover:border-secondary active:scale-95 disabled:opacity-35 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                    >
                      <ChevronUp className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === mods.length - 1}
                      onClick={() => onMoveMod(mod.id, 'down')}
                      aria-label={`Bajar orden de carga de ${mod.name}`}
                      className="inline-flex items-center justify-center w-8 h-8 rounded-[2px] bg-surface-container-high text-on-surface border border-outline-variant hover:border-secondary active:scale-95 disabled:opacity-35 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                    >
                      <ChevronDown className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-mono text-[11px] leading-[14px] tracking-[0.5px] font-semibold tabular-nums shrink-0 ${
                          mod.active ? 'text-secondary' : 'text-on-surface-variant'
                        }`}
                      >
                        #{orderNum}
                      </span>
                      <h3
                        className={`font-title text-[15px] leading-[20px] tracking-[0.4px] font-bold truncate ${
                          mod.active ? 'text-on-surface' : 'text-on-surface-variant'
                        }`}
                      >
                        {mod.name}
                      </h3>
                    </div>

                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-mono text-[11px] leading-[14px] tracking-[0.5px] font-semibold px-1.5 py-0.5 rounded-[2px] bg-surface-container-highest shrink-0 ${
                          !mod.active
                            ? 'text-on-surface-variant'
                            : mod.type === 'WAD'
                            ? 'text-primary'
                            : 'text-secondary'
                        }`}
                      >
                        {mod.type}
                      </span>
                      <span className="font-mono text-[12px] leading-[16px] tracking-[0.1px] text-on-surface-variant tabular-nums truncate">
                        {mod.file} · {mod.sizeLabel}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRemoveMod(mod.id)}
                    aria-label={`Eliminar ${mod.name}`}
                    className="w-8 h-8 inline-flex items-center justify-center rounded-[2px] bg-surface-container-low text-on-surface-variant hover:text-error border border-outline-variant hover:border-error/60 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={mod.active}
                    aria-label={`Activar ${mod.name}`}
                    onClick={() => onToggleMod(mod.id)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-[4px] border p-1 transition-colors duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
                      mod.active
                        ? 'bg-secondary-container border-secondary'
                        : 'bg-surface-container-lowest border-outline-variant'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-[2px] transition-transform duration-100 ease-out ${
                        mod.active
                          ? 'translate-x-5 bg-on-secondary-container'
                          : 'translate-x-0 bg-on-surface-variant'
                      }`}
                    />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Floating '+' Import Button (Directly opens device file picker) */}
      <button
        id="fab-import"
        type="button"
        onClick={() => fileInputRef.current?.click()}
        aria-label="Importar archivo .pk3 o .wad del dispositivo"
        className="fixed bottom-36 mobile-landscape:bottom-4 right-4 lg:sticky lg:self-end lg:bottom-4 z-30 inline-flex items-center justify-center w-14 h-14 mobile-landscape:w-12 mobile-landscape:h-12 rounded-[8px] bg-secondary-container text-on-secondary-container border border-secondary shadow-lg transition-transform duration-100 ease-out hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-95"
      >
        <Plus className="w-6 h-6" strokeWidth={2.5} aria-hidden="true" />
      </button>
    </section>
  );
}
