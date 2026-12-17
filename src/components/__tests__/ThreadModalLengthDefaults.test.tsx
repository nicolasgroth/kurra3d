/**
 * @file src/components/__tests__/ThreadModalLengthDefaults.test.tsx
 * @description Diálogo de roscas montado: el largo inicial que propone para cada diámetro del diálogo (presets ISO y
 * límites del campo de diámetro) y cada tipo es el de `threadDefaults` y el que aplica el comando sin largo
 * (`parseThread`); el campo de largo acepta ese valor (rango de `OPERATION_RANGES.thread.lengthMm`) y crea la pieza
 * con él; un largo escrito a mano no se pisa al cambiar de tipo o de diámetro.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { OPERATION_RANGES } from '../../engine/operationLimits';
import { threadDefaults } from '../../engine/threadDefaults';
import { THREAD_MAX_DIAMETER_MM, THREAD_MIN_DIAMETER_MM } from '../../engine/threads';
import { parseThread } from '../../store/commandSchemas';
import { useKuraStore } from '../../store/useKuraStore';
import type { ThreadOptions } from '../../types/kura';
import { ISO_THREAD_PRESET_GROUPS } from '../dialogs/dialogPresets';
import { ThreadModal } from '../dialogs/ThreadModal';

vi.mock('../preview/PreviewButton', () => ({ PreviewButton: () => null }));

const KINDS: ThreadOptions['kind'][] = ['bolt', 'nut', 'hole'];
const PRESETS = [...ISO_THREAD_PRESET_GROUPS.common, ...ISO_THREAD_PRESET_GROUPS.large];
const create = vi.fn();

const lengthInput = () => screen.getByLabelText(t('es', 'dialog.thread.length')) as HTMLInputElement;
const diameterInput = () => screen.getByLabelText(t('es', 'dialog.thread.diameter')) as HTMLInputElement;
const kindSelect = () => screen.getByLabelText(t('es', 'dialog.thread.kind')) as HTMLSelectElement;
const lengthValue = () => Number(lengthInput().value.replace(/\./g, '').replace(',', '.'));
const presetChip = (label: string) => screen.getByRole('radio', { name: new RegExp(`^${label} \\(`), hidden: true });
const createButton = () => screen.getByRole('button', { name: new RegExp(t('es', 'dialog.thread.execute')), hidden: true });

/** Escribe `value` en un campo numérico y confirma con Enter. */
async function typeNumber(user: ReturnType<typeof userEvent.setup>, input: HTMLInputElement, value: string) {
  await user.click(input);
  await user.clear(input);
  await user.type(input, `${value}{Enter}`);
}

beforeEach(() => {
  create.mockReset();
  create.mockResolvedValue(null);
  useKuraStore.setState({ language: 'es', createThreadObject: create } as never);
});

describe('diálogo de roscas: largo inicial con la regla del motor', () => {
  it('el rango del campo de largo es el del motor', () => {
    render(<ThreadModal open onClose={() => undefined} />);
    const { min, max } = OPERATION_RANGES.thread.lengthMm;
    expect(lengthInput().getAttribute('aria-valuemin')).toBe(String(min));
    expect(lengthInput().getAttribute('aria-valuemax')).toBe(String(max));
  });

  it('al abrir: perno M8 con el largo de threadDefaults', () => {
    render(<ThreadModal open onClose={() => undefined} />);
    expect(lengthValue()).toBe(threadDefaults(8, 'bolt').lengthMm);
  });

  it.each(KINDS)('%s: cada preset propone threadDefaults = comando sin largo, el campo lo acepta y crea con él', async (kind) => {
    render(<ThreadModal open onClose={() => undefined} />);
    fireEvent.change(kindSelect(), { target: { value: kind } });
    const { min, max } = OPERATION_RANGES.thread.lengthMm;
    for (const preset of PRESETS) {
      fireEvent.click(presetChip(preset.label));
      const expected = threadDefaults(preset.diameterMm, kind).lengthMm;
      const label = `${kind} ${preset.label}`;
      expect(lengthValue(), label).toBe(expected);
      expect(parseThread({ kind, diameterMm: preset.diameterMm }).lengthMm, label).toBe(expected);
      expect(expected >= min && expected <= max, label).toBe(true);
      expect(lengthInput().getAttribute('aria-invalid'), label).toBeNull();
      expect(createButton(), label).toHaveProperty('disabled', false);
    }
    // El último preset (M64) se crea con el largo propuesto.
    fireEvent.click(createButton());
    await vi.waitFor(() => expect(create).toHaveBeenCalled());
    const last = PRESETS[PRESETS.length - 1];
    expect(create.mock.calls[0][0]).toMatchObject({ kind, diameterMm: last.diameterMm, lengthMm: threadDefaults(last.diameterMm, kind).lengthMm });
  });

  it.each(KINDS)('%s: diámetros escritos en los límites del campo y entre presets', async (kind) => {
    const user = userEvent.setup();
    render(<ThreadModal open onClose={() => undefined} />);
    await user.selectOptions(kindSelect(), kind);
    for (const d of [THREAD_MIN_DIAMETER_MM, 7.5, THREAD_MAX_DIAMETER_MM]) {
      await typeNumber(user, diameterInput(), String(d).replace('.', ','));
      expect(lengthValue(), `${kind} ${d}`).toBe(threadDefaults(d, kind).lengthMm);
      expect(lengthValue(), `${kind} ${d}`).toBe(parseThread({ kind, diameterMm: d }).lengthMm);
      expect(lengthInput().getAttribute('aria-invalid')).toBeNull();
    }
  });

  it('un largo escrito a mano no se pisa al cambiar de tipo ni de diámetro', async () => {
    const user = userEvent.setup();
    render(<ThreadModal open onClose={() => undefined} />);
    await typeNumber(user, lengthInput(), '33');
    expect(lengthValue()).toBe(33);
    for (const kind of ['nut', 'hole', 'bolt'] as const) {
      await user.selectOptions(kindSelect(), kind);
      expect(lengthValue(), kind).toBe(33);
    }
    fireEvent.click(presetChip('M3'));
    expect(lengthValue()).toBe(33);
    await typeNumber(user, diameterInput(), '64');
    expect(lengthValue()).toBe(33);
    await user.click(createButton());
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ diameterMm: 64, lengthMm: 33 }));
  });
});
