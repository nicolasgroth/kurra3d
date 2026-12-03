# Nota de traspaso entre sesiones

Se reescribe al cerrar cada conversación del orquestador (regla 11 de «Control de agentes» en `CLAUDE.md`). Última actualización: 3 de diciembre de 2026, madrugada (Comprobar encaje migrado al registro de módulos; diseño de Dividir por zonas en curso).

## Estado

- El repositorio está en **`main`**. Igual a GitHub. Sin agentes, sin servidores, sin worktrees, sin ramas de trabajo.
- En `main`: `tsc` limpio; 4986 de 4986 pruebas del programa y 241 del servidor MCP en verde (3-dic, al cerrar Comprobar encaje como módulo).
- Cerrado la noche del 2-dic: **Comprobar encaje pasa al registro de módulos (`kura.fit-check`), carril funcional, funcional 94 y código 86** (lote `refactor/modulo-comprobar-encaje`, ya en `main`), en la primera ronda y sin bloqueos duros. Sin cambio de comportamiento encendido. 3 agentes, cerca de 0,7 millones de tokens; la semana nueva quedó en 4 %. Pendiente para subir la nota de código: mover la herramienta MCP y los componentes a las carpetas de módulos y compartir el esquema de `check_fit` (ver `docs/EVALUACIONES.md`, sección del 2-dic, noche). `qa22-ajustes:638` (Pintura) falla a menudo al enlazar `__r3f` en la prueba: no es de este lote.
- Cerrado el 1-dic: **Vista de corte (lote 2 del registro de módulos), carril funcional, 92** (lote `feat/vista-de-corte`, ya en `main`). Primera ronda 84 (30-nov); el autor pidió corregir y reevaluar antes del reinicio de la semana; segunda ronda 92, con el criterio 9 medido con la tarjeta gráfica. Sin bloqueos duros. 4 agentes, cerca de 1,13 millones de tokens; la semana pasó de 93 % a 97 %. Detalle: `docs/EVALUACIONES.md`, sección «30-nov y 1-dic-2026 · Vista de corte».
- Cerrado el 30-nov, tarde: **registro de módulos, lote 1 (carril funcional), código 87** (lote `feat/registro-de-modulos`, ya en `main`). Primera ronda 84, una corrección, segunda 87; sin bloqueos duros. «Rayos X» es el primer módulo (`kura.section-view`), con pestaña Ajustes › Módulos, comando `set_section_view`, herramienta `kura_set_section_view` (exige la app) y código `module-disabled`. 3 agentes, cerca de 0,9 millones de tokens; la semana pasó de 89 % a 93 %. Detalle: `docs/EVALUACIONES.md`, sección del 30-nov «Registro de módulos».
- Cerrado el 30-nov: **cortes a mano, carril funcional → experimental** (lote `fix/dividir-cortes-a-mano-funcional`, ya en `main`). Tres evaluaciones a ciegas: 81, 74 y 74; sin bloqueos duros. Tras las dos rondas permitidas no se itera más (regla 6). Los tres defectos del 27-nov quedaron corregidos; cada evaluador nuevo encontró defectos más profundos que venían de antes. 4 agentes, cerca de 1,07 millones de tokens. Detalle: `docs/EVALUACIONES.md`, sección del 30-nov.
- Cerrado el 29-nov: **Simplificar funcional, 86** (lote `feat/simplificar-meshoptimizer`, motor nuevo con meshoptimizer; siete rondas de motor y tres evaluaciones: 68, 81, 86; 7 agentes, cerca de 1,66 millones de tokens). Usabilidad de Simplificar sigue en 86 (28-nov). Simplificar queda cerrado.
- Cerrado entre el 27 y el 28: centro de mensajes (87), imán, usabilidad de Simplificar (86).
- Bajo el mínimo: **placas 83** (en revisión por decisión del autor).
- La semana de consumo reinicia el 3-dic a las 01:00 UTC (miércoles 2-dic a las 22:00 en Chile). El 30-nov, al cerrar cortes a mano, iba en 87 % usado (Fable 78 %); se reservan 4 puntos.
- 30-nov, mañana: el autor aprobó la forma de trabajo en **dos carriles** y las funcionalidades como **módulos** (`docs/diseno/CARRILES_MODULOS_Y_DIVIDIR.md`). Las reglas ya están en `CLAUDE.md` (sección «Dos carriles», reglas 6 y 9) y en la skill `lote`.
- 30-nov, tarde: el autor aprobó el diseño del **registro de módulos y la Vista de corte** (`docs/diseno/REGISTRO_DE_MODULOS.md`). El lote 1 quedó cerrado esa misma tarde (ver arriba); el lote 2 no se lanzó.
- 30-nov: por decisión del autor, la regla 11 de «Control de agentes» ya no cierra la conversación sola: al pasar de unos 200 mil tokens o al cerrar un lote, el orquestador avisa cuánto cuesta seguir y el autor decide si seguir o partir una nueva.
- Detalle: `docs/EVALUACIONES.md`, sección «28 y 29-nov-2026 · Simplificar funcional con meshoptimizer».

