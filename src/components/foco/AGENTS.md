<!--
 * @file src/components/foco/AGENTS.md
 * @description Trabajo en Foco
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->
# Trabajo en Foco

El usuario pidió cuidar la cuota, desarrollar en paralelo sin duplicar el motor, separar desarrollo de QA y evaluar por entregas. Consulta `docs/ENTREGA_FOCO.md`, `docs/FOCO_14.md`, `docs/FOCO_13.md`, `docs/FOCO_12.md`, `docs/FOCO_11.md`, `docs/FOCO_10.md`, `docs/FOCO_09.md`, `docs/FOCO_08.md`, `docs/FOCO_07.md`, `docs/FOCO_06.md`, `docs/FOCO_05.md` y `docs/PLAN_CIERRE_24_DIC.md` antes de abrir tareas. Respeta las instrucciones vigentes de la conversación.

## Presupuesto de trabajo

- Describe cada tarea en cinco datos breves. Indica identificador, objetivo, archivos propios, criterio de aceptación y prueba. Usa el cambio desde el último lote como entrada. Evita reenviar el historial del chat o todo el repositorio.
- Ejecuta compilación, búsqueda y pruebas con herramientas locales. El comando `node scripts/comprobar-foco.mjs interfaz` guarda registros detallados en `.eval-tmp/foco05` y muestra un resumen. Para persistencia usa `placas`. Para cerrar varios cambios juntos usa `integracion`. Son suites dirigidas.
- Si hay dos trabajos independientes, reparte archivos sin solapamiento. Máximo dos desarrolladores simultáneos por defecto. Para una sola tarea pequeña usa un desarrollador. El coordinador puede ser uno de ellos.
- Usa razonamiento bajo para inventario, documentación y pruebas simples. Usa medio para implementar y revisar interacciones. Reserva alto para un fallo reproducible que implique pérdida de datos, versiones de archivo, geometría o historial. Escala solo la tarea bloqueada.
- Usa contextos nuevos y cortos. Pide como salida archivos modificados, prueba, resultado y riesgo pendiente, hasta 150 palabras. Si se agota una sesión, revisa el diff y los resultados existentes antes de encargar más trabajo. No lances reintentos idénticos ni dejes procesos de agentes corriendo en espera.
- Al cerrar un lote pide a un agente independiente QA del cambio y sus dependencias directas. Registra cada incidencia reproducible y comprueba la corrección. Agrupa la regresión general para una versión.
- Tras QA usa otro evaluador para puntuar de 1 a 100 funcionalidad, usabilidad, diseño, código y comentarios con evidencia. Busca 90 o más, controla cada dimensión por separado. Si un mismo objetivo sigue bajo 85 tras cinco iteraciones, documenta la decisión y consúltala con el usuario antes de repetir. Así se evita gastar cuota en ciclos sin avance.
- Deja en el documento de lote el estado, alcance real de pruebas, notas y próximo paso. Si hay métricas de consumo disponibles, anótalas. No estimes tokens a partir del número de agentes.

## Coordinación hasta el 24 de diciembre

- Trabaja en `codex/foco-*` sin cambiar la copia principal. Actualiza la rama de interfaz tras cada lote integrado por Claude. Puertos de Codex 5192, 5193, 5263 y 5290. No intervengas en 5175 ni en el servidor 5189.
- Nicolás pidió mantener una única vista previa de Foco. Reutiliza el servidor actual si sirve la rama correcta. Pasa la URL en `KURA_URL` a Playwright. Antes de sustituirlo comprueba el proceso, su comando y su procedencia. Cierra solo los servidores de Foco iniciados por Codex y comprueba qué puerto queda en escucha. Conserva las pestañas y los datos del usuario.
- Claude entrega primero los cambios de `CommandPalette.tsx`. Toma esa versión desde main y verifica la paleta desde pruebas externas al componente. Mantén mínimo el cruce en `src/store/storeTypes.ts`.
- Los cambios al motor requieren registrar la necesidad y avisar a Nicolás antes de realizarlos. Las notas de placa y el formato v8 ya se incorporaron a través de `main` en `550a4699`. La rama separada de notas está cerrada. Evita alterar `.eval-tmp/modelos` o `src-tauri/target`.
- La entrega se concentra en `codex/foco-08`. A partir del corte del 20 de diciembre solo se aceptan correcciones. Los evaluadores del proyecto determinarán si alcanza 85 para esta versión. La valoración interna orienta el trabajo y no decide la integración.
