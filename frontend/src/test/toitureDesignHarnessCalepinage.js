/* Double PARTAGÉ de `calepinageApi` pour les tests de l'écran ToitureDesign.

   Il SUIT la surface RÉELLE du module : chaque méthode devient un espion qui
   résout `{ data: null }`. Une liste écrite à la main laissait des groupes
   indéfinis (`calepinageApi.parametres`, lu par `PanneauAllees`) et faisait
   planter tout l'écran au lieu de montrer l'assertion. Se charge par
   `import '../../test/toitureDesignHarnessCalepinage'` avant l'écran. */
import { vi } from 'vitest'
import { configure } from '@testing-library/react'
import { exempleContrat } from './fixtures/contractSamples'

/* Le contexte de conception COMMITTÉ et son devis lié, partagés par les
   tests de la route devis (ACAL37). */
export const CTX_CALEPINAGE_DEVIS = exempleContrat('calepinage', 'calepinage_design_context')
export const DEVIS_ID_CALEPINAGE = CTX_CALEPINAGE_DEVIS.calepinage.devis_lie.id

// Lot 69 — longues suites de l'écran : sous charge, un premier rendu dépasse la seconde d'attente par défaut des findBy/waitFor.
configure({ asyncUtilTimeout: 5000 })

vi.mock('../api/calepinageApi', async (importOriginal) => {
  const actual = await importOriginal()
  const espionner = (groupe) => Object.fromEntries(
    Object.entries(groupe).map(([cle, valeur]) => [
      cle,
      typeof valeur === 'function'
        ? vi.fn(() => Promise.resolve({ data: null }))
        : valeur,
    ]),
  )
  return {
    default: Object.fromEntries(
      Object.entries(actual.default).map(([nom, groupe]) => [
        nom,
        (groupe && typeof groupe === 'object') ? espionner(groupe) : groupe,
      ]),
    ),
  }
})

/* ACAL398 (base cassée par ACAL406) — `FicheCalepinage` lit les champs
   personnalisés au montage : sans ce double, `getDefs` rend `undefined` et
   l'écran entier plante dans les tests de ToitureDesign. */
vi.mock('../api/customFieldsApi', () => ({
  default: { getDefs: vi.fn(() => Promise.resolve({ data: [] })) },
}))
