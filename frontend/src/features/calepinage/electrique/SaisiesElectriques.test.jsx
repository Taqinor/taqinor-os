/* ACAL153 — l'onglet « Saisies électriques ».

   Les réponses viennent de l'exemple COMMITTÉ `calepinage_entree_electrique.json` ; seule la
   façade `calepinageApi` est mockée, le composant ne l'est pas. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fireEvent, render, screen, cleanup, waitFor } from '@testing-library/react'
import { champsOuverts } from '../../../test/fixtures/lectureSeule'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Link, MemoryRouter, RouterProvider } from 'react-router-dom'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { serveurEntree } from '../../../test/fixtures/serveurEntreeElectrique'

vi.mock('../../../lib/toast', async (importOriginal) => ({ ...(await importOriginal()), toastError: vi.fn() }))
vi.mock('../../../api/calepinageApi', () => ({
  default: {
    calepinages: { entreeElectrique: vi.fn(), enregistrerEntreeElectrique: vi.fn(), evaluerElectrique: vi.fn() },
  },
}))

// ELEC-EXPERT — le verdict (ci-dessous) lit un droit ; aucun magasin redux dans ce fichier.
vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))

import calepinageApi from '../../../api/calepinageApi'
import { toastError } from '../../../lib/toast'
import SaisiesElectriques from './SaisiesElectriques'
import VerdictElectrique from './VerdictElectrique'
import { phraseChaine } from './tensionsChaines'
import { publierLecturePret } from '../commun/lecturePretAEnvoyer'
import { corpsDeSaisie, corpsModifie, depuisEntree } from './SaisiesElectriques.helpers'
import { motifFermeture } from '../conflitEcriture'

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
  sessionStorage.clear()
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

    await waitFor(() => expect(envois().at(-1)[1].transformateur.perte_a_vide_kw).toBeTruthy())
    const [, corps] = envois().at(-1)
    expect(corps.transformateur).toMatchObject({ declare: true, perte_a_vide_kw: { valeur: 0.8, source: null } })
    expect(await screen.findByTestId('acal153-erreur-perte_a_vide_kw')).toHaveTextContent(message)
    expect(screen.queryByTestId('acal153-bandeau')).toBeNull()
  })

  it('refus sous une clé non connue : la phrase du serveur seule, sans « error », sans clé brute', async () => {
    servir(VIDE.entree)
    const enveloppe = { code: 'validation_error', message: 'Requête invalide.', fields: {}, request_id: 'r-1' }
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValueOnce({
      response: { status: 400, data: { regle_inconnue: 'Cette saisie est refusée.', error: enveloppe } },
    }).mockRejectedValueOnce({ response: { status: 403, data: {} } })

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
    const { etat } = serveur(ENTREE)

    await ouvrir()
    await userEvent.clear(champ('dc_m'))
    await userEvent.clear(champ('descente_m'))
    await userEvent.click(screen.getByTestId('acal153-enregistrer'))

    // Chaque champ part à son départ (R105-1) : c'est l'entrée enregistrée qui fait foi.
    await waitFor(() => expect(etat.entree.cheminement.descente_m).toBeNull())
    expect(etat.entree.dc_m).toBeNull()
    // Les autres clés du cheminement sont conservées telles quelles.
    expect(etat.entree.cheminement.coffret_vers_onduleur_m).toBe(6)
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

  it('lecture hors délai : un délai est dit, « Réessayer » relit et le formulaire s’affiche', async () => {
    calepinageApi.calepinages.entreeElectrique.mockRejectedValueOnce({ code: 'ECONNABORTED' })
      .mockResolvedValue({ data: { ...EXEMPLE, entree: ENTREE } })

    rendre()

    expect(await screen.findByTestId('acal153-erreur')).toHaveTextContent('plus de temps que prévu')
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('acal153-formulaire')).toBeInTheDocument()
    expect(screen.queryByTestId('acal153-erreur')).toBeNull()
  })
})

const serveur = (entree) => serveurEntree(calepinageApi.calepinages, EXEMPLE, entree)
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

/* R105-1 — un champ tapé n'est plus perdu sans le dire. Comme à l'étape Toit, il s'enregistre au départ du champ ; ce qui
   ne peut pas l'être (refusé, incomplet) reste gardé dans l'onglet et l'écran prévient avant de quitter. */
