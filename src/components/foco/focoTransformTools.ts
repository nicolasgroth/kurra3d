/**
 * @file src/components/foco/focoTransformTools.ts
 * @description Iconos y atajos de ToolRail para las transformaciones de piezas y grupos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { Move, RotateCw, Scale3d } from 'lucide-react';

export const transformTools = {
  translate: { id: 'translate', action: 'move', label: 'rediseno.tool.move', icon: Move, key: 'M' },
  rotate: { id: 'rotate', action: 'rotate', label: 'rediseno.tool.rotate', icon: RotateCw, key: 'R' },
  scale: { id: 'scale', action: 'scale', label: 'rediseno.tool.scale', icon: Scale3d, key: 'S' },
} as const;

export const transformModes = Object.values(transformTools);
