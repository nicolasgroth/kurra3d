# Consultas pendientes

Dudas que necesitan al autor. Cada una dice qué se hace mientras tanto, para que nada quede detenido. Las ya resueltas pasan a [DECISIONES.md](DECISIONES.md).

Actualizado el 23 de noviembre de 2026 a las 22:15.

## Abiertas

Actualizado el 3-dic a las 20:10. Lo ya respondido está en `docs/DECISIONES.md`.

### 1. Barra de avance al guardar un proyecto grande
Guardar un proyecto de 478 mil triángulos bajó de unos 4 s a unos 2 s y la barra «Guardando el proyecto…» arranca al inicio. En el navegador de pruebas, que dibuja por software, alcanzó a verse un solo cuadro; falta que confirmes a ojo, en tu equipo, si aparece y avanza.

### 2. Simplificar: topes de la versión segura
Dos valores del motor quedaron a criterio del orquestador y conviene que los revises:
- **Tope de volumen de 25 %.** Un resultado se considera «que estropea la pieza» cuando el volumen cambia más de 25 %. Un evaluador lo encontró permisivo. No se tocó: es la regla que confirmaste el 26-nov. Mientras tanto sigue en 25 %.
- **Mínimo para ofrecer una versión segura: 0,5 % de reducción** (antes 10 %). Se bajó para que un modelo pesado en el que lo pedido se rechaza reciba al menos una reducción chica en vez de nada. Mientras tanto queda en 0,5 %.

### 3. Simplificar por tolerancia en modelos muy pesados
Resuelto el 29-nov-2026 (ronda 7): el presupuesto ya no es por tiempo sino por intentos (40 de la búsqueda principal y 24 de la versión segura, con un tope de seguridad de 15 min). El mismo pedido da el mismo resultado en Node y en el navegador y la monotonía por tolerancia salió exacta en el banco (tinker, tinker crudo, frieren). A cambio, un modelo pesado puede tardar minutos (busto de 2,4 M a 500 mil: 5 min en Node); se puede cancelar.

### 4. Comprobar encaje como módulo: decisiones conservadoras de la noche del 2-dic
La migración (`kura.fit-check`, ya en `main`) se hizo sin ti. Se tomó en cada caso la opción que no cambia comportamiento; revísalas cuando puedas:
- **Archivos que quedaron en su lugar:** `mcp-server/src/fitCheckTools.ts` y `src/components/fitCheck/` no se movieron a las carpetas de módulos (las pruebas existentes los importan por ruta y debían pasar sin editar). Solo `fitCheckCommands.ts` pasó a `src/store/modules/fitCheck/`. La evaluación de código (86) lo anotó como lo que más resta; moverlos es un lote mecánico.
- **«Ver encaje» ofrecido antes de apagar el módulo:** al pulsarlo no abre nada y muestra un aviso informativo con el texto que ya existía («El módulo «Comprobar encaje» está apagado…»), en vez de quitar el botón del aviso. No se agregaron textos.
- **Puntos de extensión genéricos nuevos del registro:** `tip` y `keywords` en las acciones del manifiesto, `isModuleActionEnabled(acción)` para quien ofrece una acción de módulo desde otra funcionalidad, y una guarda en `openActionPanel` y `runAction`.
Mientras tanto, todo queda así.

