# Diseño: dos carriles de trabajo, módulos y Dividir por zonas

Estado: **aprobado por el autor el 30-nov-2026.** Las reglas de trabajo (sección 3) ya están en `CLAUDE.md` y en la skill `lote`; los módulos y Dividir por zonas todavía no están programados.

Lo marcado «(autor)» lo pidió o decidió el autor en la conversación del 30-nov. Lo marcado «(propuesta)» lo completó el orquestador y se puede corregir.

## 1. Por qué

El autor pidió ordenar la forma de trabajo: cerrar primero lo funcional, dejar interfaz y usabilidad para una etapa propia, y que cada funcionalidad sea una pieza que se prende o apaga, con el mismo molde que después usarán las extensiones. Todo gastando menos.

Lo que muestran los registros:

- La nota de usabilidad varía sola unos 4 puntos: placas dio 84, 80, 84 y 83 en sus últimas cuatro rondas, de diez. Un mínimo de 85 sobre esa nota no converge.
- Simplificar costó cerca de 2,5 millones de tokens en 11 agentes para llegar a 86 en usabilidad y 86 en funcional.
- Los hallazgos de usabilidad se repiten de una funcionalidad a otra (foco que se pierde, Enter que crea, estado fuera de vista, dos paneles a 1024 px) y se corrigen de a una.
- Una funcionalidad nueva toca unos 50 archivos, porque se inscribe a mano en 8 a 10 listas: catálogo de acciones, paleta, panel, nombres y esquemas de comandos, bus, herramienta MCP, motor sin interfaz y textos en 6 idiomas.
- Con la nota funcional sola, de lo abierto solo quedan bajo el mínimo las dos variantes de Dividir (84 y 80).

## 2. Qué se busca

- Cerrar una funcionalidad en lo funcional con un lote de desarrollo y una evaluación.
- Agregar una funcionalidad inscribiéndola en un solo lugar.
- Que el usuario pueda activar y desactivar módulos.
- Dividir por zonas de la figura, editables antes de cortar.

No se busca ahora: el cargador de extensiones de terceros (aislamiento y permisos, ticket EXT-01), migrar de una vez todo lo existente al registro, ni rediseñar la interfaz.

Sería un fracaso aunque funcione: que cambien los menús de lo que no se migró (hay 176 archivos de recorridos que dependen de ellos), que un módulo apagado impida abrir un proyecto, o que el carril funcional entregue algo que no se puede usar en la app.

## 3. Dos carriles (autor: la separación; propuesta: el detalle)

| | Carril funcional | Carril de interfaz |
|---|---|---|
| Alcance | Motor, operaciones, comandos, MCP y un panel básico que permita usarla | Foco, teclado, disposición a 1024 px, textos, estados, indicador de trabajo |
| Unidad de trabajo | Una funcionalidad | Un patrón aplicado a todos los paneles |
| Se cierra con | Pruebas de geometría del área, un recorrido principal en navegador y **una** evaluación funcional, mínimo 85 | Un recorrido automático por patrón, reutilizable en todos los paneles |
| Evaluador de usabilidad | No corre | Solo al cierre de versión, con dos evaluadores sobre la misma versión |
| Evaluador de código | Solo si el lote cambia arquitectura | Al cierre de versión |
| Guía y capturas | No; el tablero anota «guía pendiente» | Sí, cuando la interfaz de esa función ya no va a cambiar |
| Tope | Dos rondas de corrección; si no llega, queda como módulo experimental apagado y se sigue | Dos rondas por patrón |

Quedan en pausa hasta abrir el carril de interfaz: indicador de trabajo, lote de foco, placas (83), centro de mensajes, patrones, asistentes roscados, usabilidad de Dividir y de instrucciones de armado, instalador de Windows.

Aplicado en `CLAUDE.md` el 30-nov: la sección «Dos carriles» (cuándo corre cada evaluador y el agente de QA), la regla 6 (mínimo por carril y tope de dos rondas) y la regla 9 (guía y capturas en el carril de interfaz). La skill `lote` sigue las mismas reglas.

## 4. Módulos

Un módulo es una funcionalidad con un manifiesto interno: identificador, nombre, estado (`estable` o `experimental`), si viene activo, y lo que aporta: acciones de menú, comandos, herramientas MCP, panel, modo de vista y atajos.

- El menú Acciones, la paleta, el panel contextual, el bus de comandos y la lista de herramientas MCP se arman leyendo el registro.
- Módulo apagado: no aparece en menús ni en la paleta, sus comandos responden con un error tipado «módulo desactivado» y su herramienta MCP no se lista. Los proyectos se abren igual, porque la geometría ya está guardada.
- Los interruptores van en Ajustes › Módulos y se guardan en las preferencias, no en el proyecto.
- El manifiesto usa la misma forma `contributes` de `docs/EXTENSIONES.md`. Una extensión de terceros solo agrega aislamiento y permisos.
- El registro respeta la regla de dependencias: la parte pura (identificador, comandos, acciones) vive en el núcleo y el panel se enlaza desde los componentes.
- Migración gradual: el registro nace con los módulos nuevos. Lo existente se migra cuando un lote lo toque, sin cambiar sus menús.

