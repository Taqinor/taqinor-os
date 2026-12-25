/* ACAL154 — l'onglet « Décisions électriques ».

   Les réponses viennent de l'exemple COMMITTÉ `calepinage_entree_electrique.json` ; seule la
   façade `calepinageApi` est mockée, le composant ne l'est pas. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import { champsOuverts } from '../../../test/fixtures/lectureSeule'
import { MemoryRouter } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { serveurEntree } from '../../../test/fixtures/serveurEntreeElectrique'

vi.mock('../../../api/calepinageApi', () => {
  const lecture = vi.fn()
  const ecriture = vi.fn()
  const evaluation = vi.fn()
  return { default: { calepinages: { entreeElectrique: lecture, enregistrerEntreeElectrique: ecriture, evaluerElectrique: evaluation, resultat: vi.fn() } } }
})

vi.mock('../../../lib/toast', async (original) => ({ ...(await original()), toastSuccess: vi.fn() }))

import calepinageApi from '../../../api/calepinageApi'
import { toastSuccess } from '../../../lib/toast'
import DecisionsElectriques from './DecisionsElectriques'
import VerdictElectrique from './VerdictElectrique'
import { refusParChamp } from './entreeElectrique'
import { corpsDeDecisions, depuisEntree } from './DecisionsElectriques.helpers'
import { motifFermeture } from '../conflitEcriture'

vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))

const EXEMPLE = exempleContrat('calepinage', 'calepinage_entree_electrique')
const VIDE = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_vide')

const servir = (entree) => calepinageApi.calepinages.entreeElectrique
  .mockResolvedValue({ data: { ...EXEMPLE, entree } })
const rendre = () => render(
  <MemoryRouter><DecisionsElectriques calepinageId={5} /></MemoryRouter>,
)
const champ = (cle) => document.getElementById(`acal154-champ-${cle}`)
const poste = () => calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[0][1]

// ACAL1973 — les questions du dossier viennent de l'évaluation servie (`protections.questions[]`, contrat
// `calepinage_evaluation_electrique.json`) ; corps VIDE, comme le verdict (on lit ce qui est enregistré).
const EVALUATION = exempleContrat('calepinage', 'calepinage_evaluation_electrique', 'exemple_vide')

beforeEach(() => {
  vi.clearAllMocks()
  calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: EVALUATION })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('DecisionsElectriques (ACAL154)', () => {
  it('T4-X7-011 — une décision enregistrée prévient l’écran (la liste « Prêt à envoyer ? » se relit)', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    servir(VIDE.entree)
    const surEnregistre = vi.fn()
    render(<MemoryRouter><DecisionsElectriques calepinageId={5} surEnregistre={surEnregistre} /></MemoryRouter>)
    await userEvent.click(await screen.findByTestId('acal154-enregistrer'))
    await waitFor(() => expect(surEnregistre).toHaveBeenCalledTimes(1))
  })

  it('P06-1 — le message d’écriture non confirmée est amené dans la vue, reçoit le focus et s’annonce', async () => {
    const enVue = vi.fn()
    Element.prototype.scrollIntoView = enVue
    try {
      servir(VIDE.entree)
      calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue(new Error('délai dépassé'))
      rendre()
      await userEvent.click(await screen.findByTestId('acal154-ajouter-ecarte'))
      await userEvent.type(champ('ecarte-0-repere'), 'PAC1')
      await userEvent.click(screen.getByTestId('acal154-enregistrer'))

      const bandeau = await screen.findByTestId('acal154-bandeau')
      expect(bandeau).toHaveAttribute('role', 'alert')
      await waitFor(() => expect(bandeau).toHaveFocus())
      expect(enVue.mock.contexts).toContain(bandeau)
    } finally { delete Element.prototype.scrollIntoView }
  })

  it('écarter sans motif affiche le refus sous la ligne', async () => {
    servir(VIDE.entree)
    const message = 'Organe « PAC1 » écarté sans motif : écarter un organe exigé par une règle demande une justification écrite.'
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({
      response: { status: 400, data: { 'protections.ecartes.motif': message } },
    })

    rendre()
    await userEvent.click(await screen.findByTestId('acal154-ajouter-ecarte'))
    await userEvent.type(champ('ecarte-0-repere'), 'PAC1')
    await userEvent.click(screen.getByTestId('acal154-enregistrer'))

    expect(await screen.findByTestId('acal154-ecarte-0-erreur')).toHaveTextContent(message)
    expect(poste().protections.ecartes).toEqual([{ repere: 'PAC1', motif: '' }])
  })

  it('écarter avec motif poste protections.ecartes (clé entière) et relit les décisions', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.entreeElectrique
      .mockResolvedValueOnce({ data: { ...EXEMPLE, entree: VIDE.entree } })
      .mockResolvedValueOnce({
        data: {
          ...EXEMPLE,
          entree: { ...VIDE.entree, protections: { ecartes: [{ repere: 'PAC1', motif: 'Liaison courte' }], ajouts: [] } },
        },
      })

    rendre()
    await userEvent.click(await screen.findByTestId('acal154-ajouter-ecarte'))
    await userEvent.type(champ('ecarte-0-repere'), 'PAC1')
    await userEvent.type(champ('ecarte-0-motif'), 'Liaison courte')
    await userEvent.click(screen.getByTestId('acal154-enregistrer'))

    await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalledTimes(1))
    expect(poste().protections).toEqual({ ecartes: [{ repere: 'PAC1', motif: 'Liaison courte' }], ajouts: [] })
    // La relecture du GET : la décision stockée est ce que l'écran montre.
    await waitFor(() => expect(calepinageApi.calepinages.entreeElectrique).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(champ('ecarte-0-motif')).toHaveValue('Liaison courte'))
  })

  it('un organe ajouté poste désignation, quantité et motif', async () => {
    servir(VIDE.entree)
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })

    rendre()
    await userEvent.click(await screen.findByTestId('acal154-ajouter-ajout'))
    await userEvent.type(champ('ajout-0-designation'), 'Parafoudre AC')
    await userEvent.type(champ('ajout-0-quantite'), '2')
    await userEvent.type(champ('ajout-0-motif'), 'Exigence du bureau')
    await userEvent.click(screen.getByTestId('acal154-enregistrer'))

    await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalled())
    expect(poste().protections.ajouts).toEqual([
      { designation: 'Parafoudre AC', motif: 'Exigence du bureau', quantite: 2 },
    ])
  })

  it('terre sans date refusée sous le champ date', async () => {
    servir(VIDE.entree)
    const message = 'Mesure saisie sans sa date de mesure.'
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({
      response: { status: 400, data: { 'terre.date_mesure_prise': message } },
    })

    rendre()
    await screen.findByTestId('acal154-formulaire')
    await userEvent.type(champ('point_mesure_prise'), 'Piquet nord')
    await userEvent.click(champ('justification_continuite'))
    await userEvent.click(screen.getByTestId('acal154-enregistrer'))

    expect(await screen.findByTestId('acal154-erreur-date_mesure_prise')).toHaveTextContent(message)
    expect(poste().terre).toEqual({ justification_continuite: true, point_mesure_prise: 'Piquet nord' })
  })

  // ACAL2141 — l'anneau vient de la règle de la coque sur `input[type='checkbox']:focus` (themeAtelier.test.mjs) :
  // ici, la cible de « Régler » est bien une case native qui prend le focus posé par programme.
  it('la case de justification de la terre est une case native qui prend le focus posé par programme', async () => {
    servir(VIDE.entree)
    rendre()
    await screen.findByTestId('acal154-formulaire')
    const case_ = champ('justification_continuite')
    expect(case_.type).toBe('checkbox')
    case_.focus()
    expect(document.activeElement).toBe(case_)
  })

  it('polystring poste groupes {mppt, pans}', async () => {
    servir(VIDE.entree)
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })

    rendre()
    await userEvent.click(await screen.findByTestId('acal154-ajouter-groupe'))
    await userEvent.type(champ('groupe-0-mppt'), '1')
    await userEvent.type(champ('groupe-0-pans'), 'PAN-A, PAN-B')
    await userEvent.click(screen.getByTestId('acal154-enregistrer'))

    await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalled())
    expect(poste().polystring).toEqual([{ mppt: 1, pans: ['PAN-A', 'PAN-B'] }])
  })

  it('un refus de groupe se pose sous la ligne du groupe visé', async () => {
    servir(VIDE.entree)
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({
      response: { status: 400, data: { 'groupes.0.mppt': 'Entrée MPPT 9 absente de la fiche.' } },
    })

    rendre()
    await userEvent.click(await screen.findByTestId('acal154-ajouter-groupe'))
    await userEvent.type(champ('groupe-0-mppt'), '9')
    await userEvent.click(screen.getByTestId('acal154-enregistrer'))

    expect(await screen.findByTestId('acal154-groupe-0-erreur')).toHaveTextContent('Entrée MPPT 9 absente de la fiche.')
  })

  it('une entrée stockée se renvoie à l identique, une absente n est pas inventée', () => {
    const stockee = {
      protections: { ecartes: [{ repere: 'PAC1', motif: 'Liaison courte' }], ajouts: [] },
      terre: { justification_continuite: true, resistance_ohm: 20 },
      polystring: [{ mppt: 1, pans: ['PAN-A', 'PAN-B'] }],
    }
    expect(corpsDeDecisions(depuisEntree(stockee), stockee)).toEqual(stockee)
    expect(corpsDeDecisions(depuisEntree({}), {})).toEqual({})
  })

  it('ACAL1550 : répondre « oui » à l’arrêt rapide s’enregistre dans protections.exigences.arret_rapide et se relit', async () => {
    servir(VIDE.entree)
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })

    rendre()
    await userEvent.selectOptions(await screen.findByLabelText(/arrêt rapide exigé/), 'oui')
    await userEvent.click(screen.getByTestId('acal154-enregistrer'))

    await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalled())
    expect(poste().protections.exigences).toEqual({ arret_rapide: 'oui' })
    cleanup()
    servir({ protections: { ecartes: [], ajouts: [], exigences: { arret_rapide: 'oui', paratonnerre: { present: 'non' } } } })
    rendre()
    expect(await screen.findByLabelText(/arrêt rapide exigé/)).toHaveValue('oui')
    expect(corpsDeDecisions(depuisEntree({ protections: { exigences: { arret_rapide: 'non' } } }), {}))
      .toEqual({ protections: { ecartes: [], ajouts: [], exigences: { arret_rapide: 'non' } } })
  })

  it('ACAL1550 : « non » est enregistré et relu, « non renseigné » n’écrit aucune réponse', async () => {
    servir({ protections: { ecartes: [], ajouts: [], exigences: { arret_rapide: 'oui' } } })
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    rendre()
    const champ = await screen.findByLabelText(/arrêt rapide exigé/)
    expect(champ).toHaveValue('oui')
    await userEvent.selectOptions(champ, 'non')
    await userEvent.click(screen.getByTestId('acal154-enregistrer'))
    await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalledTimes(1))
    expect(poste().protections.exigences).toEqual({ arret_rapide: 'non' })
    await userEvent.selectOptions(champ, '')
    expect(champ).toHaveValue('')
    await userEvent.click(screen.getByTestId('acal154-enregistrer'))
    await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalledTimes(2))
    const dernier = calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[1][1]
    expect(dernier.protections.exigences?.arret_rapide).toBeUndefined()
  })

  it('ACAL1973 : l’étiquette de l’arrêt rapide est la question SERVIE (`protections.questions[].question`), jamais un texte recopié', async () => {
    servir(VIDE.entree)
    const question = 'Le dossier exige-t-il la coupure rapide côté DC ?'
    const questions = [{ ...EVALUATION.protections.questions[0], question }]
    calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: { ...EVALUATION, protections: { questions } } })

    rendre()

    expect(await screen.findByLabelText(question)).toBeInTheDocument()
    expect(calepinageApi.calepinages.evaluerElectrique).toHaveBeenCalledWith(5, {})
    expect(screen.queryByText(/Coupure d’urgence DC/)).toBeNull()
  })

  it('R76 : tant que l’évaluation n’a pas répondu, l’étiquette de l’arrêt rapide est neutre (jamais « Arrêt rapide » recopié) puis devient la question servie', async () => {
    servir(VIDE.entree)
    let repondre
    calepinageApi.calepinages.evaluerElectrique.mockReturnValue(new Promise((resolu) => { repondre = resolu }))

    rendre()

    const zone = await screen.findByTestId('acal1550-arret-rapide')
    expect(zone.querySelector('label').textContent).toBe('Question du dossier en cours de lecture…')
    expect(zone.querySelector('select')).toBeDisabled()
    expect(screen.queryByText('Arrêt rapide')).toBeNull()

    const question = 'Le dossier exige-t-il la coupure rapide côté DC ?'
    repondre({ data: { ...EVALUATION, protections: { questions: [{ ...EVALUATION.protections.questions[0], question }] } } })
    expect(await screen.findByLabelText(question)).toBeEnabled()
  })

  it('R76 : évaluation indisponible — étiquette neutre qui le dit, jamais « Arrêt rapide » recopié', async () => {
    servir(VIDE.entree)
    calepinageApi.calepinages.evaluerElectrique.mockRejectedValue(new Error('réseau'))

    rendre()

    const zone = await screen.findByTestId('acal1550-arret-rapide')
    await waitFor(() => expect(zone.querySelector('label').textContent).toBe('Question du dossier indisponible'))
    expect(screen.queryByText('Arrêt rapide')).toBeNull()
  })

  /* Reprise de f93f9667e — l'évaluation échouée rendait la liste Oui / Non ACTIVE sous « Question du dossier
     indisponible » : une réponse pouvait être enregistrée sans aucune question lue. Comme pendant la lecture, la liste
     est désactivée ; « Réessayer » relit l'évaluation. */
  it('reprise f93f9667e — évaluation échouée : Oui / Non désactivé, « Réessayer » relit la question, aucune réponse sans question lue', async () => {
    servir(VIDE.entree)
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    const question = 'Le dossier exige-t-il la coupure rapide côté DC ?'
    calepinageApi.calepinages.evaluerElectrique
      .mockRejectedValueOnce(new Error('réseau'))
      .mockResolvedValueOnce({ data: { ...EVALUATION, protections: { questions: [{ ...EVALUATION.protections.questions[0], question }] } } })

    rendre()

    const reessayer = await screen.findByRole('button', { name: 'Réessayer' })
    const zone = screen.getByTestId('acal1550-arret-rapide')
    expect(zone.querySelector('label').textContent).toBe('Question du dossier indisponible')
    expect(zone.querySelector('select')).toBeDisabled()
    // Enregistrer les autres décisions reste possible, sans réponse à une question non lue.
    await userEvent.click(screen.getByTestId('acal154-enregistrer'))
    await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalledTimes(1))
    expect(poste().protections?.exigences?.arret_rapide).toBeUndefined()

    await userEvent.click(reessayer)
    expect(await screen.findByLabelText(question)).toBeEnabled()
    expect(calepinageApi.calepinages.evaluerElectrique).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
  })

  it('refus sous une clé non connue : la phrase du serveur seule, sans « error », sans clé brute', async () => {
    servir(VIDE.entree)
    const enveloppe = { code: 'validation_error', message: 'Requête invalide.', fields: {}, request_id: 'r-1' }
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({
      response: { status: 400, data: { regle_inconnue: 'Cette décision est refusée.', error: enveloppe } },
    })

    rendre()
    await userEvent.click(await screen.findByTestId('acal154-enregistrer'))

    const bandeau = await screen.findByTestId('acal154-bandeau')
    expect(bandeau.textContent).toBe('Cette décision est refusée.')
  })

  it('refus 403 {detail, error} : la phrase seule ; refus sans motif : la phrase de repli sans clé', async () => {
    servir(VIDE.entree)
    const enveloppe = { code: 'permission_denied', message: 'x', fields: {}, request_id: 'r-2' }
    calepinageApi.calepinages.enregistrerEntreeElectrique
      .mockRejectedValueOnce({ response: { status: 403, data: { detail: 'Droit insuffisant.', error: enveloppe } } })
      .mockRejectedValueOnce({ response: { status: 400, data: {} } })

    rendre()
    await userEvent.click(await screen.findByTestId('acal154-enregistrer'))
    expect((await screen.findByTestId('acal154-bandeau')).textContent).toBe('Droit insuffisant.')

    await userEvent.click(screen.getByTestId('acal154-enregistrer'))
    await waitFor(() => expect(screen.getByTestId('acal154-bandeau').textContent)
      .toBe('Décisions non enregistrées : le serveur n’a pas accepté la saisie.'))
  })

  const ECARTE = { repere: 'PAC1', motif: 'Liaison courte' }
  const AVEC_ECART = { ...VIDE.entree, protections: { ecartes: [ECARTE], ajouts: [] } }
  const delaiDepasse = () => Object.assign(new Error('timeout of 20000ms exceeded'), { code: 'ECONNABORTED' })
  const ecarterEtEnregistrer = async () => {
    rendre()
    await userEvent.click(await screen.findByTestId('acal154-ajouter-ecarte'))
    await userEvent.type(champ('ecarte-0-repere'), ECARTE.repere)
    await userEvent.type(champ('ecarte-0-motif'), ECARTE.motif)
    await userEvent.click(screen.getByTestId('acal154-enregistrer'))
  }

  it('délai dépassé mais enregistré : l’écran relit, dit « enregistrée », aucun refus', async () => {
    calepinageApi.calepinages.entreeElectrique
      .mockResolvedValueOnce({ data: { ...EXEMPLE, entree: VIDE.entree } })
      .mockResolvedValue({ data: { ...EXEMPLE, entree: AVEC_ECART } })
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue(delaiDepasse())
    await ecarterEtEnregistrer()
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith(
      'La réponse n’est pas arrivée ; relu sur le serveur : votre saisie est bien enregistrée.'))
    expect(screen.queryByTestId('acal154-bandeau')).toBeNull()
    expect(champ('ecarte-0-motif')).toHaveValue(ECARTE.motif)
  })

  it('délai dépassé ou erreur 500 sans trace au serveur : jamais « pas accepté », la saisie reste', async () => {
    servir(VIDE.entree)
    calepinageApi.calepinages.enregistrerEntreeElectrique
      .mockRejectedValueOnce(delaiDepasse())
      .mockRejectedValueOnce({ response: { status: 500, data: {} } })
    await ecarterEtEnregistrer()
    const attendu = 'La réponse n’est pas arrivée ; relu sur le serveur : votre saisie n’apparaît pas enregistrée. Réessayez.'
    await waitFor(() => expect(screen.getByTestId('acal154-bandeau').textContent).toBe(attendu))
    await userEvent.click(screen.getByTestId('acal154-enregistrer'))
    await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.getByTestId('acal154-bandeau').textContent).toBe(attendu))
    expect(champ('ecarte-0-motif')).toHaveValue(ECARTE.motif)
    expect(toastSuccess).not.toHaveBeenCalled()
  })

  it('refusParChamp écarte l’enveloppe `error` et ne rend jamais un objet', () => {
    expect(refusParChamp({ a: ['x', 'y'], b: { imbrique: 1 }, error: { code: 'c', message: 'm' } }))
      .toEqual({ a: 'x y' })
  })

  it('une lecture en panne le DIT', async () => {
    calepinageApi.calepinages.entreeElectrique.mockRejectedValue(new Error('boum'))

    rendre()

    expect(await screen.findByTestId('acal154-erreur')).toBeInTheDocument()
  })
})

