import React, { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { DOOM_WEAPON_WHEEL_SLOTS } from '../data/defaults';

export const WHEEL_DEADZONE_PX = 18;

const SECTOR_COUNT = DOOM_WEAPON_WHEEL_SLOTS.length;
const SECTOR_ANGLE = (Math.PI * 2) / SECTOR_COUNT;
const START_ANGLE = -Math.PI / 2 - SECTOR_ANGLE / 2;

export interface WeaponWheelGeometry {
  centerX: number;
  centerY: number;
  radius: number;
}

export interface WeaponWheelHandle {
  open: (geom: WeaponWheelGeometry) => void;
  setSlot: (slot: number | null) => void;
  close: () => number | null;
}

function readSafeAreaInsetsPx(): {
  top: number;
  right: number;
  bottom: number;
  left: number;
} {
  if (typeof document === 'undefined' || !document.body) {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;visibility:hidden;pointer-events:none;' +
    'padding-top:env(safe-area-inset-top,0px);' +
    'padding-right:env(safe-area-inset-right,0px);' +
    'padding-bottom:env(safe-area-inset-bottom,0px);' +
    'padding-left:env(safe-area-inset-left,0px);';
  document.body.appendChild(probe);
  const cs = window.getComputedStyle(probe);
  const insets = {
    top: parseFloat(cs.paddingTop) || 0,
    right: parseFloat(cs.paddingRight) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
  };
  document.body.removeChild(probe);
  return insets;
}

export function computeWeaponWheelGeometry(
  anchorX: number,
  anchorY: number
): WeaponWheelGeometry {
  const vw = window.innerWidth || 640;
  const vh = window.innerHeight || 360;
  const insets = readSafeAreaInsetsPx();

  const usableW = Math.max(200, vw - insets.left - insets.right);
  const usableH = Math.max(200, vh - insets.top - insets.bottom);
  const radius = Math.min(114, Math.max(86, Math.floor(Math.min(usableW, usableH) * 0.32)));

  const margin = 10;
  const minX = insets.left + radius + margin;
  const maxX = Math.max(minX, vw - insets.right - radius - margin);
  const minY = insets.top + radius + margin;
  const maxY = Math.max(minY, vh - insets.bottom - radius - margin);

  return {
    centerX: Math.min(maxX, Math.max(minX, anchorX)),
    centerY: Math.min(maxY, Math.max(minY, anchorY)),
    radius,
  };
}

export function resolveWeaponWheelSlot(dx: number, dy: number): number | null {
  const dist = Math.hypot(dx, dy);
  if (dist < WHEEL_DEADZONE_PX) return null;

  const angle = Math.atan2(dy, dx);
  const normalized =
    (((angle - START_ANGLE) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const idx = Math.floor(normalized / SECTOR_ANGLE) % SECTOR_COUNT;
  return DOOM_WEAPON_WHEEL_SLOTS[idx]?.slot ?? null;
}

function buildWedgePath(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  a0: number,
  a1: number
): string {
  const x0o = cx + outerR * Math.cos(a0);
  const y0o = cy + outerR * Math.sin(a0);
  const x1o = cx + outerR * Math.cos(a1);
  const y1o = cy + outerR * Math.sin(a1);

  const x1i = cx + innerR * Math.cos(a1);
  const y1i = cy + innerR * Math.sin(a1);
  const x0i = cx + innerR * Math.cos(a0);
  const y0i = cy + innerR * Math.sin(a0);

  return [
    `M ${x0o.toFixed(2)} ${y0o.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 0 1 ${x1o.toFixed(2)} ${y1o.toFixed(2)}`,
    `L ${x1i.toFixed(2)} ${y1i.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 0 0 ${x0i.toFixed(2)} ${y0i.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export const WeaponWheel = forwardRef<WeaponWheelHandle>(function WeaponWheel(_, ref) {
  const [geom, setGeom] = useState<WeaponWheelGeometry | null>(null);
  const activeSlotRef = useRef<number | null>(null);
  const geomRef = useRef<WeaponWheelGeometry | null>(null);

  const pathRefs = useRef<(SVGPathElement | null)[]>([]);
  const numRefs = useRef<(SVGTextElement | null)[]>([]);
  const lblRefs = useRef<(SVGTextElement | null)[]>([]);
  const hubCircleRef = useRef<SVGCircleElement | null>(null);
  const hubSlotRef = useRef<HTMLSpanElement | null>(null);
  const hubNameRef = useRef<HTMLSpanElement | null>(null);

  const paintSlotDom = (nextSlot: number | null) => {
    const activeGeom = geomRef.current;
    if (!activeGeom) return;
    const size = activeGeom.radius * 2 + 16;
    const c = size / 2;
    const innerR = Math.round(activeGeom.radius * 0.32);
    const outerR = activeGeom.radius - 2;
    const gap = 0.028;

    DOOM_WEAPON_WHEEL_SLOTS.forEach((item, idx) => {
      const isActive = nextSlot === item.slot;
      const pathEl = pathRefs.current[idx];
      if (pathEl) {
        const a0 = START_ANGLE + idx * SECTOR_ANGLE + gap;
        const a1 = START_ANGLE + (idx + 1) * SECTOR_ANGLE - gap;
        pathEl.setAttribute(
          'd',
          buildWedgePath(c, c, innerR, isActive ? outerR + 3 : outerR, a0, a1)
        );
        pathEl.setAttribute(
          'fill',
          isActive ? 'rgba(255, 87, 8, 0.88)' : 'rgba(22, 24, 29, 0.82)'
        );
        pathEl.setAttribute('stroke', isActive ? '#FFB59C' : 'rgba(91, 64, 61, 0.85)');
        pathEl.setAttribute('stroke-width', isActive ? '2' : '1.2');
      }
      const numEl = numRefs.current[idx];
      if (numEl) {
        numEl.setAttribute('fill', isActive ? '#111317' : '#FFB59C');
      }
      const lblEl = lblRefs.current[idx];
      if (lblEl) {
        lblEl.setAttribute('fill', isActive ? '#240900' : '#E2E2E7');
      }
    });

    const info =
      nextSlot !== null
        ? DOOM_WEAPON_WHEEL_SLOTS.find((s) => s.slot === nextSlot) ?? null
        : null;

    if (hubCircleRef.current) {
      hubCircleRef.current.setAttribute(
        'fill',
        info ? 'rgba(36, 12, 4, 0.94)' : 'rgba(12, 14, 18, 0.9)'
      );
      hubCircleRef.current.setAttribute(
        'stroke',
        info ? '#FF5708' : 'rgba(171, 137, 133, 0.55)'
      );
    }
    if (hubSlotRef.current) {
      hubSlotRef.current.textContent = info ? `#${info.slot}` : 'ARMAS';
    }
    if (hubNameRef.current) {
      hubNameRef.current.textContent = info ? info.short : 'Desliza';
    }
  };

  useImperativeHandle(ref, () => ({
    open: (nextGeom: WeaponWheelGeometry) => {
      geomRef.current = nextGeom;
      activeSlotRef.current = null;
      setGeom(nextGeom);
    },
    setSlot: (nextSlot: number | null) => {
      if (activeSlotRef.current === nextSlot) return;
      activeSlotRef.current = nextSlot;
      paintSlotDom(nextSlot);
    },
    close: () => {
      const chosen = activeSlotRef.current;
      activeSlotRef.current = null;
      geomRef.current = null;
      setGeom(null);
      return chosen;
    },
  }));

  if (!geom) return null;

  const { centerX, centerY, radius } = geom;
  const size = radius * 2 + 16;
  const c = size / 2;
  const innerR = Math.round(radius * 0.32);
  const outerR = radius - 2;
  const labelR = (innerR + outerR) * 0.54;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Selector radial de armas"
      style={{
        left: `${centerX}px`,
        top: `${centerY}px`,
        width: `${size}px`,
        height: `${size}px`,
        transform: 'translate(-50%, -50%)',
      }}
      className="fixed z-40 pointer-events-none select-none"
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="w-full h-full drop-shadow-[0_8px_24px_rgba(0,0,0,0.85)]"
      >
        <circle
          cx={c}
          cy={c}
          r={outerR + 3}
          fill="rgba(12, 14, 18, 0.55)"
          stroke="rgba(171, 137, 133, 0.3)"
          strokeWidth={1}
        />

        {DOOM_WEAPON_WHEEL_SLOTS.map((item, idx) => {
          const gap = 0.028;
          const a0 = START_ANGLE + idx * SECTOR_ANGLE + gap;
          const a1 = START_ANGLE + (idx + 1) * SECTOR_ANGLE - gap;
          const mid = (a0 + a1) / 2;
          const lx = c + labelR * Math.cos(mid);
          const ly = c + labelR * Math.sin(mid);

          return (
            <g key={item.slot}>
              <path
                ref={(el) => {
                  pathRefs.current[idx] = el;
                }}
                d={buildWedgePath(c, c, innerR, outerR, a0, a1)}
                fill="rgba(22, 24, 29, 0.82)"
                stroke="rgba(91, 64, 61, 0.85)"
                strokeWidth={1.2}
              />
              <text
                ref={(el) => {
                  numRefs.current[idx] = el;
                }}
                x={lx}
                y={ly - 4}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#FFB59C"
                fontSize={radius < 96 ? 12 : 14}
                fontWeight="800"
                fontFamily="Spline Sans Mono, monospace"
              >
                {item.slot}
              </text>
              <text
                ref={(el) => {
                  lblRefs.current[idx] = el;
                }}
                x={lx}
                y={ly + 9}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#E2E2E7"
                fontSize={radius < 96 ? 7.5 : 8.5}
                fontWeight="700"
                fontFamily="Exo 2, sans-serif"
              >
                {item.short.toUpperCase()}
              </text>
            </g>
          );
        })}

        <circle
          ref={hubCircleRef}
          cx={c}
          cy={c}
          r={innerR - 3}
          fill="rgba(12, 14, 18, 0.9)"
          stroke="rgba(171, 137, 133, 0.55)"
          strokeWidth={1.5}
        />
      </svg>

      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div
          style={{ width: `${(innerR - 6) * 2}px` }}
          className="flex flex-col items-center justify-center text-center px-1"
        >
          <span
            ref={hubSlotRef}
            className="font-mono text-[10px] font-bold text-secondary uppercase leading-none"
          >
            ARMAS
          </span>
          <span
            ref={hubNameRef}
            className="font-mono text-[7.5px] text-on-surface-variant uppercase leading-tight mt-0.5 truncate max-w-full"
          >
            Desliza
          </span>
        </div>
      </div>
    </div>
  );
});