## Acordado con el autor

- **30-nov, dos carriles:** primero se cierra lo funcional (pruebas de geometría, un recorrido principal y una evaluación de `eval-funcional`; sin `eval-usabilidad`, sin guía ni capturas). La interfaz va después, por patrón y no por funcionalidad. Tope de dos rondas de corrección; si no llega, queda como experimental y se sigue.
- **30-nov, módulos:** registro con manifiesto e interruptor en Ajustes; migración gradual. Dividir pasa a tener tres formas (rejilla, a mano, por zonas); en «Por zonas» el corte entre zonas es plano y local.
- **30-nov, registro de módulos y Vista de corte** (`docs/diseno/REGISTRO_DE_MODULOS.md`, sección 9): la tapa del corte se dibuja con el contorno calculado, no en la tarjeta gráfica; Vista de corte reemplaza a «Rayos X» en el mismo botón y la tecla X; la pestaña de Ajustes se llama «Módulos» y la acción vieja «Módulos (sumar o restar)…» se renombra recién en el carril de interfaz.
- Cerrar todo lo abierto antes de cualquier funcionalidad nueva; una funcionalidad a la vez.
- Diseño breve aprobado por él antes de programar, en los lotes que cambian comportamiento.
- Lista de comprobación de usabilidad en cada encargo: foco que vuelve, estado junto al botón de acción, Enter no crea ni destruye, nombres accesibles sin glifos, coma decimal, un solo panel lateral a 1024 px.
- Presupuesto: tope de 6 puntos de la semana por día y máximo 2 agentes a la vez. Si el plan del día termina antes, se le avisa y se sigue con lo siguiente de la cola.
- Análisis de impacto y pruebas afectadas en cada encargo (regla 10). La suite completa de recorridos solo al cierre de versión.
- Centro de mensajes: los iconos se quedan en el pie del visor junto a «Cama:». Aprobó que un mensaje con acción vigente no caduque ni lo desplace un informativo, y que un informativo tampoco desplace a un error o advertencia.
- Los cambios van a `main` y se suben a GitHub por push directo (la protección de `main` no aplica al administrador).
- **Instalador de Windows:** el autor quiere generarlo y probar la app instalada cuando termine el cierre, si alcanza la semana. Es trabajo nuevo: va después de lo abierto.

- **28-nov, tarde (ver `docs/DECISIONES.md`):** el autor confirmó el commit de la regla 11; Simplificar con malla abierta advierte y no bloquea; **cerrar Simplificar primero** (funcional) y después el resto de a poco, partiendo por el lote transversal de foco; el consumo no frena, pero se sigue controlando.
- **Motor de Simplificar (28 y 29-nov):** solo meshoptimizer; Manifold limpia, verifica y hace «Sin pérdida». «Por tolerancia» puede demorar más con tal de hacerlo bien.
- **Indicador de trabajo (29-nov):** el autor pidió una animación o indicador común para todo proceso de más de 3 s (guardar, importar, simplificar y otros). Lote aparte, con diseño breve que él aprueba antes de programar.