const quitterLaPage = () => fireEvent(window, new Event('beforeunload', { cancelable: true })) === false
const brouillons = () => Object.keys(sessionStorage).filter((cle) => cle.includes('saisies_electriques'))

describe('R105-1 : un champ tapé n’est jamais perdu en silence', () => {
  it('le champ s’enregistre quand on le quitte, sans toucher au bouton', async () => {
    const { etat } = serveur(ENTREE)
    await ouvrir()
    await remplacer('dc_m', '33')
    expect(quitterLaPage()).toBe(true)
    await userEvent.tab()

    await waitFor(() => expect(etat.entree.dc_m).toBe(33))
    expect(envois()).toHaveLength(1)
    expect(await screen.findByText('Saisies enregistrées.')).toBeInTheDocument()
    expect(quitterLaPage()).toBe(false)
    expect(brouillons()).toEqual([])
  })

  it('une température seule attend l’autre : rien n’est refusé en cours de frappe, l’écran dit ce qui manque', async () => {
    const { etat } = serveur(VIDE.entree)
    await ouvrir()
    await userEvent.type(champ('temperature_min_c'), '-3')
    await userEvent.tab()
    expect(await screen.findByTestId('acal153-etat')).toHaveTextContent('Pas encore enregistré : saisissez les deux températures.')
    expect(envois()).toHaveLength(0)

    await userEvent.type(champ('temperature_max_c'), '65')
    await userEvent.tab()
    await waitFor(() => expect(etat.entree).toMatchObject({ temperature_min_c: -3, temperature_max_c: 65 }))
  })

  it('un transformateur sans source attend sa source, les autres champs partent', async () => {
    const { etat } = serveur(VIDE.entree)
    await ouvrir()
    await userEvent.type(champ('perte_a_vide_kw-valeur'), '0.8')
    await userEvent.tab()
    expect(await screen.findByTestId('acal153-etat')).toHaveTextContent('Pas encore enregistré : donnez la valeur et la source de chaque grandeur du transformateur.')
    await userEvent.type(champ('dc_m'), '25')
    await userEvent.tab()
    await waitFor(() => expect(etat.entree.dc_m).toBe(25))
    expect(envois().every(([, corps]) => !('transformateur' in corps))).toBe(true)
    expect(champ('perte_a_vide_kw-valeur')).toHaveValue(0.8)
    expect(quitterLaPage()).toBe(true)
  })

  it('changement d’étape avec un champ refusé : l’erreur est dite, la saisie est rendue au retour, « Abandonner » la retire', async () => {
    const { etat } = serveur(ENTREE)
    const vue = await ouvrir()
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue(
      { response: { status: 400, data: { regime: 'Régime de neutre « XX » inconnu.' } } })
    await remplacer('regime', 'XX')
    fireEvent.blur(champ('regime'))
    vue.unmount()
    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringContaining('Régime de neutre « XX » inconnu.')))

    await ouvrir()
    expect(champ('regime')).toHaveValue('XX')
    expect(screen.getByTestId('acal153-retrouvees')).toHaveTextContent('n’est pas enregistré')
    await cliquer('acal153-abandonner')
    expect(champ('regime')).toHaveValue(etat.entree.regime)
    expect(screen.queryByTestId('acal153-retrouvees')).toBeNull()
    expect(brouillons()).toEqual([])
  })

  it('« Abandonner ma saisie » cliqué depuis un champ n’écrit pas la saisie abandonnée', async () => {
    const { etat } = serveur(ENTREE)
    const vue = await ouvrir()
    await remplacer('dc_m', '33')
    vue.unmount()
    await ouvrir()
    expect(champ('dc_m')).toHaveValue(33)
    await userEvent.click(champ('dc_m')) // « Vérifiez, puis enregistrez » : le curseur est dans le champ
    await userEvent.click(screen.getByTestId('acal153-abandonner'))
    // Au clavier aussi : le champ quitté VERS ce bouton n'envoie rien.
    fireEvent.blur(champ('dc_m'), { relatedTarget: screen.queryByTestId('acal153-abandonner') ?? document.body })
    await new Promise((fini) => setTimeout(fini, 50))
    expect(envois()).toEqual([])
    expect(etat.entree.dc_m).toBe(ENTREE.dc_m)
    expect(champ('dc_m')).toHaveValue(ENTREE.dc_m)
  })

  it('une saisie retrouvée dont le champ a changé ailleurs demande un choix, elle ne remplace rien', async () => {
    const { etat, ecrireAilleurs } = serveur(ENTREE)
    const vue = await ouvrir()
    await remplacer('dc_m', '33')
    vue.unmount() // le démontage seul : aucun départ de champ
    ecrireAilleurs({ dc_m: 40 })
    await ouvrir()
    expect(await screen.findByTestId('acal153-conflit')).toHaveTextContent('Longueur de liaison DC (m) : 40 enregistré, 33 saisi ici')
    expect(etat.entree.dc_m).toBe(40)
  })

  it('aller sur une autre page avec une saisie refusée pose la question', async () => {
    serveur(ENTREE)
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue(
      { response: { status: 400, data: { regime: 'Régime de neutre « XX » inconnu.' } } })
    const routeur = createMemoryRouter([
      { path: '/etude', element: <><Link to="/fiche">Fiche</Link><SaisiesElectriques calepinageId={5} /></> },
      { path: '/fiche', element: <p>la fiche</p> },
    ], { initialEntries: ['/etude'] })
    render(<ConfirmProvider><RouterProvider router={routeur} /></ConfirmProvider>)
    await screen.findByTestId('acal153-formulaire')
    await remplacer('regime', 'XX')
    await userEvent.tab()
    await screen.findByTestId('acal153-erreur-regime')
    await userEvent.click(screen.getByText('Fiche'))

    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Des saisies électriques ne sont pas enregistrées')
    expect(screen.queryByText('la fiche')).toBeNull()
  })

  it('lecture seule : quitter un champ n’écrit rien', async () => {
    serveur(ENTREE)
    render(<MemoryRouter><SaisiesElectriques calepinageId={5} lectureSeule fermeture={{ etat: 'revisable', raison: 'Devis accepté.' }} /></MemoryRouter>)
    const formulaire = await screen.findByTestId('acal153-formulaire')
    expect(champsOuverts(formulaire)).toEqual([])
    expect(screen.getByTestId('acal153-enregistrer')).toHaveAttribute('title', motifFermeture({ etat: 'revisable', raison: 'Devis accepté.' }))
    fireEvent.change(champ('dc_m'), { target: { value: '33' } })
    fireEvent.blur(champ('dc_m'))
    await waitFor(() => expect(champ('dc_m')).toHaveValue(33))
    expect(envois()).toHaveLength(0)
    expect(brouillons()).toEqual([])
  })
})

