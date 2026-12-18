export interface DoomKeyDescriptor {
  key: string;
  code: string;
  keyCode: number;
}

const KEY_DESCRIPTORS: Record<string, DoomKeyDescriptor> = {
  ARROWUP: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  ARROWDOWN: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  ARROWLEFT: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  ARROWRIGHT: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  SPACE: { key: ' ', code: 'Space', keyCode: 32 },
  ' ': { key: ' ', code: 'Space', keyCode: 32 },
  CONTROL: { key: 'Control', code: 'ControlLeft', keyCode: 17 },
  CTRL: { key: 'Control', code: 'ControlLeft', keyCode: 17 },
  SHIFT: { key: 'Shift', code: 'ShiftLeft', keyCode: 16 },
  ENTER: { key: 'Enter', code: 'Enter', keyCode: 13 },
  BACKSPACE: { key: 'Backspace', code: 'Backspace', keyCode: 8 },
  DELETE: { key: 'Delete', code: 'Delete', keyCode: 46 },
  ESCAPE: { key: 'Escape', code: 'Escape', keyCode: 27 },
  ESC: { key: 'Escape', code: 'Escape', keyCode: 27 },
  TAB: { key: 'Tab', code: 'Tab', keyCode: 9 },
  ALT: { key: 'Alt', code: 'AltLeft', keyCode: 18 },
  '-': { key: '-', code: 'Minus', keyCode: 189 },
  '_': { key: '_', code: 'Minus', keyCode: 189 },
  '.': { key: '.', code: 'Period', keyCode: 190 },
  ',': { key: ',', code: 'Comma', keyCode: 188 },
  '/': { key: '/', code: 'Slash', keyCode: 191 },
  ':': { key: ':', code: 'Semicolon', keyCode: 186 },
  ';': { key: ';', code: 'Semicolon', keyCode: 186 },
  '=': { key: '=', code: 'Equal', keyCode: 187 },
  '+': { key: '+', code: 'Equal', keyCode: 187 },
  '[': { key: '[', code: 'BracketLeft', keyCode: 219 },
  ']': { key: ']', code: 'BracketRight', keyCode: 221 },
  F1: { key: 'F1', code: 'F1', keyCode: 112 },
  F2: { key: 'F2', code: 'F2', keyCode: 113 },
  F3: { key: 'F3', code: 'F3', keyCode: 114 },
  F4: { key: 'F4', code: 'F4', keyCode: 115 },
  F5: { key: 'F5', code: 'F5', keyCode: 116 },
  F6: { key: 'F6', code: 'F6', keyCode: 117 },
  F7: { key: 'F7', code: 'F7', keyCode: 118 },
  F8: { key: 'F8', code: 'F8', keyCode: 119 },
  F9: { key: 'F9', code: 'F9', keyCode: 120 },
  F10: { key: 'F10', code: 'F10', keyCode: 121 },
  F11: { key: 'F11', code: 'F11', keyCode: 122 },
  F12: { key: 'F12', code: 'F12', keyCode: 123 },
};

export function resolveDoomKey(rawKey: string): DoomKeyDescriptor {
  const raw = rawKey || '';
  if (raw === ' ') {
    return KEY_DESCRIPTORS.SPACE;
  }
  const trimmed = raw.trim();
  const upper = trimmed.toUpperCase();
  if (KEY_DESCRIPTORS[upper]) {
    return KEY_DESCRIPTORS[upper];
  }
  if (/^[A-Z]$/.test(upper)) {
    return {
      key: upper.toLowerCase(),
      code: `Key${upper}`,
      keyCode: upper.charCodeAt(0),
    };
  }
  if (/^[0-9]$/.test(upper)) {
    return {
      key: upper,
      code: `Digit${upper}`,
      keyCode: upper.charCodeAt(0),
    };
  }
  if (trimmed.length === 1) {
    const ch = trimmed;
    return {
      key: ch,
      code: '',
      keyCode: ch.toUpperCase().charCodeAt(0),
    };
  }
  return {
    key: ' ',
    code: 'Space',
    keyCode: 32,
  };
}

/**
 * Dispatches real keydown/keyup KeyboardEvents directly onto the engine <canvas>
 * (and bubbles to document/window so Emscripten SDL2 JSEvents always receives them).
 */
export function dispatchDoomKeyEvent(
  canvas: HTMLCanvasElement | null,
  type: 'keydown' | 'keyup',
  rawKey: string
): void {
  if (!canvas) return;
  const desc = resolveDoomKey(rawKey);
  const ev = new KeyboardEvent(type, {
    key: desc.key,
    code: desc.code,
    keyCode: desc.keyCode,
    which: desc.keyCode,
    bubbles: true,
    cancelable: true,
    composed: true,
  });
  Object.defineProperty(ev, 'keyCode', { get: () => desc.keyCode });
  Object.defineProperty(ev, 'which', { get: () => desc.keyCode });
  canvas.dispatchEvent(ev);
}

declare global {
  interface Window {
    __hfVirtualPointerLock?: boolean;
  }
}

const subPixelRemainderMap = new WeakMap<HTMLCanvasElement, { remX: number; remY: number }>();

export function setVirtualTouchPointerLock(
  canvas: HTMLCanvasElement | null,
  active: boolean
): void {
  if (!canvas) return;
  const current = Boolean(window.__hfVirtualPointerLock);
  if (current === active) return;
  window.__hfVirtualPointerLock = active;
  if (!document.pointerLockElement) {
    canvas.dispatchEvent(new Event('pointerlockchange', { bubbles: true }));
  }
}

export function resetVirtualDoomMouse(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return;
  subPixelRemainderMap.set(canvas, { remX: 0, remY: 0 });
  setVirtualTouchPointerLock(canvas, false);
}

/**
 * Dispatches real relative mousemove MouseEvents with unbounded movementX/movementY
 * (with sub-pixel accumulation so slow drags aren't truncated to 0 by Int32 HEAP32)
 * onto the engine <canvas>, allowing infinite 360° horizontal yaw and smooth pitch.
 */
export function dispatchDoomMouseMove(
  canvas: HTMLCanvasElement | null,
  dx: number,
  dy: number
): void {
  if (!canvas) return;
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;

  if (!document.pointerLockElement && !window.__hfVirtualPointerLock) {
    setVirtualTouchPointerLock(canvas, true);
  }

  const prevRem = subPixelRemainderMap.get(canvas) ?? { remX: 0, remY: 0 };
  const totalX = prevRem.remX + dx;
  const totalY = prevRem.remY + dy;

  const moveX = Math.trunc(totalX);
  const moveY = Math.trunc(totalY);

  subPixelRemainderMap.set(canvas, {
    remX: totalX - moveX,
    remY: totalY - moveY,
  });

  if (moveX === 0 && moveY === 0) return;

  const rect = canvas.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;

  const ev = new MouseEvent('mousemove', {
    clientX: centerX,
    clientY: centerY,
    screenX: centerX,
    screenY: centerY,
    bubbles: true,
    cancelable: true,
    composed: true,
  });

  try {
    Object.defineProperty(ev, 'movementX', { get: () => moveX });
    Object.defineProperty(ev, 'movementY', { get: () => moveY });
  } catch {
    // Fallback if movementX is non-configurable in strict environments
  }

  canvas.dispatchEvent(ev);
}
