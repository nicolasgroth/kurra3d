/**
 * @file src/components/__tests__/ThreadPairLength.test.tsx
 * @description Diálogo de roscas montado, pareja que enrosca: con la casilla marcada el largo es el del perno
 * (`threadDefaults(d, 'bolt')`) aunque el tipo elegido antes fuera tuerca o agujero, sigue al diámetro, vuelve al
 * largo del tipo al desmarcar y un largo escrito por el usuario se conserva siempre. Una sola rosca no cambia. La vista
 * previa muestra lo que se crea: con la pareja, el perno con su cabeza y ese largo; sin ella, la pieza del tipo elegido.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { threadDefaults } from '../../engine/threadDefaults';
import type { ThreadPairKind } from '../../core/operations/screwContainerOperations';
import { useKuraStore } from '../../store/useKuraStore';
import { ThreadModal } from '../dialogs/ThreadModal';

// La vista previa se sustituye por un registro de lo que pediría (sus opciones de rosca), sin renderizar nada.
const preview = vi.hoisted(() => ({ last: null as null | (() => { args: { options: Record<string, unknown> } }) }));
vi.mock('../preview/PreviewButton', () => ({
  PreviewButton: (props: { buildRequest: () => { args: { options: Record<string, unknown> } } }) => {
    preview.last = props.buildRequest;
    return null;
  },
}));
const previewOptions = () => preview.last!().args.options;

const createPair = vi.fn();
const createThread = vi.fn();

const lengthInput = () => screen.getByLabelText(t('es', 'dialog.thread.length')) as HTMLInputElement;
const diameterInput = () => screen.getByLabelText(t('es', 'dialog.thread.diameter')) as HTMLInputElement;
const kindSelect = () => screen.getByLabelText(t('es', 'dialog.thread.kind')) as HTMLSelectElement;
const pairCheckbox = () => screen.getByRole('checkbox', { name: t('es', 'dialog.thread.pair'), hidden: true });
const pairSelect = () => screen.getByRole('combobox', { name: t('es', 'dialog.thread.pair'), hidden: true }) as HTMLSelectElement;
const lengthValue = () => Number(lengthInput().value.replace(/\./g, '').replace(',', '.'));
const presetChip = (label: string) => screen.getByRole('radio', { name: new RegExp(`^${label} \\(`), hidden: true });
const pairButton = () => screen.getByRole('button', { name: new RegExp(t('es', 'dialog.thread.executePair')), hidden: true });
const singleButton = () => screen.getByRole('button', { name: new RegExp(t('es', 'dialog.thread.execute')), hidden: true });

async function typeNumber(user: ReturnType<typeof userEvent.setup>, input: HTMLInputElement, value: string) {
  await user.click(input);
  await user.clear(input);
  await user.type(input, `${value}{Enter}`);
}

beforeEach(() => {
  createPair.mockReset();
  createThread.mockReset();
  createPair.mockResolvedValue({ objects: [], fit: { status: 'ok', fits: true, minClearanceMm: 0.2, maxInterferenceMm3: 0, positions: [] } });
  createThread.mockResolvedValue(null);
  useKuraStore.setState({ language: 'es', createThreadPair: createPair, createThreadObject: createThread, addToast: vi.fn() } as never);
});

const CASES: Array<{ from: 'nut' | 'hole'; preset: string; d: number; pair: ThreadPairKind }> = [];
for (const from of ['nut', 'hole'] as const) {
  for (const [preset, d] of [['M3', 3], ['M8', 8], ['M64', 64]] as const) {
    for (const pair of ['bolt-nut', 'hole-bolt'] as const) CASES.push({ from, preset, d, pair });
  }
}

describe('diálogo de roscas: largo de la pareja que enrosca', () => {
  it.each(CASES)('desde $from, $preset, pareja $pair: el largo es el del perno y la pareja se crea con él', async ({ from, preset, d, pair }) => {
    const user = userEvent.setup();
    render(<ThreadModal open onClose={() => undefined} />);
    fireEvent.change(kindSelect(), { target: { value: from } });
    fireEvent.click(presetChip(preset));
    expect(lengthValue()).toBe(threadDefaults(d, from).lengthMm);
    await user.click(pairCheckbox());
    if (pair !== 'bolt-nut') await user.selectOptions(pairSelect(), pair);
    expect(lengthValue()).toBe(threadDefaults(d, 'bolt').lengthMm);
    await user.click(pairButton());
    expect(createPair).toHaveBeenCalledWith(expect.objectContaining({ pair, diameterMm: d, lengthMm: threadDefaults(d, 'bolt').lengthMm }));
  });

  it('con la pareja marcada, el largo sigue al diámetro (presets y diámetro escrito)', async () => {
    const user = userEvent.setup();
    render(<ThreadModal open onClose={() => undefined} />);
    fireEvent.change(kindSelect(), { target: { value: 'nut' } });
    await user.click(pairCheckbox());
    for (const [preset, d] of [['M3', 3], ['M64', 64], ['M8', 8]] as const) {
      fireEvent.click(presetChip(preset));
      expect(lengthValue(), preset).toBe(threadDefaults(d, 'bolt').lengthMm);
    }
    await typeNumber(user, diameterInput(), '12');
    expect(lengthValue()).toBe(threadDefaults(12, 'bolt').lengthMm);
  });

  it('ida y vuelta: al desmarcar vuelve al largo por defecto del tipo elegido', async () => {
    const user = userEvent.setup();
    render(<ThreadModal open onClose={() => undefined} />);
    fireEvent.change(kindSelect(), { target: { value: 'nut' } });
    await user.click(pairCheckbox());
    expect(lengthValue()).toBe(threadDefaults(8, 'bolt').lengthMm);
    fireEvent.click(presetChip('M12'));
    await user.click(pairCheckbox());
    expect(kindSelect().value).toBe('nut');
    expect(lengthValue()).toBe(threadDefaults(12, 'nut').lengthMm);
    await user.click(pairCheckbox());
    expect(lengthValue()).toBe(threadDefaults(12, 'bolt').lengthMm);
  });

  it('un largo escrito se conserva al marcar, cambiar de pareja, cambiar el diámetro y desmarcar', async () => {
    const user = userEvent.setup();
    render(<ThreadModal open onClose={() => undefined} />);
    fireEvent.change(kindSelect(), { target: { value: 'nut' } });
    await typeNumber(user, lengthInput(), '7');
    await user.click(pairCheckbox());
    expect(lengthValue()).toBe(7);
    await user.selectOptions(pairSelect(), 'hole-bolt');
    fireEvent.click(presetChip('M10'));
    expect(lengthValue()).toBe(7);
    await user.click(pairButton());
    expect(createPair).toHaveBeenCalledWith(expect.objectContaining({ pair: 'hole-bolt', diameterMm: 10, lengthMm: 7 }));
    await user.click(pairCheckbox());
    expect(lengthValue()).toBe(7);
  });

  it('vista previa: con la pareja marcada desde «tuerca» muestra el perno con su largo; al desmarcar, la tuerca', async () => {
    const user = userEvent.setup();
    render(<ThreadModal open onClose={() => undefined} />);
    fireEvent.change(kindSelect(), { target: { value: 'nut' } });
    expect(previewOptions()).toMatchObject({ kind: 'nut', diameterMm: 8, lengthMm: threadDefaults(8, 'nut').lengthMm, includeHead: false });
    await user.click(pairCheckbox());
    expect(previewOptions()).toMatchObject({ kind: 'bolt', diameterMm: 8, lengthMm: threadDefaults(8, 'bolt').lengthMm, includeHead: true });
    await user.selectOptions(pairSelect(), 'hole-bolt');
    fireEvent.click(presetChip('M12'));
    expect(previewOptions()).toMatchObject({ kind: 'bolt', diameterMm: 12, lengthMm: threadDefaults(12, 'bolt').lengthMm, includeHead: true });
    await user.click(pairCheckbox());
    expect(previewOptions()).toMatchObject({ kind: 'nut', diameterMm: 12, lengthMm: threadDefaults(12, 'nut').lengthMm, includeHead: false });
  });

  it('una sola rosca no cambia: tuerca M8 se crea con el alto de tuerca', async () => {
    const user = userEvent.setup();
    render(<ThreadModal open onClose={() => undefined} />);
    fireEvent.change(kindSelect(), { target: { value: 'nut' } });
    expect(lengthValue()).toBe(threadDefaults(8, 'nut').lengthMm);
    await user.click(singleButton());
    expect(createThread).toHaveBeenCalledWith(expect.objectContaining({ kind: 'nut', diameterMm: 8, lengthMm: threadDefaults(8, 'nut').lengthMm }));
    expect(createPair).not.toHaveBeenCalled();
  });
});
