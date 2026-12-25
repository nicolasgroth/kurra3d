/**
 * @file src/store/modules/__tests__/sectionViewCut.test.ts
 * @description Vista de corte en el store y el bus (lote 2): `set_section_view` con orientación, posición,
 * inclinación, giro, lado y relleno (y `heightMm` como antes), sus rangos y combinaciones inválidas, el plano que
 * sigue pasando por la pieza al cambiar de eje y «Ver interior», que parte en horizontal y se puede mover o girar; `measure_section` con los
 * números del criterio 5, varias piezas, malla abierta y piezas pedidas; que nada cambia la geometría (escena,
 * deshacer y STL iguales) y que con el módulo apagado los dos comandos responden `module-disabled`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeObject } from '../../../engine/__tests__/geometryTestUtils';
import { boxMesh, cylinderMesh, hollowBoxMesh, openBoxMesh, sphereMesh } from '../../../engine/section/__tests__/sectionFixtures';
import { exportSceneToBinarySTL } from '../../../engine/io/stl';
import type { KuraCommandRequest, SceneObject } from '../../../types/kura';
import type { CommandBusResponse } from '../../commandBus';
import { STORAGE_MODULES_KEY } from '../../preferencesStorage';
import { cloneSnapshot } from '../../projectDocument';
import { useKuraStore } from '../../useKuraStore';
import { resetStore, store } from '../../__tests__/storeTestUtils';
import { setModuleEnabled } from '../moduleActions';
import { reloadModulePreferences } from '../moduleStore';
import { SECTION_VIEW_BEHAVIOR } from '../sectionView/sectionViewBehavior';
import { effectiveSectionView, resetSectionViewSession, useSectionViewSession } from '../sectionView/sectionViewSession';

const memory = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, String(v)),
  removeItem: (k: string) => void memory.delete(k),
});

const run = (command: string, params: Record<string, unknown>) =>
  store().executeCommand({ id: `t_${command}`, command: command as KuraCommandRequest['command'], params }, 'mcp') as Promise<CommandBusResponse>;

/** Piezas del criterio 5, cada una centrada en un punto distinto (ejes internos). */
function scene(): SceneObject[] {
  return [
    makeObject('cubo', boxMesh(20), { position: [0, 10, 0] }),
    makeObject('hueco', hollowBoxMesh(20, 2), { position: [40, 10, 0] }),
    makeObject('esfera', sphereMesh(10), { position: [80, 10, 0] }),
    makeObject('cilindro', cylinderMesh(10, 40), { position: [120, 20, 0] }),
  ];
}

beforeEach(async () => {
  localStorage.removeItem(STORAGE_MODULES_KEY);
  reloadModulePreferences();
  resetSectionViewSession();
  await resetStore();
  useKuraStore.setState({ sectionPlane: { enabled: false, heightMm: 25 } });
});
afterEach(() => {
  localStorage.removeItem(STORAGE_MODULES_KEY);
  reloadModulePreferences();
  resetSectionViewSession();
});

