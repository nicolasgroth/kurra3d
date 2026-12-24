/**
 * @file src/components/ExportDialog.tsx
 * @description Diálogo único de exportación: formato (STL, 3MF, OBJ+MTL, GLB, PLY), alcance
 * (selección o escena), nombre de archivo basado en el proyecto y laminador destino para 3MF,
 * con avisos de lo que cada formato conserva. Con piezas de una división ofrece un archivo por pieza
 * (ZIP) o un 3MF en disposición de impresión (`split/SplitExportOptions`). Con piezas en dos o más placas, un
 * 3MF con todas las placas o un archivo por placa en ZIP (`dialogs/PlateExportOptions`). En 3MF con piezas de dos o más
 * partes, la casilla de cada pieza como un objeto con sus partes (`dialogs/PieceExportOption`). En OBJ, el eje hacia
 * arriba (`dialogs/ObjAxisOption`), que se recuerda en este equipo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { isPrintable } from '../core/scene/objectRole';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { t, type TranslationKey } from '../i18n';
import { useKuraStore } from '../store/useKuraStore';
import { loadObjUpAxis, readStorage, STORAGE_OBJ_UP_AXIS_KEY, writeStorage } from '../store/preferencesStorage';
import { DEFAULT_OBJ_UP_AXIS, type ObjUpAxis } from '../engine/io/objUpAxis';
import type { ExportFormat, ExportScope } from '../store/modelIoActions';
import { defaultExportBase, sanitizeFileBase } from '../utils/exportNaming';
import { NativeModal } from './NativeModal';
import { blockEnterOnRadio } from './shell/modalFocus';
import { waitForPaint } from '../utils/waitForPaint';
import { setProgressReturnFocus } from './viewport/operationProgressFocus';
import { SplitExportOptions } from './split/SplitExportOptions';
import { GroupExportOptions } from './dialogs/GroupExportOptions';
import { PlateExportOptions } from './dialogs/PlateExportOptions';
import { SlicerProjectSection } from './dialogs/SlicerProjectSection';
import { PieceExportOption } from './dialogs/PieceExportOption';
import { ObjAxisOption } from './dialogs/ObjAxisOption';
import { piecesInExport } from '../store/pieceExportPreview';
import { planPlateExport } from '../core/scene/plateExport';
import type { PlateExportMode } from '../store/plateExportFlow';
import { selectedGroup } from '../core/scene/groups';
import { hasSplitParts, type SplitExportMode } from '../store/splitExport';
import { isAskingToCancel } from '../store/cancelPrompt';
import '../styles/modelIo.css';
import { ExportExcludedNote } from './ExportExcludedNote';

const FORMATS: ExportFormat[] = ['3mf', 'stl', 'obj', 'glb', 'ply'];
const FORMAT_STORAGE_KEY = 'kura3d-export-format';

let pendingFormat: ExportFormat | null = null;
let pendingScope: ExportScope | null = null;
/** Control que tenía el foco al abrir el diálogo: ahí vuelve el foco al terminar o cancelar la exportación. */
let exportOpener: HTMLElement | null = null;
/** Exportación lanzada desde el diálogo y aún en curso (desde el envío, antes de que el cuadro la muestre). */
let exportFromDialogRunning = false;

/** Abre el diálogo de exportación con formato y, si se pide, alcance preseleccionados (paleta, menús, atajos). */
export function openExportDialog(format?: ExportFormat, scope?: ExportScope) {
  // Con una exportación en curso el diálogo no se abre encima de su cuadro (un segundo Enter cae en el botón de la barra
  // apenas el diálogo devuelve el foco): se avisa, igual que un segundo Exportar.
  const st = useKuraStore.getState();
  if (exportFromDialogRunning || st.backgroundProgress?.name === 'export') {
    st.addToast(t(st.language, 'export.alreadyRunning'), 'info');
    return;
  }
  pendingFormat = format ?? null;
  pendingScope = scope ?? null;
  exportOpener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  useKuraStore.getState().setActiveDialog('export');
}

