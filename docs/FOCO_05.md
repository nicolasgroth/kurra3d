<!--
 * @file docs/FOCO_05.md
 * @description Kurra Studio · Entrega de Foco para revisión
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->
# Kurra Studio · Entrega de Foco para revisión

**16 de diciembre de 2026** · Corte de interfaz para la decisión del 20 de diciembre. Rama local `codex/foco-05`, creada desde `main` en `27d9a36e`. Sigue el [plan de cierre](PLAN_CIERRE_24_DIC.md). No se ha integrado a main. Los evaluadores del proyecto deciden la entrada con un mínimo de 85.

> Actualización del 16 de diciembre. [Foco 06](FOCO_06.md) continúa esta misma rama con la conservación de borradores al cambiar de diseño, ajustes de rótulos y resultados comparados en modelos reales. La lista de abajo documenta el corte original de F05.

## Qué probar en cinco minutos

En esta copia con dependencias instaladas, ejecutar `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5290 --strictPort`. Una sesión sin preferencias en [la raíz](http://127.0.0.1:5290/) abre Clásico. El selector muestra el diseño de destino y recuerda la preferencia. Para entrar directamente, usar [Foco](http://127.0.0.1:5290/?foco=1) o [Clásico](http://127.0.0.1:5290/?foco=0).

1. Con **Ctrl + O** abrir la muestra local `output/playwright/foco05/Altavoz-S6.kura`, creada con el códec de main. Incluye seis piezas, dos placas y posiciones para armado e impresión. Cambiar de diseño y comprobar que se conserva la selección.
2. Pulsar **M**, desactivar **Aplicar automáticamente**, editar X y pasar a la siguiente pieza con **N**. Editar otro eje. Abrir y cerrar el inspector. **Aplicar (2)** debe añadir un solo paso a Deshacer. **Mayús + N** vuelve a la anterior. **O** abre la lista y **F2** inicia el cambio de nombre.
3. Dejar X fuera de rango y cambiar de pieza. **Revisar** recupera el campo incorrecto. Al faltar, sustituir o bloquear una pieza, el lote completo debe rechazarse. **Cancelar** descarta los valores pendientes. Cambiar de herramienta, unidad, diseño o proyecto puede descartar borradores. Los movimientos directos en el visor se confirman al soltar.
4. Con **R** o **S**, revisar valores absolutos y relativos. En una pieza reflejada, comprobar que los valores de escala son magnitudes y respetan el eje reflejado. En **Placas**, comprobar el origen mostrado en el panel.
5. Probar **Ctrl + K**, **Más**, el inspector con selección múltiple y el regreso a Clásico a 1024 px. Repetir en alemán. En anchos reducidos se accede a etiquetas, comandos, idioma, aspecto, MCP e IA desde **Más**. Las hojas compartidas se conservan hasta 900 px.

## Estado de los pendientes

| ID | Resultado | Alcance |
| --- | --- | --- |
| F04-01 | Cerrado | Borradores manuales por pieza y confirmación por lote. Deshacer único. Control de referencias, rangos, bloqueo, unidad y origen. |
| F04-02 | Cerrado en interfaz | Atajos en la guía, consejo de selección e interfaz de Foco en los seis idiomas. La descripción de placa se evalúa por separado. |
| F04-03 | Cerrado en interfaz | Escala de piezas reflejadas en los tres ejes, proporcional y libre. Utiliza el validador compartido sin modificarlo. |
| F04-04 | Parcial | Paleta compartida, disponibilidad y recorrido en web. Pendientes la matriz de resultados por operación avanzada, tiempos con modelos grandes y escritorio. |
| F05-01 | Separado | La interfaz depende solo del formato de main. Las notas y la imagen v8 se revisan en `codex/placas-notas-v8` (`3df17016`). |
| F05-02 | Cerrado en web | Más espacio en la barra y el pie, avisos sobre la altura de los controles, consejo plegable e inspector sincronizado con la selección múltiple. |

## Archivos compartidos y motivo

| Archivos | Motivo |
| --- | --- |
| `src/App.tsx`, `src/components/TopBar.tsx`, `src/components/SkipLinks.tsx` | Selector opcional, composición de paneles, acceso por teclado y foco visible. Se conserva el visor común. |
| `src/components/shell/dispatchShortcut.ts`, `src/store/keyboardShortcuts.ts`, `src/components/dialogs/ShortcutsModal.tsx`, `src/components/modules/__tests__/moduleParity.test.ts` | Enrutamiento y ayuda de atajos. Mayús + N queda reservado. |
| `src/components/viewport/useDragMoveSelected.ts`, `src/components/viewport/ViewportProTip.tsx` | Plano de movimiento y consejo contextual de navegación. |
| `src/components/shell/HistoryMenu.tsx`, `src/store/historyLabels.ts`, `src/styles/shellHistory.css` | Paginación sin calcular las etiquetas de todo el historial. |
| `src/store/storeTypes.ts` | Solo tres líneas para declarar `setObjectTransforms`. Revisar este punto con el lote 3MF por pieza de Claude. |
| `src/store/slices/selectionSlice.ts` | Conserva orientación en piezas reflejadas y comprueba el lote antes de enviarlo de una vez al historial común. |
| `src/i18n/translations.ts`, `src/i18n/locales/{de,fr,hi,zh}.ts` | Incorporan las cadenas del nuevo diccionario de Foco en las seis columnas. |

El código específico vive en `src/components/foco/`, `src/store/focoLayout.ts`, `src/store/focoSelection.ts` y `src/i18n/locales/foco.ts`. El ejecutor local es `scripts/comprobar-foco.mjs`. **Sin diferencias** en `CommandPalette.tsx`, `src/core`, `src/engine`, `src/project` o `mcp-server` respecto de la base. No se cambia el formato. Claude entrega primero el lote de importación. Tras cada integración, actualizar esta rama desde main y volver a verificar el cruce, sin cambiar la copia de trabajo de Claude.

## QA y resultados

- **Interfaz separada**. `node scripts/comprobar-foco.mjs integracion` aprobó TypeScript y 700 pruebas en 73 archivos. Tras el último ajuste de idiomas, pie y prueba de paridad, `node scripts/comprobar-foco.mjs interfaz` aprobó TypeScript y 265 pruebas en 20 archivos. Es una segunda pasada parcial. Las cifras no se suman. Los registros quedan en `.eval-tmp/foco05/`.
- **Producción**. `npm run build` terminó correctamente. El control de publicación revisó 22 archivos de salida sin encontrar ganchos de desarrollo. Vite advierte que hay fragmentos de más de 500 kB. Chrome registró la advertencia de obsolescencia de `THREE.Clock`. Queda pendiente medir efectos en el tiempo de carga.
- **Paridad de acceso**. Las pruebas comparan entradas, texto, habilitación y motivos en cinco estados de la escena, además de comprobar la apertura o el bloqueo de Corte. En Chrome sobre el mismo proyecto en Armado y con el aro seleccionado, Ctrl + K presentó 112 comandos en cada diseño, en el mismo orden, con los mismos 19 deshabilitados. Es una comprobación de acceso. Los resultados geométricos y de exportación requieren pruebas específicas.
- **Usabilidad en web**. En una sesión nueva arrancó Clásico. Se abrió la muestra con el formato vigente, se pasó de Clásico a Foco y se recuperó el borrador del proyecto. Se recorrieron los seis idiomas a 1024 px. En alemán se corrigió el recorte de Ajustes y se comprobó la apertura del diálogo. QA verificó también el ancho de 912 px. El mensaje de ancho reducido quedó por encima de los controles. Los otros cinco idiomas no recibieron revisión lingüística nativa.
- **Historial**. En Chrome se cambió X de 49 a 51 y de 74 a 75 en dos piezas. Aplicar (2) añadió un paso y Ctrl + Z restauró 49 y 74. Se comprobó que se conserva la selección al alternar diseños. La suite cubre escala reflejada en X, Y y Z y el cambio de unidad.
- **Revisión independiente**. QA señaló la pérdida de borradores al deseleccionar, el uso accidental del último valor válido al cambiar de pieza y el bloqueo de Alt + rueda por alertas ocultas. Se corrigieron y revisaron los tres casos. En navegador también se reprodujo y corrigió la pérdida del primer dígito al pegar. Las comprobaciones del corte anterior con v8 se registran aparte de los resultados de esta rama.

Evidencia local en `output/playwright/foco05/` de esta copia de trabajo. Incluye la muestra, las capturas y `paleta.csv` con el texto accesible y la disponibilidad observada en cada diseño. Los artefactos locales no se distribuyen en la compilación.

## Evaluación interna

| Dimensión | Foco 03 | Foco 05 antes de ajustes | Foco 05 revisado |
| --- | ---: | ---: | ---: |
| Usabilidad | 85 | 86 | 90 |
| Diseño visual | 88 | 88 | 92 |
| Funcionamiento probado | 86 | 90 | 94 |
| Código | 87 | 88 | 92 |
| Comentarios | 92 | 91 | 91 |

Son valoraciones internas de 1 a 100 sobre una muestra, basadas en capturas, revisión de código y QA. El segundo pase incorporó las mejoras de ancho y la prueba independiente del estilo de la paleta. No miden porcentaje de funciones terminadas. Falta la evaluación oficial. No hubo cinco iteraciones de una dimensión bajo 85. Se limitaron los agentes a tareas acotadas y se reutilizó QA para confirmar correcciones. No se dispone de medición de tokens por agente.

## Pendientes para el corte

- [ ] Actualizar desde los lotes que Claude integre antes del 20. Revisar los tres renglones de `storeTypes.ts`, conservar su implementación de la paleta y repetir las suites afectadas. Base comprobada el 16 de diciembre en `27d9a36e`.
- [ ] En ambas interfaces, verificar el resultado de importar, cortar, reparar y exportar con muestras representativas después de los cambios del motor. Medir tiempo de respuesta y memoria con archivos grandes. No hay una comparación de rendimiento entre diseños en esta entrega.
- [ ] Repetir la navegación en escritorio nativo y con teclado en los sistemas objetivo. Verificar pantallas pequeñas, zoom y lectores de pantalla. Se probó la web en Chrome local.
- [ ] Mejorar el descubrimiento de los iconos compactos y evitar descartar borradores al cambiar de herramienta o diseño. Hoy el modo manual se limita a una herramienta, unidad y proyecto.
- [ ] Decisión del equipo el 20 de diciembre. Revisar por separado [el lote de notas](PLAN_CIERRE_24_DIC.md). No integrar las ramas históricas combinadas `codex/foco-03` o `codex/foco-04`. La candidata de interfaz es `codex/foco-05`.
