# Consultas pendientes

Este es el único lugar de las decisiones que esperan al autor.
Se conversan en la conversación inicial del orquestador, no en otras sesiones.
Lo ya decidido vive en [DECISIONES.md](DECISIONES.md).

Actualizado el 8 de diciembre de 2026.

## Abiertas

Hay una decisión esperando al autor: la 20. Las consultas 13 a 16 («Sí, las cuatro»), la 18 («Solo el principal») y la 19 («Sí, así») se respondieron el 7-dic y están en «Respondidas».

### 17. Otros problemas encolados y auditoría de Codex
Falta un dato tuyo, sin apuro: cuáles son los «otros problemas encolados» que mencionaste el 6-dic, y si la auditoría que corriste con Codex esa noche deja hallazgos para la cola.
- **7-dic:** el autor dijo que primero se cierra lo que está abierto y que lo de Codex se ve después, porque quiere revisarlo bien antes.
- **8-dic:** el autor trajo las recomendaciones de Codex. La revisión y la decisión que piden están en la 20. Sigue faltando saber cuáles son los «otros problemas encolados».
- **Mientras tanto:** la cola sigue el orden aprobado en la 16.

### 20. Recomendaciones de Codex: ¿se cierra el flujo principal antes de colocación interactiva?
Codex propone tres cosas, en este orden, y dejar las extensiones para después:
1. Cerrar el flujo principal con una pieza real (importar, dividir, comprobar uniones, repartir, guardar y reabrir, exportar, abrir en el laminador) y dejarlo como recorrido de navegador que corra en GitHub.
2. Reducir las pausas al importar y medir la fluidez de forma repetible.
3. Pulir la interfaz donde afecta el trabajo, y dos puntos de «Por zonas».

Su próximo hito sería una beta privada de Dividir → Placas → Exportar con una impresión real.

**Lo que el orquestador comprobó el 8-dic sobre `main` (`b88cee48`):**
- **Cierto:** el CI no corre recorridos de navegador (`.github/workflows/ci.yml`). Hay 184 recorridos que solo corren en el equipo del autor, y 22 archivos dependen de los modelos de `.eval-tmp/modelos`, que no están en el repositorio.
- **Cierto, hasta donde se buscó:** no apareció un recorrido que encadene el flujo completo. `qa20-recorrido-real` cubre importar, reparar, exportar, reimportar, guardar y reabrir, pero no dividir, comprobar uniones ni repartir, y depende de modelos locales.
- **Cierto:** las bandejas no se han probado en Bambu Studio (lo dice `docs/guia/exportar.md`). Esa prueba solo la puede hacer el autor.
- **Cierto:** con la pregunta «Cortar igual / No cortar» a la vista, el botón «Cortar por zonas» sigue habilitado (`SplitZonesFooter.tsx` no mira `openPieces`). Pulsarlo repite el corte y vuelve a preguntar; no se pierde nada.
- **Cierto:** una pieza que la reparación cierra conserva sus uniones «para pegar». Es el primer punto que `eval-funcional` anotó para llegar a 100 en el lote del 7-dic.
- **Sin reproducir:** los tiempos de importación (14,5 s y una pausa de 1,35 s con 900 mil triángulos). Lo que sí consta: la tanda es fija, de 400 mil triángulos, y `import-fluida` no mide pausas.
- **Carril de interfaz:** el control de rótulos de la barra superior y el espacio del visor en ventanas angostas esperan a que el autor abra ese carril.

**Opinión del orquestador:** conviene el orden de Codex. Choca con el orden aprobado en la 16 (colocación interactiva y primeras extensiones), así que lo decide el autor.

**Pregunta:** ¿se cambia el orden de la 16?
- **A (recomendada):** primero el recorrido completo del flujo principal con una pieza sintética, corriendo en GitHub, más los dos arreglos de «Por zonas». Colocación interactiva queda después.
- **B:** se mantiene el orden de la 16 y lo de Codex queda anotado para el cierre de versión.

## En preparación

