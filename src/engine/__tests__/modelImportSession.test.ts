/**
 * @file src/engine/__tests__/modelImportSession.test.ts
 * @description Sesión de importación en Worker: el archivo (Blob) se lee dentro del Worker, el buffer
 * se transfiere sin copiar, los MTL viajan una sola vez por Worker y se decodifican allá, y si el Worker
 * muere o se pasa de tiempo el error es "no hay memoria suficiente" y el siguiente archivo usa un Worker nuevo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { ModelImportError, attachFileName } from '../io/importErrors';
import { createModelImportSession } from '../io/modelImportSession';
import { localizeEngineWarning } from '../engineErrors';
import { objBytesMaterialLibraries, objMaterialLibraries } from '../io/obj';
import { MtlLibrary, runModelImport, type ModelImportWorkerMessage } from '../io/modelImportTask';
import { MODEL_IO_LIMITS } from '../operationLimits';

const enc = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const OBJ = 'mtllib colores.mtl\no Pieza\nv 0 0 0\nv 3 0 0\nv 0 3 0\nv 0 0 3\nusemtl rojo\nf 1 3 2\nf 1 2 4\nf 2 3 4\nf 3 1 4\n';
const MTL = 'newmtl rojo\nKd 1 0 0\n';

type Behaviour = 'run' | 'crash' | 'silent';

/** Worker simulado: ejecuta la tarea real en proceso, o se cae, o nunca responde. */
function fakeWorkerFactory(plan: Behaviour[]) {
  const created: FakeWorker[] = [];
  class FakeWorker {
    onmessage: ((event: { data: unknown }) => void) | null = null;
    onerror: ((event: { message: string; preventDefault: () => void }) => void) | null = null;
    onmessageerror: (() => void) | null = null;
    readonly messages: ModelImportWorkerMessage[] = [];
    readonly transfers: Transferable[][] = [];
    readonly terminate = vi.fn();
    private readonly library = new MtlLibrary();
    constructor(readonly behaviour: Behaviour) {}
    postMessage(message: ModelImportWorkerMessage, transfer: Transferable[] = []) {
      this.messages.push(message);
      this.transfers.push(transfer);
      if (message.kind === 'mtl') {
        this.library.set(message.entries);
        return;
      }
      if (this.behaviour === 'silent') return;
      if (this.behaviour === 'crash') {
        queueMicrotask(() => this.onerror?.({ message: 'Out of memory', preventDefault: () => {} }));
        return;
      }
      void runModelImport(this.library, message).then(
        (model) => this.onmessage?.({ data: { id: message.id, ok: true, model } }),
        (error: ModelImportError) => this.onmessage?.({ data: { id: message.id, ok: false, code: error.code, message: error.message } }),
      );
    }
  }
  let next = 0;
  const createWorker = () => {
    const worker = new FakeWorker(plan[Math.min(next++, plan.length - 1)]);
    created.push(worker);
    return worker as unknown as Worker;
  };
  return { created, createWorker };
}

afterEach(() => vi.unstubAllGlobals());

