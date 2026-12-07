/**
 * @file src/engine/zones/devOpenPiece.ts
 * @description Solo pruebas y desarrollo: fuerza abierta la pieza de una zona en «Dividir por zonas». Ningún modelo real
 * ni generado deja hoy una pieza abierta tras la limpieza de Dividir (`closeSplitMesh` las cierra todas; medido en
 * Saitama y en casos generados, lote zonas-reparar-o-preguntar), así que la pregunta de piezas abiertas se ejercita con
 * este gancho en vez de con una geometría. `devOpenPieceCloser(zona)` es un cierre (`SplitCloser`) que, para la pieza de
 * esa zona (su código, `z2`), quita los triángulos del 40 % de arriba de la malla ya cerrada y la da por abierta: Dividir
 * pasa sus uniones a pegar y la reparación de zonas no la acepta (tapar ese agujero cambia el volumen mucho más de 1 %).
 * Las pruebas lo pasan como `closeMesh`; en la app, el Worker del motor lo instala solo bajo `import.meta.env.DEV` y
 * atiende `DevZonesOpenPieceMessage` (`engineWire.ts`), que manda la prueba e2e; `scripts/check-dev-hooks.mjs` comprueba
 * que su marca no llega al build.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData } from '../../types/kura';
import type { SplitCloser } from '../split/splitFinish';
import { closeSplitMesh } from '../split/splitMeshClean';

/** Tipo de `DevZonesOpenPieceMessage` (lo busca `scripts/check-dev-hooks.mjs` en `dist/`). */
export const DEV_ZONES_OPEN_PIECE_MESSAGE = 'kura-dev-zones-open-piece';

/** Fracción de la altura (eje Y interno) que se quita de arriba. */
const OPEN_TOP_FRACTION = 0.4;

/** `mesh` sin los triángulos cuyo centro está en el 40 % de arriba (eje Y interno): un agujero grande. */
export function openTopOf(mesh: MeshData): MeshData {
  const p = mesh.positions;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 1; i < p.length; i += 3) {
    if (p[i] < lo) lo = p[i];
    if (p[i] > hi) hi = p[i];
  }
  const cut = hi - OPEN_TOP_FRACTION * (hi - lo);
  const kept: number[] = [];
  const t = mesh.indices;
  for (let k = 0; k < t.length; k += 3) {
    const y = (p[t[k] * 3 + 1] + p[t[k + 1] * 3 + 1] + p[t[k + 2] * 3 + 1]) / 3;
    if (y <= cut) kept.push(t[k], t[k + 1], t[k + 2]);
  }
  return { positions: mesh.positions, indices: new Uint32Array(kept) };
}

/** Mensaje que fija (o quita, con `null`) la zona forzada abierta en el Worker del motor (solo desarrollo). */
export interface DevZonesOpenPieceMessage {
  type: typeof DEV_ZONES_OPEN_PIECE_MESSAGE;
  zone: string | null;
}

/** Cierre que deja abierta la pieza de la zona `zone` (su código) y cierra las demás como Dividir. */
export function devOpenPieceCloser(zone: string): SplitCloser {
  // La marca va en el código (no solo en el tipo del mensaje): así `check-dev-hooks` ve si el gancho llegó al build.
  if (!/^(z\d+(\.\d+)*|Z\d+)$/.test(zone)) throw new Error(`${DEV_ZONES_OPEN_PIECE_MESSAGE}: zona inválida «${zone}»`);
  return (wasm, mesh, body) => {
    const closed = closeSplitMesh(wasm, mesh);
    return body.code === zone ? { mesh: openTopOf(closed.mesh), closed: false } : closed;
  };
}
