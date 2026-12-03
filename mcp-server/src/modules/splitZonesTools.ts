/**
 * @file mcp-server/src/modules/splitZonesTools.ts
 * @description Herramienta MCP del módulo Dividir por zonas (`kura.split-zones`, lote 1): `kura_detect_zones`, de
 * solo lectura. Con la app conectada pasa por el bus (`detect_zones`); sin app corre el mismo motor en el proceso. La
 * entrada es el esquema zod único de `src/core/bus/splitZonesSchema.ts` (el mismo con el que valida el bus; ejes del
 * usuario: X derecha, Y fondo, Z arriba).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import { DETECT_ZONES_SCHEMA, detectZonesInProcess } from '../../../src/core/bus/splitZonesSchema';
import { createZonesBaseCache } from '../../../src/engine/zones';
import { dispatchWithFallback, type KuraToolContext } from '../tools.js';

/**
 * El objeto de la escena sin la app, sin copiar su malla (la detección solo lee). Si no existe, `getObject` da el
 * mismo error de objeto desconocido que las demás herramientas.
 */
function readonlyObject(ctx: KuraToolContext, id: string) {
  return ctx.headless.readonlyObjects().find((o) => o.id === id) ?? ctx.headless.getObject(id);
}

export function registerSplitZonesTools(server: Pick<McpServer, 'registerTool'>, ctx: KuraToolContext): Record<string, RegisteredTool> {
  // Sin la app, la detección base se reusa entre ediciones de la misma malla (acotado; ver `zoneBaseCache.ts`).
  const cache = createZonesBaseCache();
  const detect = server.registerTool(
    'kura_detect_zones',
    {
      title: 'Detect zones',
      description:
        'Read-only; cuts nothing (experimental module kura.split-zones, off by default). Proposes zones to split one object: ' +
        "'branches' (default, for figures: head, arms, legs, each boundary moved to a plane where the branch meets the body) " +
        "or 'seams' (mechanical parts: crease lines). Then applies your edits in order (merge, redivide, cut, rename) and " +
        'returns the cut plan: per zone id (z1 = largest), name, color, area, size (user axes, mm) and whether its piece fits ' +
        'the bed; per boundary its plane (user axes), flatness, loops, predicted purity/completeness and status ' +
        "('ok', 'not-flat', 'dirty', 'cycle'), plus warnings, canCut and cutBlockers. Same recipe, same result. Pass back " +
        'meshFingerprint to get ZONES_STALE if the object changed. Works with or without the app.',
      inputSchema: DETECT_ZONES_SCHEMA,
      annotations: { readOnlyHint: true },
    },
    async (args) =>
      dispatchWithFallback(ctx, 'detect_zones', args, () => detectZonesInProcess(args, (id) => readonlyObject(ctx, id), cache)),
  );
  return { kura_detect_zones: detect };
}
