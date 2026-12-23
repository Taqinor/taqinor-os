/* ACAL153 — l'onglet « Saisies électriques ».

   Les réponses viennent de l'exemple COMMITTÉ `calepinage_entree_electrique.json` ; seule la
   façade `calepinageApi` est mockée, le composant ne l'est pas. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({
  default: {
    calepinages: { entreeElectrique: vi.fn(), enregistrerEntreeElectrique: vi.fn(), evaluerElectrique: vi.fn() },
  },
}))

import calepinageApi from '../../../api/calepinageApi'
import SaisiesElectriques from './SaisiesElectriques'
import { corpsDeSaisie, depuisEntree } from './SaisiesElectriques.helpers'

const EXEMPLE = exempleContrat('calepinage', 'calepinage_entree_electrique')
const VIDE = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_vide')
// L'entrée de l'exemple, avec les trois longueurs de liaison portées par `cheminement`.
const ENTREE = {
  ...EXEMPLE.entree,
  cheminement: { descente_m: 4, coffret_vers_onduleur_m: 6, onduleur_vers_tgbt_m: 12 },
}

const servir = (entree) => calepinageApi.calepinages.entreeElectrique
  .mockResolvedValue({ data: { ...EXEMPLE, entree } })
const rendre = () => render(
  <MemoryRouter><SaisiesElectriques calepinageId={5} /></MemoryRouter>,
)
const champ = (cle) => document.getElementById(`acal153-champ-${cle}`)

beforeEach(() => {
  vi.clearAllMocks()
  // ACAL974 — la proposition est facultative : sans réponse, rien ne s'affiche.
  calepinageApi.calepinages.evaluerElectrique.mockRejectedValue(new Error('indisponible'))
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('SaisiesElectriques (ACAL153)', () => {
  it('préremplit depuis GET puis un enregistrement sans retouche renvoie un corps équivalent à l’entrée stockée', async () => {
    servir(ENTREE)
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })

    rendre()
    await screen.findByTestId('acal153-formulaire')
    expect(champ('dc_m')).toHaveValue(ENTREE.dc_m)
    expect(champ('descente_m')).toHaveValue(4)
    expect(champ('regime')).toHaveValue('TT')
    expect(champ('transformateur-declare')).toHaveValue('oui')

    await userEvent.click(screen.getByTestId('acal153-enregistrer'))

    await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalledTimes(1))
    const [, corps] = calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[0]
    expect(Object.keys(corps).length).toBeGreaterThan(8)
    for (const [cle, valeur] of Object.entries(corps)) {
      expect({ cle, valeur }).toEqual({ cle, valeur: ENTREE[cle] })
    }
    // `zone_keraunique` est servi « faible » (texte) : illisible pour le formulaire, jamais écrasé.
    expect('zone_keraunique' in corps).toBe(false)
  })

  it('P102-03 : les cases que le serveur vise existent, chacune une case de saisie', async () => {
    // Les quatre `champ` que « Régler » peut porter (`services/troncons.py`, affirmés tels quels par
    // `test_calx225_troncons_sections.py::test_p102_03_les_cases_visees_sont_les_quatre_de_l_ecran`).
    servir(ENTREE)
    rendre()
    await screen.findByTestId('acal153-formulaire')
    for (const id of ['acal153-champ-dc_m', 'acal153-champ-ac_m',
      'acal153-champ-coffret_vers_onduleur_m', 'acal153-champ-onduleur_vers_tgbt_m']) {
      expect(document.getElementById(id), id).toBeInstanceOf(HTMLInputElement)
    }
  })

  it('refus 400 affiché sous le champ nommé', async () => {
    servir(VIDE.entree)
    const refus = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_refus_400')
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({ response: { status: 400, data: refus } })

    rendre()
    await screen.findByTestId('acal153-formulaire')
    await userEvent.type(champ('temperature_min_c'), '-80')
    await userEvent.click(screen.getByTestId('acal153-enregistrer'))

    expect(await screen.findByTestId('acal153-erreur-temperature_min_c'))
      .toHaveTextContent(refus.temperature_min_c)
    expect(champ('temperature_min_c')).toHaveAttribute('aria-invalid', 'true')
  })

  it('transformateur sans source refusé sous sa grandeur', async () => {
    servir(VIDE.entree)
    const message = '« perte_a_vide_kw » est saisi sans sa source.'
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({
      response: { status: 400, data: { 'transformateur.perte_a_vide_kw.source': message } },
    })

    rendre()
    await screen.findByTestId('acal153-formulaire')
    await userEvent.selectOptions(champ('transformateur-declare'), 'oui')
    await userEvent.type(champ('perte_a_vide_kw-valeur'), '0.8')
    await userEvent.click(screen.getByTestId('acal153-enregistrer'))

    await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalled())
    const [, corps] = calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[0]
    expect(corps.transformateur).toMatchObject({ declare: true, perte_a_vide_kw: { valeur: 0.8, source: null } })
    expect(await screen.findByTestId('acal153-erreur-perte_a_vide_kw')).toHaveTextContent(message)
    expect(screen.queryByTestId('acal153-bandeau')).toBeNull()
  })

  it('refus sous une clé non connue : la phrase du serveur seule, sans « error », sans clé brute', async () => {
    servir(VIDE.entree)
    const enveloppe = { code: 'validation_error', message: 'Requête invalide.', fields: {}, request_id: 'r-1' }
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValueOnce({
      response: { status: 400, data: { regle_inconnue: 'Cette saisie est refusée.', error: enveloppe } },
    }).mockRejectedValueOnce({ response: { status: 500, data: {} } })

    rendre()
    await screen.findByTestId('acal153-formulaire')
    await userEvent.click(screen.getByTestId('acal153-enregistrer'))
    expect((await screen.findByTestId('acal153-bandeau')).textContent).toBe('Cette saisie est refusée.')

    await userEvent.click(screen.getByTestId('acal153-enregistrer'))
    await waitFor(() => expect(screen.getByTestId('acal153-bandeau').textContent)
      .toBe('Saisies non enregistrées : le serveur n’a pas accepté la saisie.'))
  })

  it('champ vidé = null, jamais 0', async () => {
    servir(ENTREE)
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })

    rendre()
    await screen.findByTestId('acal153-formulaire')
    await userEvent.clear(champ('dc_m'))
    await userEvent.clear(champ('descente_m'))
    await userEvent.click(screen.getByTestId('acal153-enregistrer'))

    await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalled())
    const [, corps] = calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[0]
    expect(corps.dc_m).toBeNull()
    expect(corps.cheminement.descente_m).toBeNull()
    // Les autres clés du cheminement sont conservées telles quelles.
    expect(corps.cheminement.coffret_vers_onduleur_m).toBe(6)
  })

  it('ACAL974 : la proposition du TMY s’affiche « à confirmer », le bouton remplit sans enregistrer', async () => {
    servir(VIDE.entree)
    calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({
      data: { temperatures: { froid_c: -2.5, chaud_c: 68, source: 'tmy', mention: '', detail: 'TMY PVGIS du site' } },
    })

    rendre()
    const ligne = await screen.findByTestId('acal974-proposition')
    expect(ligne).toHaveTextContent('Proposée — à confirmer : −2,5 °C / 68 °C, tirée de PVGIS')
    expect(ligne).toHaveTextContent('TMY PVGIS du site')
    expect(champ('temperature_min_c')).toHaveValue(null)
    await userEvent.click(screen.getByTestId('acal974-utiliser'))
    expect(champ('temperature_min_c')).toHaveValue(-2.5)
    expect(champ('temperature_max_c')).toHaveValue(68)
    expect(calepinageApi.calepinages.enregistrerEntreeElectrique).not.toHaveBeenCalled()
  })

  it('ACAL1549 : source « TMY + NOCT fiche » (sans mention) ⇒ proposée, bouton « Utiliser ces températures »', async () => {
    servir(VIDE.entree)
    calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({
      data: { temperatures: { froid_c: 4.18, chaud_c: 72.59, source: 'TMY + NOCT fiche', mention: '', detail: 'TMY ; NOCT 45' } },
    })

    rendre()
    const ligne = await screen.findByTestId('acal974-proposition')
    expect(ligne).toHaveTextContent('Proposée — à confirmer : 4,18 °C / 72,59 °C (TMY + NOCT de la fiche)')
    await userEvent.click(screen.getByTestId('acal974-utiliser'))
    expect(champ('temperature_min_c')).toHaveValue(4.18)
    expect(champ('temperature_max_c')).toHaveValue(72.59)
  })

  it('ACAL974 : un repli du noyau (mention non vide) ne propose rien et le dit', async () => {
    servir(VIDE.entree)
    calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({
      data: { temperatures: { froid_c: -5, chaud_c: 70, source: 'tmy', mention: 'valeur non sourcée', detail: '' } },
    })

    rendre()
    expect(await screen.findByTestId('acal974-proposition')).toHaveTextContent('Température du site non établie : saisissez-la')
    expect(screen.queryByTestId('acal974-utiliser')).toBeNull()
  })

  it('ACAL974 : une saisie enregistrée n’est jamais remplacée, aucune proposition', async () => {
    servir(ENTREE)
    calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({
      data: { temperatures: { froid_c: -2, chaud_c: 60, source: 'tmy', mention: '', detail: '' } },
    })

    rendre()
    await screen.findByTestId('acal153-formulaire')
    expect(calepinageApi.calepinages.evaluerElectrique).not.toHaveBeenCalled()
    expect(screen.queryByTestId('acal974-proposition')).toBeNull()
  })

  it('une saisie jamais touchée et absente du stock n’est pas inventée', () => {
    const corps = corpsDeSaisie(depuisEntree({}), {})
    expect(corps).toEqual({})
  })

  it('une lecture en panne le DIT', async () => {
    calepinageApi.calepinages.entreeElectrique.mockRejectedValue(new Error('boum'))

    rendre()

    expect(await screen.findByTestId('acal153-erreur')).toBeInTheDocument()
  })
})
