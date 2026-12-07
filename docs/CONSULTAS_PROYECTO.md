# Consultas pendientes

Dudas que necesitan al autor. Cada una dice qué se hace mientras tanto, para que nada quede detenido. Las ya resueltas pasan a [DECISIONES.md](DECISIONES.md).

Actualizado el 23 de noviembre de 2026 a las 22:15.

## Abiertas

Actualizado el 6-dic en la tarde (lo último: sus respuestas sobre las cavidades, en la consulta 6, y sobre Detallar, en la consulta 12). **El autor respondió las 12 consultas el 6-dic**, dictando por voz en la conversación que lanzó al orquestador; esa sesión transmitió sus palabras textuales, con errores de dictado. Cada consulta lleva su respuesta bajo el título y las decisiones están en las filas del 6-dic de `docs/DECISIONES.md`. Donde el autor dijo «decide tú», decidió el orquestador y así queda anotado. Su instrucción general: «mientras yo esté haciendo cosas, o sea, me refiero, esté en otro tema y no te puedo responder las decisiones, trata de avanzar todo lo que puedas sin mí».

| N° | Estado al 6-dic | Qué sigue |
|---|---|---|
| 1 | Cerrada | Nada. Una barra «más animada» se suma al indicador de trabajo, en el carril de interfaz |
| 2 | Respondida | Lote chico para la cola: bajar el tope de volumen de 25 % a 10 % |
| 3 | Cerrada | Nada: estaba resuelta desde el 29-nov |
| 4 | Cerrada, decidió el orquestador | Queda así; mover los archivos es un lote mecánico de relleno |
| 5 | Respondida | Lote para la cola: un cuerpo suelto simple queda como una sola zona |
| 6 | Respondida | Lote para la cola: Dividir conserva el hueco de un modelo ahuecado, como ya hace «Por zonas» |
| 7 | Respondida | El reporte a Manifold no se envía; la opción (a) pasa a la cola; la (e) queda opcional |
| 8 | Cerrada, decidió el orquestador | Queda así |
| 9 | Cerrada, decidió el orquestador | Queda así; el `worker_thread` del servidor MCP va al final de la cola |
| 10 | Respondida | Lote para la cola: reparar lo que la fuente trae mal y, si no se puede, preguntar a la persona |
| 11 | Cerrada | Lo que el autor pide ya lo hace el panel «Por zonas» |
| 12 | Cerrada | Detallar se queda como módulo experimental apagado; no se abre más trabajo sobre él |

Los lotes que nacen de estas respuestas no tienen fecha: entran a la cola y parten cuando se acuerde su plan del día.

### 1. Barra de avance al guardar un proyecto grande
**Cerrada el 6-dic.** El autor: «yo había alcanzado a ver que tenían que guardar proyectos y alcanzaba a aparecer algo. Igual me gustaría más adelante ver la posibilidad de hacerle algo más animado, pero por el momento creo que cumple, así que estamos bien». La barra se da por comprobada. Lo de «más animado» se suma al indicador de trabajo para procesos de más de 3 s, que espera al carril de interfaz.

Guardar un proyecto de 478 mil triángulos bajó de unos 4 s a unos 2 s y la barra «Guardando el proyecto…» arranca al inicio. En el navegador de pruebas, que dibuja por software, alcanzó a verse un solo cuadro; falta que confirmes a ojo, en tu equipo, si aparece y avanza.

### 2. Simplificar: topes de la versión segura
**Respondida el 6-dic.** El autor: «déjalo así tal cual, no hay problema por ahora. Sí, creo que el 25% es mucho, es demasiada libertad. Igual me gustaría ver la posibilidad de bajarlo hasta 10 tal vez, como un tope máximo, porque creo que 10% ya es bastante. Sino que preferiría que lance un error». **Hecho la noche del 6-dic** (lote `fix/simplificar-tope-volumen`, funcional 92 y código 86, en `main`): el tope de volumen es 10 %. Sobre eso, el mecanismo no cambió: se aplica la versión segura útil (también en 10 % o menos) o, si no hay, lo pedido se rechaza; con `onDestructive: "block"` siempre se rechaza. El mínimo de 0,5 % sigue igual. **Para que revises:** los ejemplos de los criterios (esfera y cilindro al 25 %, que con el motor viejo cambiaban −15 % y −16 %) con el motor actual cambian −8,7 % y −7,8 %, así que se siguen aplicando, con aviso. Lo que ahora deja de aplicarse como se pidió es el rango de 11 a 22 % (por ejemplo, la esfera al 15 %, −16 %, recibe la versión segura de 128 triángulos con −8,3 %). Si prefieres que sobre 10 % no se ofrezca la versión segura y solo haya error, es un cambio de mecanismo y se decide aparte. Antes: Lectura del orquestador, no del autor: «error» quiere decir que lo pedido se rechaza, como hoy sobre 25 %; si se sigue ofreciendo la versión segura se fija en los criterios del lote, antes de programar.

Dos valores del motor quedaron a criterio del orquestador y conviene que los revises:
- **Tope de volumen de 25 %.** Un resultado se considera «que estropea la pieza» cuando el volumen cambia más de 25 %. Un evaluador lo encontró permisivo. No se tocó: es la regla que confirmaste el 26-nov. Desde el 6-dic, 10 %.
- **Mínimo para ofrecer una versión segura: 0,5 % de reducción** (antes 10 %). Se bajó para que un modelo pesado en el que lo pedido se rechaza reciba al menos una reducción chica en vez de nada. Mientras tanto queda en 0,5 %.

### 3. Simplificar por tolerancia en modelos muy pesados
**Cerrada el 6-dic.** El autor: «eso ya fue resuelto por lo que entendía yo, así que tal vez la pregunta no debería ir acá». Estaba resuelta desde el 29-nov; queda aquí solo como registro.

Resuelto el 29-nov-2026 (ronda 7): el presupuesto ya no es por tiempo sino por intentos (40 de la búsqueda principal y 24 de la versión segura, con un tope de seguridad de 15 min). El mismo pedido da el mismo resultado en Node y en el navegador y la monotonía por tolerancia salió exacta en el banco (tinker, tinker crudo, frieren). A cambio, un modelo pesado puede tardar minutos (busto de 2,4 M a 500 mil: 5 min en Node); se puede cancelar.

