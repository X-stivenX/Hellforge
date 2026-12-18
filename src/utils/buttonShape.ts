import { ButtonShape } from '../types/launcher';

export const BUTTON_SHAPE_OPTIONS: {
  id: ButtonShape;
  label: string;
  description: string;
}[] = [
  { id: 'circle', label: 'Círculo', description: 'Botón circular clásico' },
  { id: 'rounded', label: 'Cuadrado', description: 'Cuadrado con esquinas redondeadas' },
  { id: 'pill', label: 'Pastilla', description: 'Cápsula / rectángulo horizontal' },
];

export function resolveCoreButtonShape(shape?: ButtonShape): ButtonShape {
  return shape ?? 'circle';
}

export function resolveExtraButtonShape(shape?: ButtonShape): ButtonShape {
  return shape ?? 'rounded';
}

/**
 * Shape layout classes shared by the HUD editor preview, Desktop preview, and real in-game buttons.
 */
export function getCoreButtonShapeClasses(
  shape: ButtonShape | undefined,
  size: 'primary' | 'secondary'
): string {
  const resolved = resolveCoreButtonShape(shape);
  if (resolved === 'pill') {
    return size === 'primary'
      ? 'min-w-[84px] h-12 px-4 rounded-full flex-row gap-1.5'
      : 'min-w-[68px] h-10 px-3 rounded-full flex-row gap-1';
  }
  if (resolved === 'rounded') {
    return size === 'primary'
      ? 'w-16 h-16 rounded-[12px] flex-col gap-0.5'
      : 'w-12 h-12 rounded-[10px] flex-col';
  }
  return size === 'primary'
    ? 'w-16 h-16 rounded-full flex-col gap-0.5'
    : 'w-12 h-12 rounded-full flex-col';
}

export function getExtraButtonShapeClasses(
  shape: ButtonShape | undefined,
  compact = false
): string {
  const resolved = resolveExtraButtonShape(shape);
  if (resolved === 'circle') {
    return compact
      ? 'w-13 h-13 p-1 rounded-full flex flex-col items-center justify-center text-center leading-tight overflow-hidden'
      : 'w-15 h-15 p-1.5 rounded-full flex flex-col items-center justify-center text-center leading-tight overflow-hidden';
  }
  if (resolved === 'pill') {
    return compact
      ? 'px-3 py-1 rounded-full inline-flex items-center justify-center whitespace-nowrap'
      : 'px-3.5 py-1.5 rounded-full inline-flex items-center justify-center whitespace-nowrap';
  }
  return compact
    ? 'min-w-[54px] px-2.5 py-1.5 rounded-[8px] flex flex-col items-center justify-center text-center leading-tight'
    : 'min-w-[62px] px-3 py-2 rounded-[8px] flex flex-col items-center justify-center text-center leading-tight';
}