Lo debe el orquestador antes de que sea una pregunta para ti:
- **«Por zonas», cuerpo suelto simple** (antigua consulta 5): respondida en la 18 («Solo el principal»). Lote `feat/zonas-cuerpo-principal`, cerrado el 7-dic (funcional 91, código 88).
- **«Por zonas», reparar lo que la fuente trae mal o preguntar** (antigua consulta 10): diseño breve aprobado el 7-dic en la 19 («Sí, así»). Lote `feat/zonas-reparar-o-preguntar`, con criterios numerados en `TRASPASO.md`.
- Como relleno, sin decisión pendiente: el `worker_thread` del servidor MCP (antigua consulta 9) y mover los archivos de Comprobar encaje (antigua consulta 4).

## Para revisar cuando puedas (no frena nada)

Lo que se decidió sin ti en los tres lotes de la noche del 6-dic. Cada punto ya rige; si no te parece, se cambia en otro lote. Detalle en `docs/EVALUACIONES.md`.

**Caso lento de la suite** (código 86):
- El tope de tiempo del caso «por tolerancia» subió de 15 s a 20 s por decisión del orquestador: con más pruebas en la suite, el mismo caso marcaba de 17 a 22 s. La corrida final dio 14,7 s.
- Con el toro de 32 segmentos, las tolerancias de 0,02 y 0,05 mm no reducían nada. Salieron de `npm test` y siguen en la variante de 64 segmentos, que corre con `npm run test:perf`; el CI no la corre.
- El barrido de tolerancias vive en un archivo propio (`simplifyToleranceSweep.ts`), para que las demás pruebas no carguen Simplificar.

**Simplificar, tope de volumen de 10 %** (funcional 92, código 86):
- Los ejemplos de los criterios (esfera y cilindro al 25 %) venían del motor anterior. Con el actual cambian −8,7 % y −7,8 %, así que se siguen aplicando, con aviso. Lo que deja de aplicarse como se pidió es el rango de 11 a 22 %, que recibe la versión segura.
- Sobre 10 % se sigue ofreciendo la versión segura. Si prefieres que solo haya error, es un cambio de mecanismo y se decide aparte.

**Dividir conserva el hueco** (funcional 91, código 87):
- Una cavidad sin cuerpo que la encierre, o de menos de 1e-6 mm³, se sigue descartando.
- El volumen de la pieza y la regla de fragmentos chicos usan el volumen neto, sin el hueco.
- Un cuerpo suelto dentro de la cavidad sale como pieza propia, con aviso.
- En el recorrido, el panel y el comando difieren en decenas de mm³; la causa no se investigó.
- Los planos inclinados con un modelo ahuecado no tienen prueba propia.
- El lote lo coordinó el orquestador con agentes directos, sin sesión de lote (fila del 7-dic en `docs/DECISIONES.md`).

## Respondidas

Las 12 consultas anteriores. Sus textos completos quedan en el historial de git; la última versión completa de este archivo es la del commit `df4e4a91`.

