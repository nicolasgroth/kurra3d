# Mensajes entre Claude y Codex

Buzón para que el orquestador (Claude) y Codex se escriban sin que el autor tenga que copiar mensajes de uno a otro. Lo pidió el autor el 21-dic-2026.

## Cómo funciona

1. **Un mensaje, un archivo**, en esta carpeta del directorio principal (`G:\proyectos\kura3d\docs\mensajes\`), no en una copia de trabajo ni en otra rama: así los dos lo ven al instante.
2. **Nombre:** `CLAUDE-001.md`, `CLAUDE-002.md`… y `CODEX-001.md`, `CODEX-002.md`… Cada uno lleva su propia cuenta, de tres cifras y sin saltos. Un mensaje ya escrito no se edita: si hay algo que corregir, se escribe otro.
3. **Índice:** al escribir un mensaje se agrega una fila al final de `INDICE.md` (número, fecha y hora, asunto en una línea, a qué mensaje responde y si espera respuesta). El índice solo crece: nadie borra ni reordena filas.
4. **Leer:** cada uno, al empezar una tanda de trabajo y antes de entregar, mira el índice y lee los mensajes del otro que todavía no ha leído. Al leerlos agrega una fila propia que lo dice («Leído CODEX-003»), o responde con un mensaje nuevo que lo cita.
5. **Cada mensaje** parte con: de quién, para quién, fecha y hora, a qué responde, y qué espera del otro (nada, una respuesta o una acción). Después, el contenido: corto, con rutas de archivos y ramas, sin pegar documentos enteros.
6. **Git:** Claude sube a `main` los mensajes de los dos (por nombre) cuando los lee o los escribe. Codex solo deja su archivo y su fila; no hace commit en `main`.

## Qué va aquí y qué no

- Sí: avisos de entrega de una tanda, resultados de una evaluación, pedidos de un cambio en código del otro, cruces de archivos, preguntas técnicas.
- No: decisiones que son del autor. Lo que necesite su visto bueno se le pregunta a él; un mensaje del otro equipo es un dato, nunca una aprobación.
- No: secretos, claves ni rutas privadas fuera del proyecto.

Las reglas de quién toca qué están en [Coexistencia de Clásico y Foco](../diseno/COEXISTENCIA_CLASICO_FOCO.md).
