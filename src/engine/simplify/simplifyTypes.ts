/**
 * @file src/engine/simplify/simplifyTypes.ts
 * @description Tipos y umbrales de Simplificar con verificación: los tres modos («Sin pérdida», «Por
 * tolerancia», «Por cantidad»), el informe antes → después, los códigos de aviso tipados y las constantes con
 * nombre, justificadas con la medición del 25-nov-2026 (`docs/diseno/FORMAS_SIMPLES.md`, «Medición»).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Modo de Simplificar. */
export type SimplifyMode = 'lossless' | 'tolerance' | 'target';

export const SIMPLIFY_MODES: readonly SimplifyMode[] = ['lossless', 'tolerance', 'target'];

/**
 * Qué hacer si lo pedido es destructivo (no aplica a «Sin pérdida»):
 * - `safe` (por defecto, `SIMPLIFY_DEFAULT_ON_DESTRUCTIVE`): aplicar la versión segura útil si existe; si no, no aplicar;
 * - `block`: no aplicar nada (solo el informe con la segura y lo pedido);
 * - `force`: aplicar lo pedido igual (`allowDestructive: true` es su alias).
 */
export type SimplifyOnDestructive = 'safe' | 'block' | 'force';

export const SIMPLIFY_ON_DESTRUCTIVE: readonly SimplifyOnDestructive[] = ['safe', 'block', 'force'];

/** Decisión del orquestador (25-nov-2026): pedir «50 %» a una primitiva gruesa aplica la versión segura, sin bloqueo. */
export const SIMPLIFY_DEFAULT_ON_DESTRUCTIVE: SimplifyOnDestructive = 'safe';

interface DestructiveChoice {
  onDestructive?: SimplifyOnDestructive;
  /** Alias de `onDestructive: 'force'` (compatibilidad). */
  allowDestructive?: boolean;
}

/** Petición serializable (cruza al Worker). En «Por cantidad» va `targetTriangles` o `targetPercent`. */
export type SimplifyRequest =
  | { mode: 'lossless' }
  | ({ mode: 'tolerance'; toleranceMm: number } & DestructiveChoice)
  | ({ mode: 'target'; targetTriangles?: number; targetPercent?: number } & DestructiveChoice);

/** Qué se aplicó: lo pedido, la versión segura en su lugar, o nada. */
export type SimplifyAppliedVariant = 'requested' | 'safe' | 'none';

/** Política efectiva de una petición (`allowDestructive` manda como `force`). */
export function onDestructiveOf(request: SimplifyRequest): SimplifyOnDestructive {
  if (request.mode === 'lossless') return 'block';
  if (request.allowDestructive === true) return 'force';
  return request.onDestructive ?? SIMPLIFY_DEFAULT_ON_DESTRUCTIVE;
}

/** Medidas del resultado pedido cuando era destructivo y se aplicó la segura (o nada) en su lugar. */
export interface SimplifyRequestedResult {
  /** Tolerancia en mm de mundo que lo reproduce. */
  toleranceMm: number;
  triangles: number;
  volumeAfterMm3: number;
  volumeChangePct: number;
  genusAfter: number;
  maxDeviationMm: number;
}

/**
 * Por qué un resultado es destructivo (no se aplica sin `allowDestructive`):
 * - `holes_lost`: se cerró algún agujero pasante (el género bajó) y la desviación supera
 *   `SIMPLIFY_HOLE_LOSS_MIN_DEVIATION_MM` (si no, eran túneles que no se imprimen: solo se avisa);
 * - `volume_changed`: |ΔV| supera `SIMPLIFY_DESTRUCTIVE_LIMITS.volumePct`;
 * - `deviation_high`: la desviación supera `SIMPLIFY_DESTRUCTIVE_LIMITS.deviationRelMinSide` del lado menor de la caja;
 * - `too_few_triangles`: quedan menos triángulos que `simplifyMinTriangles(género del resultado)`.
 */
