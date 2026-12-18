/**
 * @file scripts/comprobar-foco.mjs
 * @description Ejecuta los conjuntos de pruebas usados durante el desarrollo de Foco.
 * Validación repetible por área. El registro completo se guarda localmente.
 * Invocar con node scripts/comprobar-foco.mjs [interfaz|placas|integracion].
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { spawnSync } from 'node:child_process';
import { closeSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const area = process.argv[2] ?? 'integracion';
const interfaz = [
  'src/components/foco/', 'keyboardShortcuts.test', 'ux9HistoryLabels.test', 'useDragMoveSelected.test',
  'historyBudget', 'dragPlaneChoice.test', 'topbarFit.test', 'viewMode.test', 'useFunctionKeys.test',
  'toolAvailability.test', 'PrecisionNumberInput.test', 'HistoryMenu.test', 'moduleParity',
  'src/i18n/translations.test', 'src/i18n/unusedKeys.test', 'CommandPalette.test', 'escTooltipPanel.test',
  'transformLimits.test', 'panelContext.test', 'selectionSlice.test',
];
const placas = ['src/project/', 'src/store/__tests__/plate', 'src/components/__tests__/plate',
  'src/core/scene/plate', 'src/engine/io/kuraSceneMeta', 'kuraSceneRestore', 'plateExportFlow'];
const suites = { interfaz, placas, integracion: [...interfaz, ...placas] };
if (!Object.hasOwn(suites, area)) {
  console.error('Usa interfaz, placas o integracion.');
  process.exit(2);
}

const dir = join(root, '.eval-tmp', 'foco05');
mkdirSync(dir, { recursive: true });
function check(phase, args) {
  const file = join(dir, area + '-' + phase + '.log');
  const fd = openSync(file, 'w');
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: ['ignore', fd, fd], shell: false });
  closeSync(fd);
  const lines = readFileSync(file, 'utf8').replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/);
  const ok = !result.error && result.status === 0;
  console.log(phase, ok ? 'OK' : 'ERROR', file);
  const selected = ok ? lines.filter(s => /^\s*(Tests|Test Files|Duration)\s/.test(s)) :
    lines.filter(s => /FAIL|Error|error TS|failed|❯/.test(s)).slice(0, 12);
  for (const line of selected) console.log(line.trim().slice(0, 250));
  if (!ok) process.exitCode = 1;
}
check('tipos', ['node_modules/typescript/bin/tsc', '--noEmit', '--pretty', 'false',
  '--incremental', '--tsBuildInfoFile', join(dir, area + '.tsbuildinfo')]);
check('pruebas', ['node_modules/vitest/vitest.mjs', 'run', '--reporter=dot', '--maxWorkers=2',
  '--no-cache', ...suites[area]]);
