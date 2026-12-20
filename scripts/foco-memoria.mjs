/**
 * @file scripts/foco-memoria.mjs
 * @description Muestrea el consumo de los procesos del navegador de prueba.
 * Muestreo del Chrome aislado del ensayo. CDP identifica únicamente sus procesos.
 * La suma de memoria privada comprometida no equivale a RAM física exclusiva.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';

// Mantener un solo lector evita arrancar PowerShell en cada muestra. No se pasan rutas de usuario.
const reader = `
$ErrorActionPreference = 'Stop'
while ($null -ne ($line = [Console]::ReadLine())) {
  [long]$privateSize = 0
  [long]$rss = 0
  $read = 0
  foreach ($number in $line.Split(',')) {
    $process = $null
    try {
      $process = [Diagnostics.Process]::GetProcessById([int]$number)
      $privateBytes = $process.PrivateMemorySize64
      $workingSet = $process.WorkingSet64
      $privateSize += $privateBytes
      $rss += $workingSet
      $read++
    } catch [ArgumentException] {
      # Un proceso auxiliar puede terminar entre CDP y la lectura.
    } catch [InvalidOperationException] {
      # Un proceso puede haber salido después de obtener su identificador.
    } finally {
      if ($process) { $process.Dispose() }
    }
  }
  [Console]::WriteLine("$privateSize,$rss,$read")
}
`;

const mib = bytes => Math.round(bytes / 1048576);

export async function memoryProbe(browser) {
  if (process.platform !== 'win32') return null;
  const cdp = await browser.newBrowserCDPSession();
  const worker = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', reader], {
    windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'],
  });
  const lines = createInterface({ input: worker.stdout })[Symbol.asyncIterator]();
  let fault;
  worker.on('error', err => { fault = err; });
  worker.stdin.on('error', err => { fault = err; });

  async function read() {
    const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
    const ids = [...new Set(processInfo.map(p => p.id).filter(id => Number.isInteger(id) && id > 0))];
    if (fault) throw fault;
    if (!ids.length) throw Error('Chrome no informó procesos para el muestreo.');
    worker.stdin.write(ids.join(',') + '\n');
    const { value } = await lines.next();
    const [privateBytes, rss, n] = (value ?? '').split(',').map(Number);
    if (!n || !privateBytes || !rss) throw Error('No se pudo leer la memoria del navegador.');
    return { privateMiB: mib(privateBytes), rssMiB: mib(rss), read: n, expected: ids.length };
  }

  return {
    async begin() {
      const initial = await read();
      const stats = { initial, peakPrivateMiB: initial.privateMiB, peakRssMiB: initial.rssMiB,
        samples: 1, partial: Number(initial.read < initial.expected), maxIntervalMs: 0 };
      let stopped = false, error;
      let last = performance.now();
      function record(sample) {
        const now = performance.now();
        stats.maxIntervalMs = Math.max(stats.maxIntervalMs, Math.round(now - last));
        last = now;
        stats.samples++;
        if (sample.read < sample.expected) stats.partial++;
        stats.peakPrivateMiB = Math.max(stats.peakPrivateMiB, sample.privateMiB);
        stats.peakRssMiB = Math.max(stats.peakRssMiB, sample.rssMiB);
      }
      const loop = (async () => {
        while (!stopped) {
          await delay(250);
          if (!stopped) record(await read());
        }
      })().catch(err => { error = err; });
      return async () => {
        stopped = true;
        await loop;
        if (error) throw error;
        const end = await read();
        record(end);
        return { ...stats, end, increaseMiB: stats.peakPrivateMiB - initial.privateMiB };
      };
    },
    read,
    close() { worker.stdin.end(); },
  };
}
