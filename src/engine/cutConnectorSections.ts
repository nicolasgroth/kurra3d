/**
 * @file src/engine/cutConnectorSections.ts
 * @description Cortes de una pieza por un eje y sus contracciones, calculados una sola vez y liberados juntos. Buscar
 * los conectores que caben prueba decenas de combinaciones sobre las mismas secciones: quien hace esa búsqueda crea un
 * `CutSections`, lo pasa a cada `layoutForCut` y llama a `dispose()` al terminar. Vale solo para la pieza y el eje con
 * que se creó, y sus objetos WASM le pertenecen: nadie más los borra.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { CrossSection, Manifold } from 'manifold-3d';
import type { Vec2 } from './cutConnectorPolygonIndex';
import { WasmScope } from './wasmScope';

/** Isla (contorno exterior con sus agujeros) de una sección. */
export interface SectionIsland {
  section: CrossSection;
  area: number;
  polygons: Vec2[][];
  /** Lado menor de la caja que la contiene (mm). */
  narrowSide: number;
}

/** Holgura (mm) del descarte por ancho: en el límite se prefiere calcular la contracción. */
const NARROW_EPS_MM = 1e-6;

/** El valor guardado para `key`; si no está, lo calcula y lo guarda. */
function remember<K, V>(store: Map<K, V>, key: K, compute: () => V): V {
  const known = store.get(key);
  if (known !== undefined) return known;
  const value = compute();
  store.set(key, value);
  return value;
}

export class CutSections {
  private readonly scope = new WasmScope();
  private readonly oriented: Manifold;
  private readonly sections = new Map<number, CrossSection>();
  private readonly islandsAt = new Map<number, SectionIsland[]>();
  private readonly insets = new Map<CrossSection, Map<number, CrossSection>>();

  /** `piece` sigue siendo de quien la pasa: aquí no se borra. */
  constructor(piece: Manifold, axis: 'x' | 'y' | 'z') {
    // Orienta el plano de corte a z' = coordenada del corte (`layoutConnectorsOnSection` hace la conversión inversa)
    this.oriented = axis === 'z' ? piece : this.scope.track(piece.rotate(axis === 'y' ? [90, 0, 0] : [0, -90, 0]));
  }

  /** Sección de la pieza en la coordenada `z` del eje. */
  at(z: number): CrossSection {
    return remember(this.sections, z, () => this.scope.track(this.oriented.slice(z)));
  }

  /** Islas de la sección en `z`. */
  islands(z: number): SectionIsland[] {
    return remember(this.islandsAt, z, () =>
      this.scope.trackAll(this.at(z).decompose()).map((section) => {
        const { min, max } = section.bounds();
        return {
          section,
          area: section.area(),
          polygons: section.toPolygons() as Vec2[][],
          narrowSide: Math.min(max[0] - min[0], max[1] - min[1]),
        };
      }),
    );
  }

  /** Sección en `z` contraída `margin` mm. */
  inset(z: number, margin: number): CrossSection {
    return this.shrink(this.at(z), margin);
  }

  /** Isla contraída `margin` mm. */
  insetIsland(island: SectionIsland, margin: number): CrossSection {
    return this.shrink(island.section, margin);
  }

  /** La isla contraída `margin` mm sería vacía con seguridad: no hace falta calcularla. */
  isTooNarrow(island: SectionIsland, margin: number): boolean {
    return margin > island.narrowSide / 2 + NARROW_EPS_MM;
  }

  /** Libera todo lo calculado; después no se puede volver a usar. */
  dispose(): void {
    this.scope.dispose();
  }

  private shrink(section: CrossSection, margin: number): CrossSection {
    const byMargin = remember(this.insets, section, () => new Map<number, CrossSection>());
    return remember(byMargin, margin, () => this.scope.track(section.offset(-margin, 'Round')));
  }
}
