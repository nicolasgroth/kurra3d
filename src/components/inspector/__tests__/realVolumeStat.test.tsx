/**
 * @file src/components/inspector/__tests__/realVolumeStat.test.tsx
 * @description Volumen real en el inspector y en Medir (`docs/diseno/VOLUMEN_REAL_INSPECTOR.md`, criterios 1, 4 y 5):
 * con partes que se cruzan, mientras calcula se ve la suma (marcada «aproximado» si tarda), luego la unión con la línea
 * que lo explica; sobre el tope o si la unión falla, la suma marcada y «Volumen aproximado»; una sola parte se ve como
 * siempre y no pide nada; cambiar de pieza descarta el resultado pendiente. El Worker se simula.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeMeshStats } from '../../../engine/meshStats';
import type { RealVolume } from '../../../engine/measure/realVolume';
import { boxTriangles, cubesAt, weldedMesh } from '../../../engine/measure/__tests__/sharedCubesFixtures';
import { setRealVolumeRunner } from '../../../store/realVolumeRequest';
import { useMeasureStore } from '../../../store/measureStore';
import { useKuraStore } from '../../../store/useKuraStore';
import { fakeBox } from '../../../test/fakeObjects';
import type { MeshData, SceneObject, Vec3 } from '../../../types/kura';
import { MeasurePanel } from '../../measure/MeasurePanel';
import { PENDING_MARK_MS } from '../../measure/useRealVolume';
import { GeometrySection } from '../GeometrySection';

/** Cubo de lado 10 en `at` (sin WASM: jsdom). */
function cube(at: Vec3): { v: number[]; f: number[] } {
  const [x, y, z] = at;
  const v = [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0], [0, 0, 10], [10, 0, 10], [10, 10, 10], [0, 10, 10]]
    .flatMap(([a, b, c]) => [a + x, b + y, c + z]);
  const f = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2];
  return { v, f };
}

/** Dos cubos de 10 en una malla sin unir (el segundo en `offset`). */
function cubes(offset: Vec3 = [5, 1, 2]): MeshData {
  const a = cube([0, 0, 0]);
  const b = cube(offset);
  return { positions: new Float32Array([...a.v, ...b.v]), indices: new Uint32Array([...a.f, ...b.f.map((i) => i + 8)]) };
}

function piece(id: string, mesh: MeshData, over: Partial<SceneObject> = {}): SceneObject {
  return { ...fakeBox(id, id), mesh, stats: computeMeshStats(mesh), ...over };
}

/** Un pedido del motor simulado a partir de una promesa (cancelable). */
const job = (promise: Promise<RealVolume>) => ({ promise, cancel: () => true });

const UNITED: RealVolume = { kind: 'united', sumMm3: 2000, realMm3: 1640, count: 2 };
const volumeText = () => screen.getByTestId('inspector-volume').textContent ?? '';
/** Veces que la casilla del volumen dice `phrase`, en su texto (visible o solo para lectores) y en sus títulos. */
function timesSaid(phrase: string): number {
  const box = screen.getByTestId('inspector-volume');
  const titles = [...box.querySelectorAll('[title]')].map((e) => e.getAttribute('title') ?? '');
  return [box.textContent ?? '', ...titles].reduce((n, text) => n + text.split(phrase).length - 1, 0);
}

function show(obj: SceneObject) {
  useKuraStore.setState({ language: 'es', unitSystem: 'mm', objects: [obj], selectedIds: [obj.id] } as never);
  return render(<GeometrySection primary={obj} />);
}

beforeEach(() => {
  useKuraStore.setState({ diagnoseObjectMesh: vi.fn(async () => null), meshDiagnosis: null } as never);
});
afterEach(() => {
  cleanup();
  setRealVolumeRunner();
  vi.useRealTimers();
});

