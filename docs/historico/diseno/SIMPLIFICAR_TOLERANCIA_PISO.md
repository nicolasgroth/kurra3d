# Simplificar «Por tolerancia»: decir pronto hasta dónde se puede bajar

Estado: **lote aprobado por el autor el 11-dic-2026** (consulta 36, opción A, con dos agregados suyos: comprobar que el reloj y Cancelar existen, y mostrar un tiempo estimado). **Criterios escritos por el orquestador el 11-dic y mostrados al autor en corto; respondió «Sí, parte» el 12-dic.** Carril funcional. Rama: `fix/simplificar-tolerancia-piso`. Tercero en la cola del 11-dic.

## El problema

Con el modelo pelusa (1,77 millones de triángulos ya reparado), «Por tolerancia» bajo unos 0,12 mm no puede entregar nada: la malla trae miles de pliegues diminutos y al quitarlos la superficie se mueve 0,118 mm aun con la reducción más fina. Eso es un límite real de la malla, no un error. Los defectos son tres:

1. La app tarda entre 137 y 156 s en decir que no puede.
2. Cuando lo dice, no informa cuál es la tolerancia más baja que sí da resultado.
3. «Sin pérdida» se rechaza bien (la superficie se mueve 0,108 mm y el modo promete 0,01), pero además acusa que el modelo se partió en dos cuerpos. Es falso: el segundo «cuerpo» es una astilla de 6 triángulos y volumen casi cero.

Diagnóstico completo, con mediciones: `docs/EVALUACIONES.md` (11-dic) y `.eval-tmp/orquestador/diag-tolerancia.md`.

## Cómo está hoy (leído en el código)

- La búsqueda (`searchByTolerance`, `src/engine/simplify/simplifySearch.ts:111-147`) parte en un nivel intermedio de la escala de error; si ese nivel se pasa de la tolerancia, baja de a 1, 2, 4… niveles. El nivel más fino (el 0) se prueba al final.
- Cada nivel se decide con la medición densa (6 a 8 s con pelusa). Si un nivel se pasa por menos del doble, se reintenta fijando los vértices lejanos (13 a 26 s cada reintento, hasta 4 por búsqueda; `SIMPLIFY_LOCK_RETRY`, `simplifyCandidates.ts:77`). Ahí se va el tiempo.
- Sin resultado, el informe trae `no_reduction` y `tolerance_stalled` (`simplifyDetailed.ts:240-242`). Ninguno dice el piso.
- `bodies_split` compara la cantidad de cuerpos sin descartar astillas (`simplifyDetailed.ts:243`). La vía con pérdida sí las descarta (`dropFlatBodies`, `meshoptDecimate.ts:188`); «Sin pérdida» no pasa por ahí.
- **El reloj y Cancelar existen.** La barra de progreso (`src/components/viewport/OperationProgressBar.tsx`) muestra el tiempo transcurrido y el botón Cancelar (también con Escape), y cancelar corta el trabajo del motor de inmediato (`cancelBusyOperation`, `src/store/storeContext.ts:373`). Hay un recorrido que cancela Simplificar (`e2e/qa-simplificar-meshopt-tiempos.spec.ts`), pero usa modelos que no están en el repositorio. Falta una prueba propia.
- **No hay tiempo estimado.** Solo una nota fija sobre 1 millón de triángulos: «puede tardar varios minutos» (`src/components/viewport/simplifyProgress.ts`).

## Qué se propone

Un lote chico, en este orden:

1. **Detectar el piso temprano.** Si el nivel de partida se pasa, probar de inmediato el nivel más fino. Si ese tampoco cumple, terminar ahí.
2. **Informar la tolerancia mínima.** El aviso dice la cifra y qué hacer: «prueba con 0,12 mm o más, o usa Por cantidad».
3. **Quitar el aviso falso de «Sin pérdida».** La astilla de volumen casi cero se descarta antes de contar cuerpos, igual que en la vía con pérdida.
4. **Comprobar el reloj y Cancelar** con una prueba que no dependa de modelos de terceros.
5. **Mostrar un tiempo estimado** mientras corre, calculado con una regla simple (triángulos y modo) y corregido con la velocidad real del equipo.

## Criterios de aceptación (fijos)

### A. Diagnóstico primero

