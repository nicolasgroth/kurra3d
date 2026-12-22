/**
 * @file src/project/__tests__/projectCodecSharedWorker.test.ts
 * @description Cliente del códec con un Worker compartido (se crea una vez y se reutiliza; se puede precalentar):
 * peticiones simultáneas reciben cada una su respuesta, el avance llega a la petición correcta y un fallo del
 * Worker rechaza lo pendiente y el siguiente pedido crea uno nuevo. Cancelar corta solo la petición propia (si se
 * atiende, termina el Worker y la siguiente de la cola corre en uno nuevo). El Worker se simula en proceso con su
 * mismo código.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { computeMeshStats } from '../../engine/meshStats';
import { DEFAULT_PRINTER_PROFILES, type MeshData } from '../../types/kura';
import { encodeProject, type ProjectDocument } from '../projectCodec';

type Handler = (event: { data: unknown }) => Promise<void>;
let handler: Handler;
let current: FakeWorker | null = null;

class FakeWorker {
  static created = 0;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { message: string; preventDefault: () => void }) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  terminated = false;
  constructor() { FakeWorker.created++; current = this; }
  postMessage(data: unknown) { setTimeout(() => void handler({ data: structuredClone(data) }), 0); }
  terminate() { this.terminated = true; }
  crash() { this.onerror?.({ message: 'boom', preventDefault: () => {} }); }
}

function doc(name: string, triangles = 2000): ProjectDocument {
  const mesh: MeshData = { positions: new Float32Array(triangles * 9).map((_, i) => i % 97), indices: Uint32Array.from({ length: triangles * 3 }, (_, i) => i) };
  return {
    objects: [{ id: name, name, source: 'imported', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: '#808080',
      role: 'solid', visible: true, locked: false, mesh, stats: computeMeshStats(mesh) }],
    selectedIds: [], past: [], future: [], unitSystem: 'mm', printerProfile: DEFAULT_PRINTER_PROFILES[0],
    customBedDimensions: null, sectionPlane: { enabled: false, heightMm: 25 }, snapGridMm: 0,
  };
}

let client: typeof import('../projectCodecClient');

beforeAll(async () => {
  vi.stubGlobal('CompressionStream', undefined); // Mismo camino que `encodeProject` para comparar bytes.
  vi.stubGlobal('self', { postMessage: (m: unknown) => current?.onmessage?.({ data: m }) });
  await import('../projectCodec.worker');
  handler = (globalThis as unknown as { self: { onmessage: Handler } }).self.onmessage;
  vi.stubGlobal('Worker', FakeWorker);
  client = await import('../projectCodecClient');
});

afterEach(() => client.resetProjectCodecWorker());

describe('Worker compartido del códec', () => {
  it('se crea una sola vez, se precalienta y atiende peticiones simultáneas con su propio avance', async () => {
    FakeWorker.created = 0;
    client.prewarmProjectCodec();
    expect(FakeWorker.created).toBe(1);
    const a = doc('a'), b = doc('b', 30_000);
    const progressA: number[] = [], progressB: number[] = [];
    const [bytesA, bytesB] = await Promise.all([
      client.encodeProjectAsync(a, (p) => progressA.push(p)),
      client.encodeProjectAsync(b, (p) => progressB.push(p)),
    ]);
    expect(bytesA).toEqual(encodeProject(a));
    expect(bytesB).toEqual(encodeProject(b));
    expect(progressA.at(-1)).toBe(100);
    expect(progressB.at(-1)).toBe(100);
    const opened = await client.decodeProjectAsync(bytesB.slice());
    expect(opened.objects[0].id).toBe('b');
    expect(FakeWorker.created).toBe(1);
  });

  it('si el Worker falla, lo pendiente se rechaza y el siguiente pedido usa uno nuevo', async () => {
    FakeWorker.created = 0;
    const pending = client.encodeProjectAsync(doc('a'));
    const crashed = current!;
    crashed.crash();
    await expect(pending).rejects.toThrow('boom');
    expect(crashed.terminated).toBe(true);
    expect(await client.encodeProjectAsync(doc('c'))).toEqual(encodeProject(doc('c')));
    expect(FakeWorker.created).toBe(2);
  });
});

describe('cancelar una petición del códec', () => {
  it('cancelar la que se atiende termina el Worker, rechaza solo esa y la siguiente de la cola corre en uno nuevo', async () => {
    const real = handler;
    handler = async () => undefined; // La primera queda «calculando».
    try {
      FakeWorker.created = 0;
      const controller = new AbortController();
      const saving = client.encodeProjectAsync(doc('a'), undefined, controller.signal);
      const savingOutcome = saving.then(() => 'ok', (error: Error) => error.name);
      await new Promise((r) => setTimeout(r, 5));
      const busy = current!;
      // Otra petición (p. ej. la lectura de un borrador) espera su turno: no se pierde.
      const queued = client.encodeProjectAsync(doc('b'));
      await new Promise((r) => setTimeout(r, 5));
      expect(FakeWorker.created).toBe(1);
      handler = real;
      controller.abort();
      expect(await savingOutcome).toBe('ProjectCodecCancelled');
      expect(busy.terminated).toBe(true);
      expect(await queued).toEqual(encodeProject(doc('b')));
      expect(FakeWorker.created).toBe(2);
    } finally {
      handler = real;
    }
  });

  it('cancelar una que espera turno la saca de la cola sin terminar el Worker', async () => {
    const real = handler;
    let answer: (() => void) | null = null;
    handler = (event) => new Promise<void>((done) => { answer = () => void real(event).then(done); });
    try {
      FakeWorker.created = 0;
      const first = client.encodeProjectAsync(doc('a'));
      await new Promise((r) => setTimeout(r, 5));
      const controller = new AbortController();
      const second = client.encodeProjectAsync(doc('b'), undefined, controller.signal);
      controller.abort();
      await expect(second).rejects.toThrow('Project codec cancelled');
      expect(current!.terminated).toBe(false);
      answer!();
      expect(await first).toEqual(encodeProject(doc('a')));
      expect(FakeWorker.created).toBe(1);
    } finally {
      handler = real;
    }
  });
});

describe('vigía del Worker del códec', () => {
  afterEach(() => vi.useRealTimers());

  it('una petición sin noticias del Worker se corta con «stalled» y el Worker se descarta', async () => {
    const real = handler;
    let worker: FakeWorker | null = null;
    handler = async () => { worker = current; }; // El Worker «se cuelga»: recibe y nunca responde.
    vi.useFakeTimers();
    try {
      const saving = client.encodeProjectAsync(doc('colgado'));
      const outcome = saving.then(() => 'ok', (error: { code?: string }) => error.code);
      await vi.advanceTimersByTimeAsync(1);
      await vi.advanceTimersByTimeAsync(client.STALL_MS - 10);
      expect(await Promise.race([outcome, Promise.resolve('pendiente')])).toBe('pendiente');
      await vi.advanceTimersByTimeAsync(20);
      expect(await outcome).toBe('stalled');
      expect(worker!.terminated).toBe(true);
    } finally {
      handler = real;
    }
  });

  it('cualquier noticia del Worker rearma el vigía, también el de la petición que espera en cola', async () => {
    const real = handler;
    let request: { id: number } | null = null;
    handler = async ({ data }) => { request = data as { id: number }; };
    vi.useFakeTimers();
    try {
      const saving = client.encodeProjectAsync(doc('lento'));
      const outcome = saving.then(() => 'ok', (error: { code?: string }) => error.code);
      await vi.advanceTimersByTimeAsync(1);
      const id = request!.id;
      for (let i = 0; i < 3; i++) {
        await vi.advanceTimersByTimeAsync(client.STALL_MS - 1000);
        // El avance de la petición que el Worker atiende (otro id) también prueba que sigue vivo.
        current!.onmessage?.({ data: { id: i === 1 ? id + 1000 : id, progress: { percent: 30 + i, phase: 'compress' } } });
      }
      expect(await Promise.race([outcome, Promise.resolve('pendiente')])).toBe('pendiente');
      current!.onmessage?.({ data: { id, ok: true, value: new Uint8Array([1]) } });
      expect(await outcome).toBe('ok');
    } finally {
      handler = real;
    }
  });
});
