# Consultas pendientes

Aquí queda solo lo que espera algo del autor: preguntas por responder y tareas que solo él puede hacer.
Se conversan en la conversación vigente del orquestador (desde el 20-dic, la del relevo de ese día), no en otras sesiones.
Lo ya decidido vive en [DECISIONES.md](DECISIONES.md), que parte con el índice de las consultas respondidas. Lo que prepara el orquestador antes de preguntar está en [TRASPASO.md](TRASPASO.md), sección «En preparación».

Actualizado el 25 de diciembre de 2026.

## Preguntas por responder

**Preguntas abiertas: la 52, la 55 y la 57 (abajo).** La 56 (lote W) la respondió el autor el 25-dic a las 13:15: un lote nuevo solo con los cuatro arreglos que pasan, ver `DECISIONES.md`. La 54 (lote W) la respondió el autor el 25-dic: una tercera ronda acotada, ver `DECISIONES.md`. La 51 (Linux y macOS) y la 53 (el «0.5.0» del título) las respondió el autor el 24-dic a las 11:25, ver `DECISIONES.md`. La 50 (lote K) la respondió el autor el 22-dic: una tercera ronda acotada, ver `DECISIONES.md`. La 49 (qué hacer con el lote M, y con el J) la respondió el autor el 22-dic: se unen por excepción, ver `DECISIONES.md`. La 47 (OBJ con Z arriba) y la 48 (clavija cuadrada) las respondió el autor el 20-dic y van en el lote de motor I; las tres dudas del QA (Cortador desde imagen, tolerancia inicial de Simplificar y porcentaje de la segmentación) también, ver `DECISIONES.md`. De la 39 queda la lista de referencia para después del 24.

### 39. Fallas anotadas sin lote: ¿cuál se mira después?
Reparar quedó arreglado y cerrado el 13-dic en dos lotes: orientación de las partes (código 86, funcional 90) y muchas partes y mallas grandes (código 85, funcional 92); ver `DECISIONES.md` y `EVALUACIONES.md`. No hay lote abierto y la cola que aprobaste (consulta 40) quedó completa. El volumen de los modelos que se cruzan (inspector, Medir, separar cuerpos y por color) se resolvió en el lote 5 del plan de cierre, el 17-dic.

Anotadas de antes: Comprobar encaje marca «Justo» con holgura 0 entre piezas en diagonal que solo se tocan en una arista; y, del lote de la barra (13-dic), el botón Dividir no se habilitó en 240 s con el busto Anubis en cama de 50 mm (explicado el 23-dic en el lote N: está bien apagado, con su motivo); y, del lote de la pintura (13-dic), Dividir por zonas con dos partes que se cruzan entrega una sola pieza y no avisa que el plan quedó en una zona (pasa igual sin pintura).

Del primer lote de Reparar (13-dic): Dividir por zonas todavía no avisa de una parte al revés; Reparar y Dividir deciden «dentro» con criterios distintos (sin caso reproducido). El aviso del inspector para un modelo cerrado con una parte al revés (la opción B que tenía esta consulta) se hizo en el segundo lote por decisión del orquestador: está en «Decididas sin el autor» de `DECISIONES.md` para que la revises.

Del segundo lote de Reparar (13-dic): que Reparar quita partes chicas ya se midió y su arreglo está aprobado (consulta 43, en `DECISIONES.md`); reparar un cuerpo de 2 millones de triángulos tarda de 14 a 22 s sin un progreso fiable; con miles de partes una dentro de otra la comparación de cajas crece de forma cuadrática (34 s con 20 000 cubos concéntricos); Reparar varias piezas a la vez no informa las partes sin verificar. Que Dividir mostrara un aviso por cada parte suelta se corrigió el 24-dic (lote R).