1. Antes de cambiar nada, pruebas que fallan reproducen los defectos sin modelos de terceros: (a) el orden de la búsqueda, con una fuente de candidatos simulada en la que ni el nivel más fino cumple: hoy gasta más de 3 intentos y hace reintentos con vértices fijos; (b) una malla generada con pliegues de volumen casi cero (punta de unos 0,1 mm) sobre una superficie densa, que a 0,05 mm no entrega nada y no informa el piso; (c) un sólido generado que en «Sin pérdida» deja una astilla de volumen casi cero y hoy acusa `bodies_split`. Si (b) no se logra reproducir con una malla generada, se informa y ese caso queda cubierto solo por (a) y por pelusa.

### B. «Por tolerancia»

2. **Piso temprano.** Cuando ni el nivel más fino cumple la tolerancia pedida, la búsqueda termina con a lo más 3 intentos de reducción y a lo más 1 reintento con vértices fijos, y ese reintento solo en el nivel más fino y solo si se pasó por menos del doble (la regla que ya existe). No corre el intento extra que hoy decide `tolerance_stalled`. Se comprueba contando intentos, no midiendo tiempo, para que no dependa del equipo.
3. **Tolerancia mínima informada.** En ese caso el informe trae un aviso nuevo (`tolerance_floor`) y un campo con la tolerancia mínima en milímetros: la desviación medida del nivel más fino, redondeada hacia arriba a 0,01 mm. El texto dice la cifra y qué hacer (pedir esa tolerancia o más, o usar «Por cantidad»). Va un solo mensaje: `tolerance_floor` reemplaza a `tolerance_stalled` en este caso. El panel lo muestra en el informe. Si el nivel más fino no quita ningún triángulo, queda como hoy (`no_reduction`, sin piso). Textos por i18n con paridad en los 6 idiomas.
4. **La cifra es cierta.** Pedir exactamente la tolerancia informada entrega un resultado aplicado, con desviación medida igual o menor que lo pedido. Con la malla generada del criterio 1 y con pelusa.
5. **Nada de lo que hoy se entrega se pierde.** Toda tolerancia que hoy da resultado da el mismo (mismos triángulos y misma desviación) en los casos fijos: las pruebas actuales de `simplifySearch`, `simplifyModes`, `simplifyMeshopt` y `simplifyDetailed`, que pasan sin cambiar sus valores esperados (los conteos de intentos que cambien se listan uno a uno en el informe), y pelusa a 0,2 y 0,3 mm (258 610 y 114 328 triángulos). En esos casos la búsqueda gasta a lo más un intento más que hoy. «Por cantidad» y la versión segura no cambian.
6. **Tiempos con pelusa**, antes y después en la misma sesión, en Node (prueba fuera de git o que se salta sola si el modelo no existe): a 0,05 y 0,1 mm la respuesta llega en menos de la mitad del tiempo de hoy (hoy 156 y 137 s; se espera cerca de 30 a 60 s). Se anota la tabla. `npm run test:perf` de Simplificar pasa con sus umbrales, salvo la prueba de tinker (consulta 37), que no se toca.

### C. «Sin pérdida»

7. Un cuerpo de volumen casi cero que aparece al simplificar se descarta del resultado antes de contar cuerpos y de medir, con el mismo umbral que ya usa la vía con pérdida, tomado en valor absoluto (la astilla de pelusa tiene volumen negativo). Con el caso generado del criterio 1 no sale `bodies_split`. Un resultado que de verdad queda en dos cuerpos con volumen sigue avisando `bodies_split` (su prueba pasa sin relajarse). Con pelusa, «Sin pérdida» sigue rechazado, solo por `deviation_high`.

### D. Reloj, Cancelar y tiempo estimado

