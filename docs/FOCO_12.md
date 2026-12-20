<!--
 * @file docs/FOCO_12.md
 * @description Foco 12 · Recuperar ejes, modelos recientes e historial de acciones
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->
# Foco 12 · Recuperar ejes, modelos recientes e historial de acciones

**17 de diciembre de 2026** · Rama local `codex/foco-08` · Continuación de [Foco 11](FOCO_11.md).

## Cómo probar los cambios

En la [vista local de Foco](http://127.0.0.1:5193/?foco=1), importa un modelo y elige una pieza. Clásico sigue siendo el diseño predeterminado de una instalación nueva.

| Control | Resultado esperado |
| --- | --- |
| **M**, **R** o **S** y después **+** o arrastrar un eje | Una marca lateral y una flecha de retorno distinguen los valores modificados. La ayuda muestra el destino y la unidad. |
| Flecha del eje o doble clic en la letra de la pieza | Recupera el valor al seleccionar esa pieza, incluso tras cambiar de unidad, herramienta o inspector. Al elegir otra pieza se establece un nuevo punto de partida. Con escala proporcional los demás ejes mantienen la proporción. |
| Relativo en el inspector completo | Si X pasó de 10 a 15 mm, la flecha prepara −5 mm. **Aplicar** confirma la vuelta a 10 mm. En la ficha rápida rige la preferencia de aplicación automática o manual. El reinicio general de la ficha conserva sus valores de 0 o 100 %. |
| Varias piezas | Sin rótulos, las dos acciones del conjunto y Mover, Rotar y Escalar comparten fila. Con rótulos se reparten en dos filas. **Aplicar** queda junto al título de la operación. Cada flecha recupera un campo del borrador de grupo (0 mm, 90° o 100 %). Para revertir una operación ya aplicada usa Deshacer. |
| Flecha de **Importar** | Permite volver a añadir hasta seis modelos de la sesión, con la colocación elegida. Distingue referencias, conserva materiales MTL de OBJ y admite STL, 3MF, OBJ y PLY. La papelera borra los accesos. Recargar la pestaña o cerrar la aplicación también los borra. |
| **Proyecto** y sus recientes | El historial existente de proyectos .kura permanece independiente. En escritorio puede reabrir directamente una ruta disponible. En web se recuerda el nombre y el selector solicita el archivo. |
| Flecha junto a **Deshacer** | Lista paginada con el paso actual, acciones hechas y deshechas, límites efectivos y nombres de importaciones. Seleccionar un paso salta a ese estado. La lista admite flechas, Inicio, Fin, Av Pág, Re Pág, Intro y Escape. Ctrl+Z sigue retrocediendo un paso. |

## Coordinación

El código y sus pruebas están en `28f9172b`. Se incorporaron a la rama de Foco los documentos de `main` hasta `e5d2f700` en `dac0a0d2`. La aceptación de los criterios de notas de placas no cambia el formato en este lote. Es un trabajo separado de `codex/placas-notas-v8`. Se mantuvieron intactos la copia principal, el motor, `src/project`, `mcp-server`, `CommandPalette.tsx` y `storeTypes.ts` durante este lote.

## Alcance técnico y archivos compartidos

- `App.tsx`, `PrecisionNumberInput.tsx`, `inspector/TransformSection.tsx`, `inspector/RelativeTransformFields.tsx` y `shell/HelpTooltipLayer.tsx` comparten el origen, los gestos y las ayudas de Foco. La referencia son nueve valores en coordenadas internas y el identificador de la pieza. Se respetan las restricciones de edición, rangos y escala.
- `TopBar.tsx`, `shell/HistoryMenu.tsx` y `styles/shellHistory.css` agrupan la flecha con Deshacer. `store/historyLabels.ts` identifica la importación por nombre o cantidad sin añadir una acción repetible ni modificar las instantáneas persistidas.
- `ImportMenuButton.tsx`, `utils/useRecentProjects.ts`, `store/modelIoActions.ts`, `store/modelImportBatch.ts` y `store/slices/ioSlice.ts` publican los orígenes leídos al completar la inserción. `store/recentModelImports.ts` mantiene el acceso de lectura en memoria. No duplica mallas ni escribe su contenido o ruta en el proyecto. Desactivar recientes elimina los accesos de la sesión. Si el archivo se mueve o cambia, la relectura depende del acceso original.
- En `components/viewport`, `useHudBottomHeight.ts` comparte con `floatingBarBridge.ts` la altura ocupada por el pie de Foco. `FloatingBarTracker.tsx` reserva esa zona al colocar las acciones. Se partió de la versión de Claude que ya incluye `df3c35d2`. La comprobación de visibilidad sigue usando el lienzo completo.
- Los componentes, estilos y pruebas específicos viven en `src/components/foco`. Los textos nuevos de `src/i18n/locales/foco.ts` cubren español, inglés, alemán, francés, hindi y chino. Los recorridos modificados son `e2e/foco-grupo.spec.ts`, `e2e/foco-pieza.spec.ts` y `e2e/foco-recientes.spec.ts`.

## Verificación

- `node scripts/comprobar-foco.mjs interfaz` completó TypeScript y 295 pruebas en 25 archivos. Otras 72 pruebas en 10 archivos cubrieron la importación, listas recientes web y nativa simulada, historial y ejes del inspector.
- `npm run build` completó la compilación web y verificó 22 archivos sin ganchos de desarrollo. El empaquetador avisa de módulos externos y paquetes superiores a 500 kB. Algunas pruebas muestran el aviso de Three sobre CommonJS.
- Con `NeroBlackClover_SeparatePlate.3mf` se cargaron 11 piezas. En `Face.stl`, X pasó de −129,358 a −124,358 mm en la ficha rápida. Al recuperar el eje desde el inspector completo se eliminó la marca de cambio. A 1024 × 768 se comprobaron 36 combinaciones de tres vistas, seis idiomas y rótulos activados o desactivados. Las cinco acciones compactas midieron 40 × 40 px y compartieron coordenada vertical tanto agrupadas como separadas.
- Una captura reveló que la barra flotante tapaba «Ajustar a la impresora». Tras reservar el pie, se comprobó que la barra quedaba fuera de esa zona en los seis idiomas en el caso de siete piezas seleccionadas.
- Pasaron los cinco recorridos de Chromium. Se cubrieron espejo, grupo, cambio entre interfaces, pieza y recientes con un solo trabajador. En pantalla de 1024 × 768 y tacto emulado se validaron la fila de cinco controles, la recuperación de un eje del grupo antes de aplicar y la recuperación relativa de una pieza después de aplicar 22 mm. Se comprobó la reimportación de un STL, Ctrl+Z, la vuelta a Inicio desde el historial y el borrado de la lista.

Para repetir los recorridos con el servidor de esta rama ya abierto se puede usar PowerShell.

```powershell
$env:KURA_URL='http://127.0.0.1:5193/?foco=1'
node node_modules/@playwright/test/cli.js test --project chromium --workers=1 --timeout=155000 --output=.eval-tmp/foco12/e2e e2e/foco-grupo.spec.ts e2e/foco-pieza.spec.ts e2e/foco-recientes.spec.ts e2e/foco-espejar.spec.ts e2e/foco-inspector.spec.ts
```

## Modelos grandes

Se midió desde la entrega del archivo al selector o el clic en Recientes hasta dos fotogramas después de actualizar el contador de piezas. El recorrido no incluye buscar el archivo en el disco. Entre cargas se usó Deshacer y se verificó que el contador volviera a cero. La segunda entrada de cada par reutilizó el origen de lectura y quedó una sola entrada por modelo en la lista.

| Entorno | Archivo | Objetos | Triángulos | Selector | Recientes | Mayor intervalo entre cuadros |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Desarrollo | `busto_pablo_victor.stl` | 1 | 2.375.160 | 12,47 s | 11,23 s | 1.825 ms |
| Desarrollo | `pack_fidget_NG.3mf` | 4 | 3.110.226 | 29,58 s | 38,44 s | 1.018 ms |
| Producción web | `busto_pablo_victor.stl` | 1 | 2.375.160 | 8,89 s | 8,78 s | 727 ms |
| Producción web | `pack_fidget_NG.3mf` | 4 | 3.110.226 | 24,40 s | 23,72 s | 301 ms |

Las ocho cargas válidas conservaron los recuentos. Deshacer dejó la escena vacía y en producción tardó entre 242 y 400 ms. Recientes evita volver a buscar el archivo. El importador vuelve a leerlo y procesarlo. Con una muestra por vía y el selector siempre primero no se puede atribuir a Recientes una mejora de velocidad. Las pausas de hasta 727 ms en producción justifican perfilar la entrega de mallas al visor antes de la versión final.

En desarrollo se usó un contexto de navegador para ambos archivos. Para producción se abrió un contexto limpio por archivo, con los recursos de `dist` atendidos por Playwright y el mismo tamaño de ventana de 1280 × 800. Se descartaron los intentos en que el guion de medición no encontró los nombres versionados de los workers. La corrida final verificó el inventario de `dist` y completó cuatro cargas sin incidencias. Los registros locales son `.eval-tmp/foco12/grandes.log` y `.eval-tmp/foco12/dist-completo.log`. No se midió memoria ni se hizo una comparativa controlada con Clásico en este lote.

## QA y evaluación

La revisión independiente detectó dos casos divergentes. En el inspector completo relativo, la flecha solo limpiaba la entrada. Ahora prepara el desplazamiento necesario para recuperar el valor de la selección. El doble clic sobre la letra de una pieza volvía a 0 o 100 %. Ahora usa la misma acción sin redondeo que la flecha. Una segunda revisión confirmó ambos cambios. Cuando el destino excede el rango permitido el botón se desactiva. En ese caso, conviene volver al modo absoluto o a un paso del historial.

La evaluación interna posterior al QA dio **90,8/100**. Funcionalidad 96, usabilidad 90, diseño 92, código 91 y comentarios 85. Los comentarios se evaluaron sobre una muestra. La principal reserva fue el alcance de una sesión de los modelos recientes. Esta valoración orienta al equipo. Los evaluadores del proyecto deciden la incorporación de Foco a la versión.

## Siguiente revisión

- Resuelto en [Foco 13](FOCO_13.md) con copias locales limitadas, control mediante la preferencia de recientes y pruebas de reinicio. Las cifras y los límites de esta página corresponden a Foco 12.
- Verificar el paquete nativo y una pantalla táctil física. El recorrido automatizado usa Chromium y eventos táctiles emulados.
- Las capturas de este lote están en `output/playwright/foco12` y los registros de comprobación en `.eval-tmp/foco12` y `.eval-tmp/foco05`. Son locales y se excluyeron de los commits junto con los modelos. No se dispone de un desglose de consumo por agente.