### 52. Versiones 0.6.1, 0.6.2 y 0.6.3: ¿se publican al cerrarlas o esperan tu prueba?
Se compilan al cerrar los lotes S y U y quedan en `instaladores/`. **Las dos ya están compiladas y abren (0.6.1 a las 12:09, 0.6.2 a las 16:34 del 24-dic); ninguna está publicada.** La 0.6.2 contiene todo lo de la 0.6.1. Opciones: (A) publicarlas apenas cierren, como versión preliminar, sin esperar tu prueba; (B) esperar a que instales cada una. Recomendación: B, probando solo la 0.6.2 (o la que cierre el día, si el lote T alcanza a entrar en una 0.6.3), y saltarse la 0.6.1. **Al día el 25-dic, 9:14:** la 0.6.3 también está compilada y abre, sin publicar; contiene todo lo anterior más los lotes T (eje del OBJ), V y X. Si vas a probar una sola, que sea la 0.6.3 (`instaladores/`).

### 55. Barra de vista a 1280 px: ¿con nombres o solo iconos?
A 1280 px de ancho la barra «Vista» muestra solo iconos: oculta los nombres para caber. Medido con los dos paneles abiertos: a 1360 px ya salen «Encuadrar», «Sin cama», «Vista de corte» y «Rejilla», y a 1600 px todos. El recorrido `rediseno-panel-contexto` pide que los nombres se vean y por eso falla siempre; no se cambió, a la espera de tu respuesta. Captura: [barra a 1280 px](screenshots/barra-vista-1280.png). Opciones: (A) dejarla con iconos a 1280 px y cambiar la prueba para que pida los nombres solo cuando caben; (B) mostrar los nombres también a 1280 px, quitando o agrupando botones. Recomendación: A, porque cada icono ya dice su nombre al pasar el puntero.

### 57. Cambio de nombre del producto: ¿cuál y cuándo?
El autor avisó el 25-dic (20:30) que el nombre va a cambiar, porque «Kurra Studio» y `kurra3d` ya se usan en proyectos parecidos. Candidato sin decidir: «Grogon» (iniciales de sus apellidos). No se hace ahora: primero cierra la cola de [PLAN_CORRECCIONES.md](PLAN_CORRECCIONES.md). Falta decidir: (1) el nombre, después de comprobar que esté libre (GitHub, npm, dominios, marcas y programas de impresión 3D); (2) hasta dónde llega el cambio: solo lo que se ve (`BRAND` en `src/brand.ts`, textos, documentos, instalador) o también lo interno (repositorio en GitHub, identificador de la app de escritorio, extensión `.kura`, herramientas `kura_*` del MCP), que rompe compatibilidad con proyectos y agentes ya configurados si no se deja un puente; (3) cuándo. Recomendación del orquestador: un lote propio al terminar las correcciones; cambiar lo visible y el repositorio, y dejar `.kura` y `kura_*` como están o con alias; y no publicar más versiones en GitHub con el nombre actual (va con la consulta 52).

## Tareas del autor (no son preguntas)

- **Limpieza del lote U, espera tu respuesta en su sesión (24-dic, 16:29).** El lote U está unido y subido (`049332eb`). Al limpiar, un control de seguridad rechazó el comando que borraba su copia `.claude/worktrees/lote-u`, la rama `fix/lote-u-detalles` (ya unida) y su carpeta temporal, porque usaba `rm -rf` con una variable. No se ejecutó ni se repitió de otra forma, y el orquestador no lo hace por ella. Si quieres que se borren, díselo en la sesión «Lote U» (o al orquestador, que le pasa tu respuesta). No estorba al resto: solo ocupa espacio en disco.

- **Abrir en el laminador** los archivos exportados de `.eval-tmp/flujo-principal/` (carpetas `pieza-hueca`, `multicolor` y `corte-en-z`; el mismo contenido está en el artefacto `flujo-principal` de GitHub, que vence el 22-dic) e imprimir una pieza. Bambu Studio sigue sin probar.
- **Imprimir una pieza** de las exportadas, cuando puedas: el OBJ con Z arriba ya lo abriste el 24-dic («se ve bien»).
- **PR 29 y 30 de Dependabot y la alerta baja 17 de `hono`:** quedaron para después del 24 por decisión tuya; siguen abiertos y sin tocar. Falta que digas cuándo se miran.
- **Revisar lo decidido sin ti** el 23 y el 24-dic en `DECISIONES.md` (cola de la noche, lote R, y la fila «Respuestas del autor del 24-dic, publicación de la 0.6.0 y cola del día»). El instalador 0.6.0 ya lo probaste; desde ahora los instaladores quedan en `instaladores/`, en la raíz del proyecto.