### 5. Dividir por zonas, lote 1: lo que sigue abierto (3-dic)
El rendimiento quedó resuelto con tu decisión (barrido sobre una malla reducida y topes de 15 s y 25 s; ver `docs/DECISIONES.md`). Queda abierto:
- **¿Un cuerpo suelto se divide en ramas?** Saitama da 13 zonas y la exploración daba 4. No es un defecto: el STL trae 3 cuerpos sueltos de unos 400 mil triángulos (la base, Z 0 a 45 y 27 % del área; el cuerpo, Z 16 a 92 y 45 %; un tercero, Z 12 a 69 y 27,5 %). La exploración solo recorría el cuerpo donde caía la raíz y dejaba los otros dos en el núcleo; ahora cada cuerpo se analiza aparte, como pide el diseño, y da 3, 4 y 6 zonas (con sensibilidad 0,2 son 12 y con 0,3, 11). La pregunta es si un cuerpo que ya está suelto, como la base, debería quedar como una sola zona. Mientras tanto se dividen todos.
- **Calidad con la malla reducida:** en Saitama 2 de las 10 fronteras salen `not-flat` (con la malla completa eran todas `ok`); en el busto el resultado es el mismo. Mientras tanto se aceptan; se puede «Unir» o usar el corte propio en esas fronteras.
- **Decisiones del desarrollador para revisar:** la huella es de la malla en mundo, así que mover el objeto da `ZONES_STALE`; unir zonas que no se tocan da `ZONES_NOT_ADJACENT`; un cuerpo suelto diminuto queda como zona propia (no tiene vecina con quien fundirse); margen de cama por defecto 5 mm. Mientras tanto quedan así. (El `requires: kura.split` que faltaba quedó hecho en el lote 3, el 3-dic: apagar Dividir apaga «Dividir por zonas».)

### 6. Dividir por zonas, lote 2: lo que queda para revisar (3-dic)
El lote 2 cerró el 3-dic, con funcional 88 y código 88. El cuerpo nulo de Saitama se arregló sin usar el respaldo (`docs/EVALUACIONES.md`). Esto queda para que lo revises; no frena nada:
- **Cavidades: Dividir y «Por zonas» no hacen lo mismo.** El Dividir de hoy rellena los huecos cerrados de un modelo ahuecado: `buildBodies` descarta los cuerpos de volumen menor que 1e-6, cavidades incluidas, y avisa `ASSEMBLY_VOLUME_MISMATCH`. «Por zonas» los deja dentro de su pieza. ¿Debería Dividir conservarlos también? Mientras tanto, cada uno sigue como está.
- **Zonas que terminan juntas.** En Saitama, las 13 zonas terminan en 5 piezas, con 8 avisos `ZONES_PIECE_MERGED`, 2 uniones y `ASSEMBLY_BLOCKED`. En el busto, las 3 zonas dan 2 piezas, porque se unió un ciclo. Mientras tanto queda así.
- **Uniones del muñeco.** Con los valores por defecto, las 5 uniones quedan «para pegar» con aviso, porque sus secciones son más delgadas que la pared mínima para conector (8 mm). Con 4 mm, al menos 3 llevan espiga. Mientras tanto se usa la pared mínima de Dividir.
- **Decisión del orquestador: un módulo que escribe en la escena.** El criterio 9 pide un solo deshacer en la app. Para lograrlo, el desarrollador agregó `runSceneWrite` a los manejadores de módulo; es la primera vez que un módulo escribe en la escena. Toca `src/store/modules/moduleBehaviorTypes.ts`, `src/store/commandBus.ts` y `src/store/useKuraStore.ts`. Reusa el bloqueo, el historial y la comprobación de objetos vigentes, y trae su propia prueba.
- **Cuerpos sueltos con ramas propias.** Se cortan: ver la consulta 5.

### 7. La suite completa de pruebas no siempre pasa en este equipo (3-dic)
Medido el 3-dic con `npm test` completo, en esta máquina: 16 hilos y 64 GB (23 GB libres), sin procesos pesados huérfanos.
- **`main` sin el lote 2, tres corridas:**
  - una en verde (278 s);
  - una en que `simplifyMeshopt` («por tolerancia») pasó su tope de 30 s;
  - una en que se cayó un worker (código 3221225477, violación de acceso) en `colorSplitBrush.test.ts`.
- **Rama del lote 2, nueve corridas:** cinco en verde y cuatro con fallas.
  - El caso «por tolerancia» tardó de 25,5 a 45,3 s; corrido solo tarda 22 s.
  - Hubo otra caída del worker, en `thinWallReport.test.ts`.
  - El lote se unió después de una corrida completa en verde sobre el código final, sin otra carga: 5068 pruebas en 309 s.
