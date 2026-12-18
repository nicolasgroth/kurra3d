/**
 * @file scripts/foco-fotogramas.mjs
 * @description Mide los intervalos de fotograma del visor durante una carga.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
// Corre dentro de la página, sin modificar el estado ni el renderizador. El segundo
// cuadro tras el contador es una aproximación visual, no la confirmación de la GPU.
export function watchFrames() {
  const start = performance.now();
  let last = start, maxGapMs = 0, over100 = 0, frames = 0, counterMs = null, extra = 0;
  const data = { result: null };
  function tick() {
    const now = performance.now(), gap = now - last;
    last = now;
    maxGapMs = Math.max(maxGapMs, Math.round(gap));
    if (gap >= 100) over100++;
    frames++;
    if (counterMs === null) {
      const count = document.querySelector('[data-testid="status-count"]');
      if (/^[1-9]/.test(count?.textContent?.trim())) counterMs = Math.round(now - start);
    } else if (++extra === 2) {
      data.result = { counterMs, twoFramesMs: Math.round(now - start), maxGapMs, over100, frames };
      return;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  return data;
}

export const twoFrames = page => page.evaluate(() =>
  new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(null)))));