### 4. Comprobar encaje como módulo: decisiones conservadoras de la noche del 2-dic
**Cerrada el 6-dic; decidió el orquestador.** El autor: «Tengo que revisar eso. Pero no toma la decisión tú tranquilo, te apoyo en tu decisión». Decisión del orquestador: las tres cosas quedan como están. Mover la herramienta MCP y los componentes a las carpetas de módulos es un lote mecánico de relleno, sin fecha.

La migración (`kura.fit-check`, ya en `main`) se hizo sin ti. Se tomó en cada caso la opción que no cambia comportamiento; revísalas cuando puedas:
- **Archivos que quedaron en su lugar:** `mcp-server/src/fitCheckTools.ts` y `src/components/fitCheck/` no se movieron a las carpetas de módulos (las pruebas existentes los importan por ruta y debían pasar sin editar). Solo `fitCheckCommands.ts` pasó a `src/store/modules/fitCheck/`. La evaluación de código (86) lo anotó como lo que más resta; moverlos es un lote mecánico.
- **«Ver encaje» ofrecido antes de apagar el módulo:** al pulsarlo no abre nada y muestra un aviso informativo con el texto que ya existía («El módulo «Comprobar encaje» está apagado…»), en vez de quitar el botón del aviso. No se agregaron textos.
- **Puntos de extensión genéricos nuevos del registro:** `tip` y `keywords` en las acciones del manifiesto, `isModuleActionEnabled(acción)` para quien ofrece una acción de módulo desde otra funcionalidad, y una guarda en `openActionPanel` y `runAction`.
Mientras tanto, todo queda así.

### 5. Dividir por zonas, lote 1: lo que sigue abierto (3-dic)
**Respondida el 6-dic.** El autor, sobre los cuerpos sueltos: «si hay cuerpos que ya vienen en modelos sencillos, simples, y no es necesario dividirlos, los dejaré tal cual. […] Por ejemplo, si es la base de una figura, de la base circular, el círculo se puede dejar aparte. Por último, después ese círculo se puede dividir en X partes, de modo que se pueda conectar con las otras, si es que es muy grande». Sobre lo demás: «Déjala así por ahora, ¿ya? Ahí confío en tu criterio. Decide tú».
- **Decisión del autor:** un cuerpo suelto simple, como una base, queda como una sola zona; si es muy grande para la cama, se divide después. Es un cambio de comportamiento: va a la cola como lote de «Por zonas», con criterios fijos antes de programar. Falta una regla medible de qué es «simple»; la propone el orquestador con mediciones en esos criterios. Mientras tanto se dividen todos.
- **Decisión del orquestador:** la calidad con la malla reducida y las decisiones del desarrollador quedan como están.

El rendimiento quedó resuelto con tu decisión (barrido sobre una malla reducida y topes de 15 s y 25 s; ver `docs/DECISIONES.md`). Queda abierto:
- **¿Un cuerpo suelto se divide en ramas?** Saitama da 13 zonas y la exploración daba 4. No es un defecto: el STL trae 3 cuerpos sueltos de unos 400 mil triángulos (la base, Z 0 a 45 y 27 % del área; el cuerpo, Z 16 a 92 y 45 %; un tercero, Z 12 a 69 y 27,5 %). La exploración solo recorría el cuerpo donde caía la raíz y dejaba los otros dos en el núcleo; ahora cada cuerpo se analiza aparte, como pide el diseño, y da 3, 4 y 6 zonas (con sensibilidad 0,2 son 12 y con 0,3, 11). La pregunta es si un cuerpo que ya está suelto, como la base, debería quedar como una sola zona. Mientras tanto se dividen todos.
- **Calidad con la malla reducida:** en Saitama 2 de las 10 fronteras salen `not-flat` (con la malla completa eran todas `ok`); en el busto el resultado es el mismo. Mientras tanto se aceptan; se puede «Unir» o usar el corte propio en esas fronteras.
- **Decisiones del desarrollador para revisar:** la huella es de la malla en mundo, así que mover el objeto da `ZONES_STALE`; unir zonas que no se tocan da `ZONES_NOT_ADJACENT`; un cuerpo suelto diminuto queda como zona propia (no tiene vecina con quien fundirse); margen de cama por defecto 5 mm. Mientras tanto quedan así. (El `requires: kura.split` que faltaba quedó hecho en el lote 3, el 3-dic: apagar Dividir apaga «Dividir por zonas».)

### 6. Dividir por zonas, lote 2: lo que queda para revisar (3-dic)
**Respondida en parte el 6-dic.** El autor, sobre el módulo que escribe en la escena: «Yo reutilizaría el bloqueo, sí. Ahí lo dejo a tu criterio. Si se puede hacer en modo sencillo, hagámoslo de modo sencillo, pero si no, hagamos partes. No habría problema en separarlo en múltiples eventos». Decisión del orquestador: `runSceneWrite` queda como está (un solo deshacer, con el bloqueo y el historial de siempre), y también las zonas que terminan juntas y las uniones del muñeco.

**La pregunta de las cavidades, respondida el 6-dic en la tarde.** Se le preguntó: al dividir un modelo ahuecado, ¿las piezas conservan el hueco, como en «Por zonas», o salen macizas, como hoy en Dividir? (recomendación del orquestador: conservarlo). El autor respondió: «Conservan el hueco». Dividir pasa a conservar el hueco igual que «Por zonas»: es un lote de motor para la cola, sin fecha, con criterios por fijar y aprobar. Mientras no se haga, Dividir sigue como está (rellena el hueco y avisa).