/* R105-8 — hors ligne, rien n'est renvoyé tout seul : l'écran ne le promet donc plus. La saisie reste là, l'écran dit
   qu'elle n'est pas enregistrée et « Réessayer » la renvoie avec le jeton lu. */
describe('R105-8 : sans réseau, l’écran dit que rien n’est enregistré et garde la saisie', () => {
  const couper = (erreur) => calepinageApi.calepinages.enregistrerEntreeElectrique.mockImplementationOnce(async () => { throw erreur })
  const coupure = () => Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })

  it('la saisie reste, « Réessayer » l’enregistre avec le jeton lu, sans la fausse promesse', async () => {
    const { etat } = serveur(ENTREE)
    await ouvrir()
    couper(coupure())
    await remplacer('dc_m', '33')
    await userEvent.tab()

    const avis = await screen.findByTestId('acal153-reseau')
    expect(avis).toHaveTextContent('Non enregistré : pas de réseau.')
    expect(avis.textContent).not.toMatch(/repartir|conservées/)
    expect(champ('dc_m')).toHaveValue(33)
    // Le message général de l’ERP (« Connexion perdue ») est coupé pour l'écriture comme pour la lecture.
    expect(envois()[0][2].suppressErrorToast).toBe(true)
    expect(calepinageApi.calepinages.entreeElectrique.mock.calls[0][1]).toMatchObject({ suppressErrorToast: true })

    await cliquer('acal153-reessayer')
    await waitFor(() => expect(etat.entree.dc_m).toBe(33))
    expect(envois()[1][2].headers['If-Match']).toBe('"jeton-1"')
    await waitFor(() => expect(screen.queryByTestId('acal153-reseau')).toBeNull())
    expect(screen.getByTestId('acal153-etat')).toHaveTextContent('Saisies enregistrées.')
  })

  it('le champ a changé ailleurs pendant la coupure : « Réessayer » le dit, rien n’est écrasé', async () => {
    const { etat, ecrireAilleurs } = serveur(ENTREE)
    await ouvrir()
    couper(coupure())
    await remplacer('dc_m', '33')
    await userEvent.tab()
    await screen.findByTestId('acal153-reseau')
    ecrireAilleurs({ dc_m: 40 })
    await cliquer('acal153-reessayer')

    expect(await screen.findByTestId('acal153-conflit')).toHaveTextContent('40 enregistré, 33 saisi ici')
    expect(etat.entree.dc_m).toBe(40)
  })

  it('délai dépassé alors que le serveur avait écrit : l’écran relit, puis « Réessayer » le confirme', async () => {
    const { etat, ecrireAilleurs } = serveur(ENTREE)
    await ouvrir()
    couper(Object.assign(new Error('timeout'), { code: 'ECONNABORTED' }))
    await remplacer('dc_m', '33')
    await userEvent.tab()
    // Relu juste après la coupure, le serveur ne l'avait pas encore.
    expect(await screen.findByTestId('acal153-reseau')).toHaveTextContent('n’apparaît pas enregistrée')
    ecrireAilleurs({ dc_m: 33 })
    await cliquer('acal153-reessayer')

    await waitFor(() => expect(screen.getByTestId('acal153-etat')).toHaveTextContent('Saisies enregistrées.'))
    expect(screen.queryByTestId('acal153-reseau')).toBeNull()
    expect(screen.queryByTestId('acal153-conflit')).toBeNull()
    expect(etat.entree.dc_m).toBe(33)
  })

  it('étape quittée pendant la coupure : c’est dit, et la saisie est rendue au retour', async () => {
    serveur(ENTREE)
    const vue = await ouvrir()
    couper(coupure())
    await remplacer('dc_m', '33')
    fireEvent.blur(champ('dc_m'))
    vue.unmount()
    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringContaining('Non enregistré : pas de réseau.')))
    await ouvrir()
    expect(champ('dc_m')).toHaveValue(33)
    expect(screen.getByTestId('acal153-retrouvees')).toBeInTheDocument()
  })
})