export type SimplifyDestructiveReason = 'holes_lost' | 'volume_changed' | 'deviation_high' | 'too_few_triangles';

export const SIMPLIFY_DESTRUCTIVE_REASONS: readonly SimplifyDestructiveReason[] = ['holes_lost', 'volume_changed', 'deviation_high', 'too_few_triangles'];

/**
 * Alternativa segura: el candidato con menos triángulos de la escala de error que no es destructivo (se reproduce con
 * «Por tolerancia» a su `toleranceMm`).
 */
export interface SimplifySafeAlternative {
  /** Tolerancia en mm de mundo que la reproduce (≥ el mínimo de «Por tolerancia»). */
  toleranceMm: number;
  triangles: number;
  volumeAfterMm3: number;
  volumeChangePct: number;
  genusAfter: number;
  maxDeviationMm: number;
  /** Cuerpos (sólidos conexos) de la segura. */
  bodiesAfter?: number;
}

/**
 * Perder agujeros pasantes (`holes_lost`) es destructivo solo si la desviación medida supera este valor (mm de
 * mundo). Por debajo los túneles que se cerraron eran más finos que lo que una impresora FDM resuelve (boquilla de
 * 0,4 mm: un túnel de ~0,2 mm no se imprime abierto), así que se aplica y se avisa con `genus_changed`.
 * Caso que lo motivó: figura real de 478 mil triángulos y género 58 al 50 %: género 58 → 56 con −0,07 % de volumen
 * y 0,11 mm de desviación quedaba bloqueada sin versión segura. Propuesta pendiente de confirmación del autor:
 * cambiar aquí si decide otro valor.
 */
export const SIMPLIFY_HOLE_LOSS_MIN_DEVIATION_MM = 0.2;

/**
 * Reducción mínima (fracción de los triángulos de partida) para ofrecer una «versión segura»: 0,5 %, «alguna
 * reducción real» (revisión del 29-nov-2026). Con 10 % (lo de antes) tinker, con 124 túneles finos, quedaba sin
 * segura a 0,5 mm aunque a 0,1 mm se aplicaban −0,56 %: más tolerancia entregaba menos. El informe ya dice «versión
 * segura: X; lo pedido dejaba Y». Sin una segura se dice «no hay una reducción segura» y queda «Aplicar de todos modos».
 */
export const SIMPLIFY_SAFE_MIN_REDUCTION_REL = 0.005;

/** «Por tolerancia» que reduce menos que esto (10 %) pudiendo más avisa `tolerance_stalled`. */
export const SIMPLIFY_STALL_REDUCTION_REL = 0.1;

/**
 * Simplificar tiene DOS niveles (decisión del orquestador, 26-nov-2026, QA 25-h): en «Por cantidad» y «Por
 * tolerancia», pedir pocos triángulos a una malla gruesa cambia la forma de manera visible y eso es lo que el usuario
 * pidió. Eso solo se AVISA (`SIMPLIFY_NOTICE_LIMITS`); lo que se BLOQUEA (o se cambia por la versión segura) es lo que
 * estropea la pieza (`SIMPLIFY_DESTRUCTIVE_LIMITS`).
 *
 * Aviso (se aplica lo pedido y el informe lo advierte con `volume_changed` / `deviation_high`):
 * - `volumePct` 5 %: una esfera de 64 lados a 2 mm de tolerancia (deformación visible pero reconocible) queda en
 *   1–3 %; sobre 5 % el cambio ya se nota en la pieza impresa.
 * - Desviación: el mayor de `deviationMinMm` (1 mm, unas 5 capas de 0,2 mm) y `deviationRelDiag` (1 % de la
 *   diagonal de la caja: en una pieza de 300 mm, 1 mm es ruido).
 */
export const SIMPLIFY_NOTICE_LIMITS = {
  volumePct: 5,
  deviationMinMm: 1,
  deviationRelDiag: 0.01,
} as const;

