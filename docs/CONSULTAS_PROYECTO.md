# Consultas pendientes

Este es el único lugar de las decisiones que esperan al autor.
Se conversan en la conversación inicial del orquestador, no en otras sesiones.
Lo ya decidido vive en [DECISIONES.md](DECISIONES.md).

Actualizado el 7 de diciembre de 2026.

## Abiertas

Siguen la numeración de las anteriores: las 12 primeras están en «Respondidas», al final.

### 13. Rama vieja y carpetas de evidencia
¿Se borran la rama local `test/suite-estable` y las carpetas `.eval-tmp/suite-estable/` y `.eval-tmp/manifold/`? El arreglo que guardaba la rama ya entró a `main` con el lote del caso lento, y el reporte a Manifold no se envía.
- **Recomendación:** borrarlas.
- **Mientras tanto:** se conservan.

### 14. Un solo chat para las decisiones
¿Se archivan las otras dos conversaciones del orquestador («Diseño breve de Detallar» y «Orquestador: caso lento de la suite y criterios») y las sesiones de lote ya cerradas, para que todo pase por la conversación inicial?
- **Recomendación:** sí. Archivar se puede deshacer.
- **Mientras tanto:** quedan abiertas y sin tareas.

### 15. Alertas de seguridad de dependencias
GitHub muestra 4 alertas en `main` (2 críticas y 2 altas), y el PR 21 y las ramas de Dependabot siguen sin tocar. ¿Se abre un lote chico para actualizar esas dependencias, con las suites completas?
- **Recomendación:** sí, antes de la próxima funcionalidad.
- **Mientras tanto:** no se toca nada.

### 16. Qué sigue después de la cola chica
Orden propuesto:
1. Los dos lotes de «Por zonas» que nacieron de tus respuestas: cuerpo suelto simple, y reparar o preguntar.
2. La colocación interactiva para módulos y las primeras extensiones (tapa, bisagra, alojamiento de interruptor, cajas).
3. Abrir el carril de interfaz.
4. El instalador de Windows.

Falta que digas cuáles son los «otros problemas encolados» que mencionaste el 6-dic, y si la auditoría que corriste con Codex esa noche deja hallazgos para la cola.
- **Recomendación:** ese orden.
- **Mientras tanto:** no parte nada sin plan del día.

## En preparación

Lo debe el orquestador antes de que sea una pregunta para ti:
- **«Por zonas», cuerpo suelto simple** (antigua consulta 5): la regla medible de qué es un cuerpo «simple», con mediciones.
- **«Por zonas», reparar lo que la fuente trae mal o preguntar** (antigua consulta 10): el diseño breve de qué se repara, qué se pregunta y si alcanza también a Dividir.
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
