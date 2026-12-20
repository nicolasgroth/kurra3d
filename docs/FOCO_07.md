<!--
 * @file docs/FOCO_07.md
 * @description Foco 07 · Paridad de edición y rendimiento con modelos grandes
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->
# Foco 07 · Paridad de edición y rendimiento con modelos grandes

**16 de diciembre de 2026** · Rama local `codex/foco-05`, continuación de [Foco 06](FOCO_06.md) (`b038ee30`). [Plan de cierre](PLAN_CIERRE_24_DIC.md).

La siguiente entrega está en [Foco 08 · Inspector según la selección](FOCO_08.md).

## Alcance y coordinación

Clásico sigue siendo la opción inicial. Foco usa el mismo visor, comandos, proyecto e historial. La base al comenzar era `27d9a36e`. Durante las pruebas se incorporaron a Foco los dos cambios documentales de main, `16cfa608` y `2db0a4a5`. Se aprobó el diseño de Reparar, cuyo código aún no está en esta base. La exportación por pieza de Claude sigue en `feat/exportar-piezas-3mf`, pendiente de validar las nuevas muestras con perfil de laminador. Las pruebas de Foco no certifican esa rama. No se cambió el motor, el formato, la paleta, el servidor MCP ni los tipos compartidos en este lote. Los cambios de notas de placas siguen en la rama de revisión de formato.

| ID | Resultado y criterio | Archivos |
| --- | --- | --- |
| F07-01 | En Foco, seleccionar una pieza, pulsar **S** y elegir X, Y o Z para espejar. Se respeta la correspondencia de los ejes de usuario, el apoyo en la cama, las normales salientes y un paso de historial. Los cambios manuales pendientes deben aplicarse o cancelarse primero. | `src/components/foco/FocoTransform.tsx`, `focoTransform.css`, `transform.test.tsx`, `e2e/foco-espejar.spec.ts` |
| F07-02 | Acceder al mismo inspector y a la lista real en ambos diseños desde las pruebas de ahuecado, roscas y simplificación. Entrar en Rosca ISO por Insertar. | `e2e/qa19-ahuecar-volumen.spec.ts`, `tapa-roscada.spec.ts`, `simplificar-titulo-fijo.spec.ts` |
| F07-03 | Ejecutar cada importación en una instancia aislada, contrastar recuentos y observar pausas, memoria privada, apertura de la paleta y Deshacer. | `scripts/medir-rendimiento-foco.mjs`, `scripts/foco-memoria.mjs` |

### Conclusiones para el equipo

- Los **48 recorridos** de la matriz acumulada tienen resultados satisfactorios en ambas interfaces. Las **20 importaciones** de modelos grandes conservaron los recuentos de objetos y triángulos, permitieron abrir la paleta y volvieron a cero objetos con Deshacer. Esto cubre esos casos web, sin acreditar equivalencia en todo el producto.
- El 3MF tardó cerca de **12,5 s** en la primera carga de ambos diseños. En el STL de 118,76 MB, las primeras cargas quedaron entre 4,21 y 4,32 s. El mayor pico observado en la repetición de ese STL fue **2447 MiB** en Foco y **2377 MiB** en Clásico. La memoria de partida de las repeticiones era mayor en ambos. No se puede deducir una fuga de memoria a partir de dos aperturas con el historial activo.
- En el STL de 99,78 MB, Foco pasó de 6,943 s a 3,973 s en primera apertura al invertir el orden de la prueba. Clásico pasó de 3,729 s a 3,714 s. La diferencia grande de la primera serie no se reprodujo. No hay suficientes repeticiones para declarar más rápido a un diseño.
- La mayor interrupción entre cuadros fue **1075 ms** en Foco y **1042 ms** en Clásico, ambas con el STL de 99,78 MB en la primera serie. Al invertir el orden, los máximos de ese STL bajaron a 592 y 615 ms, respectivamente. Recomiendo investigar primero las pausas del importador compartido en el lote 3 de Claude. No se ha aislado una función concreta como causa.

### Prueba rápida en el editor

