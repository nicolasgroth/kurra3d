/**
 * @file src/components/useRepairLeftOpen.ts
 * @description «Reparar malla» ya se probó con esta malla y no la cerró: los paneles que la ofrecen (Corte, Simplificar,
 * Detallar, inspector) lo dicen en vez de volver a proponerla.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { repairLeftOpen } from '../store/repairLeftOpen';
import { useKuraStore } from '../store/useKuraStore';
import type { MeshData } from '../types/kura';

/** `repairLeftOpen` no es estado del store, pero toda reparación termina con un cambio en él (`busyOperation`), y ahí se relee. */
export const useRepairLeftOpen = (mesh: MeshData | undefined): boolean => useKuraStore(() => repairLeftOpen(mesh));
