/**
 * @file mcp-server/src/modules/sectionViewTools.ts
 * @description Herramientas MCP del módulo Vista de corte (`kura.section-view`). `kura_set_section_view` cambia la
 * vista de corte de la app conectada (encender, orientación, posición, inclinación, giro, lado y relleno; `heightMm`
 * sigue siendo el plano horizontal a esa altura) por el comando `set_section_view`; sin la app no hay visor, así que
 * responde un error claro (mismo criterio que `kura_capture_viewport`). `kura_measure_section` es de lectura: área
 * neta, perímetro, contornos y si cierra la sección de cada pieza con un plano, por el bus con la app o con el mismo
 * cálculo (`src/engine/section`) sin ella. Ninguna cambia la geometría ni el historial.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { SECTION_ORIENTATIONS, SECTION_VIEW_RANGES } from '../../../src/core/bus/sectionViewSchema';
import { measureSection } from '../../../src/engine/section';
import { HeadlessUnsupportedError } from '../headlessSupport.js';
import { idSchema, rangeSchema } from '../schemas.js';
import { dispatchWithFallback, type KuraToolContext } from '../toolDispatch.js';

const ORIENTATION_HELP =
  "Plane orientation: 'horizontal' (normal Z, position = height), 'front' (vertical, normal Y, position = Y), " +
  "'side' (vertical, normal X, position = X) or 'tilted' (tiltDeg from horizontal, turnDeg around Z from X toward Y).";

export function registerSectionViewTools(server: Pick<McpServer, 'registerTool'>, ctx: KuraToolContext): Record<string, RegisteredTool> {
  const setSectionView = server.registerTool(
    'kura_set_section_view',
    {
      title: 'Set section view',
      description:
        'Changes the section view of the connected Kurra Studio app: parts are clipped by a plane so their inside is visible, ' +
        'and the cut is drawn filled (holes stay empty) or only outlined when the mesh is open. Fields are optional; send at ' +
        'least one. heightMm keeps its old meaning (horizontal plane at that height above the bed). View only: geometry, undo ' +
        'history and exports do not change. Needs the app connected (no headless mode). Returns ' +
        '{ enabled, orientation, positionMm, tiltDeg, turnDeg, flipped, fill, heightMm? }.',
      inputSchema: {
        enabled: z.boolean().optional().describe('true shows the section view, false hides it.'),
        heightMm: rangeSchema(SECTION_VIEW_RANGES.heightMm).optional()
          .describe('Horizontal plane height in mm above the bed (Z). Sets orientation horizontal; not with positionMm.'),
        orientation: z.enum(SECTION_ORIENTATIONS).optional().describe(ORIENTATION_HELP),
        positionMm: rangeSchema(SECTION_VIEW_RANGES.positionMm).optional()
          .describe('Plane position in mm along its axis (user axes). Without it, changing the axis keeps the plane through the same point.'),
        tiltDeg: rangeSchema(SECTION_VIEW_RANGES.tiltDeg).optional().describe("Tilt for 'tilted': 0 = horizontal, 90 = vertical."),
        turnDeg: rangeSchema(SECTION_VIEW_RANGES.turnDeg).optional().describe("Turn for 'tilted', degrees around Z from X toward Y."),
        flipped: z.boolean().optional().describe('true hides the other side of the plane (shows the other half).'),
        fill: z.boolean().optional().describe('true draws the cut filled; false only its outline.'),
      },
    },
    async (args) =>
      dispatchWithFallback(ctx, 'set_section_view', args, () => {
        throw new HeadlessUnsupportedError('set_section_view', 'the section view belongs to the app viewport, which does not exist in Node.');
      }),
  );

  const measure = server.registerTool(
    'kura_measure_section',
    {
      title: 'Measure section',
      description:
        'Read-only. Cuts each part with a plane and reports, per part: net cross-section area in mm² (holes subtracted), ' +
        'perimeter in mm, number of contours, how many are open, whether the section is closed (an open mesh gives open ' +
        'contours) and whether the mesh has overlapping bodies (overlapping: the area is then not exact; merge its parts). ' +
        'A plane lying on a face measures that face (a 20 mm cube gives 400 mm² at its bottom and at its top). ' +
        'Works with or without the app; does not change the scene or the view. Returns ' +
        '{ plane: { orientation, positionMm, tiltDeg, turnDeg, axis }, objects: [...], totalAreaMm2 }.',
      inputSchema: {
        positionMm: rangeSchema(SECTION_VIEW_RANGES.positionMm).describe('Plane position in mm along its axis (user axes; Z height for horizontal).'),
        orientation: z.enum(SECTION_ORIENTATIONS).optional().describe(`${ORIENTATION_HELP} Default horizontal.`),
        tiltDeg: rangeSchema(SECTION_VIEW_RANGES.tiltDeg).optional().describe("Tilt for 'tilted' (default 0)."),
        turnDeg: rangeSchema(SECTION_VIEW_RANGES.turnDeg).optional().describe("Turn for 'tilted' (default 0)."),
        objectIds: z.array(idSchema).min(1).max(256).optional().describe('Parts to measure (default: every visible part).'),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) =>
      dispatchWithFallback(ctx, 'measure_section', args, () => {
        const targets = args.objectIds ? args.objectIds.map((id) => ctx.headless.getObject(id)) : ctx.headless.readonlyObjects().filter((o) => o.visible);
        return measureSection(targets, {
          orientation: args.orientation ?? 'horizontal',
          positionMm: args.positionMm,
          tiltDeg: args.tiltDeg ?? 0,
          turnDeg: args.turnDeg ?? 0,
        });
      }),
  );
  return { kura_set_section_view: setSectionView, kura_measure_section: measure };
}