describe('set_section_view (lote 2)', () => {
  it('heightMm sigue siendo el plano horizontal y la respuesta lo trae como antes', async () => {
    const res = await run('set_section_view', { enabled: true, heightMm: 12.5 });
    expect(res.result).toEqual({ enabled: true, orientation: 'horizontal', positionMm: 12.5, tiltDeg: 30, turnDeg: 0, flipped: false, fill: true, heightMm: 12.5 });
    expect(store().sectionPlane).toEqual({ enabled: true, heightMm: 12.5 });
  });

  it('cambia orientación, posición, inclinación, giro, lado y relleno; la sesión no toca el proyecto', async () => {
    const res = await run('set_section_view', { enabled: true, orientation: 'tilted', positionMm: -4.5, tiltDeg: 45, turnDeg: 270, flipped: true, fill: false });
    expect(res.result).toEqual({ enabled: true, orientation: 'tilted', positionMm: -4.5, tiltDeg: 45, turnDeg: 270, flipped: true, fill: false });
    // El proyecto guarda solo encendido y altura (el `.kura` no cambia).
    expect(store().sectionPlane).toEqual({ enabled: true, heightMm: 25 });
    // heightMm vuelve al horizontal aunque la vista estuviera inclinada (un cliente de antes no se rompe).
    const back = await run('set_section_view', { heightMm: 8 });
    expect(back.result).toMatchObject({ orientation: 'horizontal', positionMm: 8, heightMm: 8 });
  });

  it('rechaza valores fuera de rango, claves desconocidas y combinaciones contradictorias', async () => {
    for (const params of [
      {}, { orientation: 'diagonal' }, { tiltDeg: 91 }, { tiltDeg: -1 }, { turnDeg: 360 }, { positionMm: 1e9 }, { flipped: 'si' },
      { fill: 1 }, { heightMm: 3, positionMm: 3 }, { heightMm: 3, orientation: 'front' }, { position: 3 },
    ]) {
      const res = await run('set_section_view', params);
      expect(res.ok, JSON.stringify(params)).toBe(false);
      expect(res.errorCode).toBe('invalid-params');
    }
  });

  it('al cambiar de eje sin posición, el plano sigue pasando por el centro de lo visible', async () => {
    useKuraStore.setState({ objects: [makeObject('caja', boxMesh(10), { position: [30, 5, -40] })] });
    // Centro interno (30, 5, −40) = usuario (30, 40, 5).
    await run('set_section_view', { enabled: true, heightMm: 5 });
    expect((await run('set_section_view', { orientation: 'front' })).result).toMatchObject({ positionMm: 40 });
    expect((await run('set_section_view', { orientation: 'side' })).result).toMatchObject({ positionMm: 30 });
    expect((await run('set_section_view', { orientation: 'tilted', tiltDeg: 90, turnDeg: 90 })).result).toMatchObject({ positionMm: 40 });
  });

  describe('«Ver interior» de Ahuecar', () => {
    const cut = () => effectiveSectionView(store(), useSectionViewSession.getState());
    /** Cubo de 20 mm apoyado en su origen, como las primitivas de la app: ocupa de 0 a 20 en altura. */
    const piece = () => {
      const mesh = boxMesh(20);
      const resting = { ...mesh, positions: mesh.positions.map((v, i) => (i % 3 === 1 ? v + 10 : v)) };
      return makeObject('caja', resting, { stats: { ...makeObject('m', resting).stats, dimensionsMm: [20, 20, 20] } });
    };

    beforeEach(() => {
      useKuraStore.setState({ objects: [piece()] });
      useSectionViewSession.setState({ orientation: 'front', positionMm: 4, flipped: true });
      store().showInteriorSection('caja');
    });

    it('parte en horizontal a media altura y sin invertir, aunque la vista estuviera de otra forma', () => {
      expect(cut()).toMatchObject({ enabled: true, flipped: false, spec: { orientation: 'horizontal', positionMm: 10 } });
    });

    it('elegir orientación, mover la posición o invertir el lado cambia el corte de inmediato', async () => {
      expect((await run('set_section_view', { positionMm: 12 })).result).toMatchObject({ orientation: 'horizontal', positionMm: 12 });
      expect(cut().spec.positionMm).toBe(12);
      await run('set_section_view', { flipped: true });
      expect(cut().flipped).toBe(true);
      expect((await run('set_section_view', { orientation: 'side' })).result).toMatchObject({ orientation: 'side', flipped: true });
      expect(cut().spec).toMatchObject({ orientation: 'side', positionMm: 0 });
      // El aviso con «Salir de la sección» sigue disponible.
      expect(store().temporarySectionView?.objectId).toBe('caja');
    });

    it('salir devuelve la vista que había, también si se cambió o se pidió dos veces', async () => {
      await run('set_section_view', { orientation: 'tilted', tiltDeg: 45, flipped: true });
      store().showInteriorSection('caja');
      expect(cut()).toMatchObject({ flipped: false, spec: { orientation: 'horizontal' } });
      store().exitInteriorSection();
      expect(store().temporarySectionView).toBeNull();
      expect(store().sectionPlane).toEqual({ enabled: false, heightMm: 25 });
      expect(useSectionViewSession.getState()).toMatchObject({ orientation: 'front', positionMm: 4, tiltDeg: 30, flipped: true });
    });

    const closed = () => {
      expect(store().temporarySectionView).toBeNull();
      expect(store().sectionPlane).toEqual({ enabled: false, heightMm: 25 });
      expect(useSectionViewSession.getState()).toMatchObject({ orientation: 'front', positionMm: 4, flipped: true });
    };

    it('al borrar la pieza que se mira se cierra sola y devuelve lo que había, aunque queden otras; borrar otra no la cierra', () => {
      const [first, second] = ['otra', 'otra-mas'].map((id) => ({ ...piece(), id }));
      useKuraStore.setState((s) => ({ objects: [...s.objects, first, second] }));
      store().deleteObjects(['otra']);
      expect(store().temporarySectionView?.objectId).toBe('caja');
      expect(store().sectionPlane.enabled).toBe(true);
      store().deleteObjects(['caja']);
      expect(store().objects.map((o) => o.id)).toEqual(['otra-mas']);
      closed();
    });

    it('deshacer y rehacer el borrado dejan la vista cerrada, y se puede volver a abrir', () => {
      useKuraStore.setState((s) => ({ objects: [...s.objects, { ...piece(), id: 'otra' }] }));
      store().deleteObjects(['caja']);
      store().undo();
      expect(store().objects.map((o) => o.id)).toContain('caja');
      closed();
      store().redo();
      closed();
      store().undo();
      store().showInteriorSection('caja');
      expect(cut()).toMatchObject({ enabled: true, spec: { orientation: 'horizontal', positionMm: 10 } });
    });

    /** Un paso del historial que cambia la geometría de la pieza (como ahuecarla). */
    const reshape = (extra: Partial<SceneObject> = {}) => {
      const { objects, selectedIds, groups, plates, layout, past } = store();
      const [obj, ...rest] = objects;
      useKuraStore.setState({ past: [...past, cloneSnapshot(objects, selectedIds, groups, plates, layout)], future: [], objects: [{ ...obj, ...extra, mesh: { ...obj.mesh, positions: obj.mesh.positions.slice() } }, ...rest] });
    };

    it('deshacer lo que ahuecó la pieza la cierra; rehacerlo la deja cerrada', () => {
      store().exitInteriorSection();
      reshape();
      store().showInteriorSection('caja');
      store().undo();
      closed();
      store().redo();
      closed();
    });

    it('deshacer algo posterior no la cierra: la pieza sigue siendo la que se mira', () => {
      store().exitInteriorSection();
      reshape();
      store().showInteriorSection('caja');
      reshape();
      reshape();
      store().undo();
      expect(store().temporarySectionView?.objectId).toBe('caja');
      store().undo();
      expect(store().temporarySectionView?.objectId).toBe('caja');
      store().undo();
      closed();
    });

    it('abierta con el botón tras otra operación, deshacer esa operación no la cierra: la pieza sigue hueca', () => {
      store().exitInteriorSection();
      reshape({ hollow: { wallThickness: 2 } as SceneObject['hollow'] });
      reshape({ hollow: undefined });
      store().showInteriorSection('caja');
      store().undo();
      expect(store().temporarySectionView?.objectId).toBe('caja');
      store().undo();
      closed();
    });

    it('apagarla junto con otro cambio aplica ese cambio', async () => {
      const res = await run('set_section_view', { enabled: false, orientation: 'side', positionMm: 5 });
      expect(res.result).toMatchObject({ enabled: false, orientation: 'side', positionMm: 5 });
      expect(store().temporarySectionView).toBeNull();
    });

    it.each([
      ['el botón de la barra', () => SECTION_VIEW_BEHAVIOR.viewControls!['view.xray'].toggle(store())],
      ['el comando', () => run('set_section_view', { enabled: false })],
      ['abrir otro proyecto', () => store().newProject()],
    ])('apagarla con %s también devuelve el plano y el lado que había', async (_how, off) => {
      await run('set_section_view', { orientation: 'side', flipped: false });
      await off();
      expect(store().temporarySectionView).toBeNull();
      expect(store().sectionPlane).toEqual({ enabled: false, heightMm: 25 });
      expect(useSectionViewSession.getState()).toMatchObject({ orientation: 'front', positionMm: 4, flipped: true });
    });
  });
});