## Decisiones que tomó el orquestador y el autor aún no revisó

Se tomaron la madrugada del 28 y el 30-nov para no frenar; todas se pueden revertir:

- Pasaron a advertencia los avisos del motor que piden actuar (lista en `src/store/engineWarningKind.ts`) y «No había espacio libre en la cama». Dudosos: `MESH_WELDED_IMPLICITLY` y `HOLLOW_SELF_INTERSECTING`.
- Tras reparar una malla con un agujero grande queda a la vista la advertencia «Se cerró 1 agujero grande…» y «Malla reparada» va al histórico.
- El emergente crece hasta 480 px (antes 300 fijos).
- Una advertencia sin botón no desplaza a un emergente con acción vigente no transitoria.
- Con un diálogo abierto y sin sitio libre, un error o advertencia se dibuja sobre el velo aunque pise una esquina del diálogo; un informativo queda detrás.
- Las placas creadas al convertir un 3MF se numeran seguidas y no heredan el número del laminador.
- «Repartir» y «Convertir grupos en placas» pasaron a la categoría «Placas» de la paleta.
- Enter con el foco en un botón ya no entra a un grupo.
- `cmd.cat.operations` de la paleta pasó de «Operaciones Manifold 3D» a «Operaciones de forma».
- Simplificar: una tolerancia mayor que la pieza ya no da `MESH_EMPTY`; se usa el mejor peldaño válido (cambia el resultado de `kura_simplify_mesh` en ese caso).
- Simplificar con malla abierta (28-nov, tarde): no se bloquea. El aviso al abrir el panel explica que el motor intentará cerrarla soldando vértices y recomienda «Reparar malla». Bloquear habría cambiado el comportamiento.
- Simplificar (29-nov): el mínimo para ofrecer una versión segura bajó de 10 % a 0,5 % de reducción; el tope de volumen de 25 % no se tocó aunque un evaluador lo encontró permisivo (consulta 2 en `docs/CONSULTAS_PROYECTO.md`). El tope de búsqueda es por intentos (40 + 24) con un tope de seguridad de 15 min: en modelos pesados la versión segura puede tardar varios minutos.
- **Cortes a mano (30-nov, aprobado por el autor):** con espacio en la cara, las espigas, clavijas, colas y tarugos se ubican primero con 2,4 mm de pared al borde (el doble de la mínima) y, si no caben todos, con 1,2 mm; afecta también a la rejilla automática (los imanes no cambian). La calificación de firmeza no mira la pared: en una cara angosta con la mínima justa sigue saliendo «Firme» (bajarla exige un motivo nuevo en `src/types/kura.ts` y `projectSchema.ts`).
- **Cola de milano (30-nov, aprobado por el autor):** sin «cola de milano pasante», o en un plano inclinado, la unión pasa a espiga con el aviso `SPLIT_DOVETAIL_BLIND`; con «pasante» la ranura atraviesa la pieza alta. Antes la ranura siempre era ciega y nunca armaba. Cambia lo que entrega «Cola de milano» por defecto, también en la rejilla automática.
- **Cortes a mano (30-nov, aprobado por el autor):** con validación de armado, un plano inclinado que cruza cortes de otro eje ya no pega por regla todas sus uniones inclinadas; decide el orden de montaje. El aviso previo dice «alguna unión puede quedar para pegar».
- **Registro de módulos (30-nov, lote 1):** `set_section_view` es de escritura (`sectionPlane` se guarda en el proyecto y lo marca modificado; en MCP de solo lectura queda bloqueado) pero no bloquea la escena ni es «destructiva». Sin la app, `KURA_MODULES="id=on|off,…"` cambia los módulos del servidor MCP. Apagar Rayos X cierra también «Ver interior» de Ahuecar si estaba abierto. La compuerta MCP envuelve el `Transport` del SDK. Ctrl+, no abre Ajustes con el foco en el deslizador de altura de Rayos X (visto por el desarrollador; sin revisar si pasa con otros campos).
- **Vista de corte (30-nov y 1-dic, lote 2):** `set_section_view` suma `orientation`, `positionMm`, `tiltDeg` (0–90), `turnDeg` (0–359), `flipped` y `fill`; `heightMm` sigue valiendo para el plano horizontal, y mandarlo junto con `positionMm` u otra orientación es `invalid-params`. `measure_section` (lectura, funciona sin la app) pide `positionMm` y mide por defecto las piezas visibles. La posición horizontal sigue en `sectionPlane.heightMm` (el `.kura` no cambia); orientación, ángulos y tapas viven en un store de sesión que no se reinicia al abrir otro proyecto. La tapa se calcula en el hilo principal 150 ms después de soltar, sin Worker. Relleno con earcut de `THREE.ShapeUtils` (MIT). Se agregó `viewportLayer` al enlace de componentes de módulos (`ModuleViewportLayers.tsx`). «Ver interior» de Ahuecar corta siempre en horizontal. Ronda 1: no cambió qué marca el proyecto como modificado ni cuándo corre el borrador de recuperación (está agrupado y guarda `sectionPlane`); el doble clic en el deslizador lleva el plano al centro de la selección (antes, a 25 mm).
- `mcp-server/src/__tests__/headlessEquivalence.test.ts`: la equivalencia de Simplificar tiene tope de 20 s (tardaba 4,9 s de 5 con la suite en paralelo).
- Simplificar: una desviación real muy chica no se muestra como cero (0,001 mm queda «0,001 mm», excepción a la regla de 2 decimales); un cambio de volumen ínfimo se muestra «menos de 0,1 %».

