/**
 * @file src/components/foco/FocoPlateSummary.test.tsx
 * @description Verifica la información de la cama y los objetos de la placa activa.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useKuraStore } from '../../store/useKuraStore';
import { fakeBox } from '../../test/fakeObjects';
import { FocoPlateSummary } from './FocoPlateSummary';

describe('Ficha de placa de Foco', () => {
  it('muestra la cama personalizada de la placa implícita sin controles', () => {
    useKuraStore.setState({
      language: 'es', plates: [], activePlateId: null, objects: [],
      customBedDimensions: { width: 180, depth: 195, height: 205 },
    });
    render(<FocoPlateSummary />);
    expect(screen.getByRole('heading').textContent).toBe('Placa 1');
    expect(screen.getByText('Cama personalizada')).toBeTruthy();
    expect(screen.getByText('180 × 195 × 205 mm')).toBeTruthy();
    expect(screen.getByRole('definition').textContent).toBe('0');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('limita el recuento y la alerta a la cama activa, incluido su origen', () => {
    const part = fakeBox('b', 'B');
    part.mesh.positions = new Float32Array([-10, 0, -10, 10, 20, 10, 10, 0, -10]);
    part.mesh.indices = new Uint32Array([0, 1, 2]);
    useKuraStore.setState({
      language: 'es', activePlateId: 'b', customBedDimensions: null,
      printerProfile: { ...useKuraStore.getState().printerProfile, name: 'Base', showPrintVolume: true },
      plates: [
        { id: 'a', name: 'Tapas', origin: [0, 0] },
        { id: 'b', name: 'Cuerpos', origin: [500, 0], bed: { name: 'Mini', widthMm: 120, depthMm: 140, heightMm: 150 } },
      ],
      objects: [
        { ...part, plateRef: 'b', position: [500, 0, 0] },
        { ...part, id: 'a', plateRef: 'a', position: [10000, 0, 0] },
        fakeBox('c', 'Sin asignar'),
      ],
    });
    render(<FocoPlateSummary />);
    expect(screen.getByText('Placa 2')).toBeTruthy();
    expect(screen.getByRole('heading').textContent).toBe('Cuerpos');
    expect(screen.getByRole('definition').textContent).toBe('1');
    expect(screen.getByText('Mini')).toBeTruthy();
    expect(screen.getByText('120 × 140 × 150 mm')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
    act(() => useKuraStore.setState({ activePlateId: 'a' }));
    expect(screen.getByText('Base')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Fuera de volumen');
  });
});