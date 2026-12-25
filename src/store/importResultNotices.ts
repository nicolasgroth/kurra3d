/**
 * @file src/store/importResultNotices.ts
 * @description Avisos tras importar: resumen (piezas y triángulos; con un OBJ de otro programa, el eje con que se
 * leyó y «Enderezar»), malla pesada (con «Simplificar»), varios cuerpos en una pieza (con «Separar») y malla abierta. Las piezas
 * que comparten la misma malla de origen (instancias repetidas de un 3MF) se reparan una sola vez: un botón repara cada malla única y
 * lo aplica a todas sus piezas; el aviso de varias mallas abiertas cuenta las piezas de la escena (no las
 * mallas). Ese aviso puede volver sin mostrarse (`deferOpenMesh`) para juntarlo con la oferta de placas
 * (`importOfferNotices.ts`). Al aviso de unidades dudosas (que emite la importación)
 * le deja registrada la segunda acción «Otra unidad…», que abre el diálogo con todas las sugerencias.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { isReference } from '../core/scene/objectRole';
import type * as engine from '../engine';
import { heavyImportNotice } from './importHeavyNotice';
import { countMeshBodies } from '../engine/io/meshBodies';
import type { LanguageCode, MeshData, SceneObject } from '../types/kura';
import type { Translate } from './modelImportNotices';
import { unitHintOf } from '../engine/io/unitHint';
import type { ImportedModel } from '../engine/io/importTypes';
import { registerSecondaryAction } from './toastEnhancers';
import { useUnitChoiceStore } from './unitChoiceStore';
import type { ToastAction } from './storeTypes';

/** Objeto creado y la pieza leída de la que viene. */
export interface ImportedEntry {
  object: SceneObject;
  part: engine.ImportedPart;
  fileName: string;
}

/** Lo que el resumen necesita de cada archivo leído. */
type ReadModel = Pick<ImportedModel, 'fileName' | 'assumedUpAxis' | 'parts'>;

export interface ImportNoticeDeps {
  tr: Translate;
  language: LanguageCode;
  addToast: (text: string, kind?: 'info' | 'success' | 'warning' | 'error', action?: ToastAction, options?: { objectIds?: readonly string[]; undoable?: boolean }) => void;
  openSimplify?: (id: string) => void;
  /** Repara un objeto; si devuelve una promesa, las reparaciones en lote van una tras otra. */
  repairMesh?: (id: string) => void | Promise<unknown>;
  /** «Reparar todas»: grupos de piezas que comparten malla; cada malla se repara una vez y se resume. */
  repairMeshes?: (groups: string[][]) => void | Promise<unknown>;
  separateBodies?: (id: string) => void;
  /** Endereza lo importado de cada OBJ (ids por archivo); ausente donde no se puede apoyar en la cama (Armado y Libre). */
  straighten?: (files: string[][]) => void;
}

/**
 * Por cada archivo sin unidad con tamaño dudoso, registra «Otra unidad…» para el aviso de unidades que la
 * importación emite a continuación (mismo texto exacto: mismo nombre y tamaño con el mismo formato).
 */
export function registerUnitChoice(entries: readonly ImportedEntry[], deps: Pick<ImportNoticeDeps, 'tr' | 'language'>): void {
  const byFile = new Map<string, ImportedEntry[]>();
  for (const e of entries) byFile.set(e.fileName, [...(byFile.get(e.fileName) ?? []), e]);
  for (const [fileName, list] of byFile) {
    const format = (fileName.split('.').pop() ?? '').toLowerCase() as ImportedModel['format'];
    const hint = unitHintOf({ format, parts: list.map((e) => e.part) } as ImportedModel);
    if (!hint) continue;
    const size = new Intl.NumberFormat(deps.language, { maximumFractionDigits: hint.maxDimensionMm < 10 ? 2 : 0 }).format(hint.maxDimensionMm);
    const ids = list.map((e) => e.object.id);
    // El inspector conserva el acceso al diálogo aunque el aviso se cierre.
    useUnitChoiceStore.getState().remember(
      { fileName, ids, hint },
      Object.fromEntries(list.map((e) => [e.object.id, [...e.object.scale] as [number, number, number]])),
    );
    registerSecondaryAction(deps.tr('realesMotor.unitDoubt', { name: fileName, size }), {
      label: deps.tr('ux6.unit.other'),
      run: () => useUnitChoiceStore.getState().open({ fileName, ids, hint }),
      targetIds: ids,
      watch: 'scale',
    });
  }
}

