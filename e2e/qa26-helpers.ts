/**
 * @file e2e/qa26-helpers.ts
 * @description Ayudantes de los recorridos QA26 (lote 7, interfaz Clásica): abre la web sin selector nativo de guardado,
 * recoge errores de consola, guarda/abre `.kura` por los botones reales del panel Proyecto y resume la escena en números
 * (posiciones, escalas, colores, estados, triángulos, volumen, grupos, placas, unidades, cama) para comparar antes/después.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { enlazarStores } from './store-link';

export const URL26 = process.env.KURA_URL ?? 'http://127.0.0.1:5189/';

/** Abre la web (sin `showSaveFilePicker`: guardar descarga), descarta borradores viejos y enlaza `window.__s`. */
export async function abrirWeb(page: Page, opciones: { descartar?: boolean; ancho?: number; alto?: number } = {}): Promise<string[]> {
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console.error: ${m.text()}`); });
  await page.setViewportSize({ width: opciones.ancho ?? 1280, height: opciones.alto ?? 800 });
  await page.addInitScript(() => { delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await recargar(page, opciones.descartar !== false, true);
  return errs;
}

/** Va a la web (o recarga) y espera el motor; con `descartar` rechaza un borrador ofrecido. */
export async function recargar(page: Page, descartar: boolean, primera = false): Promise<void> {
  if (primera) await page.goto(URL26); else await page.reload();
  await page.getByText('Manifold WASM Listo').waitFor({ timeout: 90_000 });
  if (descartar) await descartarBorrador(page);
  await enlazarStores(page);
}

export async function descartarBorrador(page: Page): Promise<void> {
  const d = page.getByRole('button', { name: 'Descartar', exact: true }).first();
  if (await d.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) {
    await d.click();
    const c = page.getByRole('dialog', { name: 'Descartar borrador' });
    if (await c.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) {
      await c.getByRole('button', { name: 'Descartar', exact: true }).click();
    }
  }
}

export const panelProyecto = async (page: Page) => {
  const p = page.getByTestId('panel-project-file');
  if (!(await p.isVisible().catch(() => false))) await page.getByRole('button', { name: /^Proyecto/ }).first().click();
  await expect(p).toBeVisible();
  return p;
};

/** Pulsa un botón de archivo del panel Proyecto ('Nuevo proyecto', 'Abrir proyecto…', 'Guardar proyecto', 'Guardar proyecto como…'). */
export async function botonArchivo(page: Page, nombre: string) {
  return (await panelProyecto(page)).getByRole('button', { name: nombre, exact: true });
}

/** Guarda con el botón dado y devuelve los bytes y el nombre sugerido de la descarga. */
export async function guardarDescarga(page: Page, nombre = 'Guardar proyecto'): Promise<{ bytes: Buffer; nombre: string; ruta: string }> {
  const d = page.waitForEvent('download', { timeout: 120_000 });
  await (await botonArchivo(page, nombre)).click();
  const dl = await d;
  const ruta = (await dl.path())!;
  return { bytes: readFileSync(ruta), nombre: dl.suggestedFilename(), ruta };
}

/** Confirma la descarga («Ya lo guardé») si el aviso está visible: deja el proyecto como guardado. */
export async function yaLoGuarde(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Ya lo guardé', exact: true }).click();
}

/** Abre un `.kura` por el botón Abrir (selector de archivos real). Con cambios sin guardar el diálogo se atiende aparte. */
export async function abrirKuraPorBoton(page: Page, archivo: string | { name: string; mimeType: string; buffer: Buffer }) {
  const chooser = page.waitForEvent('filechooser');
  await (await botonArchivo(page, 'Abrir proyecto…')).click();
  await (await chooser).setFiles(archivo);
}

export const dirtyBoton = (page: Page) => page.locator('.kura-project-trigger .kura-project-dirty');
export const estaSucio = async (page: Page) => !(await dirtyBoton(page).evaluate((e) => e.classList.contains('is-clean')));
export const tituloProyecto = (page: Page) => page.locator('.kura-project-trigger').first().getAttribute('aria-label');

/** Suelta un archivo sobre la ventana como lo haría el usuario arrastrándolo desde el explorador. */
export async function soltarArchivo(page: Page, nombre: string, bytes: Buffer, tipo = 'application/octet-stream'): Promise<void> {
  await page.evaluate(({ nombre: n, b64, tipo: t }) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bin], n, { type: t }));
    for (const tipoEvento of ['dragenter', 'dragover', 'drop']) {
      window.dispatchEvent(new DragEvent(tipoEvento, { dataTransfer: dt, bubbles: true, cancelable: true }));
    }
  }, { nombre, b64: bytes.toString('base64'), tipo });
}

/** Resumen numérico de la escena guardable (sin mallas crudas: triángulos, volumen y suma de coordenadas). */
export function resumenEscena(page: Page): Promise<any> {
  return page.evaluate(() => {
    const s = (window as any).__s.getState();
    const r = (v: number[] | undefined) => (v ?? []).map((x) => +x.toFixed(4));
    const gn = new Map<string, string>(s.groups.map((g: any) => [g.id, g.name]));
    const pn = new Map<string, string>(s.plates.map((q: any) => [q.id, q.name]));
    const objetos = s.objects.map((o: any) => {
      let suma = 0;
      const p = o.mesh?.positions ?? [];
      for (let i = 0; i < p.length; i++) suma += p[i] * ((i % 7) + 1);
      return {
        nombre: o.name, pos: r(o.position), rot: r(o.rotation), esc: r(o.scale), color: o.color, rol: o.role, grupo: o.groupRef ? gn.get(o.groupRef) ?? null : null, placa: o.plateRef ? pn.get(o.plateRef) ?? null : null,
        visible: o.visible, bloqueado: o.locked, tri: o.stats?.triangles, vol: Math.round(o.stats?.volumeMm3 ?? 0),
        verts: p.length / 3, suma: +suma.toFixed(3),
      };
    }).sort((a: any, b: any) => a.nombre.localeCompare(b.nombre));
    const grupos = s.groups.map((g: any) => ({ nombre: g.name, padre: g.parentId ? gn.get(g.parentId) : null, visible: g.visible, bloqueado: g.locked, miembros: s.objects.filter((o: any) => o.groupRef === g.id).map((o: any) => o.name).sort() }));
    const placas = s.plates.map((q: any) => ({ nombre: q.name, nota: q.description ?? null, origen: r(q.origin), cama: q.bed ? [q.bed.widthMm, q.bed.depthMm] : null, objetos: s.objects.filter((o: any) => o.plateRef === q.id).map((o: any) => o.name).sort() }));
    void pn;
    return { objetos, grupos, placas, unidad: s.unitSystem, cama: s.printerProfile, camaPropia: s.customBedDimensions, rejilla: s.snapGridMm, layout: s.layout, seccion: s.sectionPlane };
  });
}

export const pasosAtras = (page: Page) => page.evaluate(() => (window as any).__s.getState().past.length as number);
export const pasosAdelante = (page: Page) => page.evaluate(() => (window as any).__s.getState().future.length as number);
export const nObjetos = (page: Page) => page.evaluate(() => (window as any).__s.getState().objects.length as number);

/** Crea una primitiva por el store (medir) y devuelve su id. */
export async function crearPrimitiva(page: Page, tipo: string, nombre: string, posicion: [number, number, number], params?: Record<string, unknown>): Promise<string> {
  return page.evaluate(async ([t, n, p, pr]) => {
    const o = await (window as any).__s.getState().createPrimitive(t, pr, { name: n, position: p });
    return o.id as string;
  }, [tipo, nombre, posicion, params] as const);
}
