/**
 * @file src/engine/repair/vertexTriangles.ts
 * @description Triángulos de cada vértice para el cierre de agujeros de Reparar: arreglo compacto (CSR) armado una vez y
 * agregados posteriores en un mapa aparte. Las listas son un superconjunto: un triángulo que dejó de tocar un vértice puede
 * seguir en su lista, así que quien la recorre comprueba los vértices del triángulo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

export class VertexTriangles {
  private readonly start: Int32Array;
  private readonly list: Int32Array;
  private readonly extra = new Map<number, number[]>();

  /** Índice de los triángulos `tris` (tres vértices por triángulo) sobre `vertexCount` vértices. */
  constructor(tris: ArrayLike<number>, vertexCount: number) {
    this.start = new Int32Array(vertexCount + 1);
    for (let i = 0; i < tris.length; i++) this.start[tris[i] + 1]++;
    for (let v = 0; v < vertexCount; v++) this.start[v + 1] += this.start[v];
    const fill = this.start.slice(0, vertexCount);
    this.list = new Int32Array(tris.length);
    for (let i = 0; i < tris.length; i++) this.list[fill[tris[i]]++] = (i / 3) | 0;
  }

  /** Anota que el triángulo `t` toca el vértice `v` (vértices nuevos incluidos). */
  add(v: number, t: number): void {
    const l = this.extra.get(v);
    if (l) l.push(t);
    else this.extra.set(v, [t]);
  }

  /** Triángulos anotados para `v` (puede incluir alguno que ya no lo toca, y repetidos). */
  of(v: number): number[] {
    const out: number[] = [];
    if (v + 1 < this.start.length) for (let i = this.start[v]; i < this.start[v + 1]; i++) out.push(this.list[i]);
    const more = this.extra.get(v);
    if (more) out.push(...more);
    return out;
  }
}