## Lo que sigue, en orden

**Orden vigente desde el 30-nov** (aprobado por el autor):

A. **Hecho el 30-nov: cortes a mano, carril funcional → experimental (74).** Sin trabajo nuevo salvo pedido del autor. Si se retoma, por peso: (1) en caras inclinadas, apartar los conectores de los otros planos que cortan la pieza (hoy chocan y van a pegar habiendo espacio: 4 de 7 en una caja, 7 de 12 en un cubo inclinado contra 5 de 12 recto); (2) tarugo suelto e imanes en caras inclinadas ponen 1 o ninguno donde la espiga pone 2; (3) `SPLIT_JOINT_NO_CONNECTOR` dice «sin espacio macizo» cuando la causa es choque o falta de fondo; (4) el cruce de planos del mismo eje se mide con la caja y no con la malla (bloqueo falso en una esfera); (5) un encastre de 3,2 mm de un tarugo de Ø8 cuenta como «firme»; (6) en la rejilla de 3 ejes muchas uniones van a pegar por orden de montaje (problema general de Dividir). Pendientes del visor para el carril de interfaz: los planos en Z no se dibujan; con planos que se cruzan desaparecen todos; el detalle por unión dice «pared mínima 1,2 mm» (la regla), no la pared real.

B0. **Hecho: registro de módulos y Vista de corte.** Lote 1 (registro) **cerrado el 30-nov con código 87**. Lote 2, **Vista de corte, cerrado el 1-dic con funcional 92** (primera ronda 84, una corrección; en `main`). Para subir de 92, si el autor lo pide: acotar «Posición» a lo visible y volver al último valor válido ante texto inválido; al cambiar de orientación, no dejar el plano en un hueco entre piezas; área exacta con cuerpos solapados (hoy solo `overlapping`; serviría `polygon-clipping`, MIT); tirón de 200 ms al empezar a arrastrar el modelo pesado. Guía pendiente (solo cambió el nombre del botón en «Primeros pasos»). Lo que dejó el evaluador del lote 1 para subir de 87 (conviene tocarlo en el próximo lote que toque el registro): la tecla y la ayuda de un módulo todavía se anotan a mano en `SINGLE_KEY_SHORTCUTS`, `CONTROL_HELP` y `CORE_SINGLE_KEYS` (anotado en `docs/ARCHITECTURE.md`); el cierre de la vista al apagar el módulo se registra al cargar Ajustes y no al iniciar el store; apagar el módulo cierra también «Ver interior» de Ahuecar y su limpieza depende de un componente montado; `MODULE_HANDLERS` repite lo de `MODULE_BEHAVIORS`; ciclo de importaciones `mcp-server/src/tools.ts` ↔ `modules/`; ninguna prueba fija el orden de Rayos X en la barra y la paleta; `dependentsToDisable` sin uso.

