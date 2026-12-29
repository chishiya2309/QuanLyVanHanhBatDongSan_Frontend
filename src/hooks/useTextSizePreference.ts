import { useCallback, useEffect, useState } from 'react';

export type TextSizeMode = 'normal' | 'large';

export const TEXT_SIZE_STORAGE_KEY = 'rentops:text-size';

export function readStoredTextSize(): TextSizeMode {
  try {
    return window.localStorage.getItem(TEXT_SIZE_STORAGE_KEY) === 'large' ? 'large' : 'normal';
  } catch {
    return 'normal';
  }
}

export function applyTextSizeToDocument(mode: TextSizeMode): void {
  if (typeof document === 'undefined') return;
  if (mode === 'large') {
    document.documentElement.dataset.textSize = 'large';
  } else {
    delete document.documentElement.dataset.textSize;
  }
}

export function useTextSizePreference() {
  const [textSize, setTextSizeState] = useState<TextSizeMode>(() => {
    const initial = readStoredTextSize();
    applyTextSizeToDocument(initial);
    return initial;
  });

  useEffect(() => {
    applyTextSizeToDocument(textSize);
    try {
      window.localStorage.setItem(TEXT_SIZE_STORAGE_KEY, textSize);
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }, [textSize]);

  const toggleTextSize = useCallback(() => {
    setTextSizeState((prev) => (prev === 'large' ? 'normal' : 'large'));
  }, []);

  const setTextSize = useCallback((mode: TextSizeMode) => {
    setTextSizeState(mode);
  }, []);

  return {
    textSize,
    isLargeText: textSize === 'large',
    toggleTextSize,
    setTextSize,
  };
}