describe('DecisionsElectriques — relecture en échec (ELEC-GARDE)', () => {
  const lecture = () => calepinageApi.calepinages.entreeElectrique
  const LUE = { data: { ...EXEMPLE, entree: { ...VIDE.entree, protections: { ecartes: [{ repere: 'DDR1', motif: 'Déjà posé' }], ajouts: [] } } } }
  const panne = (status) => Object.assign(new Error('panne'), status ? { response: { status, data: {} } } : {})
  const relireEnEchec = async (erreur) => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    lecture().mockResolvedValueOnce(LUE).mockRejectedValueOnce(erreur).mockResolvedValue(LUE)
    rendre()
    await userEvent.click(await screen.findByTestId('acal154-enregistrer'))
    await waitFor(() => expect(lecture()).toHaveBeenCalledTimes(2))
  }

  it.each([['réseau', undefined], ['500', 500]])('%s : le contenu reste, « pas à jour » une fois, « Réessayer » relit', async (_, status) => {
    await relireEnEchec(panne(status))
    expect(await screen.findByTestId('acal154-pas-a-jour')).toHaveTextContent('Pas à jour')
    expect(screen.getAllByText(/Pas à jour/)).toHaveLength(1)
    expect(champ('ecarte-0-motif')).toHaveValue('Déjà posé')
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByTestId('acal154-pas-a-jour')).toBeNull())
    expect(lecture()).toHaveBeenCalledTimes(3)
    expect(champ('ecarte-0-motif')).toHaveValue('Déjà posé')
  })

  it.each([403, 404])('%s : pas « pas à jour », l’échec seul comme avant', async (status) => {
    await relireEnEchec(panne(status))
    expect(await screen.findByTestId('acal154-erreur')).toBeInTheDocument()
    expect(screen.queryByTestId('acal154-formulaire')).toBeNull()
    expect(screen.queryByTestId('acal154-pas-a-jour')).toBeNull()
    expect(screen.getByTestId('acal154-erreur')).not.toHaveTextContent('saisie')
  })

  it('première lecture en échec : dite en clair avec « Réessayer », qui relit', async () => {
    lecture().mockRejectedValueOnce(panne()).mockResolvedValue(LUE)
    rendre()
    expect(await screen.findByTestId('acal154-erreur')).toHaveTextContent('Décisions électriques indisponibles.')
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('acal154-formulaire')).toBeInTheDocument()
    expect(screen.queryByTestId('acal154-erreur')).toBeNull()
  })
})