B. **SIGUIENTE, desde el 3-dic**, cada uno con diseño breve aprobado antes de programar: Dividir como módulo y «Por zonas» (edición de zonas y corte local; la detección ya existe en `src/engine/segmentation/`); Detallar (sobre «Refinar»); abrir el carril de interfaz. «Por las partes de la figura» (80) no recibe más trabajo.

**Cola aprobada el 2-dic** (detalle en `docs/DECISIONES.md`; cada lote cierra con `eval-funcional` y `eval-codigo`, mínimo 85 en ambos; de noche rige «Trabajo de noche» de `CLAUDE.md`):

1. **Dividir por zonas**: el diseño se escribe el 2-dic en `docs/diseno/DIVIDIR_POR_ZONAS.md` (sesión `diseno-zonas`, sin commit hasta que el autor lo apruebe). Después, 2 a 4 lotes según ese documento.
2. ~~**Migrar «Comprobar encaje» al registro de módulos**~~: **hecho la noche del 2-dic** (funcional 94, código 86, ya en `main`). La receta corregida, con lo que resultó distinto, está en `docs/diseno/REGISTRO_DE_MODULOS.md` §5; decisiones conservadoras en `docs/CONSULTAS_PROYECTO.md` §4.
3. **Detallar** (sobre «Refinar»): diseño breve y un lote.
4. **Colocación interactiva para módulos**: que una extensión pueda pedir un punto o una cara del modelo. Diseño breve y un lote.
5. **Primeras extensiones propias**, una por lote: tapa, bisagra, alojamiento de interruptor, cajas.
6. **Migraciones de lo existente al registro**, una por lote, como relleno.

### En pausa hasta abrir el carril de interfaz (lista anterior al 30-nov)

