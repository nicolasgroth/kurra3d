---
name: lote
description: Ejecuta un lote de trabajo de Kurra Studio de punta a punta (desarrollo, QA, evaluación a ciegas, registro). Úsalo cuando el usuario pida implementar, corregir o cerrar una funcionalidad o ticket del tablero.
---

# Lote de Kurra Studio

Sigue estos pasos en orden. Las reglas de fondo están en `CLAUDE.md`.

1. **Definir.** Toma el ticket de `docs/TABLERO.md` / `docs/PLAN_DESARROLLO.md`. Escribe el alcance en una frase, las rutas que se pueden tocar, los criterios de aceptación medibles, el tiempo estimado y el carril (funcional o de interfaz; ver «Dos carriles» en `CLAUDE.md`). Si tiene más de 8 objetivos, divídelo.
2. **Mover en el tablero** a "En desarrollo" (`docs/TABLERO.md`).
3. **Desarrollar.** Lanza `dev-motor`, `dev-ui` o `dev-mecanico` según corresponda, en un worktree si hay otros lotes en paralelo. El encargo incluye rutas permitidas y prohibidas, criterios, estimado y tope, y la regla del latido.
4. **Integrar.** Une la rama del agente a una rama `tipo/ticket`. Corre `npx tsc -b`, `npx vitest run`, `npm run mcp:test` y, si tocó Rust, `cargo test --lib`. Lee la revisión automática de seguridad y corrige lo real.
5. **QA.** Solo en el carril de interfaz, o si el lote funcional cambia un recorrido en navegador más allá del panel básico. Mueve a "En QA" y lanza `qa` con el ticket, los criterios y el diff. Los fallos vuelven al desarrollador; se repite hasta aprobar.
6. **Evaluar.** Mueve a "En evaluación" y lanza los evaluadores del carril (carril funcional: solo `eval-funcional`, más `eval-codigo` si el lote cambia arquitectura; `eval-usabilidad` solo al cierre de versión), con las funcionalidades que cambiaron y cómo ejecutarlas. No les pases notas previas, umbral, informe de QA ni autor. `eval-usabilidad` es el único que usa el navegador.
7. **Decidir.** Bloqueo duro o alguna nota bajo 85: corregir y reevaluar con un evaluador nuevo (máximo 2 rondas; si no llega, la funcionalidad queda como experimental apagada, se avisa al autor y se sigue). Si el desarrollador discute una medición del evaluador, se resuelve con una prueba reproducible, no por opinión.
8. **Cerrar.** Une a `main`, sube, y actualiza `docs/TABLERO.md` (etapa y notas), `docs/EVALUACIONES.md` (notas, motivos, modelo, duración y tokens de cada agente), `docs/FUNCIONALIDADES.md`, `CHANGELOG.md` y `README.md` si cambió algo visible. En el carril funcional no se hacen guía ni capturas: el tablero anota «guía pendiente». Borra worktrees y ramas ya integradas.

Durante todo el lote revisa los latidos en `.eval-tmp/agentes/` antes de cada mensaje al usuario.