8. **Reloj y Cancelar, con prueba propia.** Un recorrido de navegador con una malla generada pesada (sin modelos de terceros), en la vista previa y al aplicar «Por tolerancia»: la barra muestra el tiempo transcurrido y avanza; Cancelar está a la vista; al cancelar con el botón y con Escape la app queda libre en menos de 5 s, la pieza queda igual y no aparece un paso de Deshacer. Si algo de esto falta, se corrige en el lote y se anota qué faltaba. Pasa 3 veces seguidas.
9. **Tiempo estimado.** Mientras Simplificar corre, en cualquier modo, la barra muestra un tiempo estimado total cuando la estimación pasa de 5 s («cerca de 40 s», «cerca de 2 min»). Reemplaza la nota fija «puede tardar varios minutos». Se calcula con una regla documentada a partir de los triángulos y el modo, sin IA; cuando termina el primer intento, se corrige con la velocidad real medida en ese equipo. Si el tiempo real supera lo estimado, el texto pasa a decir que está tardando más de lo estimado: nunca una cuenta detenida en cero. Textos por i18n con paridad en los 6 idiomas.
10. **Qué tan buena debe ser.** La regla es una función pura con sus pruebas (con reloj simulado: si cada intento tarda el doble, lo que falta se estima al doble). En este equipo, con mallas generadas de 200 mil y de 1 millón de triángulos y con pelusa (0,3 mm, 0,2 mm y «Por cantidad» al 10 %), el tiempo real queda entre un tercio y el triple de lo estimado al partir. Se anota la tabla de estimado y real.

### E. MCP, pruebas y registros

11. **Servidor MCP y comando.** `kura_simplify_mesh` y el comando de la app devuelven el aviso nuevo y la tolerancia mínima igual que el panel (comparten motor). Una prueba en `mcp-server/`. `docs/MCP.md` se actualiza.
12. **Pruebas afectadas** (regla 10 de `CLAUDE.md`). Antes de programar, buscar en `e2e/`, en `__tests__` y en `mcp-server/` lo que lee `tolerance_stalled`, `no_reduction`, `bodies_split`, los conteos de intentos, la nota `simplify.progress.slow` y la barra de progreso, que también usan Guardar, Dividir e importar: sus pruebas pasan sin relajarse. Puntos de partida: `simplifyMeshopt.test.ts`, `simplifyModes.test.ts`, `simplifyModesBus.test.ts`, `SimplifyReportView.test.tsx`, `SimplifyUsabilidad.test.tsx`, `mcp-server/src/__tests__/simplifyTools.test.ts`, `src/i18n/simplifyWarnings.ts` y los recorridos `e2e/*simplificar*`. El informe lista cuáles se revisaron y cuáles se actualizaron.
13. **Cierre.** `npm test`, `npm run mcp:test`, `npm run build`, las pruebas de rendimiento de Simplificar y el recorrido del criterio 8. Registros: `CHANGELOG.md`, `docs/EVALUACIONES.md`, `docs/FUNCIONALIDADES.md`, `docs/TABLERO.md` («guía pendiente»), `docs/TRASPASO.md`, `README.md` si corresponde y `docs/MCP.md`.

## Decisiones del orquestador que el autor puede corregir

- **Un solo mensaje.** Cuando hay piso, el aviso nuevo reemplaza al genérico («casi no redujo, prueba Por cantidad»), porque dice lo mismo con la cifra.
- **El piso es prudente.** Es la tolerancia más baja comprobada, no la más baja teórica: una tolerancia apenas menor podría resultar con más intentos, y no se buscan. A cambio, la respuesta llega en menos de la mitad del tiempo.
- **El tiempo estimado es aproximado** («más o menos», como lo pidió el autor): se acepta que el real quede entre un tercio y el triple. Sirve para saber si son segundos o minutos.

## Fuera del lote

- Quitar los pliegues antes de simplificar para que 0,05 a 0,1 mm sí entreguen (opción B de la consulta 36, no aprobada).
- Explicar en el aviso que la causa son pliegues de la malla.
- Un botón que ponga la tolerancia mínima en el campo, y el pulido visual del tiempo estimado (carril de interfaz).
- El tiempo estimado por MCP.
- La prueba de rendimiento de tinker (consulta 37, espera al autor).

## Riesgos y lo que no se sabe

- Los 20 a 30 s de la consulta eran una estimación sin medir. Con el reintento permitido en el nivel más fino, 0,1 mm puede quedar cerca de 60 s. Por eso el criterio 6 pide «menos de la mitad» y no una cifra fija.
- No se sabe si una malla generada reproduce el piso de pelusa. El criterio 1 dice qué hacer si no.
- El tiempo estimado depende del equipo. La corrección tras el primer intento lo acota, pero la cifra inicial sale de una regla calibrada en el equipo del autor.