El lote 2 cerró el 3-dic, con funcional 88 y código 88. El cuerpo nulo de Saitama se arregló sin usar el respaldo (`docs/EVALUACIONES.md`). Esto queda para que lo revises; no frena nada:
- **Cavidades: Dividir y «Por zonas» no hacen lo mismo.** El Dividir de hoy rellena los huecos cerrados de un modelo ahuecado: `buildBodies` descarta los cuerpos de volumen menor que 1e-6, cavidades incluidas, y avisa `ASSEMBLY_VOLUME_MISMATCH`. «Por zonas» los deja dentro de su pieza. ¿Debería Dividir conservarlos también? **Respondido el 6-dic: sí, las piezas conservan el hueco** (lote en la cola; hasta entonces, cada uno sigue como está).
- **Zonas que terminan juntas.** En Saitama, las 13 zonas terminan en 5 piezas, con 8 avisos `ZONES_PIECE_MERGED`, 2 uniones y `ASSEMBLY_BLOCKED`. En el busto, las 3 zonas dan 2 piezas, porque se unió un ciclo. Mientras tanto queda así.
- **Uniones del muñeco.** Con los valores por defecto, las 5 uniones quedan «para pegar» con aviso, porque sus secciones son más delgadas que la pared mínima para conector (8 mm). Con 4 mm, al menos 3 llevan espiga. Mientras tanto se usa la pared mínima de Dividir.
- **Decisión del orquestador: un módulo que escribe en la escena.** El criterio 9 pide un solo deshacer en la app. Para lograrlo, el desarrollador agregó `runSceneWrite` a los manejadores de módulo; es la primera vez que un módulo escribe en la escena. Toca `src/store/modules/moduleBehaviorTypes.ts`, `src/store/commandBus.ts` y `src/store/useKuraStore.ts`. Reusa el bloqueo, el historial y la comprobación de objetos vigentes, y trae su propia prueba.
- **Cuerpos sueltos con ramas propias.** Se cortan: ver la consulta 5.

### 7. La suite completa de pruebas no siempre pasa en este equipo (3-dic)
**Respondida el 6-dic.** El autor: «Eso es un detalle. No menor. Hay que revisar las posibilidades de por qué puede estar tirando esos errores. Eso no lo sabría decir. […] Aquí mejor utilizaré tu recomendación. […] Tengo que confesar que mucho de esta parte no lo entiendo, por desgracia». Sobre el reporte a Manifold: «No lo mandamos. Vamos por ahora como está y sigo en tu criterio por ahora».
- **(c) Reporte a Manifold: no se envía** (decisión del autor). El borrador queda en `.eval-tmp/manifold/`, fuera de git.
- **(a) Unir solo el arreglo del caso lento:** decisión del orquestador, con el «vamos con tu recomendación» del autor: sí, como lote chico en la cola (los dos archivos de prueba de `test/suite-estable`, con su evaluación de código). Sin fecha: entra en un plan del día. La rama no se borra hasta entonces. **Cerrada la noche del 6-dic** en el lote `test/suite-caso-lento`, unido a `main` con código 86 (80 en la primera ronda, una corrección): el caso usa un toro de 32 segmentos y tarda 14,7 s en la corrida final de `npm test` (de 14,7 a 21,7 s en cuatro corridas; antes unos 25 s). La variante de 64 segmentos está en `simplifyMeshoptTolerance.perf.test.ts`. El tope del caso en el criterio 3 lo subió el orquestador de 15 s a 20 s durante el lote. La rama `test/suite-estable` sigue sin borrar: se le pregunta al autor. La caída del worker (opción b) sigue abierta.
- **(e) Prueba de memoria del equipo:** queda como algo opcional del autor, sin fecha. No hace falta reiniciar el computador por esto. La falla natural no volvió a aparecer desde el 3-dic.
- Sigue la regla de unir con una corrida completa en verde, en hasta 3 intentos.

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

Mientras la consulta 7 siga abierta, para unir cualquier otro lote basta una corrida completa en verde sobre el código final, en hasta 3 intentos y sin otra carga.

**Resultado del lote, 4-dic en la mañana: diagnosticado, sin arreglo. No se une nada** (la rama no tuvo commits y se borró). Mediciones completas, receta y scripts en `.eval-tmp/manifold/DIAGNOSTICO.md` (fuera de git).
- **Criterio 1, en parte.**
  - La reproducción forzada sale siempre y en un solo proceso, sin vitest: se ahueca la misma esfera y se rechaza el crecimiento de la memoria del WASM. El orquestador la repitió: con 36 y 64 MB falló en `Manifold.refine` y con 90 MB en `warpBatch`; sin límite pasó, con la misma huella de malla.
  - La falla natural **no se reprodujo hoy**: 0 fallos en 26 iteraciones del arnés (15 workers, dos instancias, 1560 archivos) y 0 en 1284 ahuecados con 24 procesos de node a la vez durante 10 min. Anoche fueron 3 en 32; la diferencia no es significativa (p ≈ 0,25).
- **Criterio 2: mecanismo demostrado, pero no la causa de las fallas de anoche.**
  - Si la memoria del WASM no puede crecer durante toda una asignación, el código de Emscripten se traga el error, `malloc` devuelve nulo y Manifold escribe sobre la dirección 0. Sale la misma firma de anoche (`RuntimeError: memory access out of bounds` en `refine`). También aparecen otras salidas según el límite: cuelgue, «Aborted», o `refine` que vuelve **sin error con datos dañados** y falla el paso siguiente. Además, el módulo queda dañado para todas las operaciones siguientes, aunque la memoria vuelva (3 de 3). Un solo rechazo no hace nada: Emscripten reintenta.
  - **No explica lo de anoche:** en 1560 procesos instrumentados ningún crecimiento falló, y la caída con 8 workers de anoche ocurrió con unos 32 GB comprometibles libres.
  - **No explica la caída 3221225477** (`colorSplitBrush`): con memoria limitada, V8 termina con `0x80000003`, nunca con `0xC0000005` (30 corridas forzadas).
  - **Descartado con medición o con el código:**
    - la liberación por `FinalizationRegistry` (esta compilación nunca registra un `Manifold`);
    - un `delete()` doble o adelantado en el ahuecado;
    - el orden asíncrono (el ahuecado es síncrono, de 3 a 17 s contra un tope de 60);
    - la vista de `warpBatch` invalidada (la devolución de llamada es JS puro);
    - un defecto de `refine` según la malla: 616 procesos con registro dan la misma secuencia de punteros, tamaños de memoria y huellas en cada `warpBatch` y `refine`.
  - **Lo que queda, sin medir:** algo bajo el programa. Candidatos:
    - **El equipo.** Hay caídas `0xC0000005` en `rustc` (4), `pwsh` (3), `git`, `explorer` y otros en el visor de eventos de 120 días. La memoria son cuatro módulos de doble rango a 2400 en un Ryzen 1700X, configuración que AMD validó a 1866.
    - **Bitdefender**, que inyecta en los procesos.
    - **V8.** Nota del orquestador: el argumento del determinismo no cubre el cambio de Liftoff a TurboFan del código WASM, que depende de la carga; se podría separar con `--liftoff-only` o `--no-wasm-dynamic-tiering`, pero solo si la falla vuelve a salir.
  - `node.exe` no deja eventos de caída en el visor, así que tampoco hay un módulo culpable registrado.