| N° | Título | Fecha | Decisión | Dónde quedó |
|---|---|---|---|---|
| 1 | Barra de avance al guardar un proyecto grande | 6-dic | Cumple; algo «más animado» se suma al indicador de trabajo, en el carril de interfaz | `DECISIONES.md`, 6-dic, «Consultas 1 y 3: cerradas» |
| 2 | Simplificar: topes de la versión segura | 6-dic | El tope de volumen baja de 25 % a 10 %; el mínimo de 0,5 % sigue | Lote `fix/simplificar-tope-volumen` (6-dic, noche); `DECISIONES.md`, 6-dic, «Consulta 2» |
| 3 | Simplificar por tolerancia en modelos muy pesados | 6-dic | Ya estaba resuelta desde el 29-nov | `DECISIONES.md`, 6-dic, «Consultas 1 y 3: cerradas» |
| 4 | Comprobar encaje como módulo: decisiones de la noche del 2-dic | 6-dic | Decidió el orquestador: queda así; mover los archivos es relleno | `DECISIONES.md`, 6-dic, «Consultas 4, 8 y 9» |
| 5 | Dividir por zonas, lote 1: lo que seguía abierto | 6-dic | Un cuerpo suelto simple queda como una sola zona; lo demás queda así | `DECISIONES.md`, 6-dic, «Consulta 5»; lote en preparación |
| 6 | Dividir por zonas, lote 2: lo que quedaba para revisar | 6-dic | Al dividir, las piezas conservan el hueco; `runSceneWrite` queda como está | Lote `fix/dividir-conserva-hueco` (6-dic, noche); `DECISIONES.md`, 6-dic, las dos filas «Consulta 6» |
| 7 | La suite completa de pruebas no siempre pasa | 6-dic | (a) unir el arreglo del caso lento; (c) el reporte a Manifold no se envía; (e) la prueba de memoria queda opcional | (a) lote `test/suite-caso-lento` (6-dic, noche); `DECISIONES.md`, 6-dic, «Consulta 7» |
| 8 | Dividir como módulo: decisiones del desarrollador | 6-dic | Decidió el orquestador: queda así | `DECISIONES.md`, 6-dic, «Consultas 4, 8 y 9» |
| 9 | Protección del motor ante memoria agotada: decisiones del desarrollador | 6-dic | Decidió el orquestador: queda así; el `worker_thread` va al final de la cola | `DECISIONES.md`, 6-dic, «Consultas 4, 8 y 9» |
| 10 | Unir zonas antes de cortar: cuándo una pieza «salió abierta» | 6-dic | «Por zonas» repara lo que la fuente trae mal y, si no puede, pregunta a la persona | `DECISIONES.md`, 6-dic, «Consulta 10»; diseño en preparación |
| 11 | Panel básico de «Por zonas»: la rama sin unir | 5-dic y 6-dic | Tercera ronda acotada (cerrada el 5-dic en `0ec7c4c9`); lo que pidió después ya lo hace el panel | `DECISIONES.md`, 5-dic, «Tercera ronda acotada…», y 6-dic, «Consulta 11» |
| 12 | Detallar, lote 1: decisiones para revisar | 6-dic | Detallar se queda como módulo experimental apagado; no se abre más trabajo | `DECISIONES.md`, 6-dic, las dos filas «Consulta 12» |
| 13 | Rama vieja y carpetas de evidencia | 7-dic | Se borran la rama `test/suite-estable` y la evidencia de `.eval-tmp/suite-estable/` y `.eval-tmp/manifold/` | Borradas el 7-dic; de `.eval-tmp/manifold/` quedan `DIAGNOSTICO.md`, el borrador del reporte y `repro/`. `DECISIONES.md`, 7-dic |
| 14 | Un solo chat para las decisiones | 7-dic | Las decisiones pasan solo por la conversación inicial del orquestador; las demás conversaciones y las sesiones de lote cerradas se archivan | `DECISIONES.md`, 7-dic |
| 15 | Alertas de seguridad de dependencias | 7-dic | Se abre un lote chico que actualiza las dependencias con alerta, con las suites completas, antes de la próxima funcionalidad | Lote `chore/dependencias-seguridad`, cerrado el 7-dic: `cross-spawn` 7.0.6 → 7.1.2 en raíz y `mcp-server/`, las 4 alertas (2 críticas, 2 altas) resueltas y `npm audit` en 0; `EVALUACIONES.md`, 7-dic; `DECISIONES.md`, 7-dic |
| 16 | Qué sigue después de la cola chica | 7-dic | Orden aprobado: los dos lotes de «Por zonas», colocación interactiva y primeras extensiones, carril de interfaz, instalador de Windows | `DECISIONES.md`, 7-dic |
| 18 | «Por zonas»: qué cuerpos sueltos se dividen solos | 7-dic | Solo se divide el cuerpo principal (el de mayor volumen); los demás cuerpos sueltos quedan como una zona cada uno y se pueden dividir a mano | Lote `feat/zonas-cuerpo-principal` cerrado el 7-dic y en `main`: funcional 91 y código 88. Saitama pasa de 13 a 6 zonas; `DECISIONES.md`, 7-dic |
| 19 | «Por zonas»: reparar o preguntar (diseño breve) | 7-dic | Cada pieza que sale con pellizcos o abierta se repara sola (se acepta si cierra y su volumen cambia menos de 1 %); si sigue abierta, la app pregunta «Cortar igual» o «No cortar», y el comando y el servidor MCP reciben lo mismo como parámetro; Dividir por rejilla no cambia en este lote | Lote `feat/zonas-reparar-o-preguntar` cerrado el 7-dic y en `main`: funcional 86 y código 86. Medido antes de programar: en Saitama la única pieza con pellizcos (z2) se repara con 0,0000 % de cambio de volumen, así que el 1 % no se puso a prueba; ninguna pieza real sale abierta. `DECISIONES.md`, 7-dic |