/** Piezas agrupadas por su malla de origen (misma referencia = misma malla del archivo). */
export function uniqueMeshes(entries: readonly ImportedEntry[]): Array<{ mesh: MeshData; entries: ImportedEntry[] }> {
  const byMesh = new Map<MeshData, ImportedEntry[]>();
  for (const entry of entries) {
    const key = entry.part.mesh;
    const list = byMesh.get(key);
    if (list) list.push(entry);
    else byMesh.set(key, [entry]);
  }
  return [...byMesh.entries()].map(([mesh, list]) => ({ mesh, entries: list }));
}

/** Piezas y acción a las que se liga un aviso del motor. */
export interface WarningTarget {
  action?: ToastAction;
  objectIds: string[];
}
export type EngineWarningTarget = (warning: engine.EngineWarning) => WarningTarget | undefined;

type RepairDeps = Pick<ImportNoticeDeps, 'tr' | 'repairMesh' | 'repairMeshes'>;

/**
 * «Reparar malla» (una pieza) o «Reparar todas»: una reparación por malla única, aplicada a todas sus piezas, con un
 * aviso resumen; sin la acción por lotes, en serie (cada reparación es una operación exclusiva del motor).
 */
function repairAction(groups: string[][], { tr, repairMesh, repairMeshes }: RepairDeps): ToastAction | undefined {
  const ids = groups.flat();
  if (ids.length === 1) {
    return repairMesh ? { label: tr('repair.action'), run: () => void repairMesh(ids[0]), targetIds: ids, watch: 'mesh', repairs: true } : undefined;
  }
  if (!repairMesh && !repairMeshes) return undefined;
  const run = () => {
    if (repairMeshes) {
      void repairMeshes(groups);
      return;
    }
    void (async () => {
      for (const id of ids) await repairMesh?.(id);
    })();
  };
  return { label: tr('realesMotor.repairAll'), run, targetIds: ids, watch: 'mesh', repairs: true };
}

/**
 * Liga el aviso de orientación mezclada a las piezas del archivo que la traen y le da la acción de reparar: así se va al
 * repararlas, por la vía que sea, igual que el de malla abierta.
 */
export function mixedOrientationTarget(entries: readonly ImportedEntry[], deps: RepairDeps): EngineWarningTarget {
  return (warning) => {
    if (warning.code !== 'IMPORT_NORMALS_INCONSISTENT') return undefined;
    const groups = uniqueMeshes(entries.filter((e) => e.fileName === warning.params.name && e.part.mixedOrientation))
      .map((u) => u.entries.map((e) => e.object.id));
    return groups.length > 0 ? { action: repairAction(groups, deps), objectIds: groups.flat() } : undefined;
  };
}

/** Aviso de malla abierta listo para mostrar (texto, acción de reparar y piezas a las que apunta). */
export interface OpenMeshNotice extends WarningTarget {
  text: string;
}

/**
 * Avisos de la importación. Con `deferOpenMesh`, el de malla abierta no se muestra: se devuelve para que quien llama
 * lo junte con otro (la oferta de placas) en un solo emergente.
 */
export function reportImportNotices(
  entries: readonly ImportedEntry[], models: readonly ReadModel[], deps: ImportNoticeDeps, options: { deferOpenMesh?: boolean } = {},
): OpenMeshNotice | null {
  const notice = importNoticesBeforeOpenMesh(entries, models, deps);
  if (!notice || options.deferOpenMesh) return notice;
  deps.addToast(notice.text, 'warning', notice.action, { objectIds: notice.objectIds });
  return null;
}

/** Nombres para un aviso: los tres primeros y «…» si hay más. */
const nameList = (names: readonly string[]) => names.slice(0, 3).join(', ') + (names.length > 3 ? '…' : '');

/**
 * Si algún OBJ no dice qué eje va hacia arriba: la frase que se suma al resumen (con qué eje se leyó) y «Enderezar», que
 * gira todo lo importado de cada uno de esos archivos. Sin la acción disponible, un aviso aparte dice cómo girarlo a mano.
 */