- **Criterio 3, alcance para el usuario.**
  - **La falla natural** solo se vio en pruebas de este equipo, con 18 a 30 procesos pesados a la vez; nunca en CI ni hoy.
  - **El defecto demostrado sí puede pasar en la app, web y escritorio,** cuando el sistema o el navegador no dan más memoria al WASM. Afecta a toda operación que haga crecer la memoria: Ahuecar, booleanas, Dividir, Dividir por color, Reparar y Simplificar.
    - Puede dar un error, un cuelgue o una malla dañada sin aviso.
    - Después el motor queda inservible hasta recargar: `engineClient.ts` reinicia el Worker solo con `onerror` o al escalar una cancelación, no cuando una tarea responde con error.
    - El módulo del hilo principal y el servidor MCP tienen el mismo problema.
  - No se verificó en el navegador. Que una operación de más de 4 GB de memoria WASM lo active es una inferencia.
- **Criterio 4: sin arreglo, porque hay más de un camino.** Opciones con su costo:
  1. **Reportar a los autores de Manifold** (el arreglo de raíz es suyo: revisar el resultado de `malloc` o compilar con `ABORTING_MALLOC`). El borrador está probado y sin enviar, en `.eval-tmp/manifold/BORRADOR_REPORTE_MANIFOLD.md`. Costo bajo; llegaría en otra versión de `manifold-3d`.
  2. **Descartar el motor tras un error del WASM.** Si una tarea falla con `WebAssembly.RuntimeError` o «Aborted», se termina el Worker y el pedido siguiente usa uno nuevo; en el hilo principal y en el MCP se vuelve a instanciar el módulo. Costo medio: 3 o 4 archivos con pruebas. No cambia resultados, pero no cubre la malla dañada sin aviso.
  3. **Cortar en seco cuando la memoria no puede crecer.** Se envuelve la función de la compilación que hace crecer el heap y se lanza un error de memoria. Evita la malla dañada, pero depende de los nombres minificados de esta compilación. Costo medio-alto.
     - Variante del orquestador, sin medir: envolver `WebAssembly.Memory.prototype.grow` en el Worker antes de instanciar, que es una API estándar, y descartar el resultado y el módulo si algún crecimiento falló durante la operación.
  4. **Reservar memoria al iniciar.** Costo bajo; solo reduce la exposición y sube el consumo de cada instancia.
  - Ninguna corrige la falla natural de las pruebas.
- **Criterios 5 y 6.** No cambió código, así que no hubo suites de cierre ni evaluación; `tsc` y los 11 archivos del área (61 pruebas) quedaron en verde. `src/engine/__stress__/` no llegó a ningún commit y se borró.

**Para decidir:**
- **(c)** Si se envía el reporte a Manifold: lo enviarías tú; el borrador está en inglés.
- **(d)** **Aprobado por el autor el 4-dic («Sí, lánzalo»): se programa la protección del motor.** Lote `fix/motor-memoria-wasm`, carril funcional, con `dev-motor` (unos 3 puntos, tope 4). Camino: la opción 2 con la variante de la opción 3, que no depende de nombres minificados y cubre la malla dañada. Criterios fijos, los que el autor leyó antes de aprobar:
  1. Con el crecimiento de la memoria del WASM rechazado a la fuerza, Ahuecar devuelve un error de memoria claro (texto en los 6 idiomas) y nunca una malla.
  2. Si algún crecimiento falló durante una operación, su resultado se descarta aunque no haya habido error.
  3. Después de ese error, la operación siguiente funciona sin recargar, en la app y en el servidor MCP.
  4. La escena y el historial quedan como estaban antes de la operación fallida.
  5. Con memoria disponible no cambia ningún resultado: las pruebas de geometría pasan sin editarse.
  6. No depende de nombres internos de la compilación de Manifold ni cambia la versión de `manifold-3d`.
  7. Cierra con las suites, un recorrido en navegador con la falla forzada, y `eval-funcional` y `eval-codigo` en 85 o más.
  - Este lote no corrige la falla natural de las pruebas.
  - **Resultado, 4-dic: cerrado y en `main`, funcional 90 y código 87** (funcional 79 en la primera ronda, una corrección). Los siete criterios se cumplen; detalle en `docs/EVALUACIONES.md` (4-dic, protección del motor).
    - Cómo funciona: se envuelve `WebAssembly.Memory.prototype.grow` antes de instanciar Manifold. La memoria del motor se reconoce por la API pública (`warpBatch` entrega una vista del heap), sin nombres internos. Un módulo en el que falló un crecimiento no se vuelve a usar, y toda operación que corrió sobre él responde `ENGINE_OUT_OF_MEMORY` (texto en los 6 idiomas), aunque haya terminado sin error. También se descarta el módulo ante un error fatal del WASM. En la app, el Worker avisa dentro del mismo crecimiento fallido, el cliente lo termina y reencola lo demás en uno nuevo. En el MCP sin la app, la escena vuelve a una instantánea tomada antes de la llamada.
    - Medido: con memoria disponible, 0 crecimientos fallidos en 158 crecimientos (30 procesos de las pruebas de `src/engine` y `src/core`, hasta 173 MB), así que la regla «cualquier rechazo descarta» no da errores falsos. Siete operaciones dan la misma huella que en `main`.
    - **Queda fuera, anotado:** el cuelgue **en proceso**. Sin la app, ahuecar la esfera r30 de 96 segmentos con 48 MB no vuelve (más de 280 s) y el servidor MCP queda bloqueado hasta reiniciarlo. En la app sí se cubre: error a los 20 s. Tampoco se detecta una operación que pida más de unos 4 GiB de heap, porque Emscripten no llega a llamar a `grow`. Ver la consulta 9.
- **(e)** Una prueba que solo puedes hacer tú: correr el arnés de 48 iteraciones con la memoria a velocidad JEDEC (2133 o 1866) en la BIOS, o pasar MemTest86. Separaría si la falla natural viene del equipo.

La opción **(a)** sigue abierta. Mientras tanto rige la regla de unir con una corrida completa en verde, en hasta 3 intentos.

