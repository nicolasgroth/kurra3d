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
