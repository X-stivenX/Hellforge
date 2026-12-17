import { useCallback, useEffect, useMemo, useState } from 'react';
import { Gamepad2, Play, Puzzle, Save } from 'lucide-react';
import {
  DEFAULT_ALT_FIRE_LAYOUT,
  DEFAULT_DPAD_LAYOUT,
  DEFAULT_FIRE_LAYOUT,
  DEFAULT_JUMP_LAYOUT,
  DEFAULT_LOOK_SENSITIVITY,
  DEFAULT_OK_LAYOUT,
  DEFAULT_USE_LAYOUT,
  DEFAULT_WEAPONS_LAYOUT,
  EMPTY_LAUNCHER_STATE,
  buildAutoexecCfg,
  buildGzdoomArgs,
  buildProfileKey,
  defaultLayoutForPosition,
  isSaveCompatibleWithIwad,
} from './data/defaults';
import {
  CoreHudLayouts,
  ExtraModButton,
  IwadItem,
  LauncherState,
  ModFileType,
  ModItem,
  RenderMode,
  SaveGame,
  TabId,
} from './types/launcher';
import {
  clearAllStoredData,
  deleteStoredIwad,
  deleteStoredMod,
  deleteStoredSaveGame,
  listStoredIwads,
  listStoredMods,
  listStoredSaves,
  loadStoredConfig,
  saveStoredConfig,
  saveStoredIwad,
  saveStoredMod,
  saveStoredSaveGame,
  syncStoredModsOrderAndActive,
} from './utils/idbStorage';
import { IwadHeader } from './components/IwadHeader';
import { ModsPanel } from './components/ModsPanel';
import { PartidasPanel } from './components/PartidasPanel';
import { ControlesPanel } from './components/ControlesPanel';
import { DesktopInspector } from './components/DesktopInspector';
import { LaunchModal } from './components/LaunchModal';
import { TouchHudEditor } from './components/TouchHudEditor';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  const mb = bytes / (1024 * 1024);
  if (mb < 0.1) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${mb.toFixed(1)} MB`;
}

function inferModType(fileName: string): ModFileType {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.wad')) return 'WAD';
  if (lower.endsWith('.pk7')) return 'PK7';
  if (lower.endsWith('.deh') || lower.endsWith('.bex')) return 'DEH';
  return 'PK3';
}

function formatDateNow(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `Hoy ${hh}:${mm}`;
}

export default function App() {
  const [state, setState] = useState<LauncherState>(EMPTY_LAUNCHER_STATE);
  const [isHydrated, setIsHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>('mods');
  const [showLaunchSim, setShowLaunchSim] = useState(false);
  const [showDesktopHudEditor, setShowDesktopHudEditor] = useState(false);

  // Hydrate real uploaded IWADs, Mods, Saves, and Touch HUD Config from IndexedDB on mount
  useEffect(() => {
    let active = true;
    async function hydrateFromIdb() {
      try {
        const [iwads, mods, saves, config] = await Promise.all([
          listStoredIwads(),
          listStoredMods(),
          listStoredSaves(),
          loadStoredConfig(),
        ]);

        if (!active) return;

        const selectedIwad =
          config?.selectedIwadFile && iwads.some((i) => i.file === config.selectedIwadFile)
            ? config.selectedIwadFile
            : iwads[0]?.file ?? null;

        const selectedSaveObj = config?.selectedSaveFile
          ? saves.find((s) => s.fileName === config.selectedSaveFile)
          : undefined;
        const selectedSave =
          selectedSaveObj && isSaveCompatibleWithIwad(selectedSaveObj, selectedIwad)
            ? selectedSaveObj.fileName
            : null;

        const fallbackRender = sessionStorage.getItem('hf_render_fallback');
        if (fallbackRender === 'software') {
          sessionStorage.removeItem('hf_render_fallback');
        }
        const hydratedRenderMode: RenderMode =
          fallbackRender === 'software'
            ? 'software'
            : config?.renderMode ?? 'gles_lite';

        const hydratedButtons: ExtraModButton[] =
          config?.extraButtons !== undefined
            ? config.extraButtons.map((b) => ({
                ...b,
                layout: b.layout ?? defaultLayoutForPosition(b.position),
              }))
            : EMPTY_LAUNCHER_STATE.extraButtons;

        setState({
          iwads,
          selectedIwadFile: selectedIwad,
          mods,
          saves,
          selectedSaveFile: selectedSave,
          bindings:
            config?.bindings && config.bindings.length > 0
              ? config.bindings
              : EMPTY_LAUNCHER_STATE.bindings,
          extraButtons: hydratedButtons,
          dpadLayout: config?.dpadLayout ?? DEFAULT_DPAD_LAYOUT,
          fireLayout: config?.fireLayout ?? DEFAULT_FIRE_LAYOUT,
          altFireLayout: config?.altFireLayout ?? DEFAULT_ALT_FIRE_LAYOUT,
          altFireEnabled: config?.altFireEnabled ?? true,
          jumpLayout: config?.jumpLayout ?? DEFAULT_JUMP_LAYOUT,
          useLayout: config?.useLayout ?? DEFAULT_USE_LAYOUT,
          okLayout: config?.okLayout ?? DEFAULT_OK_LAYOUT,
          okEnabled: config?.okEnabled ?? true,
          weaponsLayout: config?.weaponsLayout ?? DEFAULT_WEAPONS_LAYOUT,
          weaponsEnabled: config?.weaponsEnabled ?? true,
          hapticEnabled: config?.hapticEnabled ?? true,
          lookSensitivity: config?.lookSensitivity ?? DEFAULT_LOOK_SENSITIVITY,
          renderMode: hydratedRenderMode,
          btConnected: config?.btConnected ?? true,
        });

        if (sessionStorage.getItem('hf_autolaunch') === '1' && selectedIwad) {
          sessionStorage.removeItem('hf_autolaunch');
          setShowLaunchSim(true);
        }
      } finally {
        if (active) setIsHydrated(true);
      }
    }
    void hydrateFromIdb();
    return () => {
      active = false;
    };
  }, []);

  // Persist launcher configuration + COD Mobile touch layout coordinates into IndexedDB & localStorage
  useEffect(() => {
    if (!isHydrated) return;
    void saveStoredConfig({
      selectedIwadFile: state.selectedIwadFile,
      selectedSaveFile: state.selectedSaveFile,
      bindings: state.bindings,
      extraButtons: state.extraButtons,
      dpadLayout: state.dpadLayout,
      fireLayout: state.fireLayout,
      altFireLayout: state.altFireLayout,
      altFireEnabled: state.altFireEnabled,
      jumpLayout: state.jumpLayout,
      useLayout: state.useLayout,
      okLayout: state.okLayout,
      okEnabled: state.okEnabled,
      weaponsLayout: state.weaponsLayout,
      weaponsEnabled: state.weaponsEnabled,
      hapticEnabled: state.hapticEnabled,
      lookSensitivity: state.lookSensitivity,
      renderMode: state.renderMode,
      btConnected: state.btConnected,
    });
  }, [
    isHydrated,
    state.selectedIwadFile,
    state.selectedSaveFile,
    state.bindings,
    state.extraButtons,
    state.dpadLayout,
    state.fireLayout,
    state.altFireLayout,
    state.altFireEnabled,
    state.jumpLayout,
    state.useLayout,
    state.okLayout,
    state.okEnabled,
    state.weaponsLayout,
    state.weaponsEnabled,
    state.hapticEnabled,
    state.lookSensitivity,
    state.renderMode,
    state.btConnected,
  ]);

  const launchArgs = useMemo(() => buildGzdoomArgs(state), [state]);
  const autoexecContent = useMemo(() => buildAutoexecCfg(state), [state]);

  const coreLayouts: CoreHudLayouts = useMemo(
    () => ({
      joystick: state.dpadLayout,
      fire: state.fireLayout,
      altFire: state.altFireLayout,
      jump: state.jumpLayout,
      use: state.useLayout,
      ok: state.okLayout,
      weapons: state.weaponsLayout,
    }),
    [
      state.dpadLayout,
      state.fireLayout,
      state.altFireLayout,
      state.jumpLayout,
      state.useLayout,
      state.okLayout,
      state.weaponsLayout,
    ]
  );

  const handleSelectIwad = (file: string) => {
    setState((prev) => {
      const currentSave = prev.selectedSaveFile
        ? prev.saves.find((s) => s.fileName === prev.selectedSaveFile)
        : undefined;
      const keepSave = currentSave ? isSaveCompatibleWithIwad(currentSave, file) : false;
      return {
        ...prev,
        selectedIwadFile: file,
        selectedSaveFile: keepSave ? prev.selectedSaveFile : null,
      };
    });
  };

  const handleUploadIwadFiles = async (files: File[]) => {
    const added: IwadItem[] = [];
    for (const file of files) {
      const data = await file.arrayBuffer();
      const upperFile = file.name.toUpperCase();
      const baseTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      const displayName =
        baseTitle.charAt(0).toUpperCase() + baseTitle.slice(1) || upperFile;

      const record: IwadItem = {
        id: `iwad-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: displayName,
        file: upperFile,
        sizeLabel: formatBytes(file.size),
        sizeBytes: file.size,
        addedAt: Date.now(),
      };
      await saveStoredIwad({ ...record, data });
      added.push(record);
    }

    if (added.length > 0) {
      const targetFile = added[added.length - 1].file;
      setState((prev) => {
        const currentSave = prev.selectedSaveFile
          ? prev.saves.find((s) => s.fileName === prev.selectedSaveFile)
          : undefined;
        const keepSave = currentSave ? isSaveCompatibleWithIwad(currentSave, targetFile) : false;
        return {
          ...prev,
          iwads: [...prev.iwads, ...added],
          selectedIwadFile: targetFile,
          selectedSaveFile: keepSave ? prev.selectedSaveFile : null,
        };
      });
    }
  };

  const handleDeleteIwad = (id: string) => {
    void deleteStoredIwad(id);
    setState((prev) => {
      const remaining = prev.iwads.filter((i) => i.id !== id);
      const stillSelected = remaining.some((i) => i.file === prev.selectedIwadFile);
      const nextIwad = stillSelected ? prev.selectedIwadFile : remaining[0]?.file ?? null;
      const currentSave = prev.selectedSaveFile
        ? prev.saves.find((s) => s.fileName === prev.selectedSaveFile)
        : undefined;
      const keepSave = currentSave ? isSaveCompatibleWithIwad(currentSave, nextIwad) : false;
      return {
        ...prev,
        iwads: remaining,
        selectedIwadFile: nextIwad,
        selectedSaveFile: keepSave ? prev.selectedSaveFile : null,
      };
    });
  };

  const handleMoveMod = (id: string, direction: 'up' | 'down') => {
    setState((prev) => {
      const idx = prev.mods.findIndex((m) => m.id === id);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.mods.length) return prev;

      const updated = [...prev.mods];
      const [moved] = updated.splice(idx, 1);
      updated.splice(targetIdx, 0, moved);
      void syncStoredModsOrderAndActive(updated);
      return { ...prev, mods: updated };
    });
  };

  const handleToggleMod = (id: string) => {
    setState((prev) => {
      const updated = prev.mods.map((m) => (m.id === id ? { ...m, active: !m.active } : m));
      void syncStoredModsOrderAndActive(updated);
      return { ...prev, mods: updated };
    });
  };

  const handleUploadModFiles = async (files: File[]) => {
    const added: ModItem[] = [];
    let nextOrder = state.mods.length;

    for (const file of files) {
      const data = await file.arrayBuffer();
      const baseTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      const displayName =
        baseTitle.charAt(0).toUpperCase() + baseTitle.slice(1) || file.name;

      const modMeta: ModItem = {
        id: `mod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: displayName,
        file: file.name,
        type: inferModType(file.name),
        sizeLabel: formatBytes(file.size),
        sizeBytes: file.size,
        active: true,
        addedAt: Date.now(),
      };
      await saveStoredMod({ ...modMeta, order: nextOrder++, data });
      added.push(modMeta);
    }

    if (added.length > 0) {
      setState((prev) => ({
        ...prev,
        mods: [...prev.mods, ...added],
      }));
    }
  };

  const handleRemoveMod = (id: string) => {
    void deleteStoredMod(id);
    setState((prev) => {
      const remaining = prev.mods.filter((m) => m.id !== id);
      void syncStoredModsOrderAndActive(remaining);
      return { ...prev, mods: remaining };
    });
  };

  const activeModFiles = useMemo(
    () => state.mods.filter((m) => m.active).map((m) => m.file),
    [state.mods]
  );

  const currentProfileKey = useMemo(
    () => buildProfileKey(state.selectedIwadFile, activeModFiles),
    [state.selectedIwadFile, activeModFiles]
  );

  const latestProfileSave = useMemo(() => {
    const matching = state.saves.filter((s) => {
      const key = s.profileKey ?? buildProfileKey(s.iwadFile, s.modFiles);
      return key === currentProfileKey;
    });
    if (matching.length === 0) return null;
    const quick = matching.filter((s) => s.isQuickSave);
    return (quick.length > 0 ? quick : matching).sort((a, b) => b.addedAt - a.addedAt)[0];
  }, [state.saves, currentProfileKey]);

  const enterImmersiveGame = useCallback(() => {
    // Request fullscreen + landscape synchronously from user gesture when supported
    try {
      const docEl = document.documentElement as HTMLElement & {
        requestFullscreen?: () => Promise<void>;
      };
      const fsPromise = docEl.requestFullscreen?.();
      if (fsPromise && typeof fsPromise.then === 'function') {
        void fsPromise
          .then(() => {
            const ori = screen.orientation as ScreenOrientation & {
              lock?: (o: string) => Promise<void>;
            };
            return ori?.lock?.('landscape')?.catch(() => {});
          })
          .catch(() => {});
      } else {
        const ori = screen.orientation as ScreenOrientation & {
          lock?: (o: string) => Promise<void>;
        };
        ori?.lock?.('landscape')?.catch(() => {});
      }
    } catch {
      // ignore if restricted
    }
    setShowLaunchSim(true);
  }, []);

  const closeImmersiveGame = useCallback(() => {
    try {
      sessionStorage.removeItem('hf_shader_fallback_tried');
      sessionStorage.removeItem('hf_render_fallback');
      sessionStorage.removeItem('hf_skip_loadgame');
      if (document.fullscreenElement) {
        void document.exitFullscreen?.().catch(() => {});
      }
      const ori = screen.orientation as ScreenOrientation & { unlock?: () => void };
      ori?.unlock?.();
    } catch {
      // ignore
    }
    setShowLaunchSim(false);
  }, []);

  const handleLoadSave = (save: SaveGame) => {
    setState((prev) => {
      const iwadExists = prev.iwads.some((i) => i.file === save.iwadFile);
      const nextIwad = iwadExists ? save.iwadFile : prev.selectedIwadFile;
      const updatedMods = prev.mods.map((mod) => ({
        ...mod,
        active: save.modFiles.includes(mod.file),
      }));
      void syncStoredModsOrderAndActive(updatedMods);

      return {
        ...prev,
        selectedIwadFile: nextIwad,
        mods: updatedMods,
        selectedSaveFile: isSaveCompatibleWithIwad(save, nextIwad) ? save.fileName : null,
      };
    });
    if (state.selectedIwadFile || state.iwads.length > 0) {
      enterImmersiveGame();
    }
  };

  const handleQuickSaveSnapshot = useCallback(
    async (bytes: Uint8Array | null, sourceFileName?: string) => {
      if (!state.selectedIwadFile) return;
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const ss = String(now.getSeconds()).padStart(2, '0');
      const dd = String(now.getDate()).padStart(2, '0');
      const mo = String(now.getMonth() + 1).padStart(2, '0');

      const baseSlug = state.selectedIwadFile.replace(/\.[^.]+$/, '');
      const fileName =
        sourceFileName && sourceFileName.toLowerCase().endsWith('.zds')
          ? `qs_${baseSlug}_${hh}${mm}${ss}.zds`
          : `qs_${baseSlug}_${hh}${mm}${ss}.zds`;

      const hasRealPayload = Boolean(bytes && bytes.byteLength > 64);
      const payloadBuffer = bytes
        ? bytes.slice().buffer
        : new ArrayBuffer(0);

      const saveMeta: SaveGame = {
        id: `qsave-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        profileName: activeModFiles.length > 0 ? activeModFiles[0] : 'Vanilla',
        profileKey: buildProfileKey(state.selectedIwadFile, activeModFiles),
        mapTitle: `Quick Save ${hh}:${mm}`,
        difficulty: 'UV',
        dateLabel: `${dd}/${mo} ${hh}:${mm}:${ss}`,
        fileName,
        sizeLabel: hasRealPayload && bytes ? formatBytes(bytes.byteLength) : 'Perfil',
        iwadFile: state.selectedIwadFile,
        modFiles: activeModFiles,
        addedAt: Date.now(),
        isQuickSave: true,
      };

      await saveStoredSaveGame({ ...saveMeta, data: payloadBuffer });

      setState((prev) => ({
        ...prev,
        saves: [saveMeta, ...prev.saves],
        selectedSaveFile: hasRealPayload ? saveMeta.fileName : prev.selectedSaveFile,
      }));
    },
    [state.selectedIwadFile, activeModFiles]
  );

  const handleQuickSaveFromLauncher = useCallback(async () => {
    await handleQuickSaveSnapshot(null);
  }, [handleQuickSaveSnapshot]);

  const handleQuickLoadProfile = useCallback(
    (save: SaveGame) => {
      setState((prev) => {
        const iwadExists = prev.iwads.some((i) => i.file === save.iwadFile);
        const nextIwad = iwadExists ? save.iwadFile : prev.selectedIwadFile;
        const updatedMods = prev.mods.map((mod) => ({
          ...mod,
          active: save.modFiles.includes(mod.file),
        }));
        void syncStoredModsOrderAndActive(updatedMods);

        return {
          ...prev,
          selectedIwadFile: nextIwad,
          mods: updatedMods,
          selectedSaveFile: isSaveCompatibleWithIwad(save, nextIwad) ? save.fileName : null,
        };
      });
      if (state.selectedIwadFile || state.iwads.length > 0) {
        enterImmersiveGame();
      }
    },
    [state.selectedIwadFile, state.iwads.length, enterImmersiveGame]
  );

  const handleClearSaveSelection = useCallback(() => {
    setState((prev) => ({ ...prev, selectedSaveFile: null }));
  }, []);

  const handleUploadSaveFiles = async (files: File[]) => {
    const added: SaveGame[] = [];
    const activeModFiles = state.mods.filter((m) => m.active).map((m) => m.file);

    for (const file of files) {
      const data = await file.arrayBuffer();
      const cleanTitle = file.name.replace(/\.(zds|dsg)$/i, '').replace(/[_-]+/g, ' ').trim();
      const saveMeta: SaveGame = {
        id: `save-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        profileName: activeModFiles.length > 0 ? activeModFiles[0] : 'Vanilla',
        mapTitle: cleanTitle || file.name,
        difficulty: 'UV',
        dateLabel: formatDateNow(),
        fileName: file.name,
        sizeLabel: formatBytes(file.size),
        iwadFile: state.selectedIwadFile || 'Sin IWAD',
        modFiles: activeModFiles,
        addedAt: Date.now(),
      };
      await saveStoredSaveGame({ ...saveMeta, data });
      added.push(saveMeta);
    }

    if (added.length > 0) {
      setState((prev) => ({
        ...prev,
        saves: [...added, ...prev.saves],
        selectedSaveFile: added[0].fileName,
      }));
    }
  };

  const handleDeleteSave = (id: string) => {
    void deleteStoredSaveGame(id);
    setState((prev) => {
      const target = prev.saves.find((s) => s.id === id);
      const remaining = prev.saves.filter((s) => s.id !== id);
      return {
        ...prev,
        saves: remaining,
        selectedSaveFile:
          target && prev.selectedSaveFile === target.fileName ? null : prev.selectedSaveFile,
      };
    });
  };

  const handleToggleBt = () => {
    setState((prev) => ({ ...prev, btConnected: !prev.btConnected }));
  };

  const handleToggleAltFire = () => {
    setState((prev) => ({ ...prev, altFireEnabled: !prev.altFireEnabled }));
  };

  const handleToggleOkButton = () => {
    setState((prev) => ({ ...prev, okEnabled: !prev.okEnabled }));
  };

  const handleToggleWeaponsButton = () => {
    setState((prev) => ({ ...prev, weaponsEnabled: !prev.weaponsEnabled }));
  };

  const handleToggleHaptic = () => {
    setState((prev) => ({ ...prev, hapticEnabled: !prev.hapticEnabled }));
  };

  const handleUpdateLookSensitivity = (val: number) => {
    setState((prev) => ({ ...prev, lookSensitivity: val }));
  };

  const handleChangeRenderMode = useCallback((mode: RenderMode) => {
    try {
      sessionStorage.removeItem('hf_render_fallback');
      sessionStorage.removeItem('hf_shader_fallback_tried');
    } catch {
      // ignore
    }
    setState((prev) => ({ ...prev, renderMode: mode }));
  }, []);

  const handleUpdateBinding = useCallback((id: string, buttonLabel: string) => {
    setState((prev) => ({
      ...prev,
      bindings: prev.bindings.map((b) => (b.id === id ? { ...b, buttonLabel } : b)),
    }));
  }, []);

  const handleToggleExtraButton = (id: string) => {
    setState((prev) => ({
      ...prev,
      extraButtons: prev.extraButtons.map((b) =>
        b.id === id ? { ...b, active: !b.active } : b
      ),
    }));
  };

  const handleUpdateExtraButtonKey = useCallback((id: string, keyBinding: string) => {
    setState((prev) => ({
      ...prev,
      extraButtons: prev.extraButtons.map((b) =>
        b.id === id ? { ...b, keyBinding } : b
      ),
    }));
  }, []);

  const handleAddExtraButton = (btn: Omit<ExtraModButton, 'id'>) => {
    const id = `extra-${Date.now()}`;
    setState((prev) => ({
      ...prev,
      extraButtons: [...prev.extraButtons, { ...btn, id }],
    }));
  };

  const handleRemoveExtraButton = (id: string) => {
    setState((prev) => ({
      ...prev,
      extraButtons: prev.extraButtons.filter((b) => b.id !== id),
    }));
  };

  const handleSaveTouchLayout = useCallback(
    (
      nextCore: CoreHudLayouts,
      nextButtons: ExtraModButton[],
      nextFlags?: {
        altFireEnabled: boolean;
        okEnabled: boolean;
        weaponsEnabled: boolean;
      }
    ) => {
      setState((prev) => ({
        ...prev,
        dpadLayout: nextCore.joystick,
        fireLayout: nextCore.fire,
        altFireLayout: nextCore.altFire,
        jumpLayout: nextCore.jump,
        useLayout: nextCore.use,
        okLayout: nextCore.ok,
        weaponsLayout: nextCore.weapons,
        altFireEnabled: nextFlags?.altFireEnabled ?? prev.altFireEnabled,
        okEnabled: nextFlags?.okEnabled ?? prev.okEnabled,
        weaponsEnabled: nextFlags?.weaponsEnabled ?? prev.weaponsEnabled,
        extraButtons: nextButtons,
      }));
    },
    []
  );

  const handleClearAllData = async () => {
    await clearAllStoredData();
    setState(EMPTY_LAUNCHER_STATE);
  };

  const canLaunch = Boolean(state.selectedIwadFile);

  return (
    <div className="min-h-[100dvh] bg-surface text-on-surface safe-area-x lg:py-6 lg:px-6 mobile-landscape:h-[100dvh] mobile-landscape:min-h-0 mobile-landscape:overflow-hidden">
      <div className="w-full lg:max-w-6xl lg:mx-auto lg:grid lg:grid-cols-12 lg:gap-8 lg:items-start mobile-landscape:h-full">
        {/* Primary Launcher Column (Vertical on Portrait/Desktop, 2-Column Side-Rail on Mobile Landscape) */}
        <div className="lg:col-span-6 xl:col-span-5 min-h-[100dvh] lg:min-h-[780px] flex flex-col bg-surface max-w-md mx-auto lg:max-w-none w-full relative border-x lg:border border-outline-variant lg:rounded-[6px] lg:overflow-hidden mobile-landscape:max-w-none mobile-landscape:min-h-0 mobile-landscape:h-[100dvh] mobile-landscape:border-0 mobile-landscape:overflow-hidden mobile-landscape:grid mobile-landscape:grid-cols-[268px_1fr] mobile-landscape:grid-rows-[1fr_auto]">
          <IwadHeader
            iwads={state.iwads}
            selectedIwadFile={state.selectedIwadFile}
            onSelectIwad={handleSelectIwad}
            onUploadIwadFiles={handleUploadIwadFiles}
            onDeleteIwad={handleDeleteIwad}
          />

          <main className="flex-1 flex flex-col px-4 pt-4 pb-6 gap-4 mobile-landscape:col-start-2 mobile-landscape:row-start-1 mobile-landscape:row-span-2 mobile-landscape:overflow-y-auto mobile-landscape:h-full mobile-landscape:px-4 mobile-landscape:safe-area-top-3 mobile-landscape:safe-area-bottom-3">
            {activeTab === 'mods' && (
              <ModsPanel
                mods={state.mods}
                onMoveMod={handleMoveMod}
                onToggleMod={handleToggleMod}
                onUploadModFiles={handleUploadModFiles}
                onRemoveMod={handleRemoveMod}
              />
            )}

            {activeTab === 'partidas' && (
              <PartidasPanel
                saves={state.saves}
                selectedSaveFile={state.selectedSaveFile}
                selectedIwadFile={state.selectedIwadFile}
                activeModFiles={activeModFiles}
                onLoadSave={handleLoadSave}
                onClearSaveSelection={handleClearSaveSelection}
                onUploadSaveFiles={handleUploadSaveFiles}
                onDeleteSave={handleDeleteSave}
                onQuickSaveProfile={handleQuickSaveFromLauncher}
                onQuickLoadProfile={handleQuickLoadProfile}
              />
            )}

            {activeTab === 'controles' && (
              <ControlesPanel
                bindings={state.bindings}
                extraButtons={state.extraButtons}
                coreLayouts={coreLayouts}
                altFireEnabled={state.altFireEnabled}
                okEnabled={state.okEnabled}
                weaponsEnabled={state.weaponsEnabled}
                hapticEnabled={state.hapticEnabled}
                lookSensitivity={state.lookSensitivity}
                renderMode={state.renderMode}
                btConnected={state.btConnected}
                autoexecContent={autoexecContent}
                onToggleBt={handleToggleBt}
                onToggleAltFire={handleToggleAltFire}
                onToggleOkButton={handleToggleOkButton}
                onToggleWeaponsButton={handleToggleWeaponsButton}
                onToggleHaptic={handleToggleHaptic}
                onUpdateLookSensitivity={handleUpdateLookSensitivity}
                onChangeRenderMode={handleChangeRenderMode}
                onUpdateBinding={handleUpdateBinding}
                onToggleExtraButton={handleToggleExtraButton}
                onUpdateExtraButtonKey={handleUpdateExtraButtonKey}
                onAddExtraButton={handleAddExtraButton}
                onRemoveExtraButton={handleRemoveExtraButton}
                onSaveTouchLayout={handleSaveTouchLayout}
              />
            )}
          </main>

          {/* Sticky Bottom Dock (Bottom-Left Rail in Mobile Landscape): 3-Tab Navigation + LANZAR DOOM CTA */}
          <footer className="sticky bottom-0 z-20 bg-surface-container-lowest border-t border-outline-variant flex flex-col mobile-landscape:static mobile-landscape:col-start-1 mobile-landscape:row-start-2 mobile-landscape:border-r">
            <nav aria-label="Navegación principal">
              <div
                role="tablist"
                aria-label="Secciones del launcher"
                className="grid grid-cols-3 bg-surface-container-lowest border-b border-outline-variant"
              >
                <button
                  role="tab"
                  id="tab-mods"
                  aria-selected={activeTab === 'mods'}
                  aria-controls="panel-mods"
                  tabIndex={activeTab === 'mods' ? 0 : -1}
                  onClick={() => setActiveTab('mods')}
                  className={`flex flex-col items-center justify-center gap-1 py-2 mobile-landscape:py-1.5 border-t-2 transition-colors duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-secondary ${
                    activeTab === 'mods'
                      ? 'border-secondary-container text-secondary bg-surface-container-low'
                      : 'border-transparent text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <Puzzle className="w-[18px] h-[18px] mobile-landscape:w-4 mobile-landscape:h-4" aria-hidden="true" />
                  <span className="font-mono text-[11px] mobile-landscape:text-[10px] leading-[14px] tracking-[0.5px] font-semibold">
                    Mods
                  </span>
                </button>

                <button
                  role="tab"
                  id="tab-partidas"
                  aria-selected={activeTab === 'partidas'}
                  aria-controls="panel-partidas"
                  tabIndex={activeTab === 'partidas' ? 0 : -1}
                  onClick={() => setActiveTab('partidas')}
                  className={`flex flex-col items-center justify-center gap-1 py-2 mobile-landscape:py-1.5 border-t-2 transition-colors duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-secondary ${
                    activeTab === 'partidas'
                      ? 'border-secondary-container text-secondary bg-surface-container-low'
                      : 'border-transparent text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <Save className="w-[18px] h-[18px] mobile-landscape:w-4 mobile-landscape:h-4" aria-hidden="true" />
                  <span className="font-mono text-[11px] mobile-landscape:text-[10px] leading-[14px] tracking-[0.5px] font-semibold">
                    Partidas
                  </span>
                </button>

                <button
                  role="tab"
                  id="tab-controles"
                  aria-selected={activeTab === 'controles'}
                  aria-controls="panel-controles"
                  tabIndex={activeTab === 'controles' ? 0 : -1}
                  onClick={() => setActiveTab('controles')}
                  className={`flex flex-col items-center justify-center gap-1 py-2 mobile-landscape:py-1.5 border-t-2 transition-colors duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-secondary ${
                    activeTab === 'controles'
                      ? 'border-secondary-container text-secondary bg-surface-container-low'
                      : 'border-transparent text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <Gamepad2 className="w-[18px] h-[18px] mobile-landscape:w-4 mobile-landscape:h-4" aria-hidden="true" />
                  <span className="font-mono text-[11px] mobile-landscape:text-[10px] leading-[14px] tracking-[0.5px] font-semibold">
                    Controles
                  </span>
                </button>
              </div>
            </nav>

            <div className="px-3 pt-3 safe-area-bottom-3 mobile-landscape:px-2 mobile-landscape:pt-2 mobile-landscape:safe-area-bottom-2 bg-surface-container-lowest">
              <button
                id="launch-cta"
                type="button"
                disabled={!canLaunch}
                onClick={enterImmersiveGame}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 mobile-landscape:px-3 mobile-landscape:py-2 rounded-[6px] bg-primary-container text-on-primary-container border border-outline transition-colors duration-100 ease-out hover:bg-secondary-container hover:text-on-secondary-container disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary active:scale-95"
              >
                <Play className="w-[18px] h-[18px] fill-current" aria-hidden="true" />
                <span className="font-label text-[14px] mobile-landscape:text-[12px] leading-[18px] tracking-[0.8px] font-bold uppercase">
                  {canLaunch ? 'LANZAR DOOM' : 'AÑADE UN IWAD (.WAD)'}
                </span>
              </button>
            </div>
          </footer>
        </div>

        {/* Complementary Desktop Inspector */}
        <div className="lg:col-span-6 xl:col-span-7">
          <DesktopInspector
            state={state}
            launchArgs={launchArgs}
            autoexecContent={autoexecContent}
            onLaunch={enterImmersiveGame}
            onOpenHudEditor={() => setShowDesktopHudEditor(true)}
            onClearAllData={handleClearAllData}
          />
        </div>
      </div>

      {/* Desktop shortcut to Touch HUD Editor */}
      {showDesktopHudEditor && (
        <TouchHudEditor
          coreLayouts={coreLayouts}
          altFireEnabled={state.altFireEnabled}
          okEnabled={state.okEnabled}
          weaponsEnabled={state.weaponsEnabled}
          extraButtons={state.extraButtons}
          onSaveLayout={handleSaveTouchLayout}
          onClose={() => setShowDesktopHudEditor(false)}
        />
      )}

      {/* Real GZDoom WebAssembly Engine Modal (Immersive Landscape + Quick Save/Load State) */}
      {showLaunchSim && (
        <LaunchModal
          state={state}
          launchArgs={launchArgs}
          latestProfileSave={latestProfileSave}
          onQuickSaveSnapshot={handleQuickSaveSnapshot}
          onSetRenderMode={handleChangeRenderMode}
          onClearSaveSelection={handleClearSaveSelection}
          onClose={closeImmersiveGame}
        />
      )}
    </div>
  );
}