### 8. Dividir como módulo (lote 3 de Dividir por zonas): decisiones del desarrollador para revisar (3-dic, noche)
**Cerrada el 6-dic; decidió el orquestador.** El autor: «yo creo que está bien por ahora lo que estás implementando. Así que sigue con tu criterio. Nuevamente, toma tú la decisión ahí mismo». Decisión del orquestador: todo queda como está. Unificar el selector de forma sigue siendo del carril de interfaz.

Rama `refactor/dividir-como-modulo`. Se tomó en cada caso la opción que no cambia lo que se ve con los valores por defecto; nada de esto frena el lote:
- **Nombres en Ajustes › Módulos.** Dividir usa su nombre de siempre, «Dividir para imprimir» (`split.open`); «Por las partes de la figura» reutiliza el rótulo de la forma; «Cortes a mano» es un texto nuevo; «Dividir por zonas» conserva su nombre (el criterio 2 dice «Por zonas»). Mientras tanto quedan así.
- **El selector de forma son dos controles, como antes.** «Cómo cortar» se arma desde el registro (rejilla y, encendida, «Por las partes de la figura»; con los valores por defecto muestra una sola opción, «Rejilla pareja», con su ayuda). «Cortes a mano» sigue en su grupo «Automático / A mano», que solo aparece con el módulo encendido: así pasa `e2e/dividir-manual.spec.ts` sin editar. Unificarlos en un solo selector cambia textos y es del carril de interfaz. Mientras tanto queda así.
- **Accesos a Dividir que siguen escritos a mano, con guarda del módulo:** el botón del inspector, el aviso «No cabe en la cama» y la alternativa «Dividir» del diálogo «Ajustar a la impresora» (al elegirla con Dividir apagado, un aviso dice que el módulo está apagado). Ya salen del manifiesto (ronda 1 de corrección): la entrada de la paleta (la de la acción, con sus palabras en el manifiesto), Shift+C (el teclado resuelve la tecla que declara la acción de un módulo activo y la abre como el menú, con algo elegido) y su fila en la ayuda de atajos (`helpLabel`). La tecla de una acción de módulo solo puede ser `Shift+<letra>`, sin chocar con las del núcleo (`CORE_SHIFT_KEYS`) ni con otro módulo: lo valida la paridad. Con Dividir apagado, `fit_to_bed` (bus de la app y servidor MCP sin la app) devuelve la alternativa `split` con `available: false`, `reason: 'moduleDisabled'` y sin `next`. Mientras tanto quedan así.
- **El enlace de una compuerta por parámetro** (`commandOptions`) es una comprobación en cada capa, no código que corra en la app: en la app, `store/modules/__tests__/commandOptionReads.ts` pasa el parámetro por el lector real de `split_for_bed` y exige que cambie el pedido (la paridad pide una entrada por compuerta); en el servidor, que el parámetro exista en el esquema zod de la herramienta. La compuerta misma es genérica (bus y transporte MCP). Las estrategias del planificador son una sola lista (`src/core/bus/splitStrategies.ts`) para el bus, el esquema zod y las vistas de forma. El esquema de `split_for_bed` sigue con dos lectores (bus y zod), como antes del lote. Mientras tanto queda así.
- **Un cambio visible con los valores por defecto (decisión del orquestador, para revisar):** sin nada elegido, la entrada de Dividir en la paleta de comandos ahora aparece no disponible con su motivo, como en el menú, en vez de abrir el panel vacío. Viene de sacar la entrada repetida de la paleta (la pidió la evaluación de código). Mientras tanto queda así.
- **Archivos que no se movieron:** el panel de Dividir y el editor de cortes a mano siguen en `src/components/split/` (los usan muchas pruebas y el panel no es del panel contextual). La vista de cada forma dice cómo se calcula (`compute`: estrategia del planificador o editor de cortes a mano); el editor de cortes a mano es uno solo y el panel lo muestra si alguna forma activa lo pide, así que una segunda forma con editor propio necesitaría que la vista traiga su componente. Mientras tanto quedan así.

### 9. Protección del motor ante memoria agotada: decisiones del desarrollador para revisar (4-dic)
**Cerrada el 6-dic; decidió el orquestador.** El autor: «trata de avanzar lo más posible que puedas y, bueno, si algo se queda pegado, simplemente habrá que matarlo y reiniciar el proceso. Tenemos que tratar de manejar este tipo de errores dentro de lo posible. Pero hay también limitantes, así que hasta donde se puede llegar. Ahí siguen aplicando tu criterio también». Decisión del orquestador: el cuelgue del servidor MCP sin la app queda como límite conocido (se reinicia el servidor), y el lote del `worker_thread` va al final de la cola, sin fecha. Lo demás queda como está.

Lote `fix/motor-memoria-wasm`, ya en `main`. Ninguna frena nada; cada una dice qué rige mientras tanto:
- **Cuelgue en proceso.** Sin la app, el servidor MCP corre la geometría en su propio proceso. Si el motor dañado entra en un bucle, la llamada no vuelve y hay que reiniciar el servidor. Medido: esfera r30 de 96 segmentos, 48 MB, más de 280 s. La salida posible es correr el motor sin interfaz en un `worker_thread` de Node que se pueda terminar, igual que el Worker de la app. Es un lote aparte (motor, unos 2 puntos). Mientras tanto queda anotado en `docs/MCP.md` («Límites conocidos»). Lo mismo vale para la ruta sin Worker de la app, que en el navegador no se usa.
- **Un error fatal del WASM sin crecimiento fallido** (por ejemplo, un acceso fuera de límites por otra causa) descarta el motor pero conserva su mensaje original: no se convierte en error de memoria. Mientras tanto queda así.
- **El Worker del motor atiende de a una tarea**, en orden de llegada. Antes podían intercalarse en sus esperas. Así, un fallo de memoria se cobra solo a la tarea que calculaba, y las que esperaban siguen en el Worker nuevo. Una tarea en cola recibe su avance «init» recién cuando le toca. Mientras tanto queda así.
- **`npm run build` encadena `scripts/check-dev-hooks.mjs`.** El script comprueba que el gancho de desarrollo para forzar la falla no llegue a `dist/`. Ese gancho solo se usa desde el recorrido `e2e/motor-memoria.spec.ts`, que envuelve `window.Worker`, y no desde la consola de una página abierta. Mientras tanto queda así.
- **La instantánea de la escena MCP se toma en cada llamada sin la app.** Es una copia superficial: la malla se comparte, porque ninguna herramienta la muta en su lugar. No restaura unidades, perfil ni datos del proyecto, que las operaciones del motor no tocan. Mientras tanto queda así.
- **El aviso de memoria en la app sale con «Error: » delante.** Lo vio la evaluación; es del carril de interfaz. Mientras tanto queda así.

