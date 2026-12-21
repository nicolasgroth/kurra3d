/**
 * @file src/store/cancelReasons.ts
 * @description Motivos (claves i18n) por los que el cuadro de operación apaga Cancelar en un tramo
 * (`BusyProgress.cancelBlocked`). Los comparten guardar proyecto y exportar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Se está escribiendo un archivo: cortar a medias lo dejaría roto. */
export const WRITE_BLOCKED_REASON = 'progress.blocked.write';
