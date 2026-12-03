# Registro de funcionalidades de Kurra Studio

Lista de lo que la app ofrece hoy. Es el alcance que reciben los evaluadores: cada funcionalidad **activa** se puntúa por separado (usabilidad, código, funcionalidad) y luego se da una nota global. Las notas se registran en [EVALUACIONES.md](EVALUACIONES.md).

Estados: **Activa** (disponible al usuario), **Parcial** (existe con límites conocidos), **Planificada** (ver [ROADMAP.md](ROADMAP.md)).

| ID | Funcionalidad | Qué promete | Estado | Código principal |
|---|---|---|---|---|
| F-PROY | Proyectos `.kura` | Nuevo, abrir, guardar y guardar como, conservando escena e historial; formato 6 comprimido (abre los anteriores) con avance del guardado | Activa | `src/project/` |
| F-RECUP | Recuperación local | Autoguardado de borradores y recuperación al reabrir | Activa (web) | `src/project/projectRecovery*` |
| F-IMPORT | Importar STL/3MF/OBJ/PLY | Por diálogo o arrastre, en lote, con un solo deshacer; 3MF con componentes, instancias y posiciones | Activa | `src/engine/io/` |
| F-EXPORT | Exportar 3MF/STL/OBJ/GLB/PLY | Diálogo único, selección o escena, colores por cara en 3MF; un solo 3MF estándar; sección «Laminador» con proyecto de ejemplo para abrir con bandejas, nombres y colores | Parcial: probado en Elegoo Slicer; falta Bambu Studio, OrcaSlicer, PrusaSlicer y Cura | `src/engine/io/` |
| F-TRANSF | Transformar con precisión | Mover, rotar y escalar por gizmo o valores exactos | Activa | `src/components/RightInspector.tsx` |
| F-PRIM | Primitivas | Sólidos básicos con parámetros editables tras crearlos; piezas nuevas en espacio libre | Activa | `src/engine/primitives.ts`, `src/core/scene/` |
| F-BOOL | Booleanas | Unión, diferencia e intersección | Activa | `src/engine/operations.ts` |
| F-CORTE | Corte con uniones | Corte por plano arrastrable con conectores por isla y valores sugeridos según la pieza | Parcial: un plano por vez, uniones no vinculadas | `src/engine/operations.ts`, `cutConnector*.ts` |
| F-HUECO | Ahuecado | Cáscara con espesor | Activa | `src/engine/operations.ts` |
| F-MOLDE | Moldes | 1 pieza, 2 mitades, caja madre, núcleo/cavidad | Activa | `src/engine/molds.ts` |
| F-PROYEC | Texto y SVG sobre superficie | Relieve, grabado o incrustación | Activa | `src/engine/surfaceProjection.ts` |
| F-ROSCA | Roscas ISO M3–M64 | Perno, tuerca y agujero roscado, con paso y holgura según norma | Activa; pareja que enrosca y recipiente con tapa roscada sin evaluar | `src/engine/threads.ts` |
| F-LITO | Litofanía e imagen a silueta | Relieve desde imagen, cortador desde silueta | Activa | `src/engine/generators.ts` |
| F-SEGM | Segmentación estructural | Detectar, colorear y extraer sub-estructuras | Activa | `src/engine/structuralSegmentation.ts` |
| F-PINT | Pintura 3D | Pintar caras para multicolor | Activa | `src/components/Viewport3D.tsx` |
| F-ANAL | Análisis de imprimibilidad | Voladizos, cierre de malla; peso y filamento solo como estimación muy aproximada («≈», depende del slicer, no entra en el puntaje) | Activa | `src/engine/analysis.ts` |
| F-SIMPL | Simplificar y refinar | Reducir o densificar malla | Activa | `src/engine/simplify/` (meshoptimizer; Manifold limpia y verifica), `src/engine/advancedGeometry.ts` |
| F-PATRON | Patrón | Repetir la selección en fila, rejilla o alrededor de un eje, y espejo con plano (por la pieza, la cama o a una distancia) con o sin conservar el original; vista previa fantasma, grupo con nombre, un paso de deshacer, unir en una sola pieza, tope de 500 copias y aviso de solape; `pattern_linear`, `pattern_circular` y `mirror_object` en el bus y el MCP (con `dryRun`) | En revisión: sin evaluar; capturas y recorrido e2e por generar | `src/core/scene/patterns.ts`, `src/store/slices/patternSlice.ts`, `src/components/pattern/` |
| F-ALIN | Alineación | Alinear y apoyar objetos | Activa | `src/engine/alignment.ts` |
| F-UI | Estudio | Temas, densidades, 6 idiomas, paleta de comandos, atajos | Activa | `src/components/`, `src/i18n/` |
| F-MOD | Registro de módulos | Cada funcionalidad declarada como módulo (manifiesto de datos) se apaga y se enciende en Ajustes › Módulos: apagada no aparece en menú, paleta, barra de vista ni atajos, sus comandos responden `module-disabled` y sus herramientas MCP salen de la lista; el estado va en preferencias, nunca en el `.kura`; sin la app, el servidor MCP deja activos los estables y apagados los experimentales (`KURA_MODULES`) | Activa; módulos: Vista de corte y Comprobar encaje (desde el 2-dic); código 87 (30-nov); guía pendiente | `src/core/modules/`, `src/store/modules/`, `src/components/modules/`, `mcp-server/src/modules/` |
| F-CORTE-VISTA | Vista de corte | Módulo `kura.section-view` (botón y tecla X; reemplaza a «Rayos X»): plano horizontal, vertical de frente, vertical de lado o inclinado, con posición, inclinación, giro, invertir lado y centrar en la selección; tapa por contorno calculado, rellena y con borde, huecos vacíos y color por contraste con la pieza; malla abierta solo con contorno y aviso; cuerpos solapados avisados (`overlapping`); resumen por pieza (área, contornos, si cierra). No cambia la geometría ni el `.kura` (solo `sectionPlane`, como antes). Comandos `set_section_view` (exige la app) y `measure_section` (también sin la app) | Activa; funcional 92 (1-dic; primera ronda 84); guía pendiente | `src/engine/section/`, `src/core/modules/sectionView/`, `src/store/modules/sectionView/`, `src/components/modules/sectionView/`, `mcp-server/src/modules/sectionViewTools.ts` |
| F-MSG | Centro de mensajes | Un solo mensaje emergente; iconos de errores, advertencias e información con contador en el pie del visor y panel con el histórico de la sesión por tipo (quitar, «Vaciar», acción vigente operable); los informativos caducan a los 6 s, un mensaje con acción vigente no caduca | Activa | `src/components/ToastCenter.tsx`, `src/store/toastCenter.ts` |
| F-CHAT | Chat IA | Asistente local; Anthropic, OpenAI, Gemini, Ollama y cualquier API compatible con OpenAI | Activa; sin adjuntar imágenes | `src/ai/` |
| F-MCP | Servidor MCP | 76 herramientas para agentes externos sobre el mismo motor de la app | Activa; token obligatorio | `mcp-server/` |
| F-DIVIDIR | Dividir para imprimir | Partir un modelo grande en piezas que caben en la cama, con uniones, nombre por pieza, marcas de pareja grabadas y planos ajustables; exportar un archivo por pieza | Activa; cortes a mano e inclinados experimentales (funcional 74, 30-nov) | `src/engine/split/`, `src/components/split/` |
| F-ARMADO | Vista explosionada y armado | Animación de armado, "Preparar para imprimir" por placas y "Volver a armar" | Activa | `src/components/split/`, `src/core/scene/splitGroups.ts` |
| F-ENCAJE | Comprobar encaje | Bajo pedido (menú Acciones y clic derecho), sin cambiar la escena: choques (volumen) y holguras entre piezas y referencias, con las restas pendientes aplicadas en copia, recomendación por par, resaltado de la zona o la cota en el visor y aviso tras Ajustar a la impresora. Es el módulo `kura.fit-check` (se apaga en Ajustes › Módulos; apagado, nada lo ofrece y `check_fit`/`kura_check_fit` responden `module-disabled`) | Activa; como módulo: funcional 94 y código 86 (2-dic, sin cambio de comportamiento); guía pendiente de la parte de módulo | `src/engine/fitCheck/`, `src/components/fitCheck/`, `src/core/modules/fitCheck/`, `src/store/modules/fitCheck/`, `mcp-server/src/fitCheckTools.ts` |
| F-MULTI | Multimaterial verificado | 3MF comprobado en slicers reales | Planificada | — |
| F-ACERCA | Acerca de | Diálogo con qué es el producto, su sentido, cómo se construyó, autoría, licencia, versión, enlaces y bibliotecas abiertas con su licencia; se abre desde Ajustes, la paleta de comandos y la insignia de versión; el nombre sale de `BRAND` | Activa | `src/components/about/`, `src/i18n/locales/acercaDe.ts` |
| F-ASIS | Asistentes | Crear piezas paso a paso desde recetas (caja con tapa, llavero con texto, placa de enchufe) con formulario generado desde la receta | Activa | `src/components/assistants/`, `src/core/recipes/` |
| F-DRAG | Arrastrar para mover | Arrastrar el objeto seleccionado lo mueve sobre su plano horizontal | Activa | `src/components/viewport/useDragMoveSelected.ts`, `src/core/scene/dragMovePlane.ts` |
| F-IMG3D | Imagen a modelo 3D | Generar malla desde imagen | Planificada | — |

Las notas de cada funcionalidad por ronda están en [EVALUACIONES.md](EVALUACIONES.md).
