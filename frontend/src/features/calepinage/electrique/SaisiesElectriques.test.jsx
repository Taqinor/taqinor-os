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
import { corpsDeSaisie, corpsModifie, depuisEntree } from './SaisiesElectriques.helpers'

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
  it('préremplit depuis GET ; sans retouche le corps complet est équivalent à l’entrée stockée et rien n’est envoyé', async () => {
    servir(ENTREE)
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })

    rendre()
    await screen.findByTestId('acal153-formulaire')
    expect(champ('dc_m')).toHaveValue(ENTREE.dc_m)
    expect(champ('descente_m')).toHaveValue(4)
    expect(champ('regime')).toHaveValue('TT')
    expect(champ('transformateur-declare')).toHaveValue('oui')

    await userEvent.click(screen.getByTestId('acal153-enregistrer'))

    // R105-7 — seuls les champs modifiés partent : sans retouche, aucune écriture (et l'écran le dit).
    expect(await screen.findByTestId('acal153-etat')).toHaveTextContent('Aucune saisie à enregistrer.')
    expect(calepinageApi.calepinages.enregistrerEntreeElectrique).not.toHaveBeenCalled()
    const corps = corpsDeSaisie(depuisEntree(ENTREE), ENTREE)
    expect(Object.keys(corps).length).toBeGreaterThan(8)
    for (const [cle, valeur] of Object.entries(corps)) {
      expect({ cle, valeur }).toEqual({ cle, valeur: ENTREE[cle] })
    }
    // `zone_keraunique` est servi « faible » (texte) : illisible pour le formulaire, jamais écrasé.
    expect('zone_keraunique' in corps).toBe(false)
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
    await userEvent.type(champ('dc_m'), '25')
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

/* R105-7 — un petit serveur : l'entrée, son jeton, et la règle du vrai (`If-Match` périmé ⇒ 409, rien d'écrit ;
   fusion par clé de premier niveau). `ecrireAilleurs` est l'autre onglet. */
const serveur = (entree) => {
  const refus = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_refus_409')
  const etat = { entree, version: 1 }
  const jeton = () => `jeton-${etat.version}`
  calepinageApi.calepinages.entreeElectrique.mockImplementation(async () => (
    { data: { ...EXEMPLE, entree: etat.entree, empreinte: jeton() } }))
  calepinageApi.calepinages.enregistrerEntreeElectrique.mockImplementation(async (id, corps, config) => {
    const recu = config?.headers?.['If-Match']
    if (recu !== undefined && recu !== `"${jeton()}"`) {
      throw Object.assign(new Error('409'), { response: { status: 409, data: { ...refus, empreinte_courante: jeton() } } })
    }
    etat.entree = { ...etat.entree, ...corps }
    etat.version += 1
    return { data: {} }
  })
  const ecrireAilleurs = (corps) => { etat.entree = { ...etat.entree, ...corps }; etat.version += 1 }
  return { etat, ecrireAilleurs }
}
const envois = () => calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls
const ouvrir = async () => {
  const vue = rendre()
  await screen.findByTestId('acal153-formulaire')
  return vue
}
const remplacer = async (cle, valeur) => {
  await userEvent.clear(champ(cle))
  if (valeur !== '') await userEvent.type(champ(cle), valeur)
}
const cliquer = (id) => userEvent.click(screen.getByTestId(id))

describe('R105-7 : deux onglets sur « Saisies électriques »', () => {
  it('seul le champ modifié part, avec le jeton lu ; la valeur de l’autre onglet reste', async () => {
    const { etat, ecrireAilleurs } = serveur({ ...ENTREE, dc_m: null })
    await ouvrir()
    ecrireAilleurs({ dc_m: 40 })
    await remplacer('ac_m', '18')
    await cliquer('acal153-enregistrer')

    await waitFor(() => expect(etat.entree.ac_m).toBe(18))
    expect(etat.entree.dc_m).toBe(40)
    expect(envois()[0][1]).toEqual({ ac_m: 18 })
    expect(envois()[0][2].headers['If-Match']).toBe('"jeton-1"')
    // Champs différents : rien à arbitrer, l'écran montre la valeur de l'autre onglet.
    expect(screen.queryByTestId('acal153-conflit')).toBeNull()
    await waitFor(() => expect(champ('dc_m')).toHaveValue(40))
  })

  it('le même champ modifié ailleurs : rien n’est écrasé, l’écran le dit et propose deux gestes', async () => {
    const { etat, ecrireAilleurs } = serveur(ENTREE)
    await ouvrir()
    ecrireAilleurs({ dc_m: 40 })
    await remplacer('dc_m', '33')
    await cliquer('acal153-enregistrer')

    const avis = await screen.findByTestId('acal153-conflit')
    expect(avis).toHaveTextContent('Ces réglages ont été modifiés ailleurs')
    expect(avis).toHaveTextContent('Longueur de liaison DC (m) : 40 enregistré, 33 saisi ici')
    expect(avis.textContent).not.toMatch(/409|document_modifie/)
    expect(etat.entree.dc_m).toBe(40)
    expect(champ('dc_m')).toHaveValue(33)
  })

  it('« Garder ma saisie » l’enregistre, sur l’état relu', async () => {
    const { etat, ecrireAilleurs } = serveur(ENTREE)
    await ouvrir()
    ecrireAilleurs({ dc_m: 40, phases: 1 })
    await remplacer('dc_m', '33')
    await cliquer('acal153-enregistrer')
    await screen.findByTestId('acal153-conflit')
    await cliquer('acal153-garder')

    await waitFor(() => expect(etat.entree.dc_m).toBe(33))
    expect(etat.entree.phases).toBe(1)
    await waitFor(() => expect(screen.queryByTestId('acal153-conflit')).toBeNull())
  })

  it('« Recharger » montre les valeurs enregistrées, rien n’est écrit', async () => {
    const { etat, ecrireAilleurs } = serveur(ENTREE)
    await ouvrir()
    ecrireAilleurs({ dc_m: 40 })
    await remplacer('dc_m', '33')
    await cliquer('acal153-enregistrer')
    await screen.findByTestId('acal153-conflit')
    await cliquer('acal153-recharger')

    await waitFor(() => expect(champ('dc_m')).toHaveValue(40))
    expect(screen.queryByTestId('acal153-conflit')).toBeNull()
    expect(etat.entree.dc_m).toBe(40)
    expect(envois()).toHaveLength(1)
  })

  it('un cheminement écrit ailleurs (parcours d’un pan) n’est pas remplacé par la copie de l’écran', async () => {
    const { etat, ecrireAilleurs } = serveur(ENTREE)
    await ouvrir()
    const pans = { z1: { motif_parcours: 'aller_retour' } }
    ecrireAilleurs({ cheminement: { ...ENTREE.cheminement, pans } })
    await remplacer('descente_m', '9')
    await cliquer('acal153-enregistrer')

    await waitFor(() => expect(etat.entree.cheminement).toEqual({ ...ENTREE.cheminement, descente_m: 9, pans }))
  })

  it('corpsModifie ne garde que les clés changées ; un champ vidé reste `null`', () => {
    const saisie = depuisEntree(ENTREE)
    expect(corpsModifie(saisie, ENTREE)).toEqual({})
    expect(corpsModifie({ ...saisie, dc_m: '', ac_m: String(ENTREE.ac_m) }, ENTREE)).toEqual({ dc_m: null })
  })
})
