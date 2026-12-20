/**
 * @file src/components/viewport/useHudBottomHeight.ts
 * @description Publica la altura real del pie del visor en `--kura-hud-bottom-h` (en el contenedor del visor) para
 * que la píldora de Consejo se apoye siempre encima del pie, tenga una, dos o tres filas, sin solaparlo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useLayoutEffect, type RefObject } from 'react';
import { useFocoDesktop } from '../foco/useFocoWorkspace';
import { reserveFloatingBarFooter } from './floatingBarBridge';

export function useHudBottomHeight(ref: RefObject<HTMLElement | null>): void {
  const foco = useFocoDesktop();
  useLayoutEffect(() => {
    const el = ref.current;
    const host = el?.parentElement;
    if (!el || !host) return undefined;
    // Cambiar de idioma, de placa o mostrar una alerta puede añadir filas.
    // Reutilizar la medida del pie evita consultar el DOM en cada cuadro del visor.
    const publish = () => {
      const rect = el.getBoundingClientRect();
      const inset = foco && rect.height ? host.getBoundingClientRect().bottom - rect.top : 0;
      host.style.setProperty('--kura-hud-bottom-h', `${Math.ceil(rect.height)}px`);
      reserveFloatingBarFooter(Math.max(0, Math.ceil(inset)));
    };
    publish();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(publish);
    observer?.observe(el);
    return () => {
      observer?.disconnect();
      reserveFloatingBarFooter(0);
      host.style.removeProperty('--kura-hud-bottom-h');
    };
  }, [ref, foco]);
}
