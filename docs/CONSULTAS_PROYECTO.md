# Consultas pendientes

Dudas que necesitan al autor. Cada una dice qué se hace mientras tanto, para que nada quede detenido. Las ya resueltas pasan a [DECISIONES.md](DECISIONES.md).

Actualizado el 23 de noviembre de 2026 a las 22:15.

## Abiertas

Actualizado el 26-nov a las 15:40. Lo ya respondido está en `docs/DECISIONES.md`.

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
- **Decisiones del desarrollador para revisar:** la huella es de la malla en mundo, así que mover el objeto da `ZONES_STALE`; unir zonas que no se tocan da `ZONES_NOT_ADJACENT`; un cuerpo suelto diminuto queda como zona propia (no tiene vecina con quien fundirse); margen de cama por defecto 5 mm; sin `requires: kura.split` porque ese módulo aún no existe (se agrega en el lote 3). Mientras tanto quedan así.

### 6. Dividir por zonas, lote 2: el corte de Saitama deja un cuerpo de volumen cero (3-dic)
**Decidido el 3-dic:** arreglar en el origen, camino (a). Va en `docs/DECISIONES.md` y el lote volvió a desarrollo. Sigue abierto: si después del arreglo el cuerpo nulo persiste o Saitama pasa de 60 s, el lote se detiene y vuelve a ti. La pregunta sobre los cuerpos sueltos con ramas propias sigue en la consulta 5.
**Abierta otra vez (3-dic, 15:15): el arreglo en el origen no alcanzó.** El lote se detuvo de nuevo sin evaluar, como pediste.
- **Diagnóstico medido** (pieza z2 de Saitama, 6064,7 mm³):
  - En Manifold, la pieza es 1 cuerpo y está sana.
  - Al pasarla a malla (`manifoldToMeshData`) y leerla de nuevo, salen 4 cuerpos: 3 son nulos, de −8e-5, −2,5e-5 y −2,7e-6 mm³.
  - `normalizeMeshToBed` deja la misma cantidad y a veces suma uno; `closeSplitMesh` no cambia nada.
  - **No nace en el cierre de Dividir**, así que Dividir no se tocó por este punto.
  - Cada nulo es un pliegue fino: 4 a 8 triángulos, 4e-4 a 1,25e-3 mm de espesor, a 0,04–0,23 mm del plano del corte. Lo deja el corte por zonas, en doble precisión, y aparece al pasar la malla a float32 y releerla.
  - Releer tampoco es idempotente: una pieza releída y limpia separa otro cuerpo al exportarla y releerla otra vez.
- **Tres intentos, revertidos:**
  1. Fijar cada pieza a float32 antes de la comprobación: el redondeo rompe la cuadratura de volumen en 1e-6.
  2. Fijarla después: arregla Saitama (58,9 s), pero el busto, que antes pasaba, saca un nulo de −1,8e-6 mm³.
  3. Quitar los triángulos de los nulos de la malla final: el nulo sigue y Saitama tarda 64,6 s.
- **Tiempo:** Saitama tarda 56–59 s con su archivo solo y 63–67 s cuando las pruebas de rendimiento corren en paralelo, como hace `npm run test:perf`. El busto tarda 93,6 s, con tope de 180 s, y cumple.
- **Se conservó:**
  - la parte final de Dividir, extraída a `src/engine/split/splitComplete.ts` (`completeSplit`), sin cambiar ningún resultado de Dividir: 404 pruebas sin editar;
  - las pruebas del lote, más livianas: `npm test` dos veces seguidas en verde.
- **Defecto nuevo del lote, que se arregla en la próxima ronda (no es decisión tuya):** en un muñeco hueco, la cavidad sale como pieza suelta de volumen negativo (−2123 mm³) y el torso pierde su hueco.
- **Caminos posibles:**
  - (a) Evitar los pliegues en el propio corte por zonas: averiguar si nacen en la resta (`subtract`) o en `splitByPlane` cerca del plano, y cortar de otra forma ahí. No está probado; es una ronda de motor.
  - (b) Validar contra la relectura en el cierre común: exportar a float32, releer y descartar nulos. Toca el cierre de Dividir y cambia sus resultados; como releer no es idempotente, puede no converger.
  - (c) Aceptar como cero los cuerpos bajo un umbral de volumen. Cambia el criterio 12.
  - (d) Dejar «Por zonas» experimental y apagado, con la rama sin unir, y seguir con el lote 3.
  - Aparte: decidir si el tope de 60 s de Saitama se mide con su archivo solo o con las pruebas en paralelo.
