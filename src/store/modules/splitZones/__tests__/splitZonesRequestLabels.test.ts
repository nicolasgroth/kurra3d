/**
 * @file src/store/modules/splitZones/__tests__/splitZonesRequestLabels.test.ts
 * @description Etiquetas por id de petición de `detect_zones`: solo se guardan las de peticiones que emitió el panel (las
 * de un cliente MCP no ocupan memoria) y la del panel se recoge siempre, también si la respuesta llega con el panel
 * cerrado (otra época) o con error.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DetectZonesReport } from '../../../../core/bus/splitZonesSchema';
import type { KuraCommandRequest } from '../../../../types/kura';
import { detectZonesNow, resetZonesPanel, useSplitZonesPanel, type RunCommand, type ZonesBedArgs } from '../splitZonesPanel';
import { rememberRequestLabels, resetSplitZonesSession, takeRequestLabels } from '../splitZonesSession';

const BED: ZonesBedArgs = { widthMm: 256, depthMm: 256, heightMm: 256, marginMm: 5 };
const REPORT = { objectId: 'a', meshFingerprint: 'fp', zones: [], boundaries: [] } as unknown as DetectZonesReport;

beforeEach(() => {
  resetZonesPanel();
  resetSplitZonesSession();
});
afterEach(() => {
  resetZonesPanel();
  resetSplitZonesSession();
});

describe('etiquetas por petición', () => {
  it('no guarda las etiquetas de una petición que no emitió el panel (p. ej. del MCP)', () => {
    rememberRequestLabels('mcp-1', new Int32Array([0, 1]));
    expect(takeRequestLabels('mcp-1')).toBeUndefined();
  });

  it('recoge la entrada de su petición aunque la respuesta llegue con el panel cerrado', async () => {
    let id = '';
    const lateRun: RunCommand = async (req: KuraCommandRequest) => {
      id = req.id;
      // El panel se cierra mientras el motor calcula; la respuesta llega después.
      resetZonesPanel();
      rememberRequestLabels(req.id, new Int32Array([0]));
      return { id: req.id, ok: true, result: REPORT };
    };
    expect(await detectZonesNow(lateRun, 'a', BED)).toBe(false);
    expect(useSplitZonesPanel.getState().result).toBeNull();
    expect(id).not.toBe('');
    expect(takeRequestLabels(id)).toBeUndefined();
  });

  it('recoge la entrada de su petición también si la respuesta es un error', async () => {
    let id = '';
    const failing: RunCommand = async (req: KuraCommandRequest) => {
      id = req.id;
      rememberRequestLabels(req.id, new Int32Array([0]));
      return { id: req.id, ok: false, error: 'falló', errorCode: 'failed' };
    };
    expect(await detectZonesNow(failing, 'a', BED)).toBe(false);
    expect(takeRequestLabels(id)).toBeUndefined();
  });
});
