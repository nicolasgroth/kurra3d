/**
 * @file src/components/plates/PlateDetailsDialog.tsx
 * @description Edición del nombre y la descripción de una placa en un solo paso de deshacer.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useEffect, useId, useRef, useState } from 'react';
import { plateShortLabel } from '../../core/scene/plateShortLabel';
import { MAX_PLATE_DESCRIPTION, MAX_PLATE_NAME, otherPlateNameTaken } from '../../core/scene/plates';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import { NativeModal } from '../NativeModal';
import { focusWithRing } from '../shell/focusRing';

export const PlateDetailsDialog: React.FC<{ plateId: string | null; onClose: () => void }> = ({ plateId, onClose }) => {
  const language = useKuraStore((s) => s.language);
  const plates = useKuraStore((s) => s.plates);
  const busy = useKuraStore((s) => s.busyOperation !== null);
  const index = plateId === null ? 0 : plates.findIndex((p) => p.id === plateId);
  const plate = plates[index];
  const initialName = plate?.name ?? t(language, 'plates.defaultName', { n: 1 });
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(plate?.description ?? '');
  const field = useRef<HTMLInputElement>(null);
  const uid = useId();
  const taken = plateId !== null && otherPlateNameTaken(plates, plateId, name);
  const changed = initialName !== name.trim() || (plate?.description ?? '') !== description.trim();
  const missing = plateId === null ? plates.length > 0 : !plate;

  useEffect(() => {
    focusWithRing(field.current);
    field.current?.select();
  }, []);

  const disabled = busy || missing || !name.trim() || taken || !changed;
  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (!disabled && useKuraStore.getState().editPlateDetails(plateId, name, description)) onClose();
  };

  return (
    <NativeModal
      open
      title={t(language, 'plates.details.edit', { plate: plateShortLabel(index) })}
      onClose={onClose}
      className="kura-plate-details-dialog"
      footer={
        <>
          <button type="button" className="kura-btn" onClick={onClose}>{t(language, 'dialog.cancel')}</button>
          <button type="submit" form={uid} className="kura-btn kura-btn-primary" disabled={disabled} data-testid="plate-details-save">
            {t(language, 'plates.details.save')}
          </button>
        </>
      }
    >
      <form id={uid} className="kura-plate-details-form" onSubmit={save}>
        <label htmlFor={uid + '-name'}>{t(language, 'plates.rename.label')}</label>
        <input
          id={uid + '-name'}
          ref={field}
          required
          maxLength={MAX_PLATE_NAME}
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={taken || undefined}
          aria-describedby={taken ? uid + '-error' : undefined}
        />
        {taken && (
          <span role="alert" id={uid + '-error'} className="kura-plate-rename-error">
            {t(language, 'plates.rename.taken', { name: name.trim() })}
          </span>
        )}
        <label htmlFor={uid + '-note'}>{t(language, 'plates.details.description')}</label>
        <textarea
          id={uid + '-note'}
          rows={4}
          maxLength={MAX_PLATE_DESCRIPTION}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          aria-describedby={uid + '-count'}
        />
        <span id={uid + '-count'}>{description.length} / {MAX_PLATE_DESCRIPTION}</span>
      </form>
    </NativeModal>
  );
};