describe('sesión de importación en Worker', () => {
  it('pasa el Blob al Worker sin leerlo en el hilo principal', async () => {
    const { created, createWorker } = fakeWorkerFactory(['run']);
    const session = createModelImportSession([], { createWorker });
    const blob = new Blob([OBJ]);
    const spy = vi.spyOn(blob, 'arrayBuffer');
    const model = await session.parse('pieza.obj', blob);
    session.dispose();
    expect(model.parts).toHaveLength(1);
    const parse = created[0].messages.find((m) => m.kind === 'parse');
    expect(parse && parse.kind === 'parse' && parse.source).toBe(blob);
    // El fake lee el Blob "dentro del Worker": una sola lectura, ninguna en el llamador antes de enviar.
    expect(spy).toHaveBeenCalledTimes(1);
    expect(created[0].terminate).toHaveBeenCalled();
  });

  it('transfiere el ArrayBuffer en vez de clonarlo', async () => {
    const { created, createWorker } = fakeWorkerFactory(['run']);
    const session = createModelImportSession([], { createWorker });
    const buffer = enc(OBJ);
    await session.parse('pieza.obj', buffer);
    session.dispose();
    expect(created[0].transfers.find((t) => t.length > 0)).toEqual([buffer]);
  });

  it('envía los MTL una sola vez por Worker y el OBJ toma su color (decodificado en el Worker)', async () => {
    const { created, createWorker } = fakeWorkerFactory(['run']);
    const session = createModelImportSession([{ name: 'colores.mtl', data: new Blob([MTL]) }], { createWorker });
    const a = await session.parse('a.obj', enc(OBJ));
    const b = await session.parse('b.obj', enc(OBJ));
    session.dispose();
    expect(created).toHaveLength(1);
    expect(created[0].messages.filter((m) => m.kind === 'mtl')).toHaveLength(1);
    expect(a.parts[0].color).toBe('#ff0000');
    expect(b.parts[0].color).toBe('#ff0000');
  });

  it('si el Worker se cae: error de memoria, se termina y el siguiente archivo usa un Worker nuevo', async () => {
    const { created, createWorker } = fakeWorkerFactory(['crash', 'run']);
    const session = createModelImportSession([{ name: 'colores.mtl', data: enc(MTL) }], { createWorker });
    const failed = session.parse('enorme.obj', enc(OBJ));
    await expect(failed).rejects.toBeInstanceOf(ModelImportError);
    await expect(failed).rejects.toMatchObject({ code: 'out-of-memory', fileName: 'enorme.obj' });
    expect(created[0].terminate).toHaveBeenCalled();
    const ok = await session.parse('pieza.obj', enc(OBJ));
    session.dispose();
    expect(created).toHaveLength(2);
    // El Worker nuevo vuelve a recibir los MTL (una vez) y el OBJ sale con su color.
    expect(created[1].messages.filter((m) => m.kind === 'mtl')).toHaveLength(1);
    expect(ok.parts[0].color).toBe('#ff0000');
  });

  it('si el Worker no responde a tiempo: error de memoria, se termina y se recrea', async () => {
    const { created, createWorker } = fakeWorkerFactory(['silent', 'run']);
    const session = createModelImportSession([], { createWorker, timeoutMs: 20 });
    await expect(session.parse('lento.obj', enc(OBJ))).rejects.toMatchObject({ code: 'out-of-memory', fileName: 'lento.obj' });
    expect(created[0].terminate).toHaveBeenCalled();
    await expect(session.parse('pieza.obj', enc(OBJ))).resolves.toBeTruthy();
    session.dispose();
  });

  it('sin Worker (Node) lee en proceso, también un Blob con su MTL', async () => {
    const session = createModelImportSession([{ name: 'colores.mtl', data: new Blob([MTL]) }], { createWorker: () => null });
    const model = await session.parse('pieza.obj', new Blob([OBJ]));
    session.dispose();
    expect(model.parts[0].color).toBe('#ff0000');
  });

  it('rechaza un Blob sobre el máximo sin leerlo', async () => {
    const session = createModelImportSession([], { createWorker: () => null });
    const blob = new Blob(['x']);
    Object.defineProperty(blob, 'size', { value: MODEL_IO_LIMITS.maxFileBytes + 1 });
    const spy = vi.spyOn(blob, 'arrayBuffer');
    await expect(session.parse('gigante.stl', blob)).rejects.toMatchObject({ code: 'too-large' });
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('MTL en el Worker', () => {
  it('ignora un MTL sobre su tope propio de 8 MiB', async () => {
    const library = new MtlLibrary();
    const big = new Blob([MTL]);
    Object.defineProperty(big, 'size', { value: MODEL_IO_LIMITS.maxMtlBytes + 1 });
    library.set([{ name: 'colores.mtl', data: big }]);
    expect(await library.textFor(enc(OBJ))).toBeUndefined();
  });

  it('avisa si el OBJ nombra un MTL que no venía, o si el único del lote es de otro OBJ; si no nombra ninguno, no', async () => {
    const read = async (obj: string, mtls: Array<{ name: string; data: ArrayBuffer }> = []) => {
      const library = new MtlLibrary();
      library.set(mtls);
      return (await runModelImport(library, { fileName: 'pieza.obj', source: enc(obj) })).warnings ?? [];
    };
    const missing = [{ code: 'IMPORT_MATERIALS_MISSING', params: { name: 'pieza.obj', file: 'colores.mtl', count: 1 } }];
    expect(await read(OBJ)).toEqual(missing);
    expect(await read(OBJ.replace('mtllib colores.mtl', 'mtllib C:\\mat\\colores.mtl'))).toEqual(missing);
    expect(await read(OBJ, [{ name: 'ajeno.mtl', data: enc('newmtl verde\nKd 0 1 0\n') }])).toEqual(missing);
    expect(await read(OBJ, [{ name: 'colores.mtl', data: enc(MTL) }])).toEqual([]);
    expect(await read(OBJ, [{ name: 'renombrado.mtl', data: enc(MTL) }])).toEqual([]);
    expect(await read(OBJ.replace('mtllib colores.mtl\n', ''))).toEqual([]);
    // No pide ningún material: no había colores que cargar.
    expect(await read(OBJ.replace('usemtl rojo\n', ''))).toEqual([]);
    // Trae sus colores en los vértices: no se perdió ninguno.
    expect(await read(OBJ.replace(/^v (.+)$/gm, 'v $1 1 0 0'))).toEqual([]);
    // Vino, aunque el material sea solo una textura o ni siquiera esté: no se dice que falte.
    expect(await read(OBJ, [{ name: 'colores.mtl', data: enc('newmtl rojo\nmap_Kd piel.png\nnewmtl otro\nKd 0 1 0\n') }])).toEqual([]);
    expect(await read(OBJ, [{ name: 'colores.mtl', data: enc('newmtl otro\nKd 0 1 0\n') }])).toEqual([]);
  });

  it('con varios archivos en `mtllib` junta los que vinieron; si no vino ninguno, los nombra', async () => {
    const obj = OBJ.replace('mtllib colores.mtl', 'mtllib base gris.mtl  colores.mtl');
    const library = new MtlLibrary();
    library.set([{ name: 'base gris.mtl', data: enc('newmtl gris\nKd 0.5 0.5 0.5\n') }, { name: 'colores.mtl', data: enc(MTL) }]);
    const read = await runModelImport(library, { fileName: 'pieza.obj', source: enc(obj) });
    expect(read.warnings).toBeUndefined();
    expect(read.parts[0].color).toBe('#ff0000');
    const half = new MtlLibrary();
    half.set([{ name: 'base gris.mtl', data: enc('newmtl gris\nKd 0.5 0.5 0.5\n') }]);
    expect((await runModelImport(half, { fileName: 'pieza.obj', source: enc(obj) })).warnings?.[0].params.file).toBe('colores.mtl');
    const alone = await runModelImport(new MtlLibrary(), { fileName: 'pieza.obj', source: enc(obj) });
    expect(alone.warnings?.[0].params).toEqual({ name: 'pieza.obj', file: 'base gris.mtl, colores.mtl', count: 2 });
  });

  /** Una cara roja y otra azul, cada una con su material de un archivo distinto. */
  const TWO = (libraries: string) => `${libraries}\no Pieza\nv 0 0 0\nv 3 0 0\nv 0 3 0\nv 0 0 3\nusemtl rojo\nf 1 3 2\nf 1 2 4\nusemtl azul\nf 2 3 4\nf 3 1 4\n`;
  const RED = { name: 'rojo.mtl', data: enc(MTL) };
  const BLUE = { name: 'azul.mtl', data: enc('newmtl azul\nKd 0 0 1\n') };
  const OTHER = { name: 'ajeno.mtl', data: enc('newmtl verde\nKd 0 1 0\n') };
  const load = async (obj: string, mtls: Array<{ name: string; data: ArrayBuffer }>) => {
    const library = new MtlLibrary();
    library.set(mtls);
    const { warnings = [], parts } = await runModelImport(library, { fileName: 'pieza.obj', source: enc(obj) });
    return { warnings, colors: new Set(parts[0].mesh.faceColors) };
  };

  it.each([
    ['en una línea', 'mtllib rojo.mtl azul.mtl'],
    ['en dos líneas', 'mtllib rojo.mtl\nmtllib azul.mtl'],
    ['en dos líneas, repetidas por objeto', 'mtllib rojo.mtl\r\nmtllib azul.mtl\r\n  mtllib Azul.mtl'],
  ])('dos materiales nombrados %s: si falta el segundo dice cuál, y que solo se perdió una parte', async (_name, libraries) => {
    const { warnings, colors } = await load(TWO(libraries), [RED]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0].params).toMatchObject({ name: 'pieza.obj', count: 1, reason: 'partial' });
    expect(String(warnings[0].params.file).toLowerCase()).toBe('azul.mtl');
    expect(colors).toContain('#ff0000');
    const text = localizeEngineWarning('es', warnings[0]);
    expect(text.toLowerCase()).toBe('pieza.obj: no venía azul.mtl y una parte de los colores no se cargó.');
    const both = await load(TWO(libraries), [RED, BLUE]);
    expect(both.warnings).toEqual([]);
    expect(both.colors).toEqual(new Set(['#ff0000', '#0000ff']));
  });

  it('si faltan los dos, los nombra en plural y dice que los colores no se cargaron', async () => {
    const { warnings } = await load(TWO('mtllib rojo.mtl\nmtllib azul.mtl'), []);
    expect(warnings.map((w) => localizeEngineWarning('es', w))).toEqual([
      'pieza.obj: no venían sus archivos de materiales (rojo.mtl, azul.mtl) y los colores no se cargaron.',
    ]);
  });

  it('encuentra `mtllib` pasados los primeros 64 KB, con varios `.mtl` en el lote', async () => {
    const late = `${'# un comentario con mtllib falso.mtl\n'.repeat(8000)}${TWO('mtllib rojo.mtl\nmtllib azul.mtl')}`;
    const { warnings, colors } = await load(late, [RED, BLUE, OTHER]);
    expect(warnings).toEqual([]);
    expect(colors).toEqual(new Set(['#ff0000', '#0000ff']));
    expect((await load(late, [RED, OTHER])).warnings[0].params).toMatchObject({ file: 'azul.mtl', reason: 'partial' });
  });

  it('el archivo sin decodificar da los mismos nombres que el texto', () => {
    for (const text of ['\uFEFFmtllib a.mtl\r\nv 0 0 0\n\t mtllib carpeta/b ñ.mtl c.mtl', 'v 1 2 3\nmtllibx no.mtl\no mtllib\nmtllib\n', '', 'mtllib sin salto.mtl']) {
      expect(objBytesMaterialLibraries(new TextEncoder().encode(text)), text).toEqual(objMaterialLibraries(text));
    }
  });

  it('elige por mtllib y, si hay uno solo, ese', async () => {
    const library = new MtlLibrary();
    library.set([{ name: 'otro.mtl', data: enc('newmtl a\nKd 0 1 0\n') }, { name: 'Colores.MTL', data: enc(MTL) }]);
    expect(await library.textFor(enc(OBJ))).toBe(MTL);
    const single = new MtlLibrary();
    single.set([{ name: 'x.mtl', data: enc(MTL) }]);
    expect(await single.textFor(enc('v 0 0 0\n'))).toBe(MTL);
  });
});

describe('fallos de memoria', () => {
  it('un RangeError de reserva se informa como falta de memoria', () => {
    expect(attachFileName(new RangeError('Array buffer allocation failed'), 'x.stl').code).toBe('out-of-memory');
    expect(attachFileName(new RangeError('Invalid typed array length: 99999999999'), 'x.stl').code).toBe('out-of-memory');
  });
});
