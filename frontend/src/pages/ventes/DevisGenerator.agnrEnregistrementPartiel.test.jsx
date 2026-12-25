// AGNR21 — trois issues pour l'enregistrement : ok / PARTIEL / échec. Quand
// `PATCH etude-params` est refusé APRÈS l'écriture des lignes, l'écran reste
// sur le formulaire, le message serveur est visible dans un bandeau
// persistant et un nouvel essai ne crée jamais un second devis.
//
// Run : npx vitest run src/pages/ventes/DevisGenerator.agnrEnregistrementPartiel.test.jsx
import { describe, it, expect, vi } from 'vitest'
import { cycleEcran } from '../../test/cycleEcran'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'

import { DATE_FIGEE, LEAD, monter, attendreStable, DEVIS_REGISTRE, autoRemplirAvecPanneaux } from './DevisGeneratorGoldenHarnais'
import { exempleContrat } from '../../test/fixtures/contractSamples'

vi.mock('../../api/crmApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../api/stockApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../api/parametresApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../api/ventesApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../api/axios', () => ({ default: { get: vi.fn(() => new Promise(() => {})), post: vi.fn(() => new Promise(() => {})) } }))
vi.mock('../../api/calepinageApi', () => ({
  default: { calepinages: { designContext: vi.fn(async () => ({ data: null })), depuisModele: vi.fn() } },
}))

const REFUS = {
  response: {
    status: 400,
    data: { detail: 'Facture(s) mensuelle(s) inférieure(s) aux lignes fixes du compteur (39,94 MAD TTC/mois).' },
  },
}

cycleEcran({ date: DATE_FIGEE })

const cliquerEnregistrer = async (re) => {
  const b = [...document.querySelectorAll('button')].find((x) => re.test(x.textContent || ''))
  expect(b, `bouton ${re}`).toBeTruthy()
  await act(async () => { fireEvent.click(b) })
}

describe('AGNR21 — enregistrement partiel', () => {
  it('édition : étude refusée ⇒ formulaire conservé, bandeau persistant, aucun panneau de succès', async () => {
    const vue = await monter(`/ventes/devis/nouveau?edit=${DEVIS_REGISTRE.id}`, {
      devis: DEVIS_REGISTRE,
      avant: ({ ventesApi }) => { ventesApi.patchEtudeParams.mockRejectedValue(REFUS) },
    })
    await attendreStable(vue.container, act)
    await cliquerEnregistrer(/Enregistrer les modifications/)
    await waitFor(() => expect(vue.ventesApi.patchEtudeParams).toHaveBeenCalled())
    await attendreStable(vue.container, act)
    expect(vue.ventesApi.replaceLignesDevis).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('APRES-ENREGISTREMENT')).toBeNull()
    expect(document.querySelector('form')).not.toBeNull()
    const bandeau = screen.getByTestId('reserve-enregistrement')
    expect(bandeau.textContent).toMatch(/Devis enregistré, étude non attachée : Facture\(s\) mensuelle\(s\)/)
    // Un nouvel essai réédite le même devis.
    await cliquerEnregistrer(/Enregistrer les modifications/)
    await waitFor(() => expect(vue.ventesApi.replaceLignesDevis).toHaveBeenCalledTimes(2))
    expect(vue.ventesApi.createDevisAtomic).not.toHaveBeenCalled()
  }, 60000)

  it('T4-X6-008 — édition : ce que le serveur a ajusté en enregistrant est dit tout de suite', async () => {
    const message = '« Panneau Canadien Solar 710W » : 9 → 8 (taille déclarée au niveau du devis : 8 panneaux).'
    const vue = await monter(`/ventes/devis/nouveau?edit=${DEVIS_REGISTRE.id}`, {
      devis: DEVIS_REGISTRE,
      avant: ({ ventesApi }) => {
        ventesApi.replaceLignesDevis.mockResolvedValue({
          data: { ...DEVIS_REGISTRE, alertes: [{ code: 'enregistrement', message }] },
        })
      },
    })
    await attendreStable(vue.container, act)
    await cliquerEnregistrer(/Enregistrer les modifications/)
    await waitFor(() => expect(vue.ventesApi.replaceLignesDevis).toHaveBeenCalled())
    const alertes = await screen.findByTestId('ldp-alertes-auto')
    expect(alertes.textContent).toContain('1 ajustement à l’enregistrement :')
    expect(alertes.textContent).toContain(message)
  }, 60000)

  it('création : étude refusée ⇒ le nouvel essai édite le devis créé, jamais un second', async () => {
    const vue = await monter(`/ventes/devis/nouveau?lead=${LEAD.id}`, {
      avant: ({ ventesApi }) => {
        ventesApi.composerDevis.mockResolvedValue({ data: exempleContrat('ventes', 'devis_composition', 'exemple') })
        ventesApi.createDevisAtomic.mockResolvedValue({
          data: { id: 900, reference: 'DEV-202610-0900', statut: 'brouillon', updated_at: '2026-10-08T09:00:00Z' },
        })
        ventesApi.patchEtudeParams.mockRejectedValue(REFUS)
      },
    })
    await attendreStable(vue.container, act)
    await autoRemplirAvecPanneaux('8')
    await waitFor(() => expect(vue.ventesApi.composerDevis).toHaveBeenCalled())
    await attendreStable(vue.container, act)
    await cliquerEnregistrer(/Créer le devis/)
    await waitFor(() => expect(vue.ventesApi.createDevisAtomic).toHaveBeenCalledTimes(1), { timeout: 5000 })
    await attendreStable(vue.container, act)
    expect(screen.getByTestId('reserve-enregistrement')).toBeTruthy()
    await cliquerEnregistrer(/Enregistrer les modifications/)
    await waitFor(() => expect(vue.ventesApi.replaceLignesDevis).toHaveBeenCalled())
    expect(vue.ventesApi.replaceLignesDevis.mock.calls.at(-1)[0]).toBe(900)
    expect(vue.ventesApi.createDevisAtomic).toHaveBeenCalledTimes(1)
  }, 60000)
})

