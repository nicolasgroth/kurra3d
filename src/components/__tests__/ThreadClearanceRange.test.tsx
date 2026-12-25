/**
 * @file src/components/__tests__/ThreadClearanceRange.test.tsx
 * @description Un solo máximo de holgura de rosca: el campo del diálogo, y el comando aceptan lo mismo que el motor (`OPERATION_RANGES.thread.clearanceMm`). El diálogo se quedaba en 0,8 mm con el motor en 1,5.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { parseThread } from '../../core/bus/commandSchemas';
import { OPERATION_RANGES } from '../../engine/operationLimits';
import { resolveThreadOptions } from '../../engine/threads';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import { ThreadModal } from '../dialogs/ThreadModal';

vi.mock('../preview/PreviewButton', () => ({ PreviewButton: () => null }));

const { min, max } = OPERATION_RANGES.thread.clearanceMm;
const M20 = { kind: 'nut', diameterMm: 20, pitchMm: 2.5, lengthMm: 20 } as const;

const accepts = (run: () => unknown) => {
  try {
    run();
    return true;
  } catch {
    return false;
  }
};

describe('Holgura de rosca: un solo rango', () => {
  it.each([min, 0.8, 0.85, max, max + 0.05])('%s mm: diálogo, comando y motor coinciden', async (clearanceMm) => {
    const user = userEvent.setup();
    useKuraStore.setState({ language: 'es' });
    render(<ThreadModal open onClose={() => undefined} />);
    const field = screen.getByLabelText(t('es', 'dialog.thread.clearance'));
    await user.click(field);
    await user.clear(field);
    await user.type(field, `${String(clearanceMm).replace('.', ',')}{Enter}`);
    const allowed = clearanceMm <= max;
    expect(field.getAttribute('aria-invalid') === 'true').toBe(!allowed);
    expect(accepts(() => parseThread({ ...M20, clearanceMm }))).toBe(allowed);
    expect(accepts(() => resolveThreadOptions({ ...M20, clearanceMm }))).toBe(allowed);
  });
});