Caminos considerados:

| Camino | A favor | En contra |
|---|---|---|
| **Registro con manifiesto** (elegido) | Da el interruptor, baja los archivos por funcionalidad y es la base de las extensiones | Un lote de arquitectura sin nada nuevo a la vista |
| Solo interruptores sobre el código actual | Barato y rápido | Cada funcionalidad sigue inscrita en 8 a 10 listas; no sirve de base a extensiones |
| Sistema de extensiones completo ahora | Es el destino final | Caro, y todavía no hay terceros que lo usen |

## 5. Dividir como módulo (autor)

Tres formas, cada una activable por separado:

| Forma | Estado |
|---|---|
| Rejilla automática | Existe |
| Cortes a mano | Existe; funcional 84 |
| Por zonas de la figura | Nueva; reemplaza a «Por las partes de la figura» |

Recorrido de «Por zonas»:

1. **Detectar.** El programa muestra la figura con sus zonas en colores. Ya existe: `detectStructuralRegions` y el coloreado de `src/engine/segmentation/`.
2. **Editar.** El usuario junta zonas (piernas con cadera) o subdivide una, pidiendo que se vuelva a detectar dentro de ella o agregando un corte a mano limitado a esa zona.
3. **Revisar.** Cada zona dice si cabe en la cama. La que no cabe queda marcada y ofrece volver a dividirla; no se corta sola (propuesta).
4. **Cortar.** Por cada frontera entre dos zonas, un plano ajustado a ella. El corte es local: separa solo esas dos zonas. Uniones, conectores, marcas, firmeza y validación de armado siguen como hoy.
5. **Frontera que no admite plano** (muy curva, como una capa pegada a la espalda): se avisa y el usuario junta las zonas o corta a mano.

Las piezas se nombran por zona («Zona 1», renombrable) en vez de A1, B1 (propuesta).

Forma del corte entre zonas:

| Camino | A favor | En contra |
|---|---|---|
| **Corte plano** (elegido por el autor) | Cara lisa con conectores y marcas, se apoya en la cama, reutiliza cortes a mano | No sirve en fronteras muy curvas |
| Seguir la costura natural | Se nota menos en la figura armada | Cara curva, sin conectores, se imprime peor, motor nuevo |
| Estrechamientos por eje (lo actual) | Ya existe | Corta todo el modelo; no separa un brazo; útil en 1 de 5 figuras de prueba |

«Por las partes de la figura» no recibe más trabajo y se retira cuando «Por zonas» la reemplace. Su comando y su herramienta MCP siguen respondiendo mientras tanto.

Queda para quien lo programe, con diseño breve antes: el método del corte local (sugerencia: partir por el plano, separar en cuerpos y volver a unir los que no son de la zona), cómo medir si una frontera admite plano, y cómo se guardan las zonas editadas (etiqueta por triángulo más la huella de la malla).

## 6. Otros módulos previstos (autor)

- **Vista de corte.** Un plano horizontal, vertical o inclinado que se mueve y gira; la figura se ve cortada y con la sección resaltada. Solo vista: no cambia la geometría. Sería el primer módulo nacido en el registro.
- **Detallar.** Lo contrario de Simplificar. Parte de «Refinar», que ya existe, más suavizado con aristas protegidas. Quita el facetado; no crea detalle que el modelo no trae, y debe decirlo.

## 7. Orden y costo (propuesta)

Hasta el miércoles 2-dic a las 22:00 queda 16 % de la semana; se reservan 4 puntos.

| # | Qué | Quién | Costo estimado |
|---|---|---|---|
| 1 | Cortes a mano, funcional: una unión inclinada junto a otro plano pasa a «para pegar» sin necesidad ni aviso; espigas a 1,2 mm del borde calificadas «Firme»; aviso «el modelo es grande» en una caja de 12 triángulos. Solo `src/engine/split/` y sus pruebas | `dev-motor`, 30 min, tope 60 | 2 a 3 puntos |
| 2 | Evaluación funcional de cortes a mano | `eval-funcional` | 1 punto |
| 3 | Aplicar las reglas nuevas en `CLAUDE.md` y los registros | Orquestador | 1 punto |

Desde el jueves 3-dic, con la semana nueva, cada uno con su diseño breve antes de programar:

4. Registro de módulos mínimo y Vista de corte como piloto.
5. Dividir como módulo y «Por zonas»: edición de zonas y corte local.
6. Detallar.
7. Abrir el carril de interfaz.

Los hallazgos de cortes a mano que son del visor (los planos en Z no se dibujan; con planos que se cruzan desaparecen todos) pasan al carril de interfaz.
