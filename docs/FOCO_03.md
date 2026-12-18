<!--
 * @file docs/FOCO_03.md
 * @description Kurra Studio · Foco 03
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->
# Kurra Studio · Foco 03

> Registro histórico del prototipo combinado. Para revisar o integrar la interfaz usa [Foco 05](FOCO_05.md). Las notas de placas de esta versión previa quedaron separadas en la rama `codex/placas-notas-v8`.

**16 de diciembre de 2026** · Rama local `codex/foco-03` sobre `50515c1c`. Prototipo integrado con el editor web. La carpeta principal permanece en su rama. La interfaz parte vacía si no hay un proyecto abierto.

## Probar

En una copia con las dependencias instaladas ejecutar `npm run dev -- --host 127.0.0.1 --port 5263 --strictPort`. Abrir [Foco](http://127.0.0.1:5263/?foco=1). Abrir el proyecto de ejemplo **Altavoz-S6.kura** con Ctrl + O. Incluye seis piezas, dos placas y poses de armado y de impresión. Es un ejemplo de interacción, sin certificación de imprimibilidad.

- Usa **Clásico / Foco** para cambiar de presentación. El botón siempre nombra el destino. El visor, proyecto, selección, historial y comandos siguen siendo los mismos. La elección normal se guarda localmente. El enlace con `?foco=1` abre explícitamente Foco.
- **Edición** corresponde a la vista Libre del motor. **Armado** permite separar visualmente las piezas. **Placas** corresponde a Imprimir. Los tres espacios conservan la semántica del editor. El atajo A conserva sus condiciones de disponibilidad.
- **M, R, S** para mover, rotar y escalar una pieza. El panel numérico aplica al confirmar o salir del campo de forma predeterminada. Se puede desactivar **Aplicar automáticamente**. En manual se aplica con Intro o Aplicar y se descarta al cambiar pieza, herramienta o unidad. El visor confirma un arrastre al soltar y permite cancelarlo con Esc. El guardado del archivo es una acción independiente.
- **N / Mayús + N** recorre piezas visibles, incluidas las de grupos. **O** muestra la lista, **F3** busca y **F2** renombra. Alt + rueda recorre las piezas de Foco si no estás editando texto. **Ctrl + K** busca comandos. En macOS se utiliza el modificador de plataforma en los atajos compatibles.
- El reloj junto a deshacer muestra pasos disponibles, posición, capacidad y presupuesto de memoria. Las flechas del menú y Re Pág / Av Pág permiten recorrer bloques de 50 y saltar a un punto. El límite inicial es de 500 pasos, sujeto al presupuesto de memoria y a los ajustes. El proyecto conserva un subconjunto al guardar, de hasta 40 pasos y 64 MB de presupuesto. La lista representa ediciones reversibles y deja fuera clics de cámara y navegación.

## Paridad y límites

| Área | Disponible en Foco 03 | Por cerrar |
| --- | --- | --- |
| Archivo | Importar, Exportar y Proyecto en la cabecera. Apertura, guardado y recuperación pasan por la misma implementación. | Probar exploradores de archivo nativos en Windows, macOS y Linux. |
| Piezas y formas | Escena, agregar, insertables, contexto, selección individual y múltiple, grupos y comandos comunes. | Completar el recorrido comparativo por módulo y con grupos anidados. |
| Precisión | Posición, rotación y escala, campos relativos y absolutos, selector mm/cm/m/in/ft, paso, valores guardados por herramienta, deslizador y ajuste automático opcional. | La edición manual por lote con varios borradores de Foco 02 sigue pendiente. Las piezas espejadas se protegen con escala de solo lectura en el panel rápido. Para selección múltiple se usa el inspector completo. |
| Visor | Arrastre automático por cámara o fijo en XY, XZ o YZ. Alt conserva el gesto vertical del editor. Se conservan encuadre, vistas, sección, herramientas y zoom comunes. | Medir consumo en escenas grandes y ajustar consejos truncados. |
| Placas | Número por orden, nombre y descripción de hasta 500 caracteres, lápiz de edición y deshacer conjunto. El número puede cambiar al borrar una placa anterior. | Las notas largas se abrevian en la tira. El editor de placa permite leerlas completas. |
| Herramientas avanzadas | Inspector completo, menús de acciones, pintura, medición, corte, reparación, módulos, chat, MCP y ajustes por las entradas compartidas. | La presencia del comando no prueba cada operación. Pendiente regresión completa por versión. |
| Presentación | Alternancia en escritorio, iconos y rótulos propios de Foco. Se conserva el sistema de paneles estrechos de Clásico en anchos de hasta 900 px. | Completar el diseño reducido de Foco en pantallas táctiles. Algunos textos nuevos de Foco usan español o inglés. Verificar los otros cuatro idiomas. |

### Qué archivo conserva las notas

- **.kura** es el formato de trabajo recomendado. Con descripciones de placa en la escena, el pasado o el futuro se usa la imagen interna v8 dentro del contenedor comprimido v6. Los archivos anteriores se leen. Una versión de Kurra sin soporte v8 podría no abrir archivos con estas notas. Guardar una copia cuando se pruebe con un proyecto existente.
- **3MF** puede conservar las notas mediante metadatos de Kurra si se exporta la escena completa en un solo archivo y se reimporta en una escena vacía sin placas y sin usar el modo de referencia. Una selección, un filtro de placa, un ZIP por placa o el paso por otros programas pueden perderlas.
- **STL** transporta geometría. No se deben esperar nombres, notas de placas ni historial.

## Control de la entrega

| Tarea | Responsable | Resultado |
| --- | --- | --- |
| F03-01 | Integración | Diseño opcional, navegación, unidades, planos, historial paginado y acceso a los controles comunes. |
| F03-02 | Agente de precisión | Aplicación automática y manual, valores guardados, pruebas de conversión, límites y gestos. |
| F03-03 | Agente de placas | Metadatos editables, formatos, retrocompatibilidad y pruebas. |
| F03-04 | QA independiente | Señaló escala con signo, atajos de archivo dentro de un diálogo, selección en grupos, edición al usar la rueda, cambio de placa durante arrastre, foco de teclado y versión del proyecto. Se aplicaron protecciones y pruebas dirigidas. |
| F03-05 | Validación local | TypeScript correcto. 681 pruebas aprobadas en 68 archivos de integración. Compilación de producción correcta. La revisión final de 1024 px ajustó solo la hoja de estilos. |
| F03-06 | Evaluación independiente | Primera iteración. Usabilidad 85, diseño 88, código 87, comentarios 92, funcionalidad 86. Objetivo 90. Se evaluó este lote mediante dos capturas, lectura parcial del código y evidencia de QA. |

En Chrome se abrió Altavoz-S6.kura, se alternó el diseño con el aro frontal seleccionado y se comprobó la distribución en dos placas. Con un 3MF se editó una nota y se deshizo un movimiento conservando el cambio anterior. Con dos esferas importadas desde STL se exportó y reabrió el 3MF con 2304 triángulos. La consola notificó una deprecación de THREE.Clock sin errores. Esta revisión se hizo en web local.

### Próxima iteración por prioridad

1. **F04-01 · Media.** Retener borradores manuales al cambiar de pieza y aplicar varias piezas en una única transacción. Revalidar objetos borrados, bloqueados o modificados. Verificar deshacer y cancelar sin cambios parciales.
2. **F04-02 · Baja.** Mejorar vista completa de notas y consejos largos. Añadir N, Mayús + N y O al catálogo de ayuda y completar la localización de Foco.
3. **F04-03 · Alta solo para geometría.** Habilitar escala con signo cuando el motor preserve los ejes espejados. Probar reflejos por eje, cambios de unidad y guardado.
4. **F04-04 · Media.** Matriz de paridad por comando, accesibilidad, anchos de pantalla y rendimiento con STL y 3MF grandes. Documentar por separado web y escritorio.

El plan de agentes y gasto está en [la guía del área](../src/components/foco/AGENTS.md). La validación se ejecuta mediante `node scripts/comprobar-foco.mjs interfaz`, `placas` o `integracion`. Los trabajos son locales y finitos, con dos procesos de prueba como máximo y registros en `.eval-tmp/foco03`. Las instrucciones y el número de procesos no imponen cuotas al proveedor de IA.