/* ELEC-EXPERT — « Verdict électrique indisponible » ne s'affiche plus SANS RAISON : la phrase SERVIE, le geste qui lève
   le refus quand un écran le porte, « Réessayer » quand c'est la lecture qui a échoué. Ici : la plupart des refus
   renvoient à un champ de ces « Saisies électriques ». */
describe('ELEC-EXPERT — le verdict indisponible dit sa raison', () => {
  const refuse = (status, data) => Object.assign(new Error('refus'), { response: { status, data } })
  const rendreVerdict = async (erreur) => {
    calepinageApi.calepinages.evaluerElectrique.mockRejectedValueOnce(erreur)
    render(<MemoryRouter><VerdictElectrique calepinageId={12} /></MemoryRouter>)
    await screen.findByText('Verdict électrique indisponible.')
    return screen.getByTestId('calx249-erreur')
  }
  const adresses = (bloc) => [...bloc.querySelectorAll('a')].map((a) => a.getAttribute('href'))

  it('400 sur une saisie : la phrase servie et le lien vers le champ exact, jamais un code', async () => {
    const phrase = 'Température minimale illisible : saisissez un nombre en °C.'
    const bloc = await rendreVerdict(refuse(400, { temperature_min_c: phrase }))
    expect(bloc).toHaveTextContent(phrase)
    expect(adresses(bloc)).toEqual(['/calepinage/12?onglet=saisies-electriques&champ=acal153-champ-temperature_min_c'])
    expect(bloc.textContent).not.toMatch(/temperature_min_c|400/)
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
  })

  it('plusieurs champs refusés : chaque phrase mène à SON écran (décisions, cheminement)', async () => {
    const bloc = await rendreVerdict(refuse(400, {
      'terre.resistance_ohm': 'La résistance de terre doit être positive.',
      'cheminement.pans.A': 'Le pan A n’existe plus.',
    }))
    expect(bloc).toHaveTextContent('La résistance de terre doit être positive.')
    expect(bloc).toHaveTextContent('Le pan A n’existe plus.')
    expect(adresses(bloc)).toEqual([
      '/calepinage/12?onglet=decisions-electriques&champ=acal154-champ-resistance_ohm',
      '/calepinage/12?onglet=cheminement-cables',
    ])
  })

  it('404 sur un matériel désigné : le lien vers Matériel électrique', async () => {
    const bloc = await rendreVerdict(refuse(404, { onduleur_produit: 'Produit introuvable dans votre catalogue (#9).' }))
    expect(bloc).toHaveTextContent('Produit introuvable dans votre catalogue (#9).')
    expect(adresses(bloc)).toEqual(['/calepinage/12?onglet=materiel-electrique&champ=acal149-champ-onduleur_produit'])
  })

  it('refus qu’aucun écran ne porte, ou 403 : la phrase servie, sans lien inventé', async () => {
    const bloc = await rendreVerdict(refuse(400, { entree_electrique: 'L’entrée électrique doit être un objet.' }))
    expect(bloc).toHaveTextContent('L’entrée électrique doit être un objet.')
    expect(adresses(bloc)).toEqual([])
    cleanup()
    const interdit = await rendreVerdict(refuse(403, { detail: 'Vous n’avez pas le droit de voir ce calepinage.' }))
    expect(interdit).toHaveTextContent('Vous n’avez pas le droit de voir ce calepinage.')
  })

  it.each([
    ['sans réponse', Object.assign(new Error('x'), { code: 'ERR_NETWORK' }), 'vérifiez la connexion'],
    ['délai dépassé', Object.assign(new Error('x'), { code: 'ECONNABORTED' }), 'pas répondu dans le délai'],
    ['erreur du serveur', refuse(500, '<html>500</html>'), 'le serveur a rencontré une erreur'],
  ])('lecture en échec (%s) : la raison et « Réessayer », qui relit', async (_cas, erreur, attendu) => {
    const bloc = await rendreVerdict(erreur)
    expect(bloc).toHaveTextContent(attendu)
    expect(bloc.textContent).not.toMatch(/500|html/)
    calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: { publication: null, manquantes: [] } })
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('calx249-panneau')).toBeVisible()
    expect(calepinageApi.calepinages.evaluerElectrique).toHaveBeenCalledTimes(2)
  })
})

