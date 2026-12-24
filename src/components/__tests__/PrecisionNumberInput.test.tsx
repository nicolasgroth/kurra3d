/**
 * @file src/components/__tests__/PrecisionNumberInput.test.tsx
 * @description Humo del campo numérico: expresión aritmética, valor inválido marcado y Escape revierte.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { resolveShortcut } from '../../store/keyboardShortcuts';
import { PrecisionNumberInput } from '../PrecisionNumberInput';
import { readShortcutContext } from '../shell/dispatchShortcut';

function setup() {
  const onChange = vi.fn();
  render(<PrecisionNumberInput value={10} onChange={onChange} ariaLabel="Ancho (mm)" suffix="mm" />);
  return { onChange, input: screen.getByLabelText('Ancho (mm)') as HTMLInputElement };
}

describe('PrecisionNumberInput', () => {
  it('evalúa una expresión al confirmar con Enter', async () => {
    const user = userEvent.setup();
    const { onChange, input } = setup();
    await user.click(input);
    await user.clear(input);
    await user.type(input, '10+5*2{Enter}');
    expect(onChange).toHaveBeenCalled();
    expect(onChange.mock.calls.at(-1)?.[0]).toBe(20);
  });

  it('marca un valor inválido sin aplicarlo y Escape restaura el valor previo', async () => {
    const user = userEvent.setup();
    const { onChange, input } = setup();
    await user.click(input);
    await user.clear(input);
    await user.type(input, '*5{Enter}');
    expect(onChange).not.toHaveBeenCalled();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(input.getAttribute('aria-describedby')!)?.textContent).toContain(t('es', 'precision.invalidValue'));
    // Aquí no hay panel ni visor y Enter sale del campo; al volver se conserva el texto inválido y Escape lo descarta.
    // (Solo un número simple completo se aplica en vivo; por eso la prueba no empieza por un dígito.)
    await user.click(input);
    expect(input.value).toBe('*5');
    await user.keyboard('{Escape}');
    expect(input.getAttribute('aria-invalid')).toBeNull();
    expect(input.value).toBe('10');
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('PrecisionNumberInput con grouping (campo ya formateado «500.007»)', () => {
  const mountGrouped = () => {
    const onChange = vi.fn();
    render(<PrecisionNumberInput value={500007} onChange={onChange} precision={0} grouping ariaLabel="Triángulos finales" />);
    return { onChange, input: screen.getByLabelText('Triángulos finales') as HTMLInputElement };
  };

  it('al enfocar desformatea ANTES de seleccionar: el texto completo queda seleccionado y el valor nuevo lo reemplaza', () => {
    const { onChange, input } = mountGrouped();
    expect(input.value).toBe('500.007');
    fireEvent.focus(input);
    expect(input.value).toBe('500007');
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(input.value.length);
    // Lo que hace `fill()`: reemplaza la selección completa con el valor nuevo.
    fireEvent.change(input, { target: { value: '256000' } });
    expect(input.value).toBe('256000');
    expect(onChange).toHaveBeenLastCalledWith(256000);
  });

  it('un cambio directo sobre el campo formateado y sin foco acepta el valor entrante completo', () => {
    const { onChange, input } = mountGrouped();
    fireEvent.change(input, { target: { value: '256000' } });
    expect(onChange).toHaveBeenLastCalledWith(256000);
  });
});

const Stateful: React.FC<{ onChange: (n: number) => void; commitOnBlur?: boolean }> = ({ onChange, commitOnBlur }) => {
  const [v, setV] = useState(10);
  return <PrecisionNumberInput value={v} onChange={(n) => { setV(n); onChange(n); }} ariaLabel="Ancho (mm)" commitOnBlur={commitOnBlur} />;
};

describe('PrecisionNumberInput: Escape de dos tiempos dentro de un panel', () => {
  const mountInPanel = (props: { commitOnBlur?: boolean; panelClass?: string } = {}) => {
    const onChange = vi.fn();
    const outer = vi.fn();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') outer(); };
    document.addEventListener('keydown', onKey);
    const view = render(
      <div className={props.panelClass ?? 'kura-op-panel'}>
        <Stateful onChange={onChange} commitOnBlur={props.commitOnBlur} />
        <button type="button">Otro</button>
      </div>,
    );
    const input = screen.getByLabelText('Ancho (mm)') as HTMLInputElement;
    return { onChange, outer, input, view, off: () => document.removeEventListener('keydown', onKey) };
  };

  it('el primer Escape revierte, deja el foco y el texto seleccionado; el segundo se propaga', async () => {
    const user = userEvent.setup();
    const { onChange, outer, input, off } = mountInPanel();
    await user.click(input);
    await user.clear(input);
    await user.type(input, '7');
    expect(onChange.mock.calls.at(-1)?.[0]).toBe(7);
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('10');
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(2);
    expect(onChange.mock.calls.at(-1)?.[0]).toBe(10);
    expect(outer).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(outer).toHaveBeenCalledTimes(1);
    off();
  });

  it('sin tocar el campo también son dos pulsaciones; editar entremedio reinicia la cuenta', async () => {
    const user = userEvent.setup();
    const { outer, input, off } = mountInPanel();
    await user.click(input);
    await user.keyboard('{Escape}');
    expect(outer).not.toHaveBeenCalled();
    await user.keyboard('{ArrowUp}');
    await user.keyboard('{Escape}');
    expect(outer).not.toHaveBeenCalled();
    expect(input.value).toBe('10');
    await user.keyboard('{Escape}');
    expect(outer).toHaveBeenCalledTimes(1);
    off();
  });

  it('con commitOnBlur el primer Escape descarta lo escrito, mantiene el foco y el blur posterior no queda mudo', async () => {
    const user = userEvent.setup();
    const { onChange, outer, input, off } = mountInPanel({ commitOnBlur: true });
    await user.click(input);
    await user.clear(input);
    await user.type(input, '33');
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('10');
    expect(onChange).not.toHaveBeenCalled();
    expect(outer).not.toHaveBeenCalled();
    // escapedRef no puede quedar activo: lo que se escribe después sí se confirma al salir.
    await user.clear(input);
    await user.type(input, '44');
    await user.tab();
    expect(onChange.mock.calls.at(-1)?.[0]).toBe(44);
    off();
  });

  it('con commitOnBlur el primer Escape también revierte lo que confirmaron las flechas', async () => {
    const user = userEvent.setup();
    const { onChange, outer, input, off } = mountInPanel({ commitOnBlur: true });
    await user.click(input);
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(onChange.mock.calls.at(-1)?.[0]).toBe(12);
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('10');
    expect(onChange.mock.calls.at(-1)?.[0]).toBe(10);
    expect(outer).not.toHaveBeenCalled();
    off();
  });

  it('fuera de un panel conserva el comportamiento anterior: revierte, desenfoca y corta la propagación', async () => {
    const user = userEvent.setup();
    const { outer, input, off } = mountInPanel({ panelClass: 'kura-inspector' });
    await user.click(input);
    await user.keyboard('{Escape}');
    expect(document.activeElement).not.toBe(input);
    expect(outer).not.toHaveBeenCalled();
    off();
  });
});

describe('PrecisionNumberInput: Enter no suelta el foco', () => {
  const Host = ({ wrap, relative = false }: { wrap: string; relative?: boolean }) => {
    const [value, setValue] = React.useState(10);
    return (
      <div className={wrap}>
        <PrecisionNumberInput value={relative ? 0 : value} onChange={(n) => setValue(n)} precision={2} commitOnBlur={relative} ariaLabel="Ancho" />
        <output>{value}</output>
        <button type="button" onClick={() => setValue(33)}>externo</button>
      </div>
    );
  };
  const campo = () => screen.getByLabelText('Ancho') as HTMLInputElement;

  it('en un panel queda en el campo, con el texto seleccionado, y lo siguiente lo reemplaza', async () => {
    const user = userEvent.setup();
    render(<Host wrap="kura-op-panel" />);
    await user.click(campo());
    await user.keyboard('25{Enter}');
    expect(document.activeElement).toBe(campo());
    expect(screen.getByRole('status').textContent).toBe('25');
    expect([campo().selectionStart, campo().selectionEnd]).toEqual([0, 2]);
    await user.keyboard('7{Enter}');
    expect(screen.getByRole('status').textContent).toBe('7');
  });

  it('tras confirmar, un solo Escape llega al panel y un cambio externo se ve en el campo', async () => {
    const user = userEvent.setup();
    const outer = vi.fn();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') outer(); };
    window.addEventListener('keydown', onKey);
    render(<Host wrap="kura-op-panel" />);
    await user.click(campo());
    await user.keyboard('25{Enter}');
    fireEvent.click(screen.getByText('externo'));
    expect(campo().value).toBe('33');
    await user.keyboard('{Escape}');
    expect(outer).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toBe('33');
    window.removeEventListener('keydown', onKey);
  });

  it('un campo relativo vuelve a cero y salir de él no aplica el valor otra vez', async () => {
    const user = userEvent.setup();
    render(<Host wrap="kura-op-panel" relative />);
    await user.click(campo());
    await user.keyboard('5{Enter}');
    expect(screen.getByRole('status').textContent).toBe('5');
    expect(campo().value).toBe('0');
    fireEvent.click(screen.getByText('externo'));
    act(() => campo().blur());
    expect(screen.getByRole('status').textContent).toBe('33');
  });

  it('salir con Tab no redondea lo confirmado, y un texto inválido queda marcado con el foco puesto', async () => {
    const user = userEvent.setup();
    render(<Host wrap="kura-op-panel" />);
    await user.click(campo());
    await user.keyboard('3.1415{Enter}{Tab}');
    expect(screen.getByRole('status').textContent).toBe('3.1415');
    await user.click(campo());
    await user.clear(campo());
    await user.keyboard('*5{Enter}');
    expect(document.activeElement).toBe(campo());
    expect(campo().getAttribute('aria-invalid')).toBe('true');
    expect(campo().hasAttribute('data-confirmed')).toBe(false);
  });

  it('deshacer pasa a la escena solo mientras el valor confirmado no se vuelve a editar', async () => {
    const user = userEvent.setup();
    render(<Host wrap="kura-op-panel" />);
    const undo = () => resolveShortcut({ key: 'z', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false } as KeyboardEvent, readShortcutContext(campo())).action?.type;
    await user.click(campo());
    await user.keyboard('25');
    expect(undo()).toBeUndefined();
    await user.keyboard('{Enter}');
    expect(undo()).toBe('undo');
    await user.keyboard('4');
    expect(undo()).toBeUndefined();
  });

  it('fuera de un panel, el foco pasa al visor', async () => {
    const user = userEvent.setup();
    render(<><div className="kura-viewport-wrap"><canvas tabIndex={0} /></div><Host wrap="kura-context" /></>);
    await user.click(campo());
    await user.keyboard('25{Enter}');
    expect(document.activeElement?.tagName).toBe('CANVAS');
    expect(screen.getByRole('status').textContent).toBe('25');
  });
});

describe('PrecisionNumberInput con followsValue (el panel cambia el valor con el campo enfocado)', () => {
  const Host = ({ follows = true }: { follows?: boolean }) => {
    const [value, setValue] = React.useState(6);
    return (
      <div className="kura-op-panel">
        <PrecisionNumberInput value={value} onChange={(n) => setValue(n)} precision={1} followsValue={follows} ariaLabel="Profundidad" />
        <output>{value}</output>
        <button type="button" onClick={() => setValue(1.6)}>recomendar</button>
      </div>
    );
  };
  const campo = () => screen.getByLabelText('Profundidad') as HTMLInputElement;
  const valor = () => screen.getByRole('status').textContent;
  const recomendar = () => fireEvent.click(screen.getByText('recomendar'));

  it('sin escribir: el campo muestra el valor nuevo, seleccionado, y ni salir ni Escape devuelven el viejo', async () => {
    const user = userEvent.setup();
    render(<Host />);
    await user.click(campo());
    recomendar();
    expect(campo().value).toBe('1,6');
    expect([campo().selectionStart, campo().selectionEnd]).toEqual([0, 3]);
    await user.keyboard('{Escape}');
    expect(valor()).toBe('1.6');
    act(() => campo().blur());
    expect(valor()).toBe('1.6');
    expect(campo().value).toBe('1,6');
  });

  it('lo que se está escribiendo se respeta, aunque todavía no sea un número completo', async () => {
    const user = userEvent.setup();
    render(<Host />);
    await user.click(campo());
    await user.keyboard('3,');
    recomendar();
    expect(campo().value).toBe('3,');
    await user.keyboard('5');
    act(() => campo().blur());
    expect(valor()).toBe('3.5');
  });

  it('un paso con las flechas también cuenta como escribir y Escape lo revierte', async () => {
    const user = userEvent.setup();
    render(<Host />);
    await user.click(campo());
    await user.keyboard('{ArrowUp}');
    expect(valor()).toBe('7');
    await user.keyboard('{Escape}');
    expect(valor()).toBe('6');
  });

  it('sin la opción no cambia nada: el campo enfocado conserva su texto y salir lo confirma', async () => {
    const user = userEvent.setup();
    render(<Host follows={false} />);
    await user.click(campo());
    recomendar();
    expect(campo().value).toBe('6');
    act(() => campo().blur());
    expect(valor()).toBe('6');
  });
});