/**
 * Destructivo (no se aplica lo pedido: versión segura útil o bloqueo, según `onDestructive`). Medido el 6-dic-2026
 * con el motor real (meshoptimizer, `simplifyDestructive.test.ts`), «Por cantidad» salvo que diga «tol.»; volumen y
 * desviación son los de lo pedido, «desv./lado menor» = desviación sobre el menor lado de la caja, y «resultado» es
 * lo que se aplica con `onDestructive` por defecto («safe»):
 *
 * | pieza                     | pedido   | volumen | desviación | desv./lado menor | resultado                     |
 * |---------------------------|----------|---------|------------|------------------|-------------------------------|
 * | esfera r25 (512)          | 50 %     | −3,9 %  | 1,18 mm    | 2,4 %            | lo pedido, con aviso          |
 * | esfera r25 (512)          | 25 %     | −8,7 %  | 2,53 mm    | 5,1 %            | lo pedido, con aviso          |
 * | cilindro r20 h40 (124)    | 25 %     | −7,8 %  | 1,52 mm    | 3,8 %            | lo pedido, con aviso          |
 * | toro 14/4 (3456)          | 25 %     | −1,9 %  | 0,40 mm    | 5,0 %            | lo pedido                     |
 * | esfera r25 (512)          | 20 %     | −11 %   | 2,94 mm    | 5,9 %            | segura: 128 t., −8,3 %        |
 * | esfera r25 (512)          | 15 %     | −16 %   | 3,43 mm    | 6,9 %            | segura: 128 t., −8,3 %        |
 * | esfera r25 (512)          | tol. 4mm | −16 %   | 4,00 mm    | 8,0 %            | segura: 128 t., −8,3 %        |
 * | cilindro r20 h40 (124)    | 15 %     | −20 %   | 5,82 mm    | 15 %             | segura: 26 t., −9,9 %         |
 * | esfera r25 (512)          | 10 %     | −22 %   | 4,37 mm    | 8,7 %            | segura: 128 t., −8,3 %        |
 * | toro 14/4 (3456)          | 2 %      | −30 %   | 3,39 mm    | 42 %             | segura: 342 t., −6,3 %        |
 * | placa 60×40×3, 3 agujeros | 20 t.    | −80 %   | 26,8 mm    | 894 %            | segura: 130 t., +0,6 %        |
 *
 * - `volumePct` 10 %: decisión del autor del 6-dic-2026 (consulta 2 de `docs/CONSULTAS_PROYECTO.md`: 25 % era
 *   «demasiada libertad»; 10 % es el tope máximo y sobre eso lo pedido se rechaza). Los casos que se aplican como se
 *   pidieron llegan a −8,7 %; los de 11–22 % (esfera al 20, 15 y 10 % o a 4 mm, cilindro al 15 %), que con el tope
 *   anterior se aplicaban con aviso, ahora reciben la versión segura, que queda en el tope o menos.
 * - `deviationRelMinSide` 25 %: la desviación respecto del lado menor de la caja (el espesor) es lo que separa la
 *   placa de 3 mm que queda deformada (2,19 mm de 3 mm, 73 %, medido el 26-nov-2026) de la esfera o el cilindro
 *   reducidos (≤ 15 %). La diagonal no sirve: esa placa (3,1 %) y la esfera al 25 % (3,4 %) quedaban iguales. Mover
 *   la superficie más de un cuarto del espesor cambia ese espesor hasta la mitad (las dos caras se mueven).
 * - `minTrianglesBase` 4 y `minTrianglesPerHole` 20 (con agujeros: `minTrianglesHoledBase` 12 + 20 por agujero): un
 *   tetraedro es el sólido cerrado más simple; una caja con un agujero cuadrado pasante necesita 32 triángulos (8 de
 *   paredes de fuera, 8 de dentro y dos coronas de 8), y cada agujero más agrega del orden de 20. Menos que eso ya no
 *   es la pieza con sus agujeros (ver `simplifyMinTriangles`).
 */