### 10. Dividir por zonas, unir antes de cortar: cómo se decide que una pieza «salió abierta» (4-dic, noche)
**Respondida el 6-dic.** El autor: «De repente, cuando se encuentran dudas así, ¿es posible preguntarle al usuario, al cliente? Bueno, lo ideal es que el dividir por zonas debería reparar algunas piezas que no queden, para que no queden huérfanas o queden así descuadradas. Pero si no, pregunta al usuario, creo que sería lo mejor». Decisión del autor: «Por zonas» intenta reparar lo que la fuente trae mal (los pellizcos) y, si no puede, le pregunta a la persona que usa la app, en vez de fallar o seguir en silencio. Es un cambio de comportamiento: va a la cola como lote, con criterios fijos antes de programar (qué se repara, qué se pregunta y con qué opciones). Si alcanza también a Dividir se define en esos criterios. Mientras tanto queda como está.

Lote `fix/zonas-unir-antes-de-cortar`. El defecto (el núcleo del muñeco con 58–60 aristas sin pareja al unir la cabeza al torso) está corregido en su causa: el corte que pasa justo por vértices se repite con el plano corrido 0,001 mm. Queda una decisión:
- **Qué cuenta como pieza abierta para frenar el corte.** El defecto no deja bordes libres: son dos sólidos cerrados que se tocan por caras coincidentes sin fundirse (cerrados por índice, como los entrega Manifold). Al soldar a 1e-4 mm sus aristas aparecen repetidas, igual que los pellizcos (dos hojas que se tocan en una arista) que Manifold ya deja en la fuente de Saitama: el STL tiene 0 aristas sin pareja, pero tras pasar por Manifold tiene 6, y la pieza z3 sale con 14 **sin ninguna unión**, también antes de este lote. Frenar por aristas sin pareja a 1e-4 haría fallar Saitama sin uniones (cambia el resultado de hoy y rompe la prueba de rendimiento). Por eso el freno final usa la definición única de malla cerrada (`isMeshClosed`, la del inspector y la exportación) y el error `ZONES_CUT_FAILED` con motivo `open`; el defecto del muñeco lo frena antes el corte mismo (si el corte corrido tampoco funde, `ZONES_CUT_FAILED` con motivo `status`). ¿Basta así, o Dividir por zonas debe además reparar o rechazar los pellizcos que trae la fuente (y entonces también Dividir)? Mientras tanto queda así.

### 11. Dividir por zonas, lote 4 (panel básico): qué hacer con la rama sin unir (4-dic, noche)
**Cerrada el 6-dic.** El autor: «la división siempre de división debería ser validada por el usuario. Y mostrar las opciones que está dividiendo tal vez visualmente, de modo que pueda girar el modelo, ver los colores, pintarle, separarlas por colores tal vez, y ver la opción que tal vez él quiera unir, opciones que no quiera dividir. […] aplica tu criterio». La tercera ronda que recomienda ya se hizo el 5-dic. Lo que describe es lo que hace el panel «Por zonas» con el módulo encendido: «Detectar» colorea cada zona sobre la figura, se puede girar, unir zonas o volver a dividirlas, y nada se corta hasta «Cortar por zonas». Pintar las zonas a mano no existe en «Por zonas»: queda anotado como idea, sin lote. Decisión del orquestador: las decisiones del desarrollador quedan como están; los textos en hindi y chino se revisan en el carril de interfaz.

Rama `feat/zonas-panel-basico` (desde `main` `3de28d6c`), **sin unir**. Funcional 84 → **88**; código 79 → 84 → **80**, tras las dos rondas de corrección permitidas (mínimo 85). Sin bloqueos duros. En `main` el módulo sigue experimental, apagado y sin panel. Detalle en `docs/EVALUACIONES.md` (4-dic, noche, lote 4).

**Decidido por el autor el 5-dic («Está bien, aplica todo eso»): opción (a), con alcance cerrado.** Tres cambios y nada más de la lista del evaluador: la capa compara con la huella en mundo (probado con el objeto movido y girado), se guardan solo las etiquetas de la interfaz, y se quitan las dos conversiones de tipo. Cierra con un `eval-codigo` nuevo sobre el diff completo de la rama y un `eval-funcional` nuevo sobre el código final; se une solo con 85 o más en ambos, y si no llega vuelve al autor sin cuarta ronda. Detalle en `docs/DECISIONES.md` (5-dic). Las opciones de abajo quedan como registro; las decisiones del desarrollador siguen para revisar.

**Hecho el 5-dic: cerrado y en `main` (`0ec7c4c9`), con funcional 88 y código 88** sobre el código final, con dos evaluadores nuevos. Lo que falta para 100 quedó como pendiente sin lote en `docs/EVALUACIONES.md`. De esta consulta solo siguen abiertas las decisiones del desarrollador de más abajo, a las que la tercera ronda suma una: el tipo de `executeCommand` del store acepta ahora también los comandos de módulo (`BusCommandRequest`).

Lo que dejó la última nota de código:
- **Defecto real, comprobado por el orquestador:** la capa de colores (`SplitZonesLayer.tsx`) compara la huella de la malla local del objeto con la que devuelve `detect_zones`, que el motor calcula sobre la malla en mundo (`resolveZones.ts`, `worldMeshOf`). Si el objeto no está en el origen sin girar ni escalar, «Detectar» lista las zonas pero no colorea la figura. Las pruebas no lo ven: sus objetos están en el origen. Entró en la segunda corrección; la evaluación funcional (88) fue anterior.
- Las etiquetas por petición se guardan también para las peticiones del MCP (hasta 8 arreglos), y una respuesta que llega con el panel cerrado deja la suya sin recoger.
- Dos conversiones de tipo en el bus y el panel, y el subcomponente de la rejilla con 21 propiedades.