function assumedAxisNotice(
  entries: readonly ImportedEntry[], models: readonly ReadModel[], { tr, straighten }: ImportNoticeDeps,
): { summary?: string; action?: ToastAction; manual?: string } {
  const assumed = models.filter((m) => m.assumedUpAxis);
  if (assumed.length === 0) return {};
  const count = assumed.length;
  if (!straighten) return { manual: tr('import.objAxisAssumedManual', { names: nameList(assumed.map((m) => m.fileName)), count }) };
  // Por pieza leída y no por nombre: dos archivos del lote pueden llamarse igual y cada uno se endereza aparte.
  const files = assumed.map((m) => entries.filter((e) => m.parts.includes(e.part)).map((e) => e.object.id));
  return {
    summary: models.length > 1 ? tr('import.objAxisAssumedMany', { count }) : tr('import.objAxisAssumed'),
    action: { label: tr('import.straighten'), run: () => straighten(files), targetIds: files.flat(), watch: 'rotation' },
  };
}

/** Resumen, malla pesada y varios cuerpos (se muestran); el aviso de malla abierta se devuelve. */
function importNoticesBeforeOpenMesh(entries: readonly ImportedEntry[], models: readonly ReadModel[], deps: ImportNoticeDeps): OpenMeshNotice | null {
  const { tr, addToast } = deps;
  const fmt = (n: number) => new Intl.NumberFormat(deps.language).format(n);
  const pieces = entries.length;
  const tris = entries.reduce((acc, e) => acc + Math.floor(e.object.mesh.indices.length / 3), 0);
  const trisText = tr('import.trisSuffix', { tris: fmt(tris) });
  const firstFileName = models[0].fileName;
  const summary = models.length === 1
    ? pieces === 1
      ? tr('import.importedOne', { name: firstFileName })
      : tr('import.importedParts', { name: firstFileName, count: pieces })
    : tr('import.importedFiles', { count: models.length, parts: pieces });
  const axis = assumedAxisNotice(entries, models, deps);
  // El resumen es el resultado del paso «Importar»: trae su «Deshacer» (si ese paso sigue siendo el último).
  addToast(`${summary} · ${trisText}${axis.summary ? `. ${axis.summary}` : ''}`, 'success', axis.action, { undoable: true });
  if (axis.manual) addToast(axis.manual, 'info');
  registerUnitChoice(entries, deps);

  const unique = uniqueMeshes(entries);
  const heavy = heavyImportNotice(unique);
  if (heavy) {
    const id = heavy.id;
    addToast(
      tr(heavy.key, { tris: fmt(heavy.tris) }),
      'info',
      deps.openSimplify ? { label: tr('import.heavy.action'), run: () => deps.openSimplify?.(id), targetIds: [id], watch: 'mesh' } : undefined,
    );
  }
  // Una referencia no se imprime: ni sus cuerpos sueltos ni su malla abierta son problemas de impresión.
  const printable = unique.filter((u) => !isReference(u.entries[0].object));
  // Un archivo con varios cuerpos sueltos en una sola pieza: se avisa y se ofrece separarlos.
  for (const u of printable) {
    const bodies = (u.entries[0].part.analysis ? u.entries[0].part.analysis.bodies : countMeshBodies(u.mesh)) ?? 1;
    if (bodies <= 1) continue;
    const object = u.entries[0].object;
    addToast(
      tr('uxEscena.multiBody', { name: object.name, count: bodies }),
      'info',
      deps.separateBodies ? { label: tr('uxEscena.multiBody.action'), run: () => deps.separateBodies?.(object.id), targetIds: [object.id], watch: 'mesh' } : undefined,
    );
    break;
  }
  const open = printable.filter((u) => u.entries[0].part.openEdges > 0);
  if (open.length === 0) return null;
  const label = (e: ImportedEntry) => e.part.name || e.fileName;
  if (open.length === 1) {
    const u = open[0];
    const ids = u.entries.map((e) => e.object.id);
    const edges = u.entries[0].part.openEdges;
    return {
      text: ids.length === 1
        ? tr('import.openMesh', { name: label(u.entries[0]), edges })
        : tr('realesMotor.openMeshShared', { name: label(u.entries[0]), count: ids.length, edges }),
      action: repairAction([ids], deps),
      objectIds: ids,
    };
  }
  const names = open.map((u) => label(u.entries[0]));
  const groups = open.map((u) => u.entries.map((e) => e.object.id));
  const ids = groups.flat();
  // Cuenta piezas de la escena (las que se ven en el árbol), no mallas únicas; la lista nombra las mallas.
  return {
    text: tr('import.openMeshMany', { count: ids.length, list: nameList(names) }),
    action: repairAction(groups, deps),
    objectIds: ids,
  };
}