// APOD70 — un seul « Passer outre » par enregistrement.
describe('édition d’un devis gelé : passe-outre du Directeur', () => {
  it('un oui reporte l’en-tête aux appels suivants', async () => {
    const vue = await monter(`/ventes/devis/nouveau?edit=${DEVIS_REGISTRE.id}`, {
      devis: DEVIS_REGISTRE,
      avant: ({ ventesApi }) => {
        ventesApi.replaceLignesDevis.mockResolvedValue({
          data: { ...DEVIS_REGISTRE }, config: { _passeOutre: true },
        })
        ventesApi.patchEtudeParams.mockResolvedValue({ data: {} })
      },
    })
    await attendreStable(vue.container, act)
    await cliquerEnregistrer(/Enregistrer les modifications/)
    await waitFor(() => expect(vue.ventesApi.patchEtudeParams).toHaveBeenCalled())
    const [, , config] = vue.ventesApi.patchEtudeParams.mock.calls[0]
    expect(config?.headers?.['X-Taqinor-Passe-Outre']).toBe('directeur')
  }, 60000)

  it('un non ne laisse aucun message d’erreur', async () => {
    const vue = await monter(`/ventes/devis/nouveau?edit=${DEVIS_REGISTRE.id}`, {
      devis: DEVIS_REGISTRE,
      avant: ({ ventesApi }) => {
        ventesApi.replaceLignesDevis.mockRejectedValue({
          config: {},
          response: { status: 409, data: { passe_outre: 'directeur', detail: 'Ce devis est accepté.' } },
        })
      },
    })
    await attendreStable(vue.container, act)
    await cliquerEnregistrer(/Enregistrer les modifications/)
    await waitFor(() => expect(vue.ventesApi.replaceLignesDevis).toHaveBeenCalled())
    await attendreStable(vue.container, act)
    expect(screen.queryByTestId('erreur-enregistrement')).toBeNull()
    expect(screen.queryByText('Ce devis est accepté.')).toBeNull()
  }, 60000)
})

