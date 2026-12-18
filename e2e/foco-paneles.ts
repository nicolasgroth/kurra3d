/**
 * @file e2e/foco-paneles.ts
 * @description Abre los paneles comunes mediante los controles visibles de Foco. En Clásico ya están a la vista.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, type Page } from '@playwright/test';

export async function abrirInspectorCompleto(page: Page) {
  const button = page.locator('[data-foco] [data-foco-details]');
  if (await button.count() && (await button.getAttribute('aria-pressed')) === 'false') await button.click();
  const inspector = page.getByRole('complementary', { name: 'Inspector', exact: true });
  await expect(inspector).toBeVisible();
  return inspector;
}

export async function abrirListaPiezas(page: Page) {
  const button = page.getByRole('button', { name: /^Piezas · O/ });
  if (await button.count() && (await button.getAttribute('aria-pressed')) === 'false') await button.click();
  await expect(page.getByRole('treeitem').first()).toBeVisible();
}