describe('measure_section (criterios 5, 6, 7 y 10 con la app)', () => {
  it('cubo 400 mm² y 1 contorno; ahuecado 144 mm² y 2; esfera y cilindro a 45° dentro del 1 %', async () => {
    useKuraStore.setState({ objects: scene() });
    const flat = await run('measure_section', { positionMm: 10, objectIds: ['cubo', 'hueco', 'esfera'] });
    expect(flat.ok).toBe(true);
    const [cube, hollow, sphere] = (flat.result as { objects: Array<{ areaMm2: number; contours: number; closed: boolean }> }).objects;
    expect(cube).toMatchObject({ areaMm2: 400, contours: 1, closed: true });
    expect(hollow).toMatchObject({ areaMm2: 144, contours: 2, closed: true });
    expect(Math.abs(sphere.areaMm2 - 314.16) / 314.16).toBeLessThan(0.01);
    // Cilindro: centro interno (120, 20, 0) = usuario (120, 0, 20); plano a 45° con giro 0 por ese punto.
    const s45 = Math.SQRT1_2;
    const tilted = await run('measure_section', { orientation: 'tilted', tiltDeg: 45, positionMm: 120 * s45 + 20 * s45, objectIds: ['cilindro'] });
    const cyl = (tilted.result as { objects: Array<{ areaMm2: number }> }).objects[0];
    expect(Math.abs(cyl.areaMm2 - 444.29) / 444.29).toBeLessThan(0.01);
  });

  it('sin piezas pedidas mide todas las visibles, cada una con su sección', async () => {
    useKuraStore.setState({ objects: [...scene(), makeObject('oculta', boxMesh(20), { position: [0, 10, 60], visible: false })] });
    const res = await run('measure_section', { positionMm: 10 });
    const report = res.result as { objects: Array<{ id: string; contours: number }>; totalAreaMm2: number };
    expect(report.objects.map((o) => o.id)).toEqual(['cubo', 'hueco', 'esfera', 'cilindro']);
    expect(report.objects.every((o) => o.contours > 0)).toBe(true);
  });

  it('malla abierta: la sección no cierra y lo dice', async () => {
    useKuraStore.setState({ objects: [makeObject('abierta', openBoxMesh(20), { position: [0, 10, 0] })] });
    const res = await run('measure_section', { orientation: 'side', positionMm: 0 });
    expect((res.result as { objects: unknown[] }).objects[0]).toMatchObject({ closed: false, openContours: 1 });
  });

  it('una pieza que no existe es not-found; sin posición es invalid-params', async () => {
    useKuraStore.setState({ objects: scene() });
    expect((await run('measure_section', { positionMm: 1, objectIds: ['nada'] })).errorCode).toBe('not-found');
    expect((await run('measure_section', { orientation: 'front' })).errorCode).toBe('invalid-params');
  });
});

