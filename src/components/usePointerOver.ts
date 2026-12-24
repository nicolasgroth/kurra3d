/**
 * @file src/components/usePointerOver.ts
 * @description Avisa cuándo el cursor entra o sale del rectángulo de un elemento, aunque el elemento deje pasar el puntero
 * (`pointer-events: none`) y por eso no reciba `mouseenter` ni `mouseleave`. Lo usa el aviso flotante: su cuerpo no
 * intercepta los clics del visor, pero su cuenta de tiempo sigue en pausa con el cursor encima.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useEffect, type RefObject } from 'react';

/** `onChange` debe ser estable (p. ej. un `setState`): solo se llama al entrar y al salir. */
export function usePointerOver(ref: RefObject<HTMLElement | null>, onChange: (over: boolean) => void): void {
  useEffect(() => {
    let over = false;
    const set = (next: boolean) => {
      if (next === over) return;
      over = next;
      onChange(next);
    };
    const move = (e: MouseEvent) => {
      const r = ref.current?.getBoundingClientRect();
      set(r !== undefined && e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom);
    };
    const leave = () => set(false);
    // En captura: un gesto del visor que corta la propagación no deja el aviso en pausa.
    window.addEventListener('mousemove', move, { capture: true, passive: true });
    document.documentElement.addEventListener('mouseleave', leave);
    return () => {
      window.removeEventListener('mousemove', move, { capture: true });
      document.documentElement.removeEventListener('mouseleave', leave);
    };
  }, [ref, onChange]);
}