1. Abrir [Foco](http://127.0.0.1:5290/?foco=1), importar un STL asimétrico y pulsar **S**. Probar Espejar X y **Ctrl + Z**. Probar dos veces Espejar Z. La pieza debe volver a la misma orientación.
2. Desactivar la aplicación automática y dejar una escala del 150 % pendiente. Los botones de reflejo quedan desactivados. Cancelar y comprobar que se recuperan.
3. Abrir [Clásico](http://127.0.0.1:5290/?foco=0) y repetir con la misma pieza desde Transformación. Para comparar la misma escena abierta, usar el selector de la barra superior en lugar de recargar.

### QA independiente

La primera prueba de reflejo usaba un tetraedro sin centrar. El motor centra X y Z internos y coloca la base en Y = 0 tras cada reflejo. Se corrigió la pieza de prueba sin modificar el motor. QA pidió comprobar el volumen con signo tras un solo reflejo, ya que un doble reflejo podría ocultar un error en el orden de las caras. También se exige que Simplificar llegue a desplazar al menos 60 px el informe para comprobar el encabezado fijo. Se revisaron ambas correcciones.

**Verificación visual**. En producción y con un STL de 73.190 triángulos a 1024 × 768, se comprobó que los tres controles se ven sin desbordar el grupo en español, inglés, alemán, francés, hindi y chino. Cada botón tiene nombre accesible y ayuda con el eje. Se añadió el rótulo visible Espejar malla y el mismo código de color que indica X, Y y Z en los campos de precisión. La comprobación lingüística fue de presencia, no de traducción nativa. La captura local queda en `output/playwright/foco07/espejar-1024.png`.

**Pruebas de interfaz**. TypeScript y 274 pruebas de 21 archivos pasaron con `node scripts/comprobar-foco.mjs interfaz`. Compilación con `npm.cmd run build` y verificación de 22 archivos sin ganchos de desarrollo. Sigue pendiente reducir el tamaño de algunos fragmentos de JavaScript. El mayor ocupa cerca de 3,98 MB antes de comprimir.


## Comparación de recorridos

| Área | Casos distintos por diseño | Foco | Clásico |
| --- | ---: | --- | --- |
| Reparación, quitar fragmentos, escena 3MF y vista de corte | 6 | F06 | F06 |
| Navegación por placas y distribución, temas claro y oscuro | 34 | F06 | F07 |
| Ahuecado con verificación de volumen tras reimportar y rechazo de pared excesiva | 2 | F07 | F07 |
| Encabezado del informe de Simplificar a 1024 × 768 y 1280 × 720 | 2 | F07 | F07 |
| Recipiente con tapa a 1024 y 1440 px, perno y tuerca | 3 | F07 | F07 |
| Espejar los tres ejes y deshacer en un STL asimétrico a 1024 px | 1 | F07 | F07 |
| **Total acumulado** | **48** | **48** | **48** |

Se cuentan escenarios distintos entre los dos lotes. La repetición de Simplificar con la aserción reforzada no suma otro caso. En F07 se ejecutaron 10 recorridos en Foco y 44 en Clásico, incluidos esos cuatro reensayos. Se volvió a probar Espejar en Foco después de afinar su presentación. La cifra acumulada expresa la cobertura de esta matriz. Quedan fuera otras operaciones del editor, los laminadores y el escritorio nativo.

Para repetir los ocho casos de edición del lote usar el servidor de desarrollo en 5290. Ejecutar con ambas URL y mantener un trabajador. La instrumentación de estado se limita a desarrollo.

```powershell
foreach ($modo in '1','0') {
  $env:KURA_URL = "http://127.0.0.1:5290/?foco=$modo"
  node node_modules/@playwright/test/cli.js test --project chromium --workers=1 e2e/foco-espejar.spec.ts e2e/qa19-ahuecar-volumen.spec.ts e2e/simplificar-titulo-fijo.spec.ts e2e/tapa-roscada.spec.ts
}
```

Para incluir las 34 comprobaciones de placas, añadir `e2e/placas-1024.spec.ts` y `e2e/placas-repartir.spec.ts`. Los otros seis recorridos se detallan en [Foco 06](FOCO_06.md).

## Medición de producción en Windows

Se usó Chrome 159.0.8154.60. Los tres modelos proceden de la carpeta de muestras facilitada por Nicolás. Las etiquetas A, B y C sustituyen los nombres privados. Las cifras de tiempo incluyen la automatización. Se midió antes del último ajuste visual de los botones de espejo, que solo se muestran en Escalar. En esta serie se mide el navegador completo en Windows, fuera de la compilación de desarrollo.

| Modelo | Tamaño decimal | Objetos | Triángulos | Referencia en F06 |
| --- | ---: | ---: | ---: | ---: |
| A · 3MF | 42,61 MB | 4 | 3.110.226 | 8 |
| B · STL | 118,76 MB | 1 | 2.375.160 | 10 |
| C · STL | 99,78 MB | 1 | 1.995.274 | 9 |

La serie 1 siguió el orden A, B, C. Clásico se probó primero en A y C. En B se probó primero Foco. En la serie 2 se comenzó por C con Foco, luego B con Clásico. En cada caso se repitió la carga tras Deshacer en la misma pestaña. La diferencia registrada en C motivó esa segunda serie. No se eliminó ningún valor atípico.

| Serie | Modelo | Diseño | Apertura | Carga s | Pausa ms | Paleta ms | Deshacer ms | Base MiB | Pico MiB | Tras deshacer MiB |
| ---: | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | A | Clásico | primera | 12,579 | 291 | 207 | 102 | 595 | 1665 | 1110 |
| 1 | A | Clásico | repetida | 11,915 | 251 | 91 | 101 | 1110 | 1675 | 1318 |
| 1 | A | Foco | primera | 12,547 | 299 | 172 | 97 | 605 | 1656 | 1168 |
| 1 | A | Foco | repetida | 12,100 | 252 | 153 | 100 | 1168 | 1680 | 1182 |
| 1 | B | Clásico | primera | 4,314 | 601 | 203 | 257 | 604 | 1384 | 1514 |
| 1 | B | Clásico | repetida | 4,414 | 610 | 92 | 88 | 1514 | 2351 | 1754 |
| 1 | B | Foco | primera | 4,214 | 578 | 170 | 220 | 613 | 1373 | 1381 |
| 1 | B | Foco | repetida | 4,274 | 526 | 87 | 97 | 1338 | 2447 | 1739 |
| 1 | C | Clásico | primera | 3,729 | 569 | 184 | 233 | 596 | 1237 | 1364 |
| 1 | C | Clásico | repetida | 4,932 | 1042 | 171 | 206 | 1366 | 2060 | 1575 |
| 1 | C | Foco | primera | 6,943 | 1075 | 409 | 362 | 614 | 1221 | 1249 |
| 1 | C | Foco | repetida | 6,523 | 751 | 93 | 110 | 1270 | 2138 | 1368 |
| 2 | C | Clásico | primera | 3,714 | 574 | 186 | 203 | 618 | 1242 | 1385 |
| 2 | C | Clásico | repetida | 3,809 | 615 | 88 | 95 | 1385 | 2134 | 1596 |
| 2 | C | Foco | primera | 3,973 | 592 | 184 | 223 | 616 | 1232 | 1415 |
| 2 | C | Foco | repetida | 4,064 | 525 | 99 | 90 | 1394 | 1987 | 1605 |
| 2 | B | Clásico | primera | 4,285 | 593 | 174 | 208 | 596 | 1391 | 1277 |
| 2 | B | Clásico | repetida | 4,547 | 628 | 114 | 120 | 1315 | 2377 | 1666 |
| 2 | B | Foco | primera | 4,214 | 576 | 180 | 222 | 622 | 1382 | 1351 |
| 2 | B | Foco | repetida | 4,745 | 570 | 110 | 179 | 1560 | 2330 | 1590 |

El pico corresponde al intervalo de importación. La lectura posterior a Deshacer puede ser mayor. Se obtuvieron 288 lecturas durante las importaciones, una de ellas parcial porque la lista de procesos cambió durante el muestreo. El mayor intervalo entre lecturas fue de 967 ms. Los máximos observados pueden subestimar el pico real. Registro local en `output/playwright/foco07/rendimiento.csv` y detalles en `output/playwright/rendimiento-HTxXvv/resultados.json` y `output/playwright/rendimiento-kEoG8N/resultados.json`.

## Cómo medir de nuevo

Usar un puerto propio y ejecutar un solo navegador 3D a la vez. En una terminal, desde la rama y con las dependencias instaladas, ejecutar la compilación y servirla en el puerto 5192.

```powershell
npm.cmd run build
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 5192 --strictPort
```

En otra terminal, con Chrome instalado, ejecutar el perfil. Los archivos se pasan como argumentos individuales y se leen sin modificarlos. Para incluir la procedencia del ensayo en el registro local se guardan sus nombres base fuera de Git.

```powershell
$env:KURA_URL='http://127.0.0.1:5192/'
node scripts/medir-rendimiento-foco.mjs 'MODELO_A.3mf' 'MODELO_B.stl' 'MODELO_C.stl'
node scripts/medir-rendimiento-foco.mjs --foco-primero 'MODELO_C.stl' 'MODELO_B.stl'
```

- Por archivo y diseño se crea una instancia aislada de Chrome sin ventana en español a 1280 × 800. La primera apertura parte con el motor preparado y la escena vacía. La repetida usa la misma página tras Deshacer y conserva el historial. El orden entre diseños se alterna por archivo. No se vacía la caché del sistema operativo.
- **Importación** mide desde antes de entregar el archivo hasta dos llamadas de animación después de que el contador muestre objetos. Es una aproximación al primer cuadro útil, sin medir directamente la GPU. **Pausa** es el mayor intervalo observado entre llamadas de animación durante la carga. Puede incluir espera del navegador o del sistema.
- **Paleta** mide el tiempo para abrir Buscar comandos con Ctrl + K después de importar. **Deshacer** mide desde pedir el clic hasta volver a cero objetos y esperar dos cuadros. Ambos incluyen la automatización.
- **Memoria** en Windows usa la suma de bytes privados comprometidos de los procesos de esa instancia de Chrome, identificados por CDP. El pico incluye el navegador, el renderizador y los procesos auxiliares. Se registra la base previa a cada importación, el máximo observado y una lectura un segundo después de deshacer. Puede quedar memoria por el historial o el recolector. El valor no equivale a RAM física exclusiva. Se muestrea a intervalos nominales de 250 ms, por lo que un pico breve podría no registrarse. Fuera de Windows se omiten las lecturas de memoria.

## Valoración y siguientes pasos

La primera evaluación interna dio **91,4/100**. Funcionalidad observada 96, usabilidad 85, diseño visual 87, código 94 y comentarios 95. El evaluador advirtió que tres iconos iguales junto a los porcentajes podían confundirse con ajustes de escala. El grupo recibió un nombre visible y colores por eje. QA revisó la corrección y la opción de invertir el orden de los ensayos.

**Segunda evaluación interna tras el ajuste visual y el nuevo QA**. Función observada 96, usabilidad 93, diseño visual 92, código 94 y comentarios 95. La media simple fue **94/100**. Se comprobó la visibilidad del título sin solaparse con las teclas de eje en los seis idiomas a 1024 px. El mayor pendiente sigue siendo el comportamiento durante las cargas grandes.

- **Rendimiento compartido**. Entregar a Claude las series A, B y C para el lote Importar sin pausa. Repetirlas sobre la misma máquina cuando se integre. Con una traza del hilo principal, distinguir lectura de archivo, conteo de cuerpos, cálculo de límites, carga de geometría al visor y acciones durante el renderizado. El perfil actual mide síntomas, sin determinar la contribución individual de esas operaciones.
- **Memoria**. Comparar una secuencia de varias importaciones y deshacer con una secuencia de proyecto nuevo entre cargas. Distinguir el consumo del historial, los recursos del visor y la memoria de los trabajadores. Comprobar si la memoria se estabiliza sin perder Rehacer.
- **Paridad funcional**. Probar la exportación 3MF por pieza con perfil de laminador y las correcciones de Reparar cuando estén en main. Incluir materiales y placas, avisos, volúmenes de cuerpos cruzados y los cambios que lleguen de roscas y Simplificar. Falta la revisión nativa, el zoom y el lector de pantalla.
- **Entrega**. Mantener Foco opcional. Conservar por separado la propuesta v8 de notas de placa. La valoración interna se refiere a esta muestra y no sustituye la decisión de los evaluadores del proyecto.

Se usaron tareas acotadas de inventario, desarrollo, QA y evaluación. El mismo subagente de desarrollo se reutilizó de forma secuencial y el de QA volvió a revisar los hallazgos. No se dispone de consumo real por subagente.