describe('no cambia la geometría (criterio 8)', () => {
  it('activar, mover, inclinar y apagar deja la escena, el historial y el STL iguales', async () => {
    useKuraStore.setState({ objects: scene() });
    const stateBefore = (await run('get_scene_state', {})).result;
    const stlBefore = exportSceneToBinarySTL(store().objects);
    const objectsBefore = store().objects;
    await run('set_section_view', { enabled: true, heightMm: 10 });
    await run('set_section_view', { orientation: 'tilted', tiltDeg: 30, turnDeg: 45, positionMm: 12 });
    expect(exportSceneToBinarySTL(store().objects)).toEqual(stlBefore);
    await run('set_section_view', { flipped: true, fill: false, orientation: 'front' });
    await run('measure_section', { positionMm: 10 });
    await run('set_section_view', { enabled: false });
    expect(store().objects).toBe(objectsBefore);
    expect(store().past).toHaveLength(0);
    expect((await run('get_scene_state', {})).result).toEqual(stateBefore);
  });
});

describe('módulo apagado (criterio 11)', () => {
  it('los dos comandos responden module-disabled y apagar deja la vista horizontal y apagada', async () => {
    await run('set_section_view', { enabled: true, orientation: 'front', positionMm: 3 });
    setModuleEnabled('kura.section-view', false);
    expect(store().sectionPlane.enabled).toBe(false);
    expect(useSectionViewSession.getState().orientation).toBe('horizontal');
    for (const [command, params] of [['set_section_view', { enabled: true }], ['measure_section', { positionMm: 1 }]] as const) {
      const res = await run(command, params);
      expect(res).toMatchObject({ ok: false, errorCode: 'module-disabled' });
      expect(res.error).toContain('«Vista de corte»');
    }
    expect((await run('get_scene_state', {})).ok).toBe(true);
  });
});