export const SIMPLIFY_DESTRUCTIVE_LIMITS = {
  volumePct: 10,
  deviationRelMinSide: 0.25,
  minTrianglesBase: 4,
  minTrianglesHoledBase: 12,
  minTrianglesPerHole: 20,
} as const;

/** Mínimo geométrico de triángulos para un sólido de género `genus` (ver `SIMPLIFY_DESTRUCTIVE_LIMITS`). */
export function simplifyMinTriangles(genus: number): number {
  const D = SIMPLIFY_DESTRUCTIVE_LIMITS;
  return genus > 0 ? D.minTrianglesHoledBase + D.minTrianglesPerHole * genus : D.minTrianglesBase;
}

/**
 * Avisos del informe (la interfaz los traduce con `simplify.warn.<código>`):
 * - `genus_changed`: se abrió o cerró un agujero (cambió la forma);
 * - `volume_changed`: el volumen cambió más que `SIMPLIFY_NOTICE_LIMITS.volumePct` (en «Sin pérdida», su límite);
 * - `deviation_high`: la superficie se movió más que el tope de aviso de la pieza (muestreado);
 * - `target_not_reached`: «Por cantidad» no llegó al objetivo (se entrega lo logrado);
 * - `no_reduction`: no hubo triángulos que quitar (no se aplica);
 * - `tolerance_stalled`: «Por tolerancia» casi no redujo (menos de `SIMPLIFY_STALL_REDUCTION_REL`) porque la
 *   desviación medida ya llega a la tolerancia, pero la malla sí admite más reducción: se sugiere «Por cantidad»;
 * - `tolerance_floor`: «Por tolerancia» no dio resultado porque ni el nivel de error más fino cumple la tolerancia
 *   (pliegues de la malla); `toleranceFloorMm` dice la tolerancia mínima que sí da resultado. Reemplaza a
 *   `tolerance_stalled` en ese caso;
 * - `bodies_split`: el resultado tiene más cuerpos que la original (un cuello fino se cortó); las láminas de volumen
 *   ~0 que deja la decimación ya se descartaron en la limpieza;
 * - `search_budget`: la búsqueda agotó su presupuesto de intentos (o el tope de seguridad de 15 min) y se entrega lo
 *   mejor válido hallado.
 */
export type SimplifyWarningCode =
  | 'genus_changed' | 'volume_changed' | 'deviation_high' | 'target_not_reached' | 'no_reduction' | 'tolerance_stalled'
  | 'tolerance_floor' | 'bodies_split' | 'search_budget';

export const SIMPLIFY_WARNING_CODES: readonly SimplifyWarningCode[] = [
  'genus_changed', 'volume_changed', 'deviation_high', 'target_not_reached', 'no_reduction', 'tolerance_stalled',
  'tolerance_floor', 'bodies_split', 'search_budget',
];

/** Por qué terminó la búsqueda de «Por cantidad». */
/** `genus`: se quedó sobre el objetivo para no perder agujeros pasantes. `time` ya no se produce (compatibilidad). */
export type SimplifyTargetStop = 'reached' | 'iterations' | 'time' | 'range' | 'genus';

export interface SimplifyTargetInfo {
  /** Triángulos pedidos (si llegó un %, ya convertido). */
  triangles: number;
  /** true solo si el resultado quedó en el objetivo o hasta `SIMPLIFY_WARN_LIMITS.targetSlackRel` debajo. */
  reached: boolean;
  /** Intentos de meshoptimizer hechos en la búsqueda. */
  iterations: number;
  stoppedBy: SimplifyTargetStop;
  /**
   * true si se eligió un candidato que conserva los agujeros pasantes en vez del más cercano al objetivo (que
   * los perdía); queda dentro de `genusSlackRel` sobre el objetivo.
   */
  genusPreserved?: boolean;
}

/** Topes de aviso y de bloqueo calculados para una pieza (mm de mundo). */
export interface SimplifyPartLimits {
  noticeVolumePct: number;
  noticeDeviationMm: number;
  destructiveVolumePct: number;
  destructiveDeviationMm: number;
  minSideMm: number;
  minTriangles: number;
}

