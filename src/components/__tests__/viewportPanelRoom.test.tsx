/**
 * @file src/components/__tests__/viewportPanelRoom.test.tsx
 * @description Despeje entre la pila de avisos del visor y un panel desplegado de la barra de vista (Vista de corte):
 * el alto disponible se calcula solo para paneles que caen sobre la columna del aviso, respeta un mínimo usable, y el
 * gancho lo publica mientras hay avisos y lo retira al irse.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { PANEL_ROOM_GAP_PX, PANEL_ROOM_MIN_PX, panelRoom, useViewportPanelRoom } from '../useViewportPanelRoom';

const rect = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;

describe('panelRoom', () => {
  const stack = rect(320, 500, 400, 40);

  it('un panel sobre la columna del aviso termina antes del aviso', () => {
    expect(panelRoom(stack, [rect(380, 150, 300, 420)])).toBe(500 - 150 - PANEL_ROOM_GAP_PX);
  });

  it('un panel fuera de la columna del aviso, o bajo él, no cuenta', () => {
    expect(panelRoom(stack, [rect(0, 150, 300, 420)])).toBeNull();
    expect(panelRoom(stack, [rect(380, 560, 300, 100)])).toBeNull();
    expect(panelRoom(stack, [])).toBeNull();
  });

  it('con el aviso muy arriba conserva un alto mínimo usable; con varios paneles, el más estrecho', () => {
    expect(panelRoom(rect(320, 200, 400, 40), [rect(380, 150, 300, 420)])).toBe(PANEL_ROOM_MIN_PX);
    expect(panelRoom(stack, [rect(380, 150, 300, 420), rect(400, 300, 100, 300)])).toBe(500 - 300 - PANEL_ROOM_GAP_PX);
  });
});

const Harness: React.FC<{ active: boolean; withPanel: boolean }> = ({ active, withPanel }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  useViewportPanelRoom(ref, active);
  return (
    <main className="kura-viewport-wrap">
      {withPanel && (
        <span className="kura-viewbar-menu-wrap">
          <div className="kura-viewbar-menu" ref={(el) => { if (el) el.getBoundingClientRect = () => rect(380, 150, 300, 420); }} />
        </span>
      )}
      <div className="kura-toast-stack" ref={(el) => { ref.current = el; if (el) el.getBoundingClientRect = () => rect(320, 500, 400, 40); }} />
    </main>
  );
};

describe('useViewportPanelRoom', () => {
  afterEach(() => document.documentElement.style.removeProperty('--kura-toast-room'));
  const room = () => document.documentElement.style.getPropertyValue('--kura-toast-room');

  it('publica el alto disponible mientras hay avisos y lo retira al irse', () => {
    const view = render(<Harness active withPanel />);
    expect(room()).toBe(`${500 - 150 - PANEL_ROOM_GAP_PX}px`);
    view.rerender(<Harness active={false} withPanel />);
    expect(room()).toBe('');
  });

  it('sin panel desplegado no publica nada', () => {
    render(<Harness active withPanel={false} />);
    expect(room()).toBe('');
  });
});