- Las fallas vienen de la carga, no de la memoria, y ninguna está en archivos del lote.

**Aprobado por el autor el 3-dic: un lote mecánico aparte.** Corre la noche del 3-dic, antes del lote 3 de Dividir por zonas, en la rama `test/suite-estable` (unos 2 puntos con su evaluación de código, tope 3). Solo toca pruebas y la configuración de pruebas, no el código del producto. Criterios fijos:
1. El caso «por tolerancia» de `simplifyMeshopt.test.ts` sigue en `npm test` con todas sus comprobaciones y tarda 15 s o menos (la mitad de su tope) en cada una de las cinco corridas del criterio 3. Si hace falta una malla más liviana, la variante pesada pasa a un `*.perf.test.ts` que no dependa de modelos externos.
2. Las caídas del worker (código 3221225477) se reproducen o se acotan con mediciones, y se corrigen con la configuración de vitest (menos workers, o esos archivos aislados en procesos aparte). El motivo queda escrito junto a la configuración. Ninguna caída en las cinco corridas.
3. `npm test` completo pasa cinco veces seguidas sobre el código final, una tras otra y sin otra carga. La corrida no tarda más de 375 s en promedio (hoy tarda de 278 a 309 s).
4. No se pierde ninguna prueba ni comprobación: el conteo no baja de 5068, salvo las que pasen a `*.perf.test.ts`, listadas una por una.
5. `npx tsc -b`, `npm run mcp:test` y `npm run build` en verde, y el CI usa la misma configuración.

Los márgenes de los criterios 1 y 3 (15 s y 375 s) los fijó el orquestador. El lote se cierra con `eval-codigo` (mínimo 85) y las cinco corridas; `eval-funcional` no corre, porque no cambia nada de lo que hace el usuario. Si la caída resulta ser un defecto del producto, no se arregla en este lote: se anota aquí con la evidencia.

**Resultado del lote, noche del 3-dic: la rama `test/suite-estable` queda sin unir.** La caída no se corrige con la configuración de vitest. Sin evaluación ni serie de cinco corridas, porque no se une.
- **Criterio 1, hecho en la rama.**
  - El caso «por tolerancia» usa un toro de 32 segmentos, con las mismas comprobaciones. Tardó 13,2 s en la corrida completa; antes, 25,3 s.
  - La variante de 64 segmentos pasó a `simplifyMeshoptTolerance.perf.test.ts`: 12,6 s, con umbral de 40 s.
  - Conteo: 5068, igual que antes.
  - La corrida medida tuvo dos diferencias con la configuración de siempre: usó el límite de 8 workers, que después se revirtió, y corrió junto a otra corrida.
- **La caída se reprodujo, en dos formas:**
  - `Worker exited unexpectedly with exit code 3221225477`;
  - `RuntimeError: memory access out of bounds` dentro de `Manifold.refine`, llamado desde `snapToLevel` (`hollowLevelProjection.ts:111`). Ocurrió en el caso «pieza ahuecada curva (esfera r30 con pared 1,2)» de `thinWallReport.test.ts`.
  - Las dos son la misma familia: un acceso fuera de límites en el WASM de Manifold, que a veces sale como excepción y a veces tumba el proceso.
- **Tasas medidas.** El arnés de estrés usa 30 copias de `colorSplitBrush.test.ts` y 30 de `thinWallReport.test.ts`, con dos instancias de vitest a la vez. Cada variante corrió 16 iteraciones, 960 archivos:
  - 15 workers (el valor por defecto, hilos − 1): 2 fallos, una excepción y una caída;
  - 8 workers: 1 caída;
  - las tres fallas fueron en copias de `thinWallReport`.
  - Antes, con los 9 archivos más pesados: 0 fallas en 9 iteraciones con una instancia, y 1 caída en 16 con dos instancias (en `colorSplitBrush`).
