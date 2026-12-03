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

### 5. Dividir por zonas, lote 1: el rendimiento no llega al umbral (3-dic)
El lote 1 (zonas por ramas, edición y plan; rama `feat/zonas-deteccion-y-plan`, sin unir) cumple 10 de los 11 criterios. El 11 no: ramas más plan tardan **13,0 s en Saitama (umbral 4 s) y 21,0 s en el busto de 2,4 M (umbral 10 s)**, medido por el orquestador con `npm run test:perf`. No se bajó el umbral, no se lanzaron los evaluadores y el lote 2 no parte.

Dónde se va el tiempo (Saitama / busto): topología 0,8 / 0,8 s; distancia geodésica 0,2 / 0,5 s; persistencia 0,3 / 1,0 s; plan 0,1 / 0,1 s; **ajuste de fronteras 11 / 18 s**, el 90 % del total. El diseño (sección 4) pedía llevar cada frontera al lazo de nivel geodésico más estrecho, que es barato; en el muñeco ese lazo queda inclinado y la frontera del brazo no cae dentro del hombro (criterio 1). El desarrollador lo cambió por un barrido de planos con búsqueda de inclinación, que es lo que cuesta. Un barrido más grueso que probó bajó a 9,0 s y 12,4 s, pero dejó fronteras no planas o sucias en los dos modelos; lo descartó.

Caminos:
- **(a) Barrido sobre una malla reducida** (unos 300 mil triángulos) y el plano resultante aplicado a la malla completa. Sin medir; por proporción, Saitama quedaría cerca de 4 s y el busto cerca de 5 s.
- **(b) Repartir el barrido de cada rama entre varios Workers.** Ayuda en la app; el servidor MCP sin la app necesita su propio reparto.
- **(c) Subir los umbrales** (por ejemplo 15 s y 25 s): «Detectar» es una acción puntual que corre en un Worker, y «costuras» tarda 2 min en Saitama.
- **(d) Volver al lazo de nivel del diseño** y aceptar fronteras inclinadas en hombros: rápido (unos 2 s, estimado sin el barrido), pero no cumple el criterio 1 tal como está escrito.

Otras decisiones que tomó el desarrollador y conviene que revises: la huella es de la malla en mundo, así que mover el objeto da `ZONES_STALE`; unir zonas que no se tocan da `ZONES_NOT_ADJACENT`; un cuerpo suelto diminuto queda como zona propia (no tiene vecina con quien fundirse); margen de cama por defecto 5 mm; sin `requires: kura.split` porque ese módulo aún no existe. Con sensibilidad 0,10, Saitama da 13 zonas, todas con frontera `ok`, y el busto 4, con un ciclo; la exploración daba 4 en ambos. La diferencia en Saitama no se investigó (ahora cada cuerpo suelto se analiza aparte, como pide el diseño).

Mientras tanto: la rama queda sin unir y sin evaluar; la cola de «Dividir por zonas» se detiene en el lote 1. El lote 3 (Dividir como módulo) no depende de este y podría ir antes si lo indicas.
