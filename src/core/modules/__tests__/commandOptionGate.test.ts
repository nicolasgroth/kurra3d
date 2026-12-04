/**
 * @file src/core/modules/__tests__/commandOptionGate.test.ts
 * @description Bordes de la compuerta por parámetro (`disabledOptionOwner`, que usan el bus y el servidor MCP): solo
 * cuenta un parámetro propio, presente y no nulo, y con el valor pedido si la compuerta fija uno; parámetros que no son
 * un objeto plano (arreglo, `null`, texto) no cierran nada; un módulo encendido tampoco.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { disabledOptionOwner } from '../moduleQueries';
import type { ModuleManifest } from '../moduleTypes';

const base = { name: 'split.open', description: 'modules.split.description', version: '0.1.0', status: 'experimental', defaultEnabled: false } as const;
const anyValue: ModuleManifest = { ...base, id: 'test.cuts', contributes: { commandOptions: [{ command: 'cmd', option: 'cuts' }] } };
const oneValue: ModuleManifest = { ...base, id: 'test.natural', contributes: { commandOptions: [{ command: 'cmd', option: 'strategy', value: 'natural' }] } };
const MODULES = [anyValue, oneValue];
const OFF = new Set(['test.cuts', 'test.natural']);
const owner = (params: unknown, command = 'cmd', disabled: ReadonlySet<string> = OFF) => disabledOptionOwner(command, params, disabled, MODULES)?.id;

describe('disabledOptionOwner', () => {
  it('nombra el módulo apagado dueño del parámetro presente', () => {
    expect(owner({ cuts: [{ axis: 'x', positionMm: 0 }] })).toBe('test.cuts');
    expect(owner({ strategy: 'natural' })).toBe('test.natural');
  });

  it('un arreglo vacío como valor sigue siendo el parámetro (cuenta)', () => {
    expect(owner({ cuts: [] })).toBe('test.cuts');
  });

  it('parámetro ausente, `undefined` o `null`: no cierra', () => {
    expect(owner({})).toBeUndefined();
    expect(owner({ cuts: undefined })).toBeUndefined();
    expect(owner({ cuts: null })).toBeUndefined();
    expect(owner({ strategy: null })).toBeUndefined();
  });

  it('con valor fijado, otro valor no cierra', () => {
    expect(owner({ strategy: 'grid' })).toBeUndefined();
    expect(owner({ strategy: 'Natural' })).toBeUndefined();
  });

  it('una propiedad heredada no es un parámetro de la petición', () => {
    expect(owner(Object.create({ cuts: [{ axis: 'x', positionMm: 0 }] }))).toBeUndefined();
    expect(owner(Object.create({ strategy: 'natural' }))).toBeUndefined();
  });

  it('parámetros que no son un objeto plano no cierran nada', () => {
    expect(owner([{ cuts: [] }])).toBeUndefined();
    expect(owner(null)).toBeUndefined();
    expect(owner(undefined)).toBeUndefined();
    expect(owner('cuts')).toBeUndefined();
  });

  it('otro comando, o el módulo encendido, no cierran', () => {
    expect(owner({ cuts: [] }, 'otro')).toBeUndefined();
    expect(owner({ cuts: [] }, 'cmd', new Set(['test.natural']))).toBeUndefined();
  });
});
