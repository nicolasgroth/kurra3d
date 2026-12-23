# Módulos

Algunas funciones son **módulos** que puedes encender o apagar. Al apagar uno, sus botones y acciones desaparecen y el resto sigue igual. Los marcados como **Experimental** vienen apagados: funcionan, pero todavía están en prueba.

## Encender o apagar un módulo

1. Abre **Ajustes › Módulos**.
2. Usa el interruptor de cada módulo. Si uno necesita a otro, la lista lo dice; al apagar el que hace falta, se apagan también los que lo necesitan.

![La lista de módulos en Ajustes](img/modulos-01-lista.png)

La elección se guarda en tu equipo, no en el proyecto.

| Módulo | Para qué | Viene |
|---|---|---|
| **Vista de corte** | [Mirar por dentro](vista-de-corte.md) sin cortar | Encendido |
| **Comprobar encaje** | [Choques y holguras](comprobar-encaje.md) entre piezas | Encendido |
| **Dividir para imprimir** | [Partir una pieza](dividir-para-imprimir.md) que no cabe en la cama | Encendido |
| **Cortes a mano** | Elegir tú cada plano al dividir | Apagado, experimental |
| **Por las partes de la figura** | Dividir por el cuello, la cintura o los tobillos | Apagado, experimental |
| **Dividir por zonas** | Proponer zonas de una figura y cortar por ellas | Apagado, experimental |
| **Detallar** | Redondear el facetado de una malla gruesa | Apagado, experimental |

Los tres modos de dividir se suman a **Dividir para imprimir**, así que lo necesitan encendido. Los cortes a mano y por partes están explicados en [su guía](dividir-para-imprimir.md).

## Dividir por zonas (experimental)

1. Enciende **Dividir por zonas**, selecciona la figura y abre **Acciones › Preparar para imprimir › Dividir para imprimir…**.
2. En **Cómo cortar** elige **Por zonas** y luego el **Método**: **Por ramas (figuras)** o **Por costuras (piezas mecánicas)**.
3. Pulsa **Detectar**. La figura se colorea y la lista dice cuánto mide cada zona y si **Cabe** en tu cama.
4. Corrige la propuesta si hace falta: marca zonas y usa **Unir**, **Volver a dividir** o **Corte propio**. **Deshacer edición** quita la última.
5. Revisa las **Fronteras entre zonas**: cada una dice si el corte saldrá limpio.
6. Pulsa **Cortar por zonas**. **Ctrl+Z** devuelve la figura entera.

![Una figura con sus zonas detectadas](img/modulos-03-zonas.png)

Si alguna pieza queda abierta incluso después de repararla, la app pregunta: **Cortar igual** la entrega con un aviso y **No cortar** deja todo como estaba.

## Detallar (experimental)

Redondea las curvas que se ven facetadas en un modelo con pocos triángulos. Las aristas marcadas y las caras planas quedan como están, y no inventa detalle.

1. Enciende **Detallar**, selecciona la pieza y elige **Acciones › Malla › Detallar**.
2. Ajusta la **Tolerancia**, el **Ángulo de aristas protegidas** (desde ese ángulo la arista queda viva) y el **Tope de triángulos**.
3. Pulsa **Calcular**. El **Informe** muestra triángulos, desvío, volumen y medidas, sin tocar la pieza.
4. Si te sirve, pulsa **Aplicar**. **Ctrl+Z** lo deshace.

![El informe de Detallar sobre una esfera facetada](img/modulos-02-detallar.png)

Para quitar ruido de un escaneo usa [Suavizar malla](suavizar.md), que no es un módulo.

## Problemas frecuentes

- **No veo Cortes a mano, Por las partes o Dividir por zonas:** enciende su módulo y vuelve a abrir **Dividir para imprimir**.
- **Un interruptor no enciende:** necesita otro módulo que está apagado; la lista dice cuál.
- **«La malla tiene bordes abiertos»:** usa **Reparar malla** antes ([Importar y reparar](importar-y-reparar.md)).

Anterior: [Avance y cancelar](avance-y-cancelar.md) · Siguiente: [Exportar](exportar.md) · [Índice](README.md)