describe('Inspector: volumen real', () => {
  it('unido: 1 640 mm³ y la línea con la suma', async () => {
    setRealVolumeRunner(() => job(Promise.resolve(UNITED)));
    show(piece('a', cubes()));
    await act(async () => {});
    expect(volumeText()).toContain('1.640 mm³');
    expect(screen.getByTestId('real-volume-note').textContent).toBe('Las partes de este modelo se cruzan; sumadas por separado darían 2.000 mm³');
    expect(screen.queryByTestId('real-volume-approx')).toBeNull();
  });

  it('con escala: la unión y la suma por |sx·sy·sz|', async () => {
    setRealVolumeRunner(() => job(Promise.resolve(UNITED)));
    show(piece('a', cubes(), { scale: [2, 1, 1.5] }));
    await act(async () => {});
    expect(volumeText()).toContain('4.920 mm³');
    expect(screen.getByTestId('real-volume-note').textContent).toContain('6.000 mm³');
  });

  it('calculando: la suma sin marca al principio y «aproximado» (texto accesible) si tarda', async () => {
    vi.useFakeTimers();
    setRealVolumeRunner(() => job(new Promise<RealVolume>(() => {})));
    show(piece('a', cubes()));
    expect(volumeText()).toContain('2.000 mm³');
    expect(screen.queryByTestId('real-volume-approx')).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(PENDING_MARK_MS + 10);
    });
    const tag = screen.getByTestId('real-volume-approx');
    expect(tag.textContent).toContain('(aproximado)');
    expect(tag.textContent).toContain('Calculando el volumen real');
    expect(screen.queryByTestId('real-volume-note')).toBeNull();
  });

  it('sobre el tope: la suma, «aproximado» y «podrían cruzarse»', async () => {
    setRealVolumeRunner(() => job(Promise.resolve<RealVolume>({ kind: 'limit', sumMm3: 2000, count: 2 })));
    show(piece('a', cubes()));
    await act(async () => {});
    expect(volumeText()).toContain('2.000 mm³');
    expect(screen.getByTestId('real-volume-approx')).toBeTruthy();
    expect(screen.getByTestId('real-volume-note').textContent).toBe('Volumen aproximado: las partes de este modelo podrían cruzarse');
  });

  it('el motivo se lee una sola vez (texto y título), en cada variante', async () => {
    for (const [r, phrase] of [
      [{ kind: 'limit', sumMm3: 2000, count: 2 }, 'podrían cruzarse'],
      [{ kind: 'failed', sumMm3: 2000, count: 2 }, 'se cruzan'],
      [{ kind: 'cavities', sumMm3: 2000 }, 'huecos interiores que se cruzan'],
      [{ kind: 'unverified', sumMm3: 2000 }, 'no se pudo comprobar'],
    ] as const) {
      setRealVolumeRunner(() => job(Promise.resolve<RealVolume>(r)));
      const view = show(piece(`p-${r.kind}`, cubes([r.kind === 'limit' ? 3 : 4, 0, 0])));
      await act(async () => {});
      expect(timesSaid(phrase), r.kind).toBe(1);
      view.unmount();
    }
    vi.useFakeTimers();
    setRealVolumeRunner(() => job(new Promise<RealVolume>(() => {})));
    show(piece('p-pending', cubes([2, 0, 0])));
    await act(async () => {
      vi.advanceTimersByTime(PENDING_MARK_MS + 10);
    });
    expect(timesSaid('podrían cruzarse'), 'pending').toBe(1);
  });

  it('el Worker falla: la suma con «Volumen aproximado», nunca calculando sin fin', async () => {
    setRealVolumeRunner(() => job(Promise.reject(new Error('Engine worker unavailable'))));
    show(piece('a', cubes()));
    await act(async () => {});
    expect(volumeText()).toContain('2.000 mm³');
    expect(screen.getByTestId('real-volume-note').textContent).toBe('Volumen aproximado: no se pudo comprobar si este modelo tiene partes que se cruzan');
  });

  it('una sola parte de más de 5.000 triángulos y el Worker falla: aproximado, sin decir que se cruza', async () => {
    const one = cube([0, 0, 0]);
    // La misma caja repetida como triángulos sin área: pasa el tope en que decide el Worker, sin otra parte.
    const filler = Array.from({ length: 5100 }, () => [0, 0, 0]).flat();
    const mesh = { positions: new Float32Array(one.v), indices: new Uint32Array([...one.f, ...filler]) };
    setRealVolumeRunner(() => job(Promise.reject(new Error('Engine worker unavailable'))));
    show(piece('grande', mesh));
    await act(async () => {});
    expect(screen.getByTestId('real-volume-approx')).toBeTruthy();
    expect(screen.getByTestId('real-volume-note').textContent).toContain('no se pudo comprobar');
    expect(screen.getByTestId('real-volume-note').getAttribute('data-status')).toBe('unverified');
  });

  it('una sola parte: como siempre, sin línea y sin pedir nada', async () => {
    const runner = vi.fn(() => job(Promise.resolve(UNITED)));
    setRealVolumeRunner(runner);
    const one = cube([0, 0, 0]);
    show(piece('a', { positions: new Float32Array(one.v), indices: new Uint32Array(one.f) }));
    await act(async () => {});
    expect(volumeText()).toContain('1.000 mm³');
    expect(screen.queryByTestId('real-volume-note')).toBeNull();
    expect(screen.queryByTestId('real-volume-approx')).toBeNull();
    expect(runner).not.toHaveBeenCalled();
  });

  it('tres cubos con una cara en común: se pide el cálculo; si no se puede unir, «aproximado», nunca la suma a secas', async () => {
    const mesh = weldedMesh(boxTriangles(cubesAt([[0, 0, 0], [20, 0, 0], [40, 0, 0]])));
    for (const [r, volume, note] of [
      [{ kind: 'united', sumMm3: 192_000, realMm3: 128_000, count: 3 }, '128', 'se cruzan; sumadas por separado'],
      [{ kind: 'failed', sumMm3: 192_000, count: 3 }, '192', 'Volumen aproximado: las partes de este modelo se cruzan'],
      [{ kind: 'limit', sumMm3: 192_000 }, '192', 'Volumen aproximado: las partes de este modelo podrían cruzarse'],
    ] as const) {
      setRealVolumeRunner(() => job(Promise.resolve<RealVolume>(r)));
      const view = show(piece(`cara-${r.kind}`, { ...mesh }));
      await act(async () => {});
      expect(volumeText()).toContain(volume);
      expect(screen.getByTestId('real-volume-note').textContent).toContain(note);
      expect(screen.queryByTestId('real-volume-approx') !== null).toBe(r.kind !== 'united');
      view.unmount();
    }
  });

  it('malla abierta: como siempre, sin pedir nada', async () => {
    const runner = vi.fn(() => job(Promise.resolve(UNITED)));
    setRealVolumeRunner(runner);
    const m = cubes();
    show(piece('a', { positions: m.positions, indices: m.indices.slice(3) }));
    await act(async () => {});
    expect(screen.queryByTestId('real-volume-note')).toBeNull();
    expect(runner).not.toHaveBeenCalled();
  });

  it('cambiar de pieza descarta el pendiente: nunca se ve el de otra malla', async () => {
    let finishA: (r: RealVolume) => void = () => {};
    const meshA = cubes();
    const meshB = cubes([4, 0, 0]);
    setRealVolumeRunner((mesh) => job(mesh === meshA ? new Promise<RealVolume>((res) => (finishA = res)) : new Promise<RealVolume>(() => {})));
    const a = piece('a', meshA);
    const b = piece('b', meshB);
    const view = show(a);
    view.rerender(<GeometrySection primary={b} />);
    await act(async () => finishA(UNITED));
    expect(volumeText()).toContain('2.000 mm³');
    expect(screen.queryByTestId('real-volume-note')).toBeNull();
  });
});

