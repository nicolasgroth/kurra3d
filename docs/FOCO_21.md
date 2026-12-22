<!--
 * @file docs/FOCO_21.md
 * @description Cambio de disposición, ayudas, paneles y continuidad de una operación.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->
# Foco 21 · Cambiar entre Foco y Clásico

21 y 22 de diciembre de 2026 · `codex/foco-21-disposicion` desde `9482fb5b`, actualizada en `4325301d` con J y M de `55157b4d`. Tanda independiente de Foco 19 y 20. Clásico sigue por defecto.

## Qué cambió

- **F-01.** El botón nombra el destino y su ayuda explica las dos disposiciones. La barra de estado y el lector de pantalla indican el modo resultante. Entrar por primera vez muestra una orientación breve que se puede cerrar. Los mensajes se traducen a los seis idiomas.
- **F-02.** El botón muestra F8 junto al título de la ayuda e informa `aria-keyshortcuts="F8"`. M aporta el comando, la paleta, el cuadro de atajos y su ejecución global. La ayuda mantiene el texto común para ambos sentidos. El nombre accesible del botón sigue indicando el destino.
- **F-19.** Al volver a Clásico, si se habían abierto a mano la lista o el inspector, un aviso explica cómo quedarán al regresar a Foco. Los paneles exigidos por una selección, una placa o una herramienta siguen su contexto. Este cambio conserva las reglas de apertura del editor.
- **F-20.** Una prueba de navegador verifica el cambio a Clásico mientras se crea texto 3D. La prueba intercepta únicamente la entrega del resultado del Worker real al editor. Comprueba el estado ocupado y el historial antes y después de cambiar, entrega el resultado y comprueba la malla, un solo paso nuevo y la recuperación de la pieza original al deshacer.

## Límites

El cambio de disposición sigue en `useFocoLayout`. El botón utiliza la capa común de ayudas y el sistema común de avisos. Un aviso previo o una operación en curso tienen prioridad sobre las orientaciones de la interfaz. Si no se puede mostrar la introducción, queda disponible para una activación posterior. La marca local `kurra-foco-intro-seen` contiene únicamente `1` y usa el adaptador de preferencias. Si se bloquea el almacenamiento, el componente recuerda la activación mientras siga montado.

El cambio propio de Foco respeta el mapa de teclado de M. No modifica el motor, los formatos ni los componentes compartidos. Foco 20 conserva su pendiente de integración con K.

## Cómo comprobarlo

1. Partir en Clásico. Con Tab, enfocar Foco y esperar la ayuda. Pulsar Intro y después Espacio. Repetir con F8 en ambos sentidos. Verificar que el foco se mantiene en el botón, la ayuda sigue siendo válida y el anuncio describe la vista actual.
2. En una sesión de prueba nueva, cerrar la orientación inicial y recargar. Alternar otra vez para comprobar que no se repite. A 1024 px, cambiar de idioma y verificar que la barra no desborda.
3. En Foco, abrir la lista con O y el inspector de una pieza. Volver a Clásico y revisar la orientación sobre los paneles. Repetir con un aviso previo y comprobar que conserva la prioridad.
4. Ejecutar `e2e/foco-operacion.spec.ts`. La prueba cubre creación de texto en Chromium. No certifica todas las operaciones ni el ejecutable de Windows.

## Resultados del 21 de diciembre

- Vitest pasó 151/151 pruebas en 22 archivos. Filtros usados `src/components/foco helpTooltip StatusHelpLine repoRules i18n`.
- Chromium pasó 7/7 recorridos en `e2e/foco-inspector.spec.ts`, `e2e/foco-operacion.spec.ts` y `e2e/qa-foco-clasico.spec.ts`. Se comprobaron los seis idiomas a 1024 px, los controles con teclado y los cambios de selección a 1440 px. El servidor temporal liberó 5290.
- `npm run build` pasó con la comprobación de los 22 archivos de producción. Siguen las advertencias de tamaño superior a 500 kB y de compatibilidad del módulo de Manifold en navegador.
- Registros de esta copia en `.eval-tmp/foco21/`. La prueba de texto también pasó con el código de la base antes de cambiar el selector.

## Revisión del 21 de diciembre

El QA independiente detectó que con Tab e Intro la ayuda podía seguir diciendo «Cambiar a Foco» después de activarlo. Se reprodujo en Chromium. La descripción estable de ambas vistas, el destino en el botón y el resultado en el anuncio solucionan el caso también con Espacio. La nueva prueba falló antes y pasó tras el ajuste.

| Evaluación interna | Nota sobre 100 |
| --- | ---: |
| Funcionalidad | 97 |
| Usabilidad | 95 |
| Diseño | 93 |
| Código | 94 |
| Comentarios | 96 |

La verificación de accesibilidad cubre el foco, los nombres, las descripciones y las actualizaciones de la región de estado en el navegador. Queda pendiente escuchar el anuncio con un lector de pantalla real. Los subagentes se separaron por prueba de operación, QA y evaluación. Sin métricas de tokens por tarea. La decisión de integración sigue en el proceso de evaluación a ciegas del proyecto.

## Verificación del 22 de diciembre tras incorporar J y M

El selector de `FocoDesignSwitch.tsx` anuncia la tecla en la ayuda y en `aria-keyshortcuts`. La paleta y Atajos conservan el nombre común de M. El cambio de Foco se limita al botón, la prueba de componente, el recorrido de navegador y esta nota.

- Vitest pasó 237/237 pruebas en 25 archivos. Filtros `src/components/foco paletaDisposicion keyboardShortcuts TopBar repoRules helpTooltip i18n`. Se vio una advertencia de React sobre `act()` en la prueba compartida de `CommandPalette` en `paletaDisposicion.test.tsx`.
- Chromium pasó 7/7 recorridos de los tres archivos anteriores. F8 conservó las dos piezas seleccionadas y el historial. Con el foco en el botón se comprobó la vuelta en ambos sentidos, el estado anunciado y la ayuda. A 1024 px se verificaron el encabezado de ayuda y el atajo accesible en seis idiomas.
- `npm run build` pasó. Se comprobaron los 22 archivos de producción. Continúan los avisos de tamaño del empaquetado. Los registros locales empiezan por `.eval-tmp/foco21/f8-`. El servidor de 5290 se cerró al terminar.
- QA independiente sin bloqueos. Evaluación interna del cambio F-02 sobre 100, con 99 en funcionalidad, 98 en usabilidad, 96 en diseño, 97 en código y 90 en comentarios. Media 96. Si cambia la tecla en M, actualizar también `LAYOUT_SHORTCUT` y repetir la prueba del atajo real.
- Se comprobó Chromium en Windows. Siguen pendientes la comprobación con lector de pantalla y las evaluaciones a ciegas del orquestador.