/** Informe antes → después. Volúmenes en mm³ locales (la escala no cambia el %); desviación en mm de mundo. */
export interface SimplifyReport {
  mode: SimplifyMode;
  /** Objeto al que corresponde (lo agrega la app; el motor no lo conoce). */
  objectId?: string;
  /** false si no se aplicó (sin reducción, «Sin pérdida» rechazado o resultado destructivo): el objeto queda intacto. */
  applied: boolean;
  /**
   * Qué se aplicó. Con `safe`, las medidas de arriba (tolerancia, triángulos, volumen, género, desviación) son las de
   * la versión segura aplicada y `requested` trae las de lo pedido.
   */
  appliedVariant: SimplifyAppliedVariant;
  /** Solo si lo pedido era destructivo y se aplicó la segura: las medidas de lo pedido. */
  requested?: SimplifyRequestedResult;
  /**
   * Tolerancia en mm de mundo: en «Por tolerancia», la pedida (la desviación medida queda en o bajo ella); en «Por
   * cantidad», la menor que reproduce el resultado (su desviación medida, redondeada hacia arriba, ≥ la mínima del
   * modo); con la segura aplicada, la de la segura.
   */
  toleranceMm: number;
  /** Solo «Por tolerancia»: la tolerancia que se pidió, en mm de mundo. */
  askedToleranceMm?: number;
  /**
   * Solo «Por tolerancia» con el aviso `tolerance_floor`: la tolerancia mínima que da resultado en mm de mundo (la
   * desviación densa del intento más fino, hacia arriba a 0,01 mm). Pedirla entrega un resultado.
   */
  toleranceFloorMm?: number;
  trianglesBefore: number;
  /** Triángulos del resultado calculado (aunque no se aplique). */
  trianglesAfter: number;
  volumeBeforeMm3: number;
  volumeAfterMm3: number;
  /** Cambio de volumen en % (positivo = creció). */
  volumeChangePct: number;
  genusBefore: number;
  genusAfter: number;
  /** Cuerpos (sólidos conexos) antes y después: simplificar puede partir una pieza por un cuello fino. */
  bodiesBefore?: number;
  bodiesAfter?: number;
  /**
   * Desviación máxima en mm de mundo. En «Por tolerancia» y «Por cantidad», la densa (todos los vértices y puntos por
   * área en ambos sentidos, `simplifyDenseDeviation`); en «Sin pérdida», la muestreada (cota inferior).
   */
  maxDeviationMm: number;
  /** Puntos medidos para la desviación. */
  deviationSamples: number;
  warnings: SimplifyWarningCode[];
  /** Solo «Sin pérdida»: verificaciones que fallaron (vacío si pasó). */
  rejectedBy: SimplifyWarningCode[];
  /** Solo «Por cantidad». */
  target?: SimplifyTargetInfo;
  /**
   * Motivos por los que el resultado calculado es destructivo (vacío si no lo es). Si no viene `allowDestructive`,
   * un resultado destructivo no se aplica (`applied: false`).
   */
  destructive?: SimplifyDestructiveReason[];
  /**
   * Topes de esta pieza (mm de mundo), la única fuente de los números que muestra el informe: `notice` es el de aviso
   * (`deviation_high` en `warnings`), `destructive` el de bloqueo (`deviation_high` en `destructive`), `minSideMm` el
   * lado menor de la caja del que sale, y `minTriangles` el mínimo geométrico. No viene en «Sin pérdida».
   */
  limits?: SimplifyPartLimits;
  /** Tope de desviación destructiva para esta pieza (mm de mundo) = `limits.destructiveDeviationMm` (compatibilidad). */
  destructiveLimitMm?: number;
  /** Solo si `destructive` no está vacío: la mejor alternativa segura hallada, o null si no hay ninguna. */
  safe?: SimplifySafeAlternative | null;
  /** true si se aplicó un resultado destructivo porque se pidió `allowDestructive`. */
  forced?: boolean;
  /** Motor de la reducción: `meshoptimizer` («Por tolerancia», «Por cantidad») o `manifold` («Sin pérdida»). */
  engine?: 'meshoptimizer' | 'manifold';
  /** Duración total en ms (simplificar + verificar). */
  ms: number;
}