function readStoredFormat(): ExportFormat {
  const stored = readStorage(FORMAT_STORAGE_KEY) as ExportFormat | null;
  return stored && FORMATS.includes(stored) ? stored : '3mf';
}

function storeFormat(format: ExportFormat) {
  writeStorage(FORMAT_STORAGE_KEY, format);
}

export const ExportDialog: React.FC<{ open: boolean; onClose: () => void; initialFormat?: ExportFormat }> = ({
  open,
  onClose,
  initialFormat,
}) => {
  const language = useKuraStore((s) => s.language);
  const objects = useKuraStore((s) => s.objects);
  const selectedIds = useKuraStore((s) => s.selectedIds);
  const projectName = useKuraStore((s) => s.projectName);
  const printerProfile = useKuraStore((s) => s.printerProfile);
  const exportModel = useKuraStore((s) => s.exportModel);
  const plates = useKuraStore((s) => s.plates);
  const formId = useId();
  const nameId = useId();

  const exportable = useMemo(() => objects.filter(isPrintable), [objects]);
  const selected = useMemo(
    () => exportable.filter((o) => selectedIds.includes(o.id)),
    [exportable, selectedIds],
  );

  const [format, setFormat] = useState<ExportFormat>('3mf');
  const [scope, setScope] = useState<ExportScope>('scene');
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const submittingRef = useRef(false);
  const [splitMode, setSplitMode] = useState<SplitExportMode | null>(null);
  const [perObject, setPerObject] = useState(false);
  const [plateMode, setPlateMode] = useState<PlateExportMode>('combined');
  const [piecesAsObjects, setPiecesAsObjects] = useState(true);
  const [objUpAxis, setObjUpAxis] = useState<ObjUpAxis>(DEFAULT_OBJ_UP_AXIS);
  const groupSel = useKuraStore((s) => selectedGroup(s.objects, s.groups, s.selectedIds));
  // Si el usuario no ha editado el nombre, seguir el alcance elegido.
  const nameEditedRef = useRef(false);
  // Solo una elección explícita del formato en el diálogo se recuerda; un atajo no la pisa.
  const formatPickedRef = useRef(false);

  // Leído al momento (no del render): el efecto de apertura corre antes de que cambie la selección.
  const selectedGroupName = () => {
    const s = useKuraStore.getState();
    return selectedGroup(s.objects, s.groups, s.selectedIds)?.name;
  };

  const changeScope = (nextScope: ExportScope) => {
    setScope(nextScope);
    if (!nameEditedRef.current) {
      setFileName(defaultExportBase(nextScope, projectName, selected, exportable, t(language, 'app.untitled'), t(language, 'export.selectionSuffix'), t(language, 'export.piecesSuffix'), selectedGroupName()));
    }
  };

  useEffect(() => {
    if (!open) return;
    // Un alcance pedido explícitamente (menú «Exportar selección…») manda; sin selección exportable se usa la escena.
    const nextScope: ExportScope = (pendingScope ?? 'selection') === 'selection' && selected.length > 0 ? 'selection' : 'scene';
    setFormat(pendingFormat ?? initialFormat ?? readStoredFormat());
    pendingFormat = null;
    pendingScope = null;
    setScope(nextScope);
    nameEditedRef.current = false;
    formatPickedRef.current = false;
    setPlateMode('combined');
    setPiecesAsObjects(true);
    setObjUpAxis(loadObjUpAxis());
    setFileName(defaultExportBase(nextScope, projectName, selected, exportable, t(language, 'app.untitled'), t(language, 'export.selectionSuffix'), t(language, 'export.piecesSuffix'), selectedGroupName()));
    // Solo al abrir: los cambios de selección posteriores no pisan lo que escribió el usuario.
  }, [open]);

  const targets = scope === 'selection' ? selected : exportable;
  const base = sanitizeFileBase(fileName) || t(language, 'export.defaultName');
  const splitTargets = hasSplitParts(targets);
  const effectiveSplit = splitTargets && (splitMode === 'perPiece' || (splitMode === 'printLayout' && format === '3mf')) ? splitMode : null;
  const groupPerObject = Boolean(groupSel) && scope === 'selection' && !splitTargets && perObject;
  // Piezas de dos o más placas: la elección aparece; con una sola placa, el diálogo de siempre.
  const platePlan = useMemo(() => (plates.length >= 2 ? planPlateExport(targets, plates) : null), [targets, plates]);
  const showPlates = (platePlan?.buckets.length ?? 0) >= 2 && !effectiveSplit && !groupPerObject;
  const perPlateZip = showPlates && (format !== '3mf' || plateMode === 'perPlate');
  const extension = effectiveSplit === 'perPiece' || groupPerObject || perPlateZip ? 'zip' : format;
  // Piezas de dos o más partes que saldrían juntas en lo que se exporta: solo entonces aparece la casilla.
  const pieceCount = useMemo(
    () => (open ? piecesInExport(useKuraStore.getState(), { format, scope, splitMode: effectiveSplit ?? undefined, perObject: groupPerObject, ...(showPlates ? { plateMode } : {}) }) : 0),
    [open, objects, selectedIds, plates, format, scope, effectiveSplit, groupPerObject, showPlates, plateMode],
  );
  const showPieces = pieceCount > 0;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    // `busy` es estado de React y se ve un cuadro más tarde: la ref cierra el doble Enter en el mismo turno.
    if (busy || submittingRef.current || targets.length === 0) return;
    submittingRef.current = true;
    exportFromDialogRunning = true;
    setBusy(true);
    try {
      if (formatPickedRef.current) storeFormat(format);
      if (format === 'obj') writeStorage(STORAGE_OBJ_UP_AXIS_KEY, objUpAxis);
      const request = { format, scope, fileName: base, splitMode: effectiveSplit ?? undefined, perObject: groupPerObject, ...(showPlates ? { plateMode } : {}), ...(showPieces ? { piecesAsObjects } : {}), ...(format === 'obj' ? { objUpAxis } : {}) };
      // El diálogo modal tapa todo lo demás (capa superior): se cierra al empezar para que el cuadro de avance, con su
      // Cancelar y Esc, quede a la vista. Al terminar el foco vuelve al control que abrió Exportar (o al botón de la barra).
      setProgressReturnFocus(exportOpener?.isConnected ? exportOpener : document.querySelector<HTMLElement>('[data-kura-export-button]'));
      onClose();
      // Un cuadro para que el cierre se pinte: lo primero que hace exportar (armar y copiar las mallas) bloquea el hilo.
      await waitForPaint();
      await exportModel(request);
    } finally {
      submittingRef.current = false;
      exportFromDialogRunning = false;
      setBusy(false);
    }
  };

  // Mientras el diálogo se cierra (animación) el cuadro aún no se ve y el diálogo se queda el Esc: con la exportación en
  // curso, Esc y «Cancelar» la cancelan también, para que nunca corra sin que se pueda frenar.
  useEffect(() => {
    if (!busy || open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !isAskingToCancel() && useKuraStore.getState().requestCancelBusyOperation()) e.preventDefault();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [busy, open]);

  const cancelDialog = () => {
    if (busy && !open) useKuraStore.getState().requestCancelBusyOperation();
    onClose();
  };

  return (
    <NativeModal
      open={open}
      onClose={onClose}
      title={t(language, 'dialog.export.title')}
      initialFocus='.kura-export-options input[type="radio"]:checked'
      footer={
        <>
          <button type="button" className="kura-btn" onClick={cancelDialog}>
            {t(language, 'dialog.cancel')}
          </button>
          <button type="submit" form={formId} className="kura-btn kura-btn-primary" disabled={busy || targets.length === 0}>
            <Download size={14} aria-hidden="true" />
            <span>{t(language, 'dialog.export.execute')} {base}.{extension}</span>
          </button>
        </>
      }
    >
      <form id={formId} className="kura-export-form" onSubmit={(e) => void handleSubmit(e)} onKeyDown={blockEnterOnRadio}>
        <p className="kura-export-desc">{t(language, 'dialog.export.desc')}</p>

        <fieldset className="kura-export-options">
          <legend>{t(language, 'dialog.export.format')}</legend>
          {FORMATS.map((f) => (
            <label key={f} className={`kura-export-option ${format === f ? 'is-active' : ''}`}>
              <input type="radio" name={`${formId}-format`} value={f} checked={format === f} onChange={() => { formatPickedRef.current = true; setFormat(f); }} />
              <span className="kura-export-option-title">{f.toUpperCase()}</span>
              <span className="kura-export-option-hint">{t(language, `dialog.export.format.${f}` as TranslationKey)}</span>
            </label>
          ))}
        </fieldset>

        {format === 'obj' && <ObjAxisOption language={language} value={objUpAxis} onChange={setObjUpAxis} />}

        <fieldset className="kura-export-scope">
          <legend>{t(language, 'dialog.export.scope')}</legend>
          <label
            className={selected.length === 0 ? 'is-disabled' : undefined}
            title={selected.length === 0 ? t(language, 'dialog.export.scope.selectionEmptyTip') : undefined}
          >
            <input
              type="radio"
              name={`${formId}-scope`}
              checked={scope === 'selection' && selected.length > 0}
              disabled={selected.length === 0}
              aria-describedby={selected.length === 0 ? `${formId}-selection-reason` : undefined}
              onChange={() => changeScope('selection')}
            />
            {t(language, 'dialog.export.scope.selection', { count: selected.length })}
          </label>
          {selected.length === 0 && (
            <p id={`${formId}-selection-reason`} className="kura-export-reason">
              {t(language, 'dialog.export.scope.selectionEmptyTip')}
            </p>
          )}
          <label>
            <input type="radio" name={`${formId}-scope`} checked={scope === 'scene'} onChange={() => changeScope('scene')} />
            {t(language, 'dialog.export.scope.scene', { count: exportable.length })}
          </label>
          <ExportExcludedNote objects={objects} exportable={exportable.length} language={language} />
        </fieldset>

        <div className="kura-form-field">
          <label htmlFor={nameId}>{t(language, 'dialog.export.fileName')}</label>
          <div className="kura-export-name">
            <input
              id={nameId}
              className="kura-input"
              value={fileName}
              maxLength={120}
              spellCheck={false}
              onChange={(e) => {
                nameEditedRef.current = true;
                setFileName(e.target.value);
              }}
            />
            <span aria-hidden="true">.{perPlateZip ? 'zip' : format}</span>
          </div>
        </div>

        {format === '3mf' && <p className="kura-export-info">{t(language, 'dialog.export3mf.standardNote')}</p>}

        {groupSel && scope === 'selection' && !splitTargets && (
          <GroupExportOptions language={language} groupName={groupSel.name} perObject={perObject} onChange={setPerObject} />
        )}

        {showPlates && platePlan && (
          <PlateExportOptions
            language={language}
            format={format}
            plateCount={platePlan.buckets.length}
            excluded={platePlan.excluded}
            mode={plateMode}
            onChange={setPlateMode}
          />
        )}

        {showPieces && <PieceExportOption language={language} checked={piecesAsObjects} onChange={setPiecesAsObjects} />}

        {format === '3mf' && !(showPlates && plateMode === 'perPlate') && <SlicerProjectSection language={language} />}

        {splitTargets && (
          <SplitExportOptions
            format={format}
            base={base}
            firstCode={targets.find((o) => o.metadata?.split)?.metadata?.split?.code ?? 'A1'}
            value={splitMode}
            onChange={setSplitMode}
          />
        )}

        <ul className="kura-export-notes">
          {format === 'stl' && <li>{t(language, 'dialog.export.noColors')}</li>}
          {format === 'obj' && <li>{t(language, 'dialog.export.objNote', { obj: `${base}.obj`, mtl: `${base}.mtl` })}</li>}
          {format === 'glb' && <li>{t(language, 'dialog.export.glbNote')}</li>}
          <li>{t(language, 'dialog.export.holesNote')}</li>
        </ul>
      </form>
    </NativeModal>
  );
};