describe('DecisionsElectriques — « Réessayer » garde la saisie (ELEC-GARDE)', () => {
  // Un enregistrement réussi dont la relecture échoue : l'écran est « pas à jour ».
  const perimer = async () => {
    const serveur = serveurEntree(calepinageApi.calepinages, EXEMPLE, VIDE.entree)
    rendre()
    await screen.findByTestId('acal154-formulaire')
    await userEvent.type(champ('point_mesure_prise'), 'Piquet nord')
    calepinageApi.calepinages.entreeElectrique.mockImplementationOnce(async () => { throw new Error('réseau') })
    await userEvent.click(screen.getByTestId('acal154-enregistrer'))
    await screen.findByTestId('acal154-pas-a-jour')
    await userEvent.click(screen.getByTestId('acal154-ajouter-ecarte'))
    await userEvent.type(champ('ecarte-0-repere'), 'PAC9')
    await userEvent.type(champ('ecarte-0-motif'), 'Liaison courte')
    return serveur
  }
  const reessayer = async () => {
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByTestId('acal154-pas-a-jour')).toBeNull())
  }

  it('la saisie tapée après l’échec reste, les champs non touchés prennent les valeurs relues', async () => {
    const { etat, ecrireAilleurs } = await perimer()
    ecrireAilleurs({ terre: { ...etat.entree.terre, point_mesure_prise: 'Piquet sud' } })
    await reessayer()
    expect(champ('ecarte-0-repere')).toHaveValue('PAC9')
    expect(champ('ecarte-0-motif')).toHaveValue('Liaison courte')
    expect(champ('point_mesure_prise')).toHaveValue('Piquet sud')
    await userEvent.click(screen.getByTestId('acal154-enregistrer'))
    await waitFor(() => expect(etat.entree.protections?.ecartes).toEqual([{ repere: 'PAC9', motif: 'Liaison courte' }]))
    expect(etat.entree.terre.point_mesure_prise).toBe('Piquet sud')
    expect(screen.queryByTestId('acal153-conflit')).toBeNull()
  })

  it('le même réglage changé ailleurs : la saisie reste, l’enregistrement demande de trancher', async () => {
    const { etat, ecrireAilleurs } = await perimer()
    const ailleurs = { ecartes: [{ repere: 'DDR1', motif: 'Déjà posé' }], ajouts: [] }
    ecrireAilleurs({ protections: ailleurs })
    await reessayer()
    expect(champ('ecarte-0-repere')).toHaveValue('PAC9')
    await userEvent.click(screen.getByTestId('acal154-enregistrer'))
    expect(await screen.findByTestId('acal153-conflit')).toBeInTheDocument()
    expect(etat.entree.protections).toEqual(ailleurs)
  })

  it.each([403, 404])('%s au « Réessayer » : la saisie non enregistrée est dite, jamais perdue en silence', async (status) => {
    await perimer()
    calepinageApi.calepinages.entreeElectrique.mockImplementationOnce(async () => {
      throw Object.assign(new Error('refus'), { response: { status, data: {} } })
    })
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('acal154-erreur')).toHaveTextContent(
      'Décisions électriques indisponibles. L’accès n’est plus possible : votre saisie en cours n’a pas été enregistrée.')
    expect(screen.queryByTestId('acal154-formulaire')).toBeNull()
  })

  it('un champ enregistré puis retouché après l’échec n’est pas pris pour un conflit', async () => {
    const { etat } = await perimer()
    await userEvent.type(champ('point_mesure_prise'), ' bis')
    await reessayer()
    expect(champ('point_mesure_prise')).toHaveValue('Piquet nord bis')
    await userEvent.click(screen.getByTestId('acal154-enregistrer'))
    await waitFor(() => expect(etat.entree.terre.point_mesure_prise).toBe('Piquet nord bis'))
    expect(screen.queryByTestId('acal153-conflit')).toBeNull()
  })
})

