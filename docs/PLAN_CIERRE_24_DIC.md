# Plan de cierre al 24 de diciembre de 2026

Aprobado por el autor el 16-dic-2026 («lo de lo que tienes antes del 24 me parece bien, dejémoslo así por ahora»). Este archivo manda sobre el orden del roadmap y del tablero hasta el 24. Todo lo que no está aquí va en [ANEXO_DESPUES_DEL_24.md](ANEXO_DESPUES_DEL_24.md).

**Meta:** una versión cerrada con lo que Kurra Studio ya hace. Cada tema se cierra bien antes de abrir el siguiente; no entra ninguna funcionalidad nueva.

## Los ocho lotes

Los puntos son porcentaje de la cuota semanal. Son estimaciones del orquestador: esta semana cada lote unido costó cerca de 6 puntos y el último el doble de lo previsto.

| # | Lote | Qué deja | Consulta | Puntos | Estado |
|---|---|---|---|---|---|
| 1 | Exportar a 3MF por pieza | Cada pieza sale como un objeto con sus partes y colores, y cada bandeja centrada en su cama | 33 | 2 a 3 | Evaluado el 17-dic con el [arreglo de las bandejas corridas](diseno/CENTRAR_BANDEJAS_3MF.md): código 87, funcional 87, una ronda de corrección. Muestras revisadas por el orquestador. **Cerrado y unido el 17-dic**; el autor aceptó que el 3MF por MCP lleve también los datos de escena («Sí, acepto y únelo») |
| 2 | Remate de Reparar | Informes y avisos que dicen la verdad, también por MCP | 45 | 5 | Cerrado y unido el 17-dic (código 86, funcional 90), [diseño](diseno/REPARAR_REMATE.md); 1 punto de la semana |
| 3 | Importar sin pausa | La app no se detiene con modelos grandes | 42 | 5 | [Diseño](diseno/IMPORTAR_SIN_PAUSA.md) aprobado el 17-dic. **Cerrado el 17-dic:** código 88, funcional 87; pausa más larga −45 % con 2 millones y −28,5 % con 900 000 (excepción aceptada por el autor) |
| 4 | Roscas y Simplificar | Los mismos largos en el diálogo y en los comandos; prueba al día; saber por qué la app y MCP simplifican distinto | 41, 37, 38 | 4 | Cerrado y unido el 17-dic (código 88, funcional 92), [diseño](diseno/ROSCAS_Y_PRUEBA_TINKER.md). Diagnóstico de Simplificar hecho; los hilos finísimos quedan en el anexo |
| 5 | Volumen real | Volumen correcto cuando las partes de un modelo se cruzan | 39 | 6 | [Diseño](diseno/VOLUMEN_REAL_INSPECTOR.md) aprobado el 17-dic. **Cerrado y unido el 17-dic:** código 87, funcional 90, tras una ronda de corrección; dos cubos 1 640 mm³; sin pausa de pantalla sobre 16 ms con 2 millones de triángulos; 3 puntos de la semana |
| 6 | Entrada de Foco | La interfaz de Codex revisada y unida como opción | — | 10 a 15 | Codex la desarrolla. Las notas por placa (`.kura` v8), su parte del motor, **cerradas y unidas el 17-dic:** código 88, funcional 88, [diseño](diseno/NOTAS_DE_PLACA_V8.md). Foco evaluado tres veces; la tercera, el 20-dic sobre `74db1ff5`: código 85, funcional 91, sin bloqueos. **Unido a `main` el 20-dic como opción, con Clásico por defecto** (decisión del autor). Quedan correcciones menores de Codex, en rama nueva desde `main`, y el recorrido en el ejecutable de Windows. **Foco 18 (Recientes sin copia extra al importar en escritorio) evaluada y unida el 21-dic** en `5930b2eb`: código 86, funcional 90, sin bloqueos; el vaciado de la lista visible con un puente lento vuelve a Codex como pedido |
| 7 | Cierre de versión | QA, teclado y foco, evaluación global y correcciones | 46 | 20 a 25 | En curso: QA de Clásico hecho y sus correcciones (lotes A, B, E y G) cerradas y unidas el 19-dic. QA de teclado y foco a 1024 px hecho el 20-dic (cuatro defectos menores, recorridos `e2e/qa28-*`). Sus correcciones (lote H) y un lote de motor con las consultas 47 y 48 y el porcentaje de la segmentación (lote I), aprobados por el autor el 20-dic. **Lote H cerrado y unido el 20-dic** (código 86, funcional 93 en la ronda 2). **Lote I cerrado y unido el 20-dic** (código 85, funcional 88 en la ronda 2). **Evaluación global de usabilidad hecha el 21-dic** sobre `main` `3a343697`: 14 evaluadores, dos por alcance, sin bloqueos duros confirmados; globales por alcance entre 73 y 84, y solo 3 funcionalidades con 85 o más en los dos evaluadores. Correcciones por aprobar en la [propuesta](diseno/CORRECCIONES_EVAL_GLOBAL.md); primero hay que medir con ventana las esperas largas (Ahuecar, Detectar sub-partes, Dividir). Detalle en [EVALUACIONES.md](EVALUACIONES.md). Faltan sus correcciones. Las correcciones del motor (pareja que enrosca y exportar por MCP), adelantadas: **cerradas y unidas el 18-dic** (código 87, funcional 90), [diseño](diseno/CORRECCIONES_MOTOR_LOTE_7.md). **Lotes J (avance y cancelar; código 82, funcional 74) y M (avisos, contraste, textos y F-02; código 80, funcional 72) unidos el 22-dic por excepción del autor**, con las suites en verde sobre la unión y dos fallas de recorridos que ya estaban en `main`. **Lote K (foco del teclado): cerrado y unido el 23-dic** (código 86, funcional 93, sin bloqueos). Sus guías y capturas van en el lote 8. **Lote L (motor chico) cerrado y unido el 23-dic** (código 87, funcional 92, sin bloqueos); guía pendiente |
| 8 | Entrega | Guías, capturas, README e instalador | — | 5 a 10 | **Guías, capturas, README, `docs/MCP.md` y notas de versión: cerradas y unidas el 23-dic.** Suites en verde y revisión de `qa` corregida. Instalador de Windows con Foco compilado sobre `1994757e` (ruta y SHA-256 en [EVALUACIONES.md](EVALUACIONES.md)), sin firmar ni publicar. Falta que el autor lo pruebe. El autor decide si se publica y con qué número de versión |
| | **Total** | | | **57 a 72** | |

