/**
 * @file src/store/__tests__/ownedCancelRelease.test.ts
 * @description `claimCancel` dice si quedó registrado como la tarea cancelable (sin registro, el cuadro no ofrece
 * Cancelar) y su cancelación aborta la señal solo mientras está abierta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { claimCancel, type CancellableTask } from '../ownedCancel';

describe('claimCancel', () => {
  it('queda registrado cuando no hay otra tarea cancelable', () => {
    const runtime: { activeJob: CancellableTask | null } = { activeJob: null };
    const own = claimCancel(runtime);
    expect(own.registered).toBe(true);
    runtime.activeJob?.cancel();
    expect(own.signal.aborted).toBe(true);
    own.release();
    expect(runtime.activeJob).toBeNull();
  });

  it('no queda registrado si ya hay otra tarea cancelable, y no se la quita', () => {
    const other: CancellableTask = { cancel: () => {} };
    const runtime: { activeJob: CancellableTask | null } = { activeJob: other };
    const own = claimCancel(runtime);
    expect(own.registered).toBe(false);
    own.release();
    expect(runtime.activeJob).toBe(other);
  });

  it('tras block() la cancelación ya no aborta', () => {
    const runtime: { activeJob: CancellableTask | null } = { activeJob: null };
    const own = claimCancel(runtime);
    const job = runtime.activeJob;
    own.block();
    job?.cancel();
    expect(own.signal.aborted).toBe(false);
  });
});