Opciones:
- **(a) Una tercera ronda corta, sin tocar el motor (recomendado):** comparar con la huella en mundo y probarlo con el objeto movido y girado; guardar solo las etiquetas de la interfaz; quitar las dos conversiones. Después, un `eval-codigo` nuevo y una verificación funcional del criterio 1 con el objeto movido. Unos 2 puntos.
- (b) Dejar la rama sin unir y retomarla con el carril de interfaz.
- (c) Unirla tal como está, como módulo experimental apagado, aunque el código quedó bajo el mínimo. No sigue la regla 6.

Decisiones del desarrollador para revisar (ninguna frena nada; rigen en la rama):
- **Forma propia en `splitForms`:** `compute: { custom: true }` trae su `Editor` y su `Footer` (obligatorios por tipo); el panel les pasa cama, uniones, marcas y cómo cerrar. Con el módulo apagado, Dividir no cambia.
- **El bus pasa el id de la petición a los manejadores de módulo** (`commandBus.ts`), para que el panel recoja las etiquetas de su propia detección sin leer la sesión compartida con el MCP.
- **Cambiar el método o la sensibilidad olvida lo detectado**; cambiar la cama vuelve a detectar con la misma receta tras 400 ms y, si falla, ofrece «Reintentar» sin perder las ediciones.
- **«Por las partes de la figura» y «Por zonas» conviven** en «Cómo cortar» cuando los dos módulos están encendidos.
- **Los textos en hindi y chino** del panel los redactó el desarrollador: conviene revisarlos.
- **Atributos de prueba en el DOM:** cada frontera lleva `data-plane-*` para que el recorrido lea el plano desde el panel.
- **Pendiente sin lote:** el motor escribe «(edición 0)» (índice interno) en algunos mensajes; corregirlo exige tocar el motor.

### 12. Detallar, lote 1 (motor, comando y herramienta): decisiones para revisar (5-dic, noche)
**Cerrada el 6-dic en la tarde: Detallar se queda como módulo apagado.** Con los dos lotes en `main` y el panel a la vista (el módulo se enciende en Ajustes › Módulos), se le preguntó si Detallar se queda como módulo apagado o se saca; la recomendación del orquestador era dejarlo apagado, porque así no molesta a nadie y sacarlo sería otro lote. Respondió: «Se queda apagado». El módulo `kura.detail` sigue experimental y apagado por defecto, y no se abre más trabajo sobre él. Su primera respuesta, de la mañana del 6-dic: «el detallar, si quieres lo sacamos, no es algo que sea personalmente importante. Me gustaría que pueda, con quien aumenta la resolución de una imagen, que puedas ver detalles, arrugas, superficies, cosas así. Pero si no, si es muy complejo, es que lo vamos a omitir, no habría ningún problema en ese tipo de cosas».
- **Lo que el autor espera no es lo que Detallar hace.** Detallar redondea las curvas que el modelo trae facetadas; no crea arrugas ni detalle de superficie que el modelo no tiene (sección 1 del diseño). Ese detalle no está en la malla, así que ningún algoritmo lo recupera; inventarlo sería trabajo de una IA generativa o de esculpido, fuera del alcance actual.
- **Decisión del orquestador, mientras el autor no diga otra cosa:** el lote 2 (panel básico), acordado para el 6-dic y ya en curso, termina. Con el panel el autor puede ver qué hace Detallar y decidir si el módulo se queda, experimental y apagado, o se saca. No se abre ningún otro trabajo sobre Detallar.
- Los puntos técnicos de abajo quedan como están: rigen la opción (a) del ángulo alto y la regla ×3 del tope.

Lote `feat/detallar-motor`, ya en `main` (funcional 90, código 86). El módulo sigue experimental y apagado. Ninguna frena el lote 2; cada una dice qué rige mientras tanto.
- **Cómo se protege una región que se infla: cambió respecto del diseño.** El diseño (sección 4, paso 4) proponía repetir las tangentes con las aristas de esa región como vivas, dos veces como máximo. Así se programó primero, y en los modelos reales simplificados (tinker, Ocarina, Phoenix y Anubis, de 5 mil a 50 mil triángulos) nunca convergía: siempre `DETAIL_OVERSHOOT` y nada aplicado. Medido con hasta 8 pasadas: dos de tres convergían recién en la quinta, con solo 14 % a 26 % de la figura detallada, y la Ocarina no convergía. En la corrección se cambió el mecanismo: cada vértice nuevo lleva su posición original interpolada y los de una cara que se infla (más un anillo de vecinas) vuelven a ella. La cara queda como estaba, el resto se detalla y no hace falta repetir. Lo decidió el orquestador del lote, no el autor, apoyado en que el diseño deja la fórmula a quien programa y en la decisión 2 («proteger solo esa región y detallar el resto»). Los 10 criterios no cambiaron. Mientras tanto rige el mecanismo nuevo.
- **Qué tanto sirve en figuras orgánicas simplificadas.** Con el mecanismo nuevo aplican, pero una parte grande queda protegida, o sea facetada como estaba. A unos 5 mil triángulos: tinker 62 % detallado (desvío 1,85 mm), Ocarina 72 % (0,48 mm), Phoenix 32 % (1,08 mm), Anubis 54 % (2,48 mm), en 1 a 3,5 s. Anubis a 20 mil triángulos da `DETAIL_TOPOLOGY_CHANGED` (pasaría de 1 cuerpo a 2) y no aplica nada. Nadie ha mirado todavía cómo se ve el resultado: eso llega con el panel. ¿Basta así para una figura, o Detallar se declara para piezas facetadas regulares y las orgánicas quedan para otro algoritmo? Mientras tanto queda así.
- **Un ángulo alto deforma la pieza y solo avisa.** Con `sharpAngleDeg` sobre el ángulo de las aristas de la pieza, esas aristas dejan de ser vivas y se redondean: un cubo de 30 con 91° sale con +141 % de volumen y +16,9 mm por eje, con `DETAIL_VOLUME_CHANGED` y el cambio de medidas en el informe. Es lo que dice el diseño («decide el ángulo que elige la persona») y lo que pide el criterio 4 para el prisma con 50°, pero la evaluación funcional lo marcó como el riesgo principal. Opciones: (a) dejarlo, y que el panel del lote 2 muestre el cambio de medidas en «Calcular» antes de aplicar; (b) frenar cuando la caja envolvente crece más de cierto tanto, salvo confirmación; (c) bajar el máximo del ángulo. Mientras tanto queda (a).
- **El tope efectivo de la escalera es menor que el pedido** (toca la lectura del criterio 10). La regla del diseño (no lanzar un paso si 3 veces el anterior pasa el tope) hace que, con el tope en 1 millón, la esfera llegue a 641 904 triángulos (3,8 a 5,2 s), y que con el tope por defecto una malla de más de 100 mil triángulos salga sin cambio, con `DETAIL_BUDGET_REACHED` y tolerancia lograda 0 (el texto de ese aviso dice que «ya pasaba el tope», y ahí no es cierto). El tiempo «a 1 millón» del criterio 10 se midió con los mismos pasos internos sin la escalera: 1 095 828 triángulos en 4,7 a 5,4 s (tope 15 s). ¿Se deja la regla ×3, o se estima con la razón medida entre pasos para acercarse al tope? Mientras tanto queda la regla del diseño.
- **El primer paso de la escalera no tiene cota de memoria propia:** se calcula entero antes de compararlo con el tope. En una malla grande con tolerancia fina solo protege `ENGINE_OUT_OF_MEMORY`. Lo anotó la evaluación de código. Mientras tanto queda así.
- **Tolerancia de coplanaridad fija en 1e-4 mm.** La calidad dependía de dónde estaba la malla (una esfera en x = 60 quedaba a 0,088 mm del radio en vez de 0,037): Manifold decide qué triángulos forman una misma cara con una tolerancia que saca de la caja envolvente, y el redondeo de float32 la superaba. Se fijó un piso de 1e-4 mm; medido igual hasta x = 5 000. Manifold puede colapsar aristas más cortas que eso. Mientras tanto queda así.
- **Aviso extra `DETAIL_TOPOLOGY_CHANGED`,** que no estaba en el diseño: si cambiarían los cuerpos o los agujeros, no se aplica nada.
- **Un cuerpo protegido entero sale con sus triángulos originales** (la caja con chaflán: 44 triángulos, `applied: false`, `DETAIL_NO_CHANGE` y `DETAIL_REGION_PROTECTED`). Una protección parcial dentro de un cuerpo deja esas caras planas pero subdivididas: más triángulos sin cambio de forma.
- **`maxDeviationMm` es un límite adicional y no relaja la guarda,** como dice el diseño; el primer evaluador esperaba que 10 mm la relajara. Quedó dicho en la descripción del parámetro.
- **El manifiesto no declara acción ni panel** en este lote: llegan con el lote 2.
- **La respuesta del comando va plana** (los campos del informe al primer nivel), y el `notice` y los mensajes de los avisos van en inglés por el bus y por MCP, como los demás avisos del bus. El texto fijo está en los 6 idiomas para el panel.
- **`runSceneWrite` acepta que `apply` devuelva `null`** (sin paso de historial); en ese caso la app no reporta avisos del motor, y los de Detallar viajan en su respuesta.
- **Sin verificar:** que aplanar una cara no cree autointersecciones. Manifold no lo comprueba; en los cuatro modelos el sólido sale válido y con la misma topología.
- **Los textos de los otros cinco idiomas** los redactó el desarrollador: conviene revisarlos.

