// Le segmenté « Guidé | Expert » du bandeau du calepinage : une seule façon d'y passer en Expert dans les specs du module.
import { expect } from '@playwright/test'

/**
 * Passe en Expert une fois le bandeau à sa place. Le motif du devis (« Aucun panneau posé… », « Devis bloqué… ») n'arrive qu'une fois la
 * fiche lue et décale le segmenté : cliqué avant, l'appui et le relâchement tombaient à deux endroits et le clic se perdait.
 * `motif` = le repère du motif attendu pour ce dossier (sans panneau par défaut). Le segmenté passe dans « Plus » quand la barre est pleine.
 */
export async function passerEnExpert(page, { motif = 'cal-devis-refus-connu-haut', timeout = 60_000 } = {}) {
  const barre = page.getByTestId('cal-barre-projet')
  await expect(barre.getByTestId(motif), 'bandeau chargé : motif du devis dit').toBeVisible({ timeout })
  const plus = barre.locator('.cal-barre-plus:not([open]) > summary')
  if (await plus.isVisible()) await plus.click()
  await barre.getByRole('button', { name: 'Expert' }).click()
  await expect(page.locator('.cal-coque[data-expert="1"]'), 'mode Expert actif').toBeVisible({ timeout })
}
