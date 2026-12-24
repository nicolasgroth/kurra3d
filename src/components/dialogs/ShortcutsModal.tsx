/**
 * @file src/components/dialogs/ShortcutsModal.tsx
 * @description Diálogo de referencia rápida de atajos de teclado y consejos CAD.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React from 'react';
import { Keyboard } from 'lucide-react';
import { t } from '../../i18n';
import { LAYOUT_SHORTCUT } from '../../store/keyboardShortcuts';
import { useKuraStore } from '../../store/useKuraStore';
import { useDisabledModules } from '../../store/modules/moduleStore';
import { actionShortcutRows, viewControlShortcutRows } from '../modules/ModuleViewControls';
import { NativeModal } from '../NativeModal';
import { localizeShortcut } from '../../utils/keyLabel';

/** Modal 9: Hoja de referencia rápida de Atajos de Teclado Pro y Consejos CAD. */
export const ShortcutsModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  const language = useKuraStore((s) => s.language);
  const historyMaxSteps = useKuraStore((s) => s.historyLimits.maxSteps);
  // Teclas de los controles de vista de los módulos activos (X: Vista de corte); con el módulo apagado no se listan.
  const disabledModules = useDisabledModules();
  const moduleKeys = viewControlShortcutRows(language, disabledModules);

  const sections: Array<{
    title: string;
    items: Array<{ keys: string[]; label: string; note?: string }>;
  }> = [
    {
      title: t(language, 'dialog.shortcuts.secTransform'),
      items: [
        { keys: ['M'], label: t(language, 'dialog.shortcuts.moveAll') },
        { keys: ['R'], label: t(language, 'dialog.shortcuts.rotateGizmo') },
        { keys: ['S'], label: t(language, 'dialog.shortcuts.scaleGizmo') },
        { keys: ['V'], label: t(language, 'dialog.shortcuts.selectTool') },
        { keys: ['Shift'], label: t(language, 'dialog.shortcuts.shiftScale') },
        { keys: ['Ctrl'], label: t(language, 'dialog.shortcuts.ctrlSnap') },
        { keys: ['Alt', 'Drag'], label: t(language, 'dialog.shortcuts.altClone') },
        { keys: ['↑', '↓', '←', '→'], label: t(language, 'dialog.shortcuts.nudgeXY') },
        { keys: ['Drag', 'Alt', 'Shift'], label: t(language, 'uxEscena.drag.planeHelp') },
        { keys: ['PgUp', 'PgDn'], label: t(language, 'dialog.shortcuts.nudgeHeight') },
      ],
    },
    {
      title: t(language, 'dialog.shortcuts.secPrecision'),
      items: [
        { keys: ['X/Y/Z', '↔'], label: t(language, 'dialog.shortcuts.scrubDrag') },
        { keys: ['↑', '↓', 'Wheel'], label: t(language, 'dialog.shortcuts.arrowStep') },
        { keys: ['Shift', '↑/↓'], label: t(language, 'dialog.shortcuts.shiftStep') },
        { keys: ['Alt/Ctrl', '↑/↓'], label: t(language, 'dialog.shortcuts.altStep') },
        { keys: ['2× Clic'], label: t(language, 'dialog.shortcuts.sliderReset') },
      ],
    },
    {
      title: t(language, 'dialog.shortcuts.secCamera'),
      items: [
        { keys: ['1'], label: t(language, 'dialog.shortcuts.camFront') },
        { keys: ['2'], label: t(language, 'dialog.shortcuts.camRight') },
        { keys: ['3'], label: t(language, 'dialog.shortcuts.camIso') },
        { keys: ['7'], label: t(language, 'dialog.shortcuts.camTop') },
        { keys: ['F'], label: t(language, 'dialog.shortcuts.camFit') },
        { keys: ['B'], label: t(language, 'ux6.bed.shortcut') },
        { keys: ['A'], label: t(language, 'viewMode.shortcut') },
        { keys: ['Ctrl/⌘+Shift+Enter'], label: t(language, 'dialog.shortcuts.zenMode') },
      ],
    },
    {
      title: t(language, 'dialog.shortcuts.secCad'),
      items: [
        { keys: ['Ctrl/⌘+G'], label: t(language, 'dialog.shortcuts.group') },
        { keys: ['Ctrl/⌘+Shift+G'], label: t(language, 'dialog.shortcuts.ungroup') },
        { keys: ['Enter', 'Esc'], label: t(language, 'dialog.shortcuts.enterGroup') },
        { keys: ['Ctrl/⌘+Shift+U'], label: t(language, 'dialog.shortcuts.smartGroup') },
        { keys: ['Shift+M'], label: t(language, 'dialog.shortcuts.openMold') },
        ...moduleKeys,
        { keys: ['P'], label: t(language, 'dialog.shortcuts.togglePaint') },
        { keys: ['D'], label: t(language, 'dialog.shortcuts.measureTool') },
        { keys: ['[', ']'], label: t(language, 'dialog.shortcuts.brushSize') },
        { keys: ['C'], label: t(language, 'dialog.shortcuts.openCut') },
        // Teclas que declaran las acciones de los módulos activos (Shift+C: «Dividir para imprimir»); apagado, no se listan.
        ...actionShortcutRows(language, disabledModules),
        { keys: ['L'], label: t(language, 'dialog.shortcuts.dropBed') },
        { keys: ['H'], label: t(language, 'dialog.shortcuts.toggleHole') },
        { keys: ['Shift+H'], label: t(language, 'ux8.shortcuts.toggleVisible') },
        { keys: ['Alt+.'], label: t(language, 'floatingBar.shortcut') },
        { keys: ['↔'], label: t(language, 'ux10.shortcuts.dragMove') },
      ],
    },
    {
      title: t(language, 'layoutPalette.group'),
      items: [
        { keys: [LAYOUT_SHORTCUT], label: t(language, 'layoutPalette.layout.toggle'), note: t(language, 'layoutPalette.layout.macNote') },
        // Los textos de ayuda de Foco dicen lo que hace cada tecla (recorre las piezas visibles; O abre la lista).
        { keys: ['N'], label: t(language, 'foco.nextHelp') },
        { keys: ['Shift+N'], label: t(language, 'foco.previousHelp') },
        { keys: ['O'], label: t(language, 'foco.listHelp') },
        { keys: ['F3'], label: t(language, 'dialog.shortcuts.find') },
      ],
    },
    {
      title: t(language, 'dialog.shortcuts.secPalette'),
      items: [
        { keys: ['Ctrl+K'], label: t(language, 'dialog.shortcuts.cmdPalette') },
        { keys: ['Ctrl+Z / Y'], label: t(language, 'dialog.shortcuts.undoRedoMax', { max: historyMaxSteps }) },
        { keys: ['Ctrl/Shift+D'], label: t(language, 'dialog.shortcuts.duplicate') },
        { keys: ['Del'], label: t(language, 'dialog.shortcuts.delete') },
        { keys: ['F2'], label: t(language, 'dialog.shortcuts.rename') },
        { keys: ['F4'], label: t(language, 'dialog.shortcuts.repeat') },
        { keys: ['Shift+F5'], label: t(language, 'dialog.shortcuts.recompute') },
        { keys: ['?', 'F1'], label: t(language, 'dialog.shortcuts.help') },
      ],
    },
  ];

  return (
    <NativeModal
      open={open}
      onClose={onClose}
      title={t(language, 'dialog.shortcuts.title')}
      className="kura-dialog-wide"
      footer={
        <button type="button" className="kura-btn kura-btn-primary" onClick={onClose}>
          <Keyboard size={14} />
          <span>{t(language, 'dialog.close')}</span>
        </button>
      }
    >
      <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>
        {t(language, 'dialog.shortcuts.subtitle')}
      </p>

      <div className="kura-shortcuts-grid">
        {sections.map((sec) => (
          <section key={sec.title} className="kura-card kura-shortcut-card">
            <h3 className="kura-section-label">{sec.title}</h3>
            <div className="kura-shortcut-list">
              {sec.items.map((item) => (
                <div key={item.label} className="kura-shortcut-row" title={item.note}>
                  <span className="kura-shortcut-desc">{item.label}{item.note ? <span className="kura-shortcut-note"> ({item.note})</span> : null}</span>
                  <span className="kura-shortcut-keys">
                    {item.keys.map((k) => (
                      <kbd key={k} className="kura-kbd">
                        {localizeShortcut(language, k)}
                      </kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </NativeModal>
  );
};