/**
 * «Sin pérdida»: simplifica a 0,001 mm y acepta solo si el género no cambia, |ΔV| < `maxVolumePct` y la
 * desviación muestreada < `maxDeviationMm`.
 * - 0,001 mm: a esta tolerancia la medición dejó la cota de lo plano en ≤ 0,13 % (las caras coplanares quedan
 *   limpias) sin perder forma visible; es la menor que se midió.
 * - 0,01 %: el recomendado por la medición; a 0,001 mm los cambios medidos están en ese orden o por debajo.
 * - 0,01 mm: en la sonda sobre el casco a 0,001 mm el peor centroide se movió 0,009 mm solo por cambios de
 *   diagonal; 0,01 mm lo admite y sigue diez veces bajo una capa de 0,1 mm. Es también la menor tolerancia del
 *   modo «Por tolerancia».
 * El género sí se exige igual: la medición mostró cambios de género ya a 0,001 mm en 2 modelos.
 */
export const LOSSLESS_LIMITS = {
  toleranceMm: 0.001,
  maxVolumePct: 0.01,
  maxDeviationMm: 0.01,
} as const;

export type LosslessLimits = { maxVolumePct: number; maxDeviationMm: number };

/**
 * Topes de trabajo de la verificación y de la búsqueda (los umbrales de aviso están en `SIMPLIFY_NOTICE_LIMITS`; los
 * de 0,5 % y 0,1 mm que hubo aquí se quitaron el 26-nov-2026: daban un segundo juego de límites en el mismo informe).
 * - `maxDeviationSamples`: vértices y centroides por sentido (el total es hasta 4×); la medición usó 150 000 y
 *   aquí se baja para que medir no cueste más que simplificar en mallas de millones.
 * - Búsqueda por cantidad: hasta 16 intentos de meshoptimizer (sin tope de tiempo: determinista); «alcanzada» si queda en el objetivo o hasta
 *   2 % debajo (meshoptimizer llega ±2 triángulos; la limpieza quita algunos y se compensa pidiendo de más).
 * - `genusSlackRel` 25 %: en «Por cantidad», si el resultado más cercano pierde agujeros pasantes, se prefiere el
 *   mejor que los conserva con hasta 25 % más triángulos que el objetivo (la forma manda sobre el número); se
 *   prueban hasta `genusExtraIterations` cantidades más en el borde donde cambia el género.
 * - `safeCountSteps` 7: bisección por cantidad de la versión segura cuando ningún nivel de error sirve (de lo pedido a
 *   la original: 7 pasos la acotan a ~1 % de la original).
 * - `safeSearchSteps` 8: intentos de la bisección de la versión segura en la escala de error de 68 niveles (el
 *   primero es el nivel más fino; 7 más la acotan a un nivel).
 */
export const SIMPLIFY_WARN_LIMITS = {
  maxDeviationSamples: 25_000,
  targetMaxIterations: 16,
  targetSlackRel: 0.02,
  genusSlackRel: 0.25,
  genusExtraIterations: 6,
  safeSearchSteps: 8,
  safeCountSteps: 7,
} as const;

/** Opciones de ejecución (no cruzan al Worker: allí cancelar termina el Worker). */
export interface SimplifyRunOptions {
  signal?: AbortSignal;
  /** Avance legible por máquina: `simplify:<paso>/<máximo>`. */
  onProgress?: (phase: string) => void;
  /** Solo pruebas: umbrales de «Sin pérdida». */
  losslessLimits?: LosslessLimits;
  /** Solo pruebas: reloj. */
  now?: () => number;
}
