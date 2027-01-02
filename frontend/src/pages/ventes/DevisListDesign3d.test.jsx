import { describe, it, expect, vi, afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

/* PV23 — entrées 3D de la liste des devis. Un devis encore OUVERT (brouillon /
   envoyé) se CONÇOIT (`/ventes/devis/:id/design`, l'écran PV20/PV21 qui
   resynchronise ses lignes) ; un devis FIGÉ ne se conçoit plus — il se
   CONSULTE (`/ventes/devis/:id/3d`), et seulement s'il porte réellement un plan
   (`roof_layout`, déjà exposé par le serializer : aucun champ backend ajouté). */

vi.mock('../../features/ventes/store/ventesSlice', async (importOriginal) =>
  (await import('../../test/mocksVentesEcrans.js')).ventesSliceSansFetch(await importOriginal()))
vi.mock('../../api/uxviewsApi', async () => (await import('../../test/mocksVentesEcrans.js')).uxviewsApiVide())
vi.mock('../../api/crmApi', async (importOriginal) =>
  (await import('../../test/mocksVentesEcrans.js')).crmApiMotifsPerteVide(await importOriginal()))

const navigateMock = vi.fn()
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, useNavigate: () => navigateMock }
})

import { renderList, choisir, contenuDuMenu } from './devisList.testHelpers.jsx'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const devisBase = {
  id: 1, reference: 'DEV-2026-07-0001', client_nom: 'ACME',
  date_creation: '2026-07-01', total_ttc: 12000, nb_options: 1, version: 1,
}

describe('PV23 — entrées 3D par statut (liste des devis)', () => {
  const REF = 'DEV-2026-07-0001'
  const entrees3d = async () => (await contenuDuMenu(REF)).toutes.filter((n) => /3D/.test(n))
  const CONCEVOIR = `Concevoir la toiture 3D de ${REF}`
  const VOIR = `Voir le design 3D de ${REF}`

  it('brouillon : « Concevoir en 3D » ouvre l\'écran de conception du devis', async () => {
    renderList([{ ...devisBase, statut: 'brouillon' }])
    expect(await entrees3d()).toEqual([CONCEVOIR])
    await choisir(REF, CONCEVOIR)
    expect(navigateMock).toHaveBeenCalledWith('/ventes/devis/1/design')
  })

  it('envoyé : la conception reste offerte (le calepinage peut encore bouger)', async () => {
    renderList([{ ...devisBase, statut: 'envoye' }])
    expect(await entrees3d()).toEqual([CONCEVOIR])
  })

  it('figé AVEC plan : plus de conception, seulement la consultation 3D', async () => {
    renderList([{
      ...devisBase, statut: 'accepte',
      roof_layout: { version: 2, zones: [] },
    }])
    const entrees = await entrees3d()
    expect(entrees).not.toContain(CONCEVOIR)
    expect(entrees).toContain(VOIR)
    await choisir(REF, VOIR)
    expect(navigateMock).toHaveBeenCalledWith('/ventes/devis/1/3d')
  })

  it('figé SANS plan : aucune entrée 3D — on ne propose pas une page vide', async () => {
    renderList([{ ...devisBase, statut: 'refuse', roof_layout: null }])
    expect(await entrees3d()).toEqual([])
  })

  it('expiré à la volée (is_expired) : traité comme figé, pas comme envoyé', async () => {
    renderList([{
      ...devisBase, statut: 'envoye', is_expired: true,
      roof_layout: { version: 2, zones: [] },
    }])
    const entrees = await entrees3d()
    expect(entrees).not.toContain(CONCEVOIR)
    expect(entrees).toContain(VOIR)
  })
})