## Qué falta en cada lote

1. **3MF por pieza.** El autor ya probó las muestras. La rama `feat/exportar-piezas-3mf` se pone al día con `main`, centra cada bandeja en su cama ([diseño](diseno/CENTRAR_BANDEJAS_3MF.md)), se evalúa de nuevo y se une.
2. **Reparar.** No contar como agujero tapado un resto que después se quita; una prueba que cuide los avisos del motor por MCP (el 16-dic se midió que sí llegan); reutilizar el diagnóstico en el reintento; pruebas de los casos en que la costura se niega a coser y de uno donde gane la soldadura gruesa. Queda fuera coser grietas más anchas que la tolerancia.
3. **Importar.** Guardar la caja de cada malla en vez de recalcularla y sacar de la pantalla el conteo de cuerpos que hace la paleta. Referencia: 0,48 s de pausa con dos millones de triángulos. No cambia ningún resultado.
4. **Roscas y Simplificar.** Una sola regla para los largos iniciales de la rosca; prueba de tinker con el mínimo vigente (0,5 %); diagnóstico de la desviación en piezas finas y de la diferencia entre la app y MCP. Si el diagnóstico muestra un defecto, el autor decide si se arregla antes del 24.
5. **Volumen.** El inspector, separar cuerpos y separar por color suman dos veces lo que se cruza. La revisión de Codex del 15-dic midió 2 000 mm³ donde la unión da 1 640.
6. **Foco.** Ver «Reparto con Codex».
7. **Cierre de versión.** Recorridos completos en navegador, funciones del tablero que nunca tuvieron QA formal, teclado y foco a 1024 px, evaluación global con dos evaluadores de usabilidad y correcciones. Incluye el largo del perno al marcar «Crear la pareja que enrosca» (consulta 46, aprobada el 17-dic). El 18-dic el autor pidió adelantar en paralelo a Foco las correcciones del motor: [diseño y 10 criterios](diseno/CORRECCIONES_MOTOR_LOTE_7.md) **aprobados el 18-dic** («Sí, apruebo»), en su propia sesión de lote (pareja que enrosca y exportar por MCP con `objectIds` y `binary`). **Cerradas y unidas el 18-dic:** código 87, funcional 90 en la primera vuelta, sin bloqueos; la consulta 46 queda resuelta.
8. **Entrega.** Guías y capturas al día, README, CHANGELOG e instalador de Windows. Publicar la versión en GitHub y firmar el instalador lo decide el autor.