// D-AGR-16 — le devis agricole créé depuis l'atelier est LIÉ au calepinage qui
// l'a produit (`depuis-modele` adopte l'ouvert du lead).
describe('D-AGR-16 — devis agricole créé depuis l’atelier', () => {
  const creer = async (parametres, reponse) => {
    const vue = await monter(`/ventes/devis/nouveau?lead=${LEAD.id}${parametres}`, {
      leads: [{ ...LEAD, type_installation: 'agricole' }],
      avant: ({ ventesApi }) => {
        ventesApi.createDevisAtomic.mockResolvedValue({
          data: { id: 900, reference: 'DEV-202610-0900', statut: 'brouillon' },
        })
      },
    })
    // Le kit du contrat, réduit aux deux produits que le catalogue du harnais porte.
    const contrat = exempleContrat('ventes', 'etude_pompage_preview', 'exemple')
    const produits = { pompe: 201, variateur: 202 }
    const apercu = { ...contrat, kit: { ...contrat.kit, options: [], inclus: contrat.kit.inclus
      .filter((l) => produits[l.cle]).map((l) => ({ ...l, produit: produits[l.cle] })) } }
    const axios = (await import('../../api/axios')).default
    axios.post.mockImplementation((url) => (String(url).includes('etude-pompage/preview')
      ? Promise.resolve({ data: apercu })
      : new Promise(() => {})))
    const { calepinages } = (await import('../../api/calepinageApi')).default
    calepinages.depuisModele.mockImplementation(reponse)
    await attendreStable(vue.container, act)
    await cliquerEnregistrer(/^Pompe neuve$/)
    await cliquerEnregistrer(/^Volume déclaré$/)
    for (const [id, value] of [['gen-besoin-volume', '120'], ['gen-hmt', '60']]) {
      await act(async () => { fireEvent.change(document.getElementById(id), { target: { value } }) })
    }
    await attendreStable(vue.container, act)
    await act(async () => { fireEvent.click(screen.getByTestId('btn-auto-remplir')) })
    await attendreStable(vue.container, act)
    await cliquerEnregistrer(/Créer le devis/)
    await waitFor(() => expect(vue.ventesApi.createDevisAtomic,
      screen.queryByTestId('erreur-enregistrement')?.textContent).toHaveBeenCalledTimes(1), { timeout: 5000 })
    await attendreStable(vue.container, act)
    return calepinages
  }

  it('la liaison part après la création, avec le devis créé', async () => {
    const calepinages = await creer('&calepinage=5', async () => ({ data: { id: 5 } }))
    expect(calepinages.depuisModele).toHaveBeenCalledTimes(1)
    expect(calepinages.depuisModele).toHaveBeenCalledWith(
      { devis_id: 900, calepinage_id: 5 }, { idempotencyKey: 'lien-devis-900' })
  }, 90000)

  it('sans atelier d’arrivée : aucune liaison', async () => {
    const calepinages = await creer('', async () => ({ data: { id: 5 } }))
    expect(calepinages.depuisModele).not.toHaveBeenCalled()
  }, 90000)

  it('ce qui n’est pas lié est dit, le devis reste enregistré', async () => {
    const { lierDevisALAtelier } = await import('../../features/ventes/quote/hooks/usePersistanceDevis.js')
    const { calepinages } = (await import('../../api/calepinageApi')).default
    const base = { atelier: { calepinage: '5', lead: '77' }, mode: 'agricole', leadId: 77, devisId: 900 }
    calepinages.depuisModele.mockReset()
    calepinages.depuisModele.mockRejectedValueOnce({ response: { data: { detail: 'Calepinage archivé.' } } })
    expect(await lierDevisALAtelier(base)).toMatch(/non rattaché à son calepinage : Calepinage archivé\./)
    calepinages.depuisModele.mockResolvedValueOnce({ data: { id: 6 } })
    expect(await lierDevisALAtelier(base)).toMatch(/un autre calepinage/)
    // Autre marché, ou lead changé à l'écran : aucun appel.
    calepinages.depuisModele.mockClear()
    expect(await lierDevisALAtelier({ ...base, mode: 'residentiel' })).toBe('')
    expect(await lierDevisALAtelier({ ...base, leadId: 78 })).toBe('')
    expect(calepinages.depuisModele).not.toHaveBeenCalled()
  })
})
