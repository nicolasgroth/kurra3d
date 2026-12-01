/**
 * @file src/store/modules/__tests__/sectionViewRange.test.ts
 * @description Recorrido de «Posición» de la Vista de corte y posición al encender (ronda 1): en horizontal el
 * deslizador cubre solo lo visible (también piezas bajo Z=0), como las otras orientaciones; sin piezas, la cama y la
 * altura de la impresora. Al encender (comando, botón o tecla X), si la posición guardada queda fuera de lo visible
 * el plano pasa al centro de lo visible; si queda dentro, o si el comando trae la posición, se respeta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeObject } from '../../../engine/__tests__/geometryTestUtils';
import { boxMesh } from '../../../engine/section/__tests__/sectionFixtures';
import type { KuraCommandRequest } from '../../../types/kura';
import type { CommandBusResponse } from '../../commandBus';
import { STORAGE_MODULES_KEY } from '../../preferencesStorage';
import { useKuraStore } from '../../useKuraStore';
import { resetStore, store } from '../../__tests__/storeTestUtils';
import { runViewControl } from '../moduleBehaviors';
import { reloadModulePreferences } from '../moduleStore';
import { sectionPositionRange } from '../sectionView/sectionViewRange';
import { resetSectionViewSession, useSectionViewSession } from '../sectionView/sectionViewSession';

const memory = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, String(v)),
  removeItem: (k: string) => void memory.delete(k),
});

const run = (command: string, params: Record<string, unknown>) =>
  store().executeCommand({ id: `t_${command}`, command: command as KuraCommandRequest['command'], params }, 'mcp') as Promise<CommandBusResponse>;
const PRINTER = { maxHeightMm: 256, bedWidthMm: 256, bedDepthMm: 256 };
const horizontal = { orientation: 'horizontal' as const, tiltDeg: 0, turnDeg: 0 };

beforeEach(async () => {
  localStorage.removeItem(STORAGE_MODULES_KEY);
  reloadModulePreferences();
  resetSectionViewSession();
  await resetStore();
  useKuraStore.setState({ sectionPlane: { enabled: false, heightMm: 25 } });
});
afterEach(() => resetSectionViewSession());

describe('recorrido de «Posición» en horizontal (hallazgo 4)', () => {
  it('cubre solo lo visible, con 1 mm de margen: un busto de 50 mm no deja el 80 % vacío', () => {
    const tall = makeObject('alto', boxMesh(20, 50, 20), { position: [0, 25, 0] });
    expect(sectionPositionRange([tall], horizontal, PRINTER)).toEqual({ min: -1, max: 51 });
  });

  it('incluye piezas bajo Z=0', () => {
    const below = makeObject('bajo', boxMesh(10), { position: [0, -20, 0] });
    const range = sectionPositionRange([below], horizontal, PRINTER);
    expect(range.min).toBeLessThanOrEqual(-25);
    expect(range.max).toBeGreaterThanOrEqual(-15);
  });

  it('las piezas ocultas no cuentan; sin piezas visibles va de la cama al tope de la impresora', () => {
    const hidden = { ...makeObject('oculta', boxMesh(10), { position: [0, 500, 0] }), visible: false };
    expect(sectionPositionRange([hidden], horizontal, PRINTER)).toEqual({ min: 0, max: 256 });
  });
});

describe('posición al encender (hallazgo 4)', () => {
  const cube20 = () => makeObject('cubo', boxMesh(20), { position: [0, 10, 0] });

  it('con set_section_view: la posición guardada (25 mm) fuera de un cubo de 20 pasa al centro de lo visible', async () => {
    useKuraStore.setState({ objects: [cube20()] });
    const r = await run('set_section_view', { enabled: true });
    expect(r.ok).toBe(true);
    expect(store().sectionPlane).toEqual({ enabled: true, heightMm: 10 });
  });

  it('con la tecla X o el botón (control view.xray) hace lo mismo', () => {
    useKuraStore.setState({ objects: [cube20()] });
    runViewControl('view.xray', store());
    expect(store().sectionPlane).toEqual({ enabled: true, heightMm: 10 });
    runViewControl('view.xray', store());
    expect(store().sectionPlane.enabled).toBe(false);
  });

  it('en vertical también deja el plano dentro de lo visible', async () => {
    useKuraStore.setState({ objects: [makeObject('lejos', boxMesh(20), { position: [100, 10, 0] })] });
    useSectionViewSession.setState({ orientation: 'side', positionMm: 0 });
    await run('set_section_view', { enabled: true });
    expect(useSectionViewSession.getState().positionMm).toBe(100);
  });

  it('si la posición guardada ya corta lo visible, se respeta', async () => {
    useKuraStore.setState({ objects: [makeObject('alto', boxMesh(20, 40, 20), { position: [0, 20, 0] })] });
    await run('set_section_view', { enabled: true });
    expect(store().sectionPlane).toEqual({ enabled: true, heightMm: 25 });
  });

  it('si el comando trae la posición, se respeta aunque quede fuera', async () => {
    useKuraStore.setState({ objects: [cube20()] });
    await run('set_section_view', { enabled: true, positionMm: 80 });
    expect(store().sectionPlane).toEqual({ enabled: true, heightMm: 80 });
  });

  it('sin piezas visibles no mueve el plano', async () => {
    await run('set_section_view', { enabled: true });
    expect(store().sectionPlane).toEqual({ enabled: true, heightMm: 25 });
  });
});
