/**
 * @file src/components/__tests__/focusTrapReturn.test.tsx
 * @description Foco del lote K: encierro de Tab en el diálogo, grupos de radio y `details`, escalera de retorno,
 * guarda única (control que desaparece o se apaga, clic en vacío) y primer Tab sin foco.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { focusWithRing } from '../shell/focusRing';
import { focusLadder } from '../shell/focusReturn';
import { blockEnterOnRadio, tabStops, wrapTarget } from '../shell/modalFocus';
import { openerNow, useFocusGuard } from '../shell/useFocusGuard';

const byId = (id: string) => document.getElementById(id) as HTMLElement;

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

const DIALOG = `
  <div id="d">
    <button id="close">x</button>
    <input type="radio" name="g" id="r1" /><input type="radio" name="g" id="r2" checked /><input type="radio" name="g" id="r3" />
    <details><summary id="sum">más</summary><button id="hidden-in-details">no</button></details>
    <div style="display:none"><button id="none">no</button></div>
    <button id="off" disabled>no</button>
    <button id="toast" tabindex="-1">aviso</button>
    <button id="last">ok</button>
  </div>`;

describe('encierro del diálogo', () => {
  it('cuenta un tope por grupo de radio y descarta lo oculto, apagado o fuera del orden', () => {
    document.body.innerHTML = DIALOG;
    expect(tabStops(byId('d')).map((el) => el.id)).toEqual(['close', 'r2', 'sum', 'last']);
  });

  it('da la vuelta en los extremos, también desde BODY, y deja al navegador en medio', () => {
    document.body.innerHTML = `${DIALOG}<button id="out">fuera</button>`;
    const d = byId('d');
    expect(wrapTarget(d, byId('last'), false)?.id).toBe('close');
    expect(wrapTarget(d, byId('close'), true)?.id).toBe('last');
    expect(wrapTarget(d, document.body, false)?.id).toBe('close');
    expect(wrapTarget(d, byId('out'), true)?.id).toBe('last');
    expect(wrapTarget(d, byId('r2'), false)).toBeNull();
    // Desde un control fuera del orden (aviso pulsado con ratón) sigue al siguiente del diálogo.
    expect(wrapTarget(d, byId('toast'), false)?.id).toBe('last');
  });

  it('Enter sobre un radio no envía; en un campo de texto sí', () => {
    const radio = document.createElement('input');
    radio.type = 'radio';
    const text = document.createElement('input');
    const prevent = vi.fn();
    blockEnterOnRadio({ key: 'Enter', target: radio, preventDefault: prevent });
    blockEnterOnRadio({ key: 'Enter', target: text, preventDefault: prevent });
    expect(prevent).toHaveBeenCalledTimes(1);
  });
});

describe('escalera de retorno', () => {
  it('quien abrió, el selector propio, el título del panel y el visor, en ese orden', () => {
    document.body.innerHTML = `
      <div class="kura-viewport-wrap"><canvas role="application" tabindex="0"></canvas></div>
      <section class="kura-op-panel" tabindex="-1" id="panel"></section>
      <button id="own">propio</button><button id="origin">abrir</button>`;
    expect(focusLadder({ origin: byId('origin'), selector: '#own' })?.id).toBe('origin');
    (byId('origin') as HTMLButtonElement).disabled = true;
    expect(focusLadder({ origin: byId('origin'), selector: '#own' })?.id).toBe('own');
    byId('own').remove();
    expect(focusLadder({ origin: byId('origin'), selector: '#own' })?.id).toBe('panel');
    expect(document.activeElement).toBe(byId('panel'));
    expect(byId('panel').hasAttribute('data-kura-focus')).toBe(true);
    byId('panel').remove();
    expect(focusLadder({ origin: byId('origin') })?.tagName).toBe('CANVAS');
  });

  it('la marca del anillo se quita al salir', () => {
    document.body.innerHTML = '<button id="a">a</button><button id="b">b</button>';
    focusWithRing(byId('a'));
    expect(byId('a').hasAttribute('data-kura-focus')).toBe(true);
    byId('b').focus();
    expect(byId('a').hasAttribute('data-kura-focus')).toBe(false);
  });
});

function Guard() {
  useFocusGuard();
  return null;
}

const settle = async () => {
  await act(async () => {
    await Promise.resolve();
    vi.advanceTimersByTime(200);
  });
};

describe('guarda del foco', () => {
  const PAGE = `
    <a class="kura-skip-link" href="#x" id="skip">Saltar</a>
    <div class="kura-viewport-wrap"><canvas role="application" tabindex="0"></canvas></div>
    <ul role="listbox" tabindex="0" id="list"><li tabindex="-1" id="row">pieza</li></ul>
    <section class="kura-op-panel" tabindex="-1" id="panel"><button id="apply">Aplicar</button></section>`;

  const mount = () => {
    document.body.innerHTML = PAGE;
    const host = document.createElement('div');
    document.body.append(host);
    render(<Guard />, { container: host });
  };

  it('fila borrada: la lista; botón apagado: el título del panel y vuelve al encenderse', async () => {
    mount();
    byId('row').focus();
    byId('row').remove();
    await settle();
    expect(document.activeElement).toBe(byId('list'));
    const apply = byId('apply') as HTMLButtonElement;
    apply.focus();
    apply.disabled = true;
    await settle();
    expect(document.activeElement).toBe(byId('panel'));
    apply.disabled = false;
    await settle();
    expect(document.activeElement).toBe(apply);
  });

  it('apagado un instante (cálculo corto): el foco vuelve al mismo botón', async () => {
    mount();
    const apply = byId('apply') as HTMLButtonElement;
    apply.focus();
    apply.disabled = true;
    apply.blur();
    await act(async () => {
      await Promise.resolve();
    });
    apply.disabled = false;
    await settle();
    expect(document.activeElement).toBe(apply);
  });

  it('no actúa tras un clic en un área vacía', async () => {
    mount();
    byId('apply').focus();
    fireEvent.pointerDown(document.body);
    byId('apply').blur();
    byId('apply').remove();
    await settle();
    expect(document.activeElement).toBe(document.body);
  });

  it('el primer Tab sin foco llega al enlace de salto', () => {
    mount();
    fireEvent.keyDown(document.body, { key: 'Tab' });
    expect(document.activeElement).toBe(byId('skip'));
  });

  it('tras un clic en un área vacía el Tab lo resuelve el navegador, desde ese punto', () => {
    mount();
    fireEvent.pointerDown(document.body);
    expect(fireEvent.keyDown(document.body, { key: 'Tab' })).toBe(true);
    expect(document.activeElement).toBe(document.body);
  });

  it('un control que se oculta un instante y reaparece antes de la espera recupera el foco (barra flotante)', async () => {
    mount();
    document.body.insertAdjacentHTML('beforeend', '<div id="bar" data-offscreen="false"><button id="dup">Duplicar</button></div>');
    const bar = byId('bar');
    for (let vez = 0; vez < 10; vez += 1) {
      byId('dup').focus();
      // Como el visor: marca la barra fuera de la vista, el navegador suelta el foco y al cuadro siguiente la recoloca.
      bar.dataset.offscreen = 'true';
      bar.style.visibility = 'hidden';
      await Promise.resolve();
      byId('dup').blur();
      bar.dataset.offscreen = 'false';
      bar.style.visibility = '';
      await settle();
      expect(document.activeElement, `vez ${vez + 1}`).toBe(byId('dup'));
    }
  });

  it('soltar el foco a propósito de un control a la vista no lo devuelve', async () => {
    mount();
    document.body.insertAdjacentHTML('beforeend', '<button id="suelto">x</button>');
    byId('suelto').focus();
    byId('suelto').blur();
    byId('suelto').className = 'otro';
    await settle();
    expect(document.activeElement).toBe(document.body);
  });

  it('un menú que se desmonta con el foco dentro lo devuelve a quien lo abrió, no al panel', async () => {
    mount();
    document.body.insertAdjacentHTML('beforeend', '<button id="trigger">Más</button><div role="menu"><button id="item">Exportar</button></div>');
    byId('trigger').focus();
    byId('item').focus();
    byId('item').parentElement!.remove();
    await settle();
    expect(document.activeElement).toBe(byId('trigger'));
  });

  it('el ítem de un menú no es quien abre: lo es el botón del menú', () => {
    mount();
    document.body.insertAdjacentHTML('beforeend', '<button id="trigger">Más</button><div role="menu"><button id="item">Exportar</button></div>');
    byId('trigger').focus();
    byId('item').focus();
    expect(openerNow(null)?.id).toBe('trigger');
    // Con ratón: el clic en el ítem no borra a quien abrió el menú; uno fuera del menú, sí.
    fireEvent.pointerDown(byId('item'));
    byId('item').parentElement!.remove();
    expect(openerNow(null)?.id).toBe('trigger');
    fireEvent.pointerDown(document.body);
    byId('trigger').blur();
    expect(openerNow(null)).toBeNull();
  });
});