// ELEC-EXPERT — « 177 V < démarrage 160 V » : le seuil nommé est celui que le serveur dit franchi.
describe('ELEC-EXPERT — Vmp à chaud : jamais « A < B » quand A ≥ B', () => {
  const chaine = {
    ...exempleContrat('calepinage', 'calepinage_evaluation_electrique').chaines[0],
    vmp_chaud_v: 177, demarrage_v: 160, demarrage_conforme: true, mppt_min_v: 200, vmp_chaud_conforme: false,
  }

  it('la phrase de chaîne et la ligne du tableau nomment le bas de plage MPPT', async () => {
    expect(phraseChaine(chaine)).toContain('Vmp à chaud 177 V < bas de plage MPPT 200 V (démarrage 160 V atteint)')
    expect(phraseChaine(chaine)).not.toContain('< démarrage')
    calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: { publication: null, manquantes: [], chaines: [chaine] } })
    render(<MemoryRouter><VerdictElectrique calepinageId={12} /></MemoryRouter>)
    const panneau = await screen.findByTestId('calx249-panneau')
    expect(panneau).toHaveTextContent('Vmp à chaud / bas de plage MPPT')
    expect(panneau).toHaveTextContent('177 V / 200 V — hors limite (démarrage 160 V atteint)')
    expect(panneau).not.toHaveTextContent('177 V / 160 V')
  })

  it('sous le démarrage : le démarrage reste le seuil nommé', () => {
    expect(phraseChaine({ ...chaine, vmp_chaud_v: 150, demarrage_conforme: false }))
      .toContain('Vmp à chaud 150 V < démarrage 160 V')
  })
})

// ELEC-EXPERT — le badge du dossier lit la même phrase que la carte du devis.
describe('ELEC-EXPERT — « À compléter » du verdict : le compte de l’étape est nommé', () => {
  it('les deux nombres, chacun sous son nom', async () => {
    const point = (code) => ({ code, etat: 'a_regler' })
    publierLecturePret(9301, null, [point('chutes_tension'), point('terre_protections'), point('ombrage_chiffre')])
    const publication = {
      ...exempleContrat('calepinage', 'calepinage_evaluation_electrique').publication,
      etat: 'a_completer', points: 2, publiable: false,
    }
    calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: { publication, manquantes: [] } })
    render(<MemoryRouter><VerdictElectrique calepinageId={9301} /></MemoryRouter>)
    expect(await screen.findByTestId('calx249-panneau'))
      .toHaveTextContent('À compléter : 3 points au total · 2 à l’étape Électrique')
  })
})