- **Memoria**, muestreada cada 5 s con 8 workers y durante la corrida final: máximo 60,5 % comprometida (límite de 81 GB) y mínimo 36 GB físicos libres. Con 15 workers no se midió.
- **Lo que descarta:**
  - La falta de memoria, al menos con 8 workers.
  - Que bajar los workers corrija la caída. La diferencia entre 2 y 1 fallos en 16 iteraciones no es concluyente, y con 8 workers también cae.
  - Que sirva aislar esos archivos: cada archivo ya corre en su propio proceso (`forks`, con aislamiento).
- **Hipótesis, sin medir.** Hay dos hechos:
  - El WASM es determinista dentro de un proceso.
  - En el código del ahuecado no hay ramas que dependan del reloj (revisado).
  - Por eso la variación tendría que venir del lado de JS: del orden de tareas asíncronas, o de que un objeto de Manifold se libere por tiempos o por el recolector. El `manifold.js` de manifold-3d 3.5.5 usa `FinalizationRegistry` de embind, que libera un objeto cuando su manejador de JS deja de alcanzarse.
  - Menos probable: un defecto del motor V8.
  - Puede ser un defecto del producto y no solo de las pruebas.

**Para decidir en la mañana, dos opciones separadas:**
- **(a) Unir solo el criterio 1.** Son dos archivos de prueba en `test/suite-estable` (commit `842a111d`; el límite de workers `c2d858a6` ya se revirtió en `3eb5e92c`), con su evaluación de código. Quita la falla por el tope de 30 s, pero no la caída.
- **(b) Un lote de diagnóstico con `dev-motor`** sobre el acceso fuera de límites en `Manifold.refine`. El arnés, la receta (`RECETA.md`), las salidas de los fallos y el registro de memoria están en `.eval-tmp/suite-estable/`.

**Decidido por el autor el 4-dic («Sí, Manifold primero»): va primero la opción (b), el diagnóstico.** La opción (a) sigue abierta. Lote `fix/manifold-fuera-de-limites`, carril funcional, con `dev-motor` (estimado 75 min, tope 150; unos 2 puntos, tope 3). Los criterios y el límite de «arreglo local» los fijó el orquestador:
1. **Reproducción.** Una receta que reproduce el acceso fuera de límites con una tasa medida (cuántas corridas y cuántos fallos), de preferencia en un solo proceso y sin el arnés completo.
2. **Causa demostrada con mediciones, no por descarte.** Qué llamada, objeto o condición lo produce, con una prueba que distinga entre hipótesis: forzar la condición lo hace fallar y quitarla lo deja sin fallos en un número de corridas que se informa. Dice si explica las dos formas (la excepción en `Manifold.refine` y la caída 3221225477 en `colorSplitBrush`) o cuál queda sin explicar.
3. **Alcance para el usuario.** Si puede ocurrir en la app (web o escritorio) y en qué operaciones, con evidencia, o si solo ocurre en pruebas.
4. **Arreglo, solo si es local.** Local quiere decir: cabe en el código propio del motor, no cambia el resultado de ninguna operación ni una API, y no cambia la versión de `manifold-3d`. Va con una prueba que falla antes y pasa después, si la falla se puede forzar, y con el arnés de estrés sin fallos: 48 iteraciones con 15 workers y dos instancias (la noche del 3-dic hubo 2 fallos en 16), o 16 si además existe la prueba forzada. Si el arreglo no es local, o hay más de un camino razonable, no se programa: se entregan las opciones con sus costos.
5. **Cierre, si cambia código.** `npx tsc -b`, `npm test` (una corrida completa en verde en hasta 3 intentos), `npm run mcp:test` y `npm run build` en verde, y `eval-codigo` sobre el diff con 85 o más. `eval-funcional` corre solo si cambia el resultado de alguna operación.
6. La carpeta `src/engine/__stress__/` no llega a ningún commit.