1. **Simplificar, usabilidad: cerrado en 86.** Para subir a 90, si el autor lo pide: al cerrar con Esc o «Volver» el foco no vuelve al control que abrió el panel (desde la paleta queda en «Agregar»; desde Geometría, en el otro «Simplificar…» fuera de pantalla); «Escape restaura» no vuelve al valor de partida; el resumen rechaza lo pedido por cerrar agujeros y la versión segura también cierra uno; «Detalle técnico: Not manifold» sin traducir; el campo Tolerancia conserva la coma al cambiar de idioma; el encabezado fijo tapa la casilla de aristas al desplazar; informe de unas 20 líneas en 296 px; el modo no se recuerda entre aperturas (vive en estado local; hay que guardarlo en `RightInspector`).
2. **Indicador de trabajo para procesos de más de 3 s** (pedido del autor el 29-nov). Primero el diseño breve para su aprobación; no se programa antes. Ya existe una barra de avance en guardar y en Simplificar: el diseño debe partir de lo que hay.
2b. **Lote transversal de foco** (ver el patrón al final de esta lista).
2c. **Simplificar, funcional: cerrado en 86.** Para subir a 90, si el autor lo pide: «Por tolerancia» no siempre entrega lo mínimo (la esfera a 0,25 mm responde «sin reducción» y existe un resultado de 452 triángulos con 0,23 mm: probar los candidatos ya medidos bajo la tolerancia); la versión segura es lenta (unos 25 s por intento en 2,4 millones de triángulos; se abarata midiendo con menos puntos durante la bisección y dejando la medición densa para el elegido) y reduce poco en piezas con túneles finos (tinker: 0,3 a 1,5 %); «agujeros pasantes antes» cambia con los colores en una malla sin reparar (124 o 126); con la versión segura aplicada `warnings` no trae `target_not_reached`.
3. **Placas (83), en revisión.** Si el autor la retoma: con «Fuera de volumen» la ficha activa corta su nombre a «Pla…» a 1366 px; el aviso «No cabe en la cama…» queda como columna angosta a 1024 px, tapa la barra de selección y sigue en Armado y Libre; «Solo esta» no encuadra la placa activa tras borrar ni al cambiar de ficha; en fichas compactas el estado es solo icono y su `title` no lo nombra; Tab hace dos paradas por placa; Armado y Libre se ven iguales; convertir en placas no trae «Deshacer» en su mensaje. Las notas de cuatro rondas (84, 80, 84, 83) no convergen con vueltas sueltas: conviene evaluar con dos evaluadores sobre la misma versión.
4. **Centro de mensajes, para subir de 87:** un informativo que va directo al histórico no da señal visible; «…imprime una placa a la vez» sigue como información; la advertencia de orientación mezclada no trae «Reparar malla»; el panel no tiene botón de cierre visible; «Vaciar» sin deshacer. Menor de QA abierto: tras Ctrl+Z de «Convertir en placas» el foco cae a `body`.
5. **Patrones** (83 / 90): dos paneles apilados a 1024 px; glifo «✓» en nombres accesibles.
6. **Asistentes roscados**: tapa roscada (80 / 90) y acople de tubería (82 / 89): estado del ajuste fuera de vista; Enter crea las piezas; `kura_create_pipe_coupling` ignora parámetros desconocidos.
7. **Dividir**: instrucciones de armado (81 / 86, el foco no vuelve), por las partes de la figura (72 / 80), cortes a mano e inclinados (72 / 84).
8. Consulta del autor sobre la barra de avance del guardado (`docs/CONSULTAS_PROYECTO.md`).
9. PR 21 de Playwright (Dependabot): no se toca sin pedido expreso.
10. Instalador de Windows (ver arriba).
11. Deuda anotada: `e2e/qa22-ajustes.spec.ts:663` (Pintura, objeto importado real, variante «arrastre») se corta por tiempo a 150 s también en `main` (30-nov). 107 rutas absolutas `G:/proyectos` en `e2e/`. Seis `innerText()` sobre `simplify-report` sin tope en recorridos (`defectos-n26.spec.ts:204,212`, `qa-simplificar-usabilidad.spec.ts:154`, `qa25d:74`, `qa25f:61`, `qa25h:136`): conviene un `actionTimeout` en `playwright.config.ts`. `capturas-iman.spec.ts:74` sin investigar. El recorrido de tiempos de Simplificar con tinker no se repitió tras subirle el tope a 30 min. El arreglo del imán no se verificó con ratón físico en la app de escritorio ni con escalado de Windows distinto de 100 %.

Patrón que se repite en casi todas las notas bajas: **el foco cae a `body`** cuando desaparece el control que lo tenía. Hay un ayudante para eso (`src/components/toastFocus.ts`: `restoreFocusAfter`, `focusViewer`); un lote transversal de foco rendiría más que corregirlo funcionalidad por funcionalidad.

## Datos prácticos

