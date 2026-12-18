/**
 * @file src/components/useAxisDrag.ts
 * @description Ajuste con el puntero compartido por los ejes de una pieza y de un grupo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { useRef, useState, type DragEvent, type PointerEvent, type RefObject } from 'react';

type Modifiers = { shiftKey?: boolean; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean };

export function stepMultiplier(e: Modifiers) {
  return e.shiftKey ? 10 : e.altKey || e.ctrlKey || e.metaKey ? 0.1 : 1;
}

interface AxisDragOptions {
  input: RefObject<HTMLInputElement | null>;
  getStart: () => number | null;
  disabled: boolean;
  step: number;
  /** Solo las etiquetas de pieza admiten también el ajuste horizontal continuo. */
  horizontalPixels?: number;
  normalize: (value: number) => number | null;
  /** El visor puede mostrar el ajuste en vivo si sabe revertir la instantánea. */
  onPreview?: (value: number) => void;
  onCancel?: () => void;
  onConfirm: (value: number) => void;
}

export function useAxisDrag(options: AxisDragOptions) {
  const { input, disabled, horizontalPixels } = options;
  const drag = useRef<{
    id: number; x: number; y: number; initial: number; value: number;
    direction: 'vertical' | 'horizontal' | null; distance: number;
  } | null>(null);
  const [preview, setPreview] = useState<number | null>(null);

  function cancel() {
    const start = drag.current;
    if (!start) return;
    drag.current = null;
    setPreview(null);
    if (start.direction) options.onCancel?.();
  }

  function begin(e: PointerEvent<HTMLElement>) {
    if (disabled || e.button !== 0 || (e.pointerType === 'touch' && !e.isPrimary) || drag.current) return;
    const value = options.getStart();
    if (value === null || !Number.isFinite(value)) return;
    // Un clic selecciona la cifra. Evitar el arrastre nativo del texto seleccionado.
    if (e.currentTarget !== input.current || (e.pointerType === 'mouse' && document.activeElement !== input.current)) {
      e.preventDefault();
      if (e.pointerType === 'mouse') input.current?.focus({ preventScroll: true });
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, initial: value, value, direction: null, distance: 0 };
  }

  function move(e: PointerEvent<HTMLElement>) {
    const start = drag.current;
    if (!start || start.id !== e.pointerId) return;
    if (disabled) return cancel();
    const dx = e.clientX - start.x;
    const dy = start.y - e.clientY;
    if (!start.direction) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        // Sobre el número se conserva la selección horizontal de texto.
        if (!horizontalPixels || e.currentTarget === input.current) return cancel();
        start.direction = 'horizontal';
      } else start.direction = 'vertical';
    }
    e.preventDefault();
    const distance = start.direction === 'horizontal' ? dx / Math.max(1, horizontalPixels ?? 1) : Math.round(dy / 8);
    if (distance === start.distance) return;
    // Los modificadores solo cambian el paso del tramo nuevo, incluso tras alcanzar un límite.
    const next = start.value + (distance - start.distance) * options.step * stepMultiplier(e);
    start.distance = distance;
    const value = options.normalize(next);
    if (value === null || !Number.isFinite(value) || value === start.value) return;
    start.value = value;
    setPreview(value);
    options.onPreview?.(value);
  }

  function finish(e: PointerEvent<HTMLElement>) {
    const start = drag.current;
    if (!start || start.id !== e.pointerId) return;
    if (disabled || start.value === start.initial) return cancel();
    drag.current = null;
    setPreview(null);
    options.onConfirm(start.value);
  }

  function interrupt(e: PointerEvent<HTMLElement>) {
    if (drag.current?.id === e.pointerId) cancel();
  }

  return {
    preview, cancel, active: () => drag.current !== null,
    gesture: {
      onPointerDown: begin, onPointerMove: move, onPointerUp: finish,
      onPointerCancel: interrupt, onLostPointerCapture: interrupt,
      onDragStart: (e: DragEvent<HTMLElement>) => e.preventDefault(),
    },
  };
}