describe('Medir: volumen real del objeto', () => {
  beforeEach(() => {
    useMeasureStore.getState().reset();
  });

  it('unido: el total con 1 640 mm³ y la línea', async () => {
    setRealVolumeRunner(() => job(Promise.resolve(UNITED)));
    const obj = piece('a', cubes());
    useKuraStore.setState({ language: 'es', unitSystem: 'mm', objects: [obj], selectedIds: ['a'], activeTool: 'measure' } as never);
    render(<MeasurePanel />);
    await act(async () => {});
    const totals = screen.getByTestId('measure-object-totals').textContent ?? '';
    expect(totals).toContain('1.640 mm³');
    expect(totals).toMatch(/1,6[0-9]* mL/);
    expect(screen.getByTestId('real-volume-note').textContent).toContain('2.000 mm³');
  });

  it('una parte: el total de siempre, sin línea', async () => {
    const one = cube([0, 0, 0]);
    const obj = piece('a', { positions: new Float32Array(one.v), indices: new Uint32Array(one.f) });
    useKuraStore.setState({ language: 'es', unitSystem: 'mm', objects: [obj], selectedIds: ['a'], activeTool: 'measure' } as never);
    render(<MeasurePanel />);
    await act(async () => {});
    expect(screen.getByTestId('measure-object-totals').textContent).toContain('1.000 mm³');
    expect(screen.queryByTestId('real-volume-note')).toBeNull();
  });
});
