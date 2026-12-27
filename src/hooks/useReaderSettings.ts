import { useCallback, useState } from 'react';
import type { ReaderSettings } from '../types';
import { loadReaderSettings, saveReaderSettings } from '../lib/storage';

export const LINE_HEIGHTS = [1.6, 1.8, 2.0];
export const FONT_MIN = 14;
export const FONT_MAX = 26;

export function useReaderSettings() {
  const [settings, setSettings] = useState<ReaderSettings>(loadReaderSettings);

  const update = useCallback((patch: Partial<ReaderSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveReaderSettings(next);
      return next;
    });
  }, []);

  const cycleLineHeight = useCallback(() => {
    setSettings((prev) => {
      const index = LINE_HEIGHTS.indexOf(prev.lineHeight);
      const next = {
        ...prev,
        lineHeight: LINE_HEIGHTS[(index + 1) % LINE_HEIGHTS.length],
      };
      saveReaderSettings(next);
      return next;
    });
  }, []);

  return { settings, update, cycleLineHeight };
}
