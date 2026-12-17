import React, { useMemo, useRef, useState } from 'react';
import { BookmarkPlus, Check, Play, Save, Trash2, Upload } from 'lucide-react';
import { SaveGame } from '../types/launcher';
import { buildProfileKey } from '../data/defaults';

interface PartidasPanelProps {
  saves: SaveGame[];
  selectedSaveFile: string | null;
  selectedIwadFile: string | null;
  activeModFiles: string[];
  onLoadSave: (save: SaveGame) => void;
  onClearSaveSelection: () => void;
  onUploadSaveFiles: (files: File[]) => Promise<void>;
  onDeleteSave: (id: string) => void;
  onQuickSaveProfile: () => Promise<void>;
  onQuickLoadProfile: (save: SaveGame) => void;
}

export function PartidasPanel({
  saves,
  selectedSaveFile,
  selectedIwadFile,
  activeModFiles,
  onLoadSave,
  onClearSaveSelection,
  onUploadSaveFiles,
  onDeleteSave,
  onQuickSaveProfile,
  onQuickLoadProfile,
}: PartidasPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [quickSavedFlash, setQuickSavedFlash] = useState(false);

  const currentProfileKey = useMemo(
    () => buildProfileKey(selectedIwadFile, activeModFiles),
    [selectedIwadFile, activeModFiles]
  );

  const currentProfileLabel =
    activeModFiles.length > 0 ? activeModFiles.join(' + ') : 'Vanilla (sin mods)';

  const latestProfileSave = useMemo(() => {
    const matching = saves.filter((s) => {
      const key = s.profileKey ?? buildProfileKey(s.iwadFile, s.modFiles);
      return key === currentProfileKey;
    });
    if (matching.length === 0) return null;
    const quickSaves = matching.filter((s) => s.isQuickSave);
    return (quickSaves.length > 0 ? quickSaves : matching).sort(
      (a, b) => b.addedAt - a.addedAt
    )[0];
  }, [saves, currentProfileKey]);

  const handleSaveImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length > 0) {
      await onUploadSaveFiles(files);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleQuickSaveClick = async () => {
    if (!selectedIwadFile) return;
    await onQuickSaveProfile();
    setQuickSavedFlash(true);
    window.setTimeout(() => setQuickSavedFlash(false), 1800);
  };

  // Group saves by profileName dynamically
  const profileNames = Array.from(new Set(saves.map((s) => s.profileName)));

  return (
    <section
      role="tabpanel"
      id="panel-partidas"
      aria-labelledby="tab-partidas"
      className="flex flex-col gap-5 pb-8"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-col gap-1 min-w-0">
          <h2 className="font-title text-[15px] leading-[20px] tracking-[0.4px] font-bold text-on-surface uppercase">
            Partidas Guardadas (.zds)
          </h2>
          <p className="font-body text-[12px] leading-[16px] tracking-[0.1px] text-on-surface-variant">
            Guardado rápido estilo PSP y carga directa con los mods del perfil.
          </p>
        </div>
        <span className="font-mono text-[11px] leading-[14px] tracking-[0.5px] font-semibold tabular-nums px-2 py-1 rounded-[2px] bg-primary-container text-on-primary-container border border-outline shrink-0 whitespace-nowrap">
          {saves.length} ARCHIVOS
        </span>
      </div>

      {/* PSP-Style Quick Save / Quick Load State Card linked to current profile */}
      <div className="p-3.5 rounded-[6px] bg-surface-container border border-outline-variant flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-0.5 min-w-0">
            <h3 className="font-title text-[14px] font-bold text-on-surface uppercase">
              Estado Rápido del Perfil (Save / Load State)
            </h3>
            <p className="font-mono text-[11px] text-on-surface-variant truncate">
              {selectedIwadFile ? `${selectedIwadFile} · ${currentProfileLabel}` : 'Selecciona un IWAD (.wad) para activar'}
            </p>
          </div>
          {latestProfileSave && (
            <span className="font-mono text-[10px] text-secondary shrink-0 tabular-nums">
              Último: {latestProfileSave.dateLabel}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!selectedIwadFile}
            onClick={handleQuickSaveClick}
            className="px-3 py-2.5 rounded-[4px] bg-secondary-container text-on-secondary-container border border-secondary hover:bg-primary-container hover:text-on-primary-container disabled:opacity-45 disabled:pointer-events-none font-label text-[12px] font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 transition-colors active:scale-95"
          >
            {quickSavedFlash ? (
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <BookmarkPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">
              {quickSavedFlash ? 'Estado Guardado' : 'Guardar Estado'}
            </span>
          </button>

          <button
            type="button"
            disabled={!latestProfileSave || !selectedIwadFile}
            onClick={() => latestProfileSave && onQuickLoadProfile(latestProfileSave)}
            className="px-3 py-2.5 rounded-[4px] bg-surface-container-high text-on-surface border border-outline-variant hover:border-secondary hover:text-secondary disabled:opacity-45 disabled:pointer-events-none font-label text-[12px] font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 transition-colors active:scale-95"
          >
            <Play className="w-3.5 h-3.5 shrink-0 fill-current" aria-hidden="true" />
            <span className="truncate">Cargar Estado</span>
          </button>
        </div>
      </div>

      {selectedSaveFile && (
        <div className="px-3 py-2 rounded-[4px] bg-surface-container-high border border-secondary flex items-center justify-between gap-2">
          <span className="font-mono text-[12px] text-secondary truncate">
            Partida preparada: <strong className="text-on-surface">{selectedSaveFile}</strong>
          </span>
          <button
            type="button"
            onClick={onClearSaveSelection}
            className="font-mono text-[11px] text-on-surface-variant hover:text-on-surface underline shrink-0"
          >
            Quitar
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".zds,.dsg"
        multiple
        onChange={handleSaveImport}
        className="hidden"
      />

      {saves.length === 0 ? (
        <div className="p-6 rounded-[6px] bg-surface-container-low border border-dashed border-outline-variant flex flex-col items-center text-center gap-3">
          <Save className="w-8 h-8 text-secondary" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <h3 className="font-title text-[15px] font-bold text-on-surface">
              Sin partidas guardadas
            </h3>
            <p className="font-body text-[12px] text-on-surface-variant max-w-xs">
              Usa «Guardar Estado» durante o antes de jugar, o importa archivos .zds / .dsg desde tu dispositivo.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 rounded-[4px] bg-secondary-container text-on-secondary-container border border-secondary font-label text-[13px] font-bold uppercase tracking-wider hover:bg-primary-container hover:text-on-primary-container transition-colors"
          >
            + Importar Partida (.zds)
          </button>
        </div>
      ) : (
        <>
          {profileNames.map((profileName, profileIdx) => {
            const profileSaves = saves.filter((s) => s.profileName === profileName);
            return (
              <div key={profileName} className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1">
                  <span
                    className={`font-mono text-[11px] leading-[14px] tracking-[0.5px] font-semibold uppercase ${
                      profileIdx === 0 ? 'text-secondary' : 'text-on-surface-variant'
                    }`}
                  >
                    Perfil: {profileName}
                  </span>
                  <span className="font-mono text-[11px] leading-[14px] tracking-[0.5px] font-semibold text-outline tabular-nums">
                    {profileSaves.length} {profileSaves.length === 1 ? 'partida' : 'partidas'}
                  </span>
                </div>

                {profileSaves.map((save) => {
                  const isSelected = selectedSaveFile === save.fileName;
                  return (
                    <article
                      key={save.id}
                      className={`p-3 rounded-[6px] bg-surface-container border flex flex-col gap-3 transition-colors duration-100 ease-out ${
                        isSelected ? 'border-secondary-container' : 'border-outline-variant'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-col gap-1 min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <h3 className="font-title text-[15px] leading-[20px] tracking-[0.4px] font-bold text-on-surface truncate">
                              {save.mapTitle}
                            </h3>
                            <span className="font-mono text-[11px] leading-[14px] tracking-[0.5px] font-semibold px-1.5 py-0.5 rounded-[2px] bg-surface-container-highest text-secondary shrink-0">
                              {save.sizeLabel}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap font-mono text-[11px] leading-[16px] text-on-surface-variant tabular-nums">
                            <span>{save.dateLabel}</span>
                            {save.isQuickSave && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-secondary font-semibold">Quick Save</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="text-outline">{save.fileName}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onDeleteSave(save.id)}
                            aria-label={`Eliminar ${save.fileName}`}
                            className="w-9 h-9 inline-flex items-center justify-center rounded-[4px] bg-surface-container-low text-on-surface-variant hover:text-error border border-outline-variant hover:border-error/60 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onLoadSave(save)}
                            className={`px-3 py-2 rounded-[4px] border transition-colors duration-100 ease-out shrink-0 active:scale-95 inline-flex items-center gap-1.5 min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
                              isSelected
                                ? 'bg-secondary-container text-on-secondary-container border-secondary'
                                : 'bg-surface-container-high text-on-surface border-outline-variant hover:border-secondary hover:text-secondary'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                            <span className="font-mono text-[11px] leading-[14px] tracking-[0.5px] font-semibold uppercase">
                              {isSelected ? 'Cargada' : 'Cargar'}
                            </span>
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-outline-variant">
                        <span className="font-mono text-[11px] leading-[14px] text-on-surface-variant mr-1">
                          IWAD: {save.iwadFile || 'Sin especificar'} · Mods:
                        </span>
                        {save.modFiles.length === 0 ? (
                          <span className="font-mono text-[11px] leading-[14px] px-2 py-1 rounded-[2px] bg-surface-container-lowest text-on-surface border border-outline-variant">
                            Sin mods (Vanilla)
                          </span>
                        ) : (
                          save.modFiles.map((modFile) => (
                            <span
                              key={modFile}
                              className="font-mono text-[11px] leading-[14px] px-2 py-1 rounded-[2px] bg-surface-container-lowest text-on-surface border border-outline-variant"
                            >
                              {modFile}
                            </span>
                          ))
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-[6px] bg-surface-container-high text-on-surface border border-outline-variant hover:bg-surface-bright hover:border-secondary transition-colors duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary active:scale-95"
          >
            <Upload className="w-4 h-4 text-secondary" aria-hidden="true" />
            <span className="font-label text-[14px] leading-[18px] tracking-[0.8px] font-bold">
              + Importar Partida (.zds)
            </span>
          </button>
        </>
      )}
    </section>
  );
}
