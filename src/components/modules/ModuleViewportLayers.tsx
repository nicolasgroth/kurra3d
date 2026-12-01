/**
 * @file src/components/modules/ModuleViewportLayers.tsx
 * @description Lector de las capas del visor de los módulos activos: dentro del Canvas 3D dibuja la `viewportLayer`
 * de cada módulo encendido, en el orden del registro. Al apagar un módulo su capa se desmonta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React from 'react';
import { MODULES, type KuraModuleId } from '../../core/modules/registry';
import { useDisabledModules } from '../../store/modules/moduleStore';
import { MODULE_COMPONENTS } from './moduleComponents';

export const ModuleViewportLayers: React.FC = () => {
  const disabled = useDisabledModules();
  return (
    <>
      {MODULES.filter((m) => !disabled.has(m.id)).map((m) => {
        const Layer = MODULE_COMPONENTS[m.id as KuraModuleId]?.viewportLayer;
        return Layer ? <Layer key={m.id} /> : null;
      })}
    </>
  );
};