## Cuándo un lote está cerrado

- Los criterios del diseño se cumplen y están medidos, también con modelos reales.
- `npm test`, `npm run mcp:test`, `npm run build` y el recorrido principal en navegador, en verde.
- Código y funcional con 85 o más, sin bloqueos. La meta es 90.
- Lo que el evaluador anotó y no se hizo queda escrito en el anexo, no en el aire.
- Registros, temporales y ramas al día.

## Calendario

| Fecha | Qué |
|---|---|
| 16 de noche al 19 | Lotes 1 a 5, uno a la vez. Codex sigue con Foco |
| 20 | No entra nada nuevo. Codex entrega y se decide si Foco entra en la versión |
| 21 y 22 | Lotes 6 y 7 |
| 23 | Lote 8 |
| 24 | Margen |

La cuota semanal se reinicia el 16-dic a las 22:00 y dura hasta el 23 a la misma hora: todo el plan cabe en una sola semana de cuota, con 28 a 43 puntos de margen. Son entre 8 y 10 puntos por día, y el autor subió el tope diario de 6 a 10 el 17-dic. El 21 y el 22 podrían no caber en 10: se le avisa antes de pasarse. Los lotes 2, 3 y 4 costaron menos de lo estimado: el 17-dic a las 11:00 iba 8 % de la semana.

Si el tiempo o la cuota no alcanzan, el orquestador propone recortar en este orden: Foco queda para después, luego el lote 3 y luego el 5. Los lotes 7 y 8 no se recortan.

## Reparto con Codex

| | Orquestador (Claude) | Codex |
|---|---|---|
| Hace | Motor, formatos, MCP, unión a `main`, evaluaciones y entrega | La interfaz Foco, opcional, junto a la Clásica |
| Ramas | Una por lote | `codex/foco-*` |
| No toca | Archivos de Foco | `src/engine`, `src/project`, `mcp-server` ni el formato `.kura` sin avisar |

- Clásico queda por defecto. Foco entra solo si llega a 85 con los evaluadores del proyecto.
- La rama de Foco ya trae la versión 8 del `.kura` (notas de placas). Ese cambio se revisa aparte, como lote del motor. Codex lo separó en `codex/placas-notas-v8` (`3df17016`). El autor pidió el 17-dic revisarlo el 18-dic («Sí, revísalas mañana»), para incluirlo en esta versión: primero la revisión y los criterios numerados, que él aprueba antes de corregir o unir. Estimado: 3 puntos. **Revisado el 17-dic** («Sí, adelántala»): [diseño y criterios](diseno/NOTAS_DE_PLACA_V8.md). **Aprobado por el autor el 17-dic** («Sí, apruebo»): se corrige en su propia sesión y se une a `main` con 85 o más en código y funcional. Funciona; hay 4 correcciones chicas y un cruce con `codex/foco-08` en dos archivos de la tira de placas. **Cerrado y unido el 17-dic:** código 88 y funcional 88 en la primera vuelta, sin bloqueos; Codex actualiza Foco sobre `main`.
- Antes de unir se comparan los archivos que tocan los dos lados. El 16-dic se cruzaban dos: `src/store/storeTypes.ts` (lote 1) y `src/components/CommandPalette.tsx` (lote 3). En el lote 3, el motor entrega primero su cambio en `CommandPalette.tsx` y Codex lo toma desde `main`.

## Tareas del autor

1. Hecho el 17-dic: abrir en el laminador las muestras 3MF.
2. Instalar y probar la app de escritorio. Conviene antes del 22.
3. Decidir el 20-dic si Foco entra, y el 23 si se publica la versión.