El lote 2 (corte local, uniones y piezas) está en la rama `feat/zonas-corte-local`, **sin unir y sin evaluar**. El criterio 12 no se cumple, y el encargo pedía detenerse en ese caso.
- **Qué falla.** El criterio 12 pide piezas sin cuerpos de volumen cero. Una pieza de Saitama, al leerla de nuevo con `meshDataToManifold`, trae un cuerpo de −8e-5 mm³, que es volumen cero en la práctica. Ese cuerpo no está en lo que entrega `finishParts`: aparece recién al releer la malla. El desarrollador probó cuatro arreglos: simplificar con Manifold, redondear a float32, descartar astillas en las piezas de Manifold y filtrar la malla final. Se detuvo por la regla de los tres intentos.
- **Tiempos medidos** (verificados por el orquestador):
  - Saitama: 52,8 s de corte. La prueba completa tardó 56,3 s, y las corridas del desarrollador 56 a 59 s. Tope: 60 s.
  - Pablo: 82,9 s. Tope: 180 s.
  - El tiempo cumple en los dos, pero en Saitama queda con poco margen.
- **Caminos posibles:**
  - (a) Permitir tocar el cierre de Dividir (`splitFinish` y `closeSplitMesh`), donde el desarrollador cree que nace el cuerpo, para que no deje cuerpos degenerados. En este lote estaba prohibido: cambia también el resultado de Dividir de hoy y obliga a revisar sus pruebas.
  - (b) Una ronda más dentro del motor de zonas: releer cada pieza después del cierre y descartar los cuerpos de volumen nulo antes de entregarla. No está probado, y suma tiempo a Saitama, que ya va justo.
  - (c) Aceptar como cero los cuerpos bajo un umbral de volumen, por ejemplo 1e-3 mm³. Esto cambia el criterio 12, así que solo tú puedes decidirlo.
- **Conviene que mires esto antes de evaluar:**
  - En Saitama, las 13 zonas terminan en 5 piezas, con 8 avisos `ZONES_PIECE_MERGED`, 2 uniones y `ASSEMBLY_BLOCKED`. En Pablo, las 3 zonas dan 2 piezas porque se unió un ciclo.
  - Los cuerpos sueltos con ramas propias se cortan, aunque el hallazgo 4 del diseño (§2) dice que quedan fuera del corte. Por eso el criterio 7 se probó con una base en disco, sin ramas. Está ligado a la consulta 5.
  - La parte final de Dividir quedó copiada en `src/engine/zones/zoneSplitGeometry.ts` (`finishZoneSplit`). Para extraerla había que tocar `src/engine/split/`, y el permiso se negó durante el desarrollo. Queda como refactor candidato; la evaluación de código lo va a notar.
  - Con los valores por defecto, las 5 uniones del muñeco quedan «para pegar» con aviso. Sus secciones son más delgadas que la pared mínima para conector, de 8 mm. Con 4 mm, al menos 3 llevan espiga.
  - **Decisión del orquestador.** El criterio 9 pide un solo deshacer en la app. Para lograrlo, el desarrollador agregó `runSceneWrite` a los manejadores de módulo: es la primera vez que un módulo escribe en la escena. Toca `src/store/modules/moduleBehaviorTypes.ts`, `src/store/commandBus.ts` y `src/store/useKuraStore.ts`, que estaban fuera de las rutas del lote. Reusa el bloqueo, el historial y la comprobación de objetos vigentes de los slices, y trae su propia prueba.
  - La suite completa no quedó estable. En la corrida del orquestador falló `simplifyMeshopt` («por tolerancia»): tardó 31,1 s y su tope es 30 s; corrida sola pasa en 22 s. Las pruebas nuevas del lote suman unos 27 s de cómputo, con casos de 1 a 3,4 s, igual que pasó en el lote 1. La próxima ronda tiene que aliviarlas.
- **Mientras tanto:** la rama queda sin unir y `main` no cambia. Cuando decidas, se retoma con una ronda de corrección y luego las dos evaluaciones.
