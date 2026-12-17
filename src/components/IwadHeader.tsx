import React, { useRef } from 'react';
import { Disc, PlusSquare, Skull, Trash2 } from 'lucide-react';
import { IwadItem } from '../types/launcher';

interface IwadHeaderProps {
  iwads: IwadItem[];
  selectedIwadFile: string | null;
  onSelectIwad: (file: string) => void;
  onUploadIwadFiles: (files: File[]) => Promise<void>;
  onDeleteIwad: (id: string) => void;
}

export function IwadHeader({
  iwads,
  selectedIwadFile,
  onSelectIwad,
  onUploadIwadFiles,
  onDeleteIwad,
}: IwadHeaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length > 0) {
      await onUploadIwadFiles(files);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <header className="bg-surface-container-lowest border-b mobile-landscape:border-b-0 mobile-landscape:border-r border-outline-variant safe-area-top-3 pb-4 mobile-landscape:safe-area-top-2 mobile-landscape:pb-2 flex flex-col gap-3 mobile-landscape:gap-2 mobile-landscape:overflow-y-auto mobile-landscape:min-h-0">
      {/* Top Brand Bar */}
      <div className="px-4 mobile-landscape:px-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-[4px] bg-primary-container text-on-primary-container border border-outline shrink-0">
            <Skull className="w-[18px] h-[18px]" aria-hidden="true" />
          </span>
          <div className="flex flex-col min-w-0">
            <h1 className="font-headline text-[18px] mobile-landscape:text-[15px] leading-[24px] mobile-landscape:leading-[18px] tracking-[0.3px] font-bold text-on-surface uppercase whitespace-nowrap">
              HELLFORGE
            </h1>
            <span className="font-mono text-[11px] mobile-landscape:text-[10px] leading-[14px] tracking-[0.5px] font-semibold text-secondary whitespace-nowrap">
              GZDOOM 4.12 · WASM
            </span>
          </div>
        </div>
        <div className="px-2 py-1 rounded-[2px] bg-surface-container border border-outline-variant flex items-center gap-1.5 shrink-0 max-w-[150px] mobile-landscape:max-w-[100px]">
          <Disc className="w-3.5 h-3.5 text-secondary shrink-0" aria-hidden="true" />
          <span
            id="active-iwad-badge"
            className="font-mono text-[11px] leading-[14px] tracking-[0.5px] font-semibold text-on-surface truncate"
          >
            {selectedIwadFile || 'SIN IWAD'}
          </span>
        </div>
      </div>

      {/* Horizontal IWAD Carousel */}
      <section aria-label="Selector rápido de juego base" className="flex flex-col gap-2 mobile-landscape:gap-1.5">
        <div className="px-4 mobile-landscape:px-3 flex items-center justify-between">
          <h2 className="font-mono text-[11px] leading-[14px] tracking-[0.5px] font-semibold text-on-surface-variant uppercase">
            Juego Base (IWAD)
          </h2>
          <span className="font-mono text-[11px] leading-[14px] tracking-[0.5px] font-semibold text-outline tabular-nums">
            {iwads.length} {iwads.length === 1 ? 'cargado' : 'cargados'}
          </span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".wad,.iwad,.ipk3"
          multiple
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="flex items-stretch gap-3 mobile-landscape:gap-2 overflow-x-auto no-scrollbar px-4 mobile-landscape:px-3 pb-1 snap-x">
          {iwads.map((iwad) => {
            const isSelected = iwad.file === selectedIwadFile;
            return (
              <div
                key={iwad.id}
                className={`snap-start shrink-0 w-36 mobile-landscape:w-32 rounded-[6px] overflow-hidden flex flex-col relative transition-colors duration-100 ease-out ${
                  isSelected
                    ? 'bg-surface-container-high border-2 border-secondary-container'
                    : 'bg-surface-container border border-outline-variant hover:border-outline'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectIwad(iwad.file)}
                  className="flex-1 flex flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                >
                  <div className="h-14 mobile-landscape:h-10 w-full bg-gradient-to-br from-[#5B1410] via-[#261111] to-[#0C0E12] flex items-center justify-between px-2.5 border-b border-outline-variant/60">
                    <Disc
                      className={`w-5 h-5 mobile-landscape:w-4 mobile-landscape:h-4 ${
                        isSelected ? 'text-secondary' : 'text-on-surface-variant/70'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-[10px] text-on-surface-variant tabular-nums">
                      {iwad.sizeLabel}
                    </span>
                  </div>
                  <div className="p-2 mobile-landscape:p-1.5 flex flex-col gap-0.5">
                    <span className="font-title text-[14px] mobile-landscape:text-[13px] leading-[18px] tracking-[0.3px] font-bold text-on-surface truncate">
                      {iwad.name}
                    </span>
                    <span
                      className={`font-mono text-[11px] leading-[14px] tracking-[0.4px] font-semibold truncate ${
                        isSelected ? 'text-secondary' : 'text-on-surface-variant'
                      }`}
                    >
                      {iwad.file}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteIwad(iwad.id)}
                  aria-label={`Eliminar IWAD ${iwad.file}`}
                  className="absolute top-1.5 right-1.5 w-6 h-6 inline-flex items-center justify-center rounded-[2px] bg-black/60 text-on-surface-variant hover:text-error border border-outline-variant/70 transition-colors"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            );
          })}

          {/* + Añadir IWAD Card (Direct Real File Picker) */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="snap-start shrink-0 w-36 mobile-landscape:w-32 min-h-[108px] mobile-landscape:min-h-[82px] rounded-[6px] bg-surface-container-low border border-dashed border-outline flex flex-col items-center justify-center gap-2 mobile-landscape:gap-1 p-3 mobile-landscape:p-2 text-center transition-colors duration-100 ease-out hover:bg-surface-container hover:border-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <PlusSquare className="w-6 h-6 mobile-landscape:w-5 mobile-landscape:h-5 text-secondary" aria-hidden="true" />
            <span className="font-mono text-[11px] leading-[14px] tracking-[0.5px] font-semibold text-on-surface whitespace-nowrap">
              + Añadir IWAD
            </span>
          </button>
        </div>
      </section>
    </header>
  );
}
