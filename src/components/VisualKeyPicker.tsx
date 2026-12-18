import React, { useState } from 'react';
import { Circle, RectangleHorizontal, Square } from 'lucide-react';
import { ButtonShape } from '../types/launcher';
import { BUTTON_SHAPE_OPTIONS } from '../utils/buttonShape';

interface VisualKeyPickerProps {
  selectedKey: string;
  selectedCommand?: string;
  onSelectKey: (key: string) => void;
  onSelectCommand?: (command: string) => void;
}

type KeyGroup = 'mods' | 'special' | 'fn' | 'alpha' | 'num';

const MOD_COMMANDS = [
  '+user1',
  '+user2',
  '+user3',
  '+user4',
  '+reload',
  '+zoom',
  '+crouch',
  '+speed',
  '+use',
  '+jump',
  '+attack',
  '+altattack',
  'invuse',
  'invnext',
];

const SPECIAL_KEYS: { label: string; value: string }[] = [
  { label: 'Shift', value: 'Shift' },
  { label: 'Ctrl', value: 'Control' },
  { label: 'Alt', value: 'Alt' },
  { label: 'Tab', value: 'Tab' },
  { label: 'Space', value: 'Space' },
  { label: 'Enter', value: 'Enter' },
  { label: 'Esc', value: 'Escape' },
  { label: 'Bksp', value: 'Backspace' },
];

const FUNCTION_KEYS = Array.from({ length: 12 }, (_, idx) => `F${idx + 1}`);
const ALPHA_KEYS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const NUM_KEYS = '1234567890'.split('');

const GROUP_TABS: { id: KeyGroup; label: string }[] = [
  { id: 'alpha', label: 'A–Z' },
  { id: 'num', label: '0–9' },
  { id: 'special', label: 'Especiales' },
  { id: 'fn', label: 'F1–F12' },
  { id: 'mods', label: 'Mods' },
];

export function VisualKeyPicker({
  selectedKey,
  selectedCommand,
  onSelectKey,
  onSelectCommand,
}: VisualKeyPickerProps) {
  const [group, setGroup] = useState<KeyGroup>(onSelectCommand ? 'mods' : 'alpha');
  const normalizedKey = (selectedKey || '').trim().toUpperCase();
  const normalizedCmd = (selectedCommand || '').trim().toLowerCase();

  const availableTabs = onSelectCommand
    ? GROUP_TABS
    : GROUP_TABS.filter((t) => t.id !== 'mods');

  return (
    <div className="rounded-[6px] bg-surface-container-lowest border border-outline-variant p-2.5 flex flex-col gap-2">
      <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
        {availableTabs.map((tab) => {
          const isActive = group === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setGroup(tab.id)}
              className={`px-2 py-1 rounded-[4px] border font-mono text-[10px] font-semibold uppercase whitespace-nowrap transition-colors shrink-0 ${
                isActive
                  ? 'bg-secondary-container text-on-secondary-container border-secondary'
                  : 'bg-surface-container text-on-surface-variant border-outline-variant hover:border-secondary hover:text-on-surface'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {group === 'mods' && onSelectCommand && (
        <div className="flex flex-wrap gap-1.5">
          {MOD_COMMANDS.map((cmd) => {
            const isSelected = normalizedCmd === cmd.toLowerCase();
            return (
              <button
                key={cmd}
                type="button"
                onClick={() => onSelectCommand(cmd)}
                className={`px-2 py-1.5 rounded-[4px] border font-mono text-[11px] font-semibold transition-colors active:scale-95 ${
                  isSelected
                    ? 'bg-secondary-container text-on-secondary-container border-secondary'
                    : 'bg-surface-container-high text-secondary border-outline-variant hover:border-secondary'
                }`}
              >
                {cmd}
              </button>
            );
          })}
        </div>
      )}

      {group === 'special' && (
        <div className="grid grid-cols-4 gap-1.5">
          {SPECIAL_KEYS.map((item) => {
            const isSelected =
              normalizedKey === item.value.toUpperCase() ||
              (item.value === 'Control' && normalizedKey === 'CTRL');
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => onSelectKey(item.value)}
                className={`py-1.5 px-1 rounded-[4px] border font-mono text-[11px] font-semibold transition-colors active:scale-95 ${
                  isSelected
                    ? 'bg-secondary-container text-on-secondary-container border-secondary'
                    : 'bg-surface-container text-on-surface border-outline-variant hover:border-secondary'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      {group === 'fn' && (
        <div className="grid grid-cols-6 gap-1.5">
          {FUNCTION_KEYS.map((key) => {
            const isSelected = normalizedKey === key.toUpperCase();
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectKey(key)}
                className={`py-1.5 rounded-[4px] border font-mono text-[11px] font-semibold transition-colors active:scale-95 ${
                  isSelected
                    ? 'bg-secondary-container text-on-secondary-container border-secondary'
                    : 'bg-surface-container text-on-surface border-outline-variant hover:border-secondary'
                }`}
              >
                {key}
              </button>
            );
          })}
        </div>
      )}

      {group === 'alpha' && (
        <div className="grid grid-cols-7 sm:grid-cols-9 gap-1">
          {ALPHA_KEYS.map((key) => {
            const isSelected = normalizedKey === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectKey(key)}
                className={`py-1.5 rounded-[4px] border font-mono text-[11px] font-bold transition-colors active:scale-95 ${
                  isSelected
                    ? 'bg-secondary-container text-on-secondary-container border-secondary'
                    : 'bg-surface-container text-on-surface border-outline-variant hover:border-secondary'
                }`}
              >
                {key}
              </button>
            );
          })}
        </div>
      )}

      {group === 'num' && (
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
          {NUM_KEYS.map((key) => {
            const isSelected = normalizedKey === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectKey(key)}
                className={`py-1.5 rounded-[4px] border font-mono text-[12px] font-bold transition-colors active:scale-95 ${
                  isSelected
                    ? 'bg-secondary-container text-on-secondary-container border-secondary'
                    : 'bg-surface-container text-on-surface border-outline-variant hover:border-secondary'
                }`}
              >
                {key}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface ButtonShapeSelectorProps {
  value: ButtonShape;
  onChange: (shape: ButtonShape) => void;
  compact?: boolean;
}

export function ButtonShapeSelector({
  value,
  onChange,
  compact = false,
}: ButtonShapeSelectorProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Forma del botón"
      className="grid grid-cols-3 gap-1.5"
    >
      {BUTTON_SHAPE_OPTIONS.map((opt) => {
        const isActive = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => onChange(opt.id)}
            className={`inline-flex flex-col items-center justify-center gap-1 rounded-[4px] border transition-colors active:scale-95 ${
              compact ? 'py-1.5 px-1' : 'py-2 px-2'
            } ${
              isActive
                ? 'bg-secondary-container text-on-secondary-container border-secondary font-bold'
                : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:border-secondary hover:text-on-surface'
            }`}
          >
            {opt.id === 'circle' && <Circle className="w-4 h-4" aria-hidden="true" />}
            {opt.id === 'rounded' && <Square className="w-4 h-4" aria-hidden="true" />}
            {opt.id === 'pill' && (
              <RectangleHorizontal className="w-4 h-4" aria-hidden="true" />
            )}
            <span className="font-mono text-[10px] leading-none uppercase">
              {opt.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
