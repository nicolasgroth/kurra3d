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
Cuando la búsqueda llega a su tope de tiempo (55 s más 15 s para la versión segura), el resultado depende de cuántos niveles alcanzó a medir, y dos tolerancias vecinas pueden diferir en menos de 1 % de triángulos en cualquier sentido (medido: 0,2 mm dejó 181.530 y 0,3 mm dejó 182.320 en un modelo de 183 mil). La desviación medida nunca pasa de la tolerancia. Arreglarlo del todo pide guardar resultados entre pedidos o quitar el tope de tiempo. Mientras tanto se acepta esa holgura y el informe avisa que la búsqueda llegó a su tope.
