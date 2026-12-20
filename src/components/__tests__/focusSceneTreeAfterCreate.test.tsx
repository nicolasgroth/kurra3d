/**
 * @file src/components/__tests__/focusSceneTreeAfterCreate.test.tsx
 * @description Crear el cubo de ejemplo con teclado lleva el foco al árbol de escena, al visor si el árbol no está
 * visible, y no se lo quita a un control que ya lo tomó; con el puntero no cambia nada.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useKuraStore } from '../../store/useKuraStore';
import { EmptySceneOverlay } from '../viewport/EmptySceneOverlay';

function addTree(visible: boolean) {
  const tree = document.createElement('div');
  tree.className = 'kura-scene-tree';
  tree.setAttribute('role', 'tree');
  tree.tabIndex = 0;
  if (visible) tree.getClientRects = () => [{}] as unknown as DOMRectList;
  document.body.appendChild(tree);
  return tree;
}
function addViewer() {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'application');
  canvas.tabIndex = 0;
  document.body.appendChild(canvas);
  return canvas;
}

/** Un clic de teclado trae `detail` 0; uno de puntero, 1. */
function press(button: HTMLElement, detail: number) {
  button.focus();
  fireEvent.click(button, { detail });
}

describe('Crear cubo de ejemplo: foco tras crear', () => {
  const createStarterCube = vi.fn(async () => {});
  beforeEach(() => {
    createStarterCube.mockClear();
    useKuraStore.setState({ language: 'es', objects: [], engineReady: true, createStarterCube } as never);
  });
  afterEach(() => { document.body.querySelectorAll('.kura-scene-tree, canvas').forEach((n) => n.remove()); });

  const example = () => screen.getByRole('button', { name: 'Crear cubo de ejemplo' });

  it('con teclado, el foco pasa al árbol de escena aunque se monte después', async () => {
    const { unmount } = render(<EmptySceneOverlay />);
    const btn = example();
    press(btn, 0);
    unmount(); // la tarjeta se va con la pieza creada
    const tree = addTree(true);
    await waitFor(() => expect(document.activeElement).toBe(tree));
  });

  it('con teclado y sin árbol visible, el foco va al visor y nunca al cuerpo', async () => {
    const viewer = addViewer();
    addTree(false);
    const { unmount } = render(<EmptySceneOverlay />);
    press(example(), 0);
    unmount();
    await waitFor(() => expect(document.activeElement).toBe(viewer), { timeout: 2000 });
  });

  it('con teclado no le quita el foco a un control que ya lo tomó', async () => {
    const tree = addTree(true);
    const other = document.createElement('input');
    document.body.appendChild(other);
    const { unmount } = render(<EmptySceneOverlay />);
    press(example(), 0);
    other.focus();
    unmount();
    await new Promise((r) => setTimeout(r, 120));
    expect(document.activeElement).toBe(other);
    expect(document.activeElement).not.toBe(tree);
    other.remove();
  });

  it('con el puntero no mueve el foco', async () => {
    const tree = addTree(true);
    const { unmount } = render(<EmptySceneOverlay />);
    press(example(), 1);
    unmount();
    await new Promise((r) => setTimeout(r, 120));
    expect(document.activeElement).not.toBe(tree);
  });
});