- Servidor web solo desde el directorio principal: `npx vite --host 127.0.0.1 --port 5189 --strictPort`. Recorridos: `KURA_URL=http://127.0.0.1:5189/ npx playwright test --workers=1 <archivo>`. Cierre: `powershell -NoProfile -File .claude/skills/servidor/procesos.ps1 -Cerrar`. Un solo proceso con navegador a la vez. Reiniciar el servidor al cambiar de rama.
- Los 45 archivos de `e2e/` que usan avisos o placas tardan 1,9 h (365 casos); la lista está en `.eval-tmp/agentes/e2e-cierre-lista.txt`. Una corrida en segundo plano de esa duración termina bien y avisa sola.
- Evaluar antes de la corrida larga de recorridos ahorra tiempo: las notas llegan en 10 min y los recorridos se corren una sola vez sobre el código final.
- Un agente cortado por «token vencido» (401) se reanuda con un mensaje al mismo agente: su trabajo queda intacto en el directorio.
- `npm run docs:capturas` son 42 casos y tarda 11 a 15 min (más que el tope de 10 min de una orden en primer plano: lanzarlo en segundo plano).
- En `e2e/docs/`, el ayudante `captura()` cierra los mensajes antes de la foto; para fotografiar un mensaje se usa `page.screenshot` directo (ver `capturas-mensajes.spec.ts`).
- Los archivos de `e2e/` usan CRLF.
- Un worktree con `node_modules` enlazado no sirve para correr recorridos (403 al cargar el WASM). Con un solo lote en curso, el agente trabaja directo en el directorio principal, en su rama.
- `.eval-tmp/modelos` tiene modelos de terceros: solo lectura, no se copian al repositorio ni se borran.
- Recorridos inestables conocidos: cualquiera puede fallar al cargar con «`window.__s` no existe» (`qa23-arrastrar-asistentes`, `qa22-ajustes`, `qa24-iman:495`, `ux7-encuadre:51`, también en `main`); pasan al repetirlos. `qa22-ajustes:85` tarda unos 162 s con tope de 180 s.
- Referencia de costo: QA de un lote de interfaz 117 k en 3 min; correcciones de interfaz acotadas 146 k en 15 min; evaluación de usabilidad de dos funcionalidades 178 k en 7 min; lote de motor en Opus, 2 a 3 puntos de la semana.
- Un filtro `archivo:línea` de Playwright puede abarcar varias variantes de un caso.
- Un agente que deja tareas de fondo vuelve a enviar su mismo informe cada vez que una termina: no es información nueva.
- Un encargo de motor que mide con modelos reales y corre recorridos largos pasa de 60 min: darle tope de 75 o pedirle que no espere la corrida de recorridos.
- Recorridos de Simplificar: los 11 archivos tardan 24 min (52 casos); `qa25d-simplificar-grande` 18 min y `qa-simplificar-meshopt-tiempos` unos 30 min más. Banco de modelos: `KURA_PERF=1 KURA_MODELS=tinker,tinker-crudo,frieren npx vitest run --project perf src/engine/__tests__/simplifyMeshopt.perf.test.ts > archivo 2>&1` (61 min; nunca con `| tail`, nada pesado en paralelo).
- `docs/MCP.md` se genera desde `mcp-server/dist`: correr `npm run mcp:build` antes de `npm run docs:mcp`.
- Un presupuesto por tiempo en el motor da resultados distintos en Node y en navegador: los topes de búsqueda van por intentos.
- Antes de evaluar un lote, correr todos los recorridos de la funcionalidad, también los de modelos grandes: el de 2,4 millones de triángulos quedó fuera de las primeras corridas y su fallo apareció recién en la ronda 6.
- Un mismo agente de motor reanudado siete veces acumuló 712 k tokens: pasado de unas cuatro rondas conviene un agente nuevo con un resumen.
- El modelo de 2,4 millones de triángulos es `busto_pablo_victor.stl` (2 375 160); `obj_1_tinker.obj.stl` tiene unos 183 k.
- `qa22-ajustes:85` con `llaveros.3mf` (191 objetos) anda al borde de su tope de 180 s en `main` y en cualquier rama: el 30-nov, en dos rondas alternadas, `main` tardó 3,0 y 2,9 min y `feat/vista-de-corte` se pasó una vez y luego tardó 2,8 min. No es una regresión: falla por ruido. Conviene subirle el tope.
- `simplifyMeshopt.test.ts` («la desviación medida queda en o bajo la tolerancia…») puede agotar su tope de 30 s con `npm test` completo; sola pasa.