describe('DecisionsElectriques — deux onglets (lot 69)', () => {
  it('protections changées ailleurs : la décision de l’autre onglet n’est pas effacée en silence', async () => {
    const { etat, ecrireAilleurs } = serveurEntree(calepinageApi.calepinages, EXEMPLE, VIDE.entree)
    rendre()
    await userEvent.click(await screen.findByTestId('acal154-ajouter-ecarte'))
    await userEvent.type(champ('ecarte-0-repere'), 'PAC1')
    const ailleurs = { ecartes: [{ repere: 'DDR1', motif: 'Déjà posé' }], ajouts: [] }
    ecrireAilleurs({ protections: ailleurs })
    await userEvent.click(screen.getByTestId('acal154-enregistrer'))
    expect(await screen.findByTestId('acal153-conflit')).toBeInTheDocument()
    expect(etat.entree.protections).toEqual(ailleurs)
  })
})

it('lecture seule (lot 69) : ni champ, ni ajout, ni retrait ; les décisions restent lisibles', async () => {
  servir({ ...VIDE.entree, protections: { ecartes: [{ repere: 'DDR1', motif: 'Déjà posé' }], ajouts: [] } })
  render(<MemoryRouter><DecisionsElectriques calepinageId={5} lectureSeule fermeture={{ etat: 'revisable', raison: 'Devis accepté.' }} /></MemoryRouter>)
  const formulaire = await screen.findByTestId('acal154-formulaire')
  await waitFor(() => expect(champ('ecarte-0-repere')).toHaveValue('DDR1'))
  expect(champsOuverts(formulaire)).toEqual([])
  expect(screen.getByTestId('acal154-enregistrer')).toHaveAttribute('title', motifFermeture({ etat: 'revisable', raison: 'Devis accepté.' }))
  for (const bouton of ['acal154-ajouter-ecarte', 'acal154-ajouter-ajout', 'acal154-ajouter-groupe']) {
    expect(screen.getByTestId(bouton)).toBeDisabled()
  }
})

it('FERMETURE — Verdict électrique, atelier fermé : « Passer outre » est fermé et dit pourquoi', async () => {
  const resultat = exempleContrat('calepinage', 'calepinage_resultat')
  resultat.electrique = { ...resultat.electrique, verdicts: [{ code: 'ratio_dc_ac', libelle: 'Ratio DC/AC', conforme: false, bloquant: false }] }
  resultat.derogations = []
  calepinageApi.calepinages.resultat.mockResolvedValue({ data: resultat })
  calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: { publication: null, manquantes: [] } })
  render(<MemoryRouter><VerdictElectrique calepinageId={5} lectureSeule fermeture={{ etat: 'revisable', raison: 'Devis accepté.' }} /></MemoryRouter>)
  const geste = await screen.findByTestId('acal284-passer-outre-ratio_dc_ac')
  expect(geste).toBeDisabled()
  expect(geste).toHaveAttribute('title', motifFermeture({ etat: 'revisable', raison: 'Devis accepté.' }))
})