**Lote 2 (panel básico), `feat/detallar-panel`, 6-dic: lo que se decidió y lo que queda para revisar.** Ya en `main` (funcional 90, código 86, primera ronda). El módulo sigue experimental y apagado. Nada de esto cambia la decisión de fondo, que sigue siendo del autor: si Detallar se queda o se saca.
- **Ángulo alto: rige la opción (a).** El panel muestra en «Calcular» el cambio de volumen y de medidas antes de aplicar, y la ayuda del campo del ángulo lo advierte. No hay freno ni confirmación, el máximo del ángulo no bajó y «Aplicar» no exige calcular antes.
- **Dos avisos reescritos en los 6 idiomas, sin tocar el motor.** `DETAIL_BUDGET_REACHED` decía «0 si la malla ya pasaba el tope y quedó sin cambio»; ahora dice «0 si ningún paso cabía bajo el tope y la malla quedó sin cambio», que vale en los dos casos. `DETAIL_NO_CHANGE`: la evaluación funcional mostró que con un tope bajo (esfera de 528 triángulos con tope 1 000) el motor entrega los dos avisos juntos y el segundo decía «Nada que detallar: la malla no tiene curvas facetadas…», falso para una esfera. Ahora dice «Sin cambio» con las tres causas posibles (sin curvas facetadas, ya fina, o lo impidió el tope o la protección). Este segundo ajuste lo hizo el orquestador del lote después de la evaluación: es un cambio de texto y no se reevaluó. El motor sigue entregando los dos avisos; que entregue uno solo exige tocarlo y queda sin lote.
- **La regla ×3 del tope no cambió.**
- **Descripción del módulo en Ajustes › Módulos:** terminaba en «Por comando y herramienta MCP»; ahora dice «Se usa desde Acciones › Detallar, por comando y por herramienta MCP».
- **Decisiones del desarrollador para revisar:** los números del informe salen sin separador de miles («5424»); con una malla ya conocida como abierta, «Calcular» y «Aplicar» siguen disponibles junto al aviso y el motor responde `MESH_INVALID`; el informe se descarta al cambiar de objeto, de valores o de malla (también tras Ctrl+Z, sin un texto que lo explique) y no se guarda entre aperturas del panel; «Reparar malla» reutiliza los textos de Simplificar; el icono de la acción es `Spline`; los textos nuevos de los otros cinco idiomas los redactó el desarrollador.
- **Motor, reconfirmado desde el panel y sin arreglar** (es el límite ya anotado arriba, «una protección parcial deja esas caras planas pero subdivididas»): una caja de 30×30×20 con chaflán de 4 mm a 45° y ángulo de 60° pasa de 20 a 846 triángulos con desvío 0 mm y volumen sin cambio. Con el ángulo por defecto (40°) no cambia nada.
- **Pendiente sin lote, de la evaluación de código:** el informe de «Calcular» puede quedar ligado a una malla distinta si la malla cambia mientras calcula (un deshacer o un comando por MCP durante el cálculo; `DetailPanel.tsx:87`); «Reparar malla» no muestra un fallo de la reparación; faltan pruebas del informe obsoleto, de la disponibilidad de la acción (objeto bloqueado, nada elegido) y de los botones con otra operación en curso.
- **Sin verificar:** mallas de más de 100 mil triángulos desde el panel (lo más grande probado: 9 024); ida y vuelta por 3MF después de aplicar desde el panel.