Mientras el lote no cierre, para unir cualquier otro basta una corrida completa en verde sobre el código final, en hasta 3 intentos y sin otra carga.

### 8. Dividir como módulo (lote 3 de Dividir por zonas): decisiones del desarrollador para revisar (3-dic, noche)
Rama `refactor/dividir-como-modulo`. Se tomó en cada caso la opción que no cambia lo que se ve con los valores por defecto; nada de esto frena el lote:
- **Nombres en Ajustes › Módulos.** Dividir usa su nombre de siempre, «Dividir para imprimir» (`split.open`); «Por las partes de la figura» reutiliza el rótulo de la forma; «Cortes a mano» es un texto nuevo; «Dividir por zonas» conserva su nombre (el criterio 2 dice «Por zonas»). Mientras tanto quedan así.
- **El selector de forma son dos controles, como antes.** «Cómo cortar» se arma desde el registro (rejilla y, encendida, «Por las partes de la figura»; con los valores por defecto muestra una sola opción, «Rejilla pareja», con su ayuda). «Cortes a mano» sigue en su grupo «Automático / A mano», que solo aparece con el módulo encendido: así pasa `e2e/dividir-manual.spec.ts` sin editar. Unificarlos en un solo selector cambia textos y es del carril de interfaz. Mientras tanto queda así.
- **Accesos a Dividir que siguen escritos a mano, con guarda del módulo:** el botón del inspector, el aviso «No cabe en la cama» y la alternativa «Dividir» del diálogo «Ajustar a la impresora» (al elegirla con Dividir apagado, un aviso dice que el módulo está apagado). Ya salen del manifiesto (ronda 1 de corrección): la entrada de la paleta (la de la acción, con sus palabras en el manifiesto), Shift+C (el teclado resuelve la tecla que declara la acción de un módulo activo y la abre como el menú, con algo elegido) y su fila en la ayuda de atajos (`helpLabel`). La tecla de una acción de módulo solo puede ser `Shift+<letra>`, sin chocar con las del núcleo (`CORE_SHIFT_KEYS`) ni con otro módulo: lo valida la paridad. Con Dividir apagado, `fit_to_bed` (bus de la app y servidor MCP sin la app) devuelve la alternativa `split` con `available: false`, `reason: 'moduleDisabled'` y sin `next`. Mientras tanto quedan así.
- **El enlace de una compuerta por parámetro** (`commandOptions`) es una comprobación en cada capa, no código que corra en la app: en la app, `store/modules/__tests__/commandOptionReads.ts` pasa el parámetro por el lector real de `split_for_bed` y exige que cambie el pedido (la paridad pide una entrada por compuerta); en el servidor, que el parámetro exista en el esquema zod de la herramienta. La compuerta misma es genérica (bus y transporte MCP). Las estrategias del planificador son una sola lista (`src/core/bus/splitStrategies.ts`) para el bus, el esquema zod y las vistas de forma. El esquema de `split_for_bed` sigue con dos lectores (bus y zod), como antes del lote. Mientras tanto queda así.
- **Un cambio visible con los valores por defecto (decisión del orquestador, para revisar):** sin nada elegido, la entrada de Dividir en la paleta de comandos ahora aparece no disponible con su motivo, como en el menú, en vez de abrir el panel vacío. Viene de sacar la entrada repetida de la paleta (la pidió la evaluación de código). Mientras tanto queda así.
- **Archivos que no se movieron:** el panel de Dividir y el editor de cortes a mano siguen en `src/components/split/` (los usan muchas pruebas y el panel no es del panel contextual). La vista de cada forma dice cómo se calcula (`compute`: estrategia del planificador o editor de cortes a mano); el editor de cortes a mano es uno solo y el panel lo muestra si alguna forma activa lo pide, así que una segunda forma con editor propio necesitaría que la vista traiga su componente. Mientras tanto quedan así.
