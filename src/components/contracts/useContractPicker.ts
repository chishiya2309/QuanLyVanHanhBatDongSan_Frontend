import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';

export function useContractPicker<T extends { id: string }>(
  results: T[], blocked: boolean, choose: (id: string) => void,
) {
  const list = useId();
  const input = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [limit, setLimit] = useState(8);
  const visible = open && !blocked;

  useLayoutEffect(() => {
    if (!visible) return;
    const viewport = window.visualViewport;
    const position = () => {
      const field = input.current!.getBoundingClientRect();
      const bounds = input.current!.closest('.contract-modal-body')?.getBoundingClientRect();
      if (bounds && (field.bottom < bounds.top || field.top > bounds.bottom)) {
        setOpen(false);
        return;
      }
      const top = viewport?.offsetTop ?? 0;
      const below = top + (viewport?.height ?? window.innerHeight) - field.bottom - 10;
      const above = field.top - top - 10;
      const up = below < 260 && above > below;
      Object.assign(popup.current!.style, {
        left: field.left + 'px', width: field.width + 'px',
        top: (up ? field.top - 4 : field.bottom + 4) + 'px',
        transform: up ? 'translateY(-100%)' : '',
        maxHeight: Math.max(0, Math.min(460, up ? above : below)) + 'px',
      });
    };
    position();
    const close = (e: Event) => {
      if (!popup.current?.contains(e.target as Node) && e.target !== input.current) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    window.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
    viewport?.addEventListener('resize', position);
    viewport?.addEventListener('scroll', position);
    return () => {
      document.removeEventListener('pointerdown', close);
      window.removeEventListener('scroll', position, true);
      window.removeEventListener('resize', position);
      viewport?.removeEventListener('resize', position);
      viewport?.removeEventListener('scroll', position);
    };
  }, [visible]);

  useLayoutEffect(() => {
    if (visible) document.getElementById(list + active)?.scrollIntoView?.({ block: 'nearest' });
  }, [visible, active, list]);

  function resetPicker() {
    setActive(0);
    setLimit(8);
    setOpen(true);
    if (popup.current) popup.current.scrollTop = 0;
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape' || e.key === 'Tab') {
      if (visible && e.key === 'Escape') e.stopPropagation();
      setOpen(false);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (visible && results[active]) choose(results[active].id);
      else setOpen(true);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      const next = Math.max(0, Math.min(results.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1)));
      setActive(next);
      setLimit(Math.max(limit, next + 1));
    }
  }
  return { input, popup, list, active, resetPicker, visible, setOpen, limit, setLimit, onKeyDown };
}
