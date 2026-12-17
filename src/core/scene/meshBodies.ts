/**
 * @file src/core/scene/meshBodies.ts
 * @description Conteo de cuerpos sueltos (sin cavidades) y de cascos de una malla. La implementación vive en el motor
 * (`src/engine/io/meshBodies.ts`, y la cuenta recordada por malla en `meshBodyCache.ts`) para que el Worker de
 * importación la use sin depender de `core`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

export { countMeshBodies, countMeshShells, MAX_BODY_COUNT_TRIANGLES } from '../../engine/io/meshBodies';
export { cachedMeshBodies, peekMeshBodies, primeMeshBodies } from '../../engine/io/meshBodyCache';
