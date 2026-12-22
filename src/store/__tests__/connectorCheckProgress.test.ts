/**
 * @file src/store/__tests__/connectorCheckProgress.test.ts
 * @description Comprobación de conectores del corte en el cuadro de avance: una sola pista para varias comprobaciones seguidas, visible de inmediato solo si va a ser larga (por lo medido o por el tamaño de la malla), sin Cancelar, y la pista se retira siempre.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import { createBackgroundProgress } from '../backgroundProgress';
import { CONNECTOR_CHECK_OPERATION, CONNECTOR_CHECK_PHASE, createConnectorCheckRunner } from '../connectorCheckProgress';
import type { BusyProgress } from '../storeTypes';

function setup(clock: { t: number } = { t: 0 }) {
  let progress: BusyProgress | null = null;
  const seen: BusyProgress[] = [];
  const bg = createBackgroundProgress(() => ({ backgroundProgress: progress }), (p) => {
    progress = p.backgroundProgress;
    if (progress) seen.push(progress);
  });
  const paint = vi.fn(async () => undefined);
  const run = createConnectorCheckRunner(bg.track, () => clock.t, paint);
  return { run, paint, seen, current: () => progress, clock };
}

describe('createConnectorCheckRunner', () => {
  it('muestra la fase con nombre, apaga Cancelar con su motivo y retira la pista al terminar', async () => {
    const { run, seen, current } = setup();
    await run(10, async () => {
      expect(current()).toMatchObject({ name: CONNECTOR_CHECK_OPERATION, phase: CONNECTOR_CHECK_PHASE, cancellable: false, cancelBlocked: 'progress.blocked.connectors' });
      return 1;
    });
    expect(current()).toBeNull();
    expect(seen.length).toBeGreaterThan(0);
  });

  it('una malla chica no cede un cuadro ni se muestra de inmediato; una grande sí', async () => {
    const small = setup();
    await small.run(1000, async () => small.clock.t);
    expect(small.paint).not.toHaveBeenCalled();
    expect(small.seen[0].showImmediately).toBeUndefined();
    const big = setup();
    await big.run(200_000, async () => 1);
    expect(big.paint).toHaveBeenCalledTimes(1);
    expect(big.seen[0].showImmediately).toBe(true);
  });

  it('la siguiente comprobación se decide con lo medido en la anterior', async () => {
    const env = setup();
    await env.run(10, async () => { env.clock.t += 900; });
    env.seen.length = 0;
    await env.run(10, async () => 1);
    expect(env.paint).toHaveBeenCalledTimes(1);
    expect(env.seen[0].showImmediately).toBe(true);
  });

  it('varias comprobaciones seguidas comparten una sola pista y esta se retira aunque una falle', async () => {
    const { run, current } = setup();
    let startedAt = 0;
    const first = run(10, async () => { startedAt = current()!.startedAt; await Promise.resolve(); });
    const second = run(10, async () => { expect(current()!.startedAt).toBe(startedAt); throw new Error('falla'); });
    await expect(second).rejects.toThrow('falla');
    await first;
    expect(current()).toBeNull();
  });
});
