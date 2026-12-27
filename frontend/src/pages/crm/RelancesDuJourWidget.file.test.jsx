import { describe, it, expect, vi, beforeEach, afterEach, beforeAll, afterAll } from 'vitest'
import {
  render, screen, cleanup, waitFor, fireEvent, within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

/* COCKPIT-CONTRÔLE F2 — la file du jour (« À faire aujourd'hui ») suit la cadence. Charge utile =
   les exemples COMMITTÉS de `relance_etape_v2.json` (PACT10) : la liste, son
   bloc `file` (maintenant / demain / semaine / traitées aujourd'hui) et la
   variante `exemple_generique` (qui porte une TÂCHE, `est_tache: true`). Aucun
   objet retapé à la main ; les autres situations du serveur ne changent que le
   champ qui les distingue. */
import { exempleContrat } from '../../test/fixtures/contractSamples'

const V2 = exempleContrat('crm', 'relance_etape_v2')
const GENERIQUE = exempleContrat('crm', 'relance_etape_v2', 'exemple_generique')
const APPEL = V2.results[0] // contact_appel, canal appel
const MESSAGE = V2.results[1] // suivi_message, canal whatsapp
const TACHE = GENERIQUE.results.find((e) => e.est_tache) // decider_suite, canal appel
const FILE = V2.file

vi.mock('../../api/crmApi', () => ({
  default: {
    getRelanceEtapesDues: vi.fn(),
    getCadencesEchues: vi.fn(() => Promise.resolve({ data: { count: 0, results: [] } })),
    // PIÈGE : cette méthode a quitté `crmApi.js` avec le sous-bloc « leads sans
    // cadence ». Si le widget la rappelait un jour, ce mock la verrait (et
    // servirait un lead sans cadence, que le test « a disparu » refuse).
    getKpiAdherence: vi.fn(() => Promise.resolve({ data: { leads_sans_touche: [{ lead_id: 1, nom: 'X' }] } })),
    marquerRelanceEtapeFait: vi.fn(),
    marquerRelanceEtapeSautee: vi.fn(),
    reporterRelanceEtape: vi.fn(),
    getRelanceEtapeMessage: vi.fn(),
    whatsappRelanceEtape: vi.fn(),
    annulerRelanceEtape: vi.fn(),
    arreterCadence: vi.fn(),
  },
}))

import crmApi from '../../api/crmApi'
import RelancesDuJourWidget from './RelancesDuJourWidget'

/** La réponse du serveur : la liste demandée + le bloc `file` du contrat. */
const reponse = (results, file = FILE) => ({
  data: { count: results.length, results, ...(file ? { file } : {}) },
})

beforeEach(() => {
  crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([APPEL, MESSAGE, TACHE]))
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

function mount(props = {}) {
  return render(
    <MemoryRouter>
      <RelancesDuJourWidget {...props} />
    </MemoryRouter>,
  )
}

async function attendreListe() {
  await waitFor(() => expect(screen.getAllByTestId('relance-etape-row').length).toBeGreaterThan(0))
}

const scopeRadio = (nom) => screen.getByRole('radio', { name: nom })
const filtreRadio = (nom) => within(screen.getByRole('radiogroup', { name: 'Filtrer par type' }))
  .getByRole('radio', { name: nom })

describe('« À faire aujourd\'hui » — sélecteur et compteurs du serveur', () => {
  it('le bloc porte le titre « À faire aujourd\'hui » (plus « Ma journée ») et garde son hook de test', async () => {
    mount()
    await attendreListe()
    const widget = screen.getByTestId('relances-du-jour-widget')
    expect(within(widget).getByRole('heading', { name: 'À faire aujourd\'hui' })).toBeInTheDocument()
    expect(screen.queryByText(/Ma journée/)).not.toBeInTheDocument()
  })

  it('« Maintenant (n) · Demain (n) · 7 jours (n) » : les compteurs viennent du bloc `file`', async () => {
    mount()
    await attendreListe()
    expect(scopeRadio(`Maintenant (${FILE.maintenant})`)).toHaveAttribute('aria-checked', 'true')
    expect(scopeRadio(`Demain (${FILE.demain})`)).toBeInTheDocument()
    expect(scopeRadio(`7 jours (${FILE.semaine})`)).toBeInTheDocument()
    expect(crmApi.getRelanceEtapesDues).toHaveBeenCalledWith({ scope: 'all' })
  })

  it('un serveur qui ne sert pas `file` : les libellés restent sans compteur, jamais un nombre inventé', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([APPEL], null))
    mount()
    await attendreListe()
    expect(scopeRadio('Maintenant')).toBeInTheDocument()
    expect(scopeRadio('Demain')).toBeInTheDocument()
    expect(scopeRadio('7 jours')).toBeInTheDocument()
    expect(screen.queryByTestId('file-progression')).not.toBeInTheDocument()
  })

  it('« Demain (n) » interroge scope=tomorrow, « 7 jours (n) » scope=week ; les compteurs survivent au changement', async () => {
    mount()
    await attendreListe()
    // La réponse suivante ne porte plus `file` : le dernier bloc reçu reste affiché.
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([], null))
    fireEvent.click(scopeRadio(`Demain (${FILE.demain})`))
    await waitFor(() => expect(crmApi.getRelanceEtapesDues).toHaveBeenCalledWith({ scope: 'tomorrow' }))
    await screen.findByText('Rien de prévu pour demain.')
    expect(scopeRadio(`Demain (${FILE.demain})`)).toHaveAttribute('aria-checked', 'true')
    expect(scopeRadio(`7 jours (${FILE.semaine})`)).toBeInTheDocument()
    fireEvent.click(scopeRadio(`7 jours (${FILE.semaine})`))
    await waitFor(() => expect(crmApi.getRelanceEtapesDues).toHaveBeenCalledWith({ scope: 'week' }))
    await screen.findByText('Rien de prévu dans les 7 prochains jours.')
  })

  it('l\'aide dit ce que montre le segment choisi (plus « dues aujourd\'hui ou en retard » pour les trois)', async () => {
    mount()
    await attendreListe()
    expect(screen.getByText(/tâches à traiter dès maintenant/)).toBeInTheDocument()
    fireEvent.click(scopeRadio(`Demain (${FILE.demain})`))
    await screen.findByText('Relances prévues demain.')
    expect(screen.queryByText(/dues aujourd'hui ou en retard/)).not.toBeInTheDocument()
    fireEvent.click(scopeRadio(`7 jours (${FILE.semaine})`))
    await screen.findByText('Relances prévues dans les 7 prochains jours.')
    expect(screen.queryByText(/dues aujourd'hui ou en retard/)).not.toBeInTheDocument()
  })
})

describe('« À faire aujourd\'hui » — filtres Tout / Appels / Messages / Tâches', () => {
  it('chaque filtre porte son compteur, calculé sur la liste chargée', async () => {
    mount()
    await attendreListe()
    // APPEL (canal appel), MESSAGE (whatsapp), TACHE (`est_tache`, canal appel).
    expect(filtreRadio('Tout (3)')).toHaveAttribute('aria-checked', 'true')
    expect(filtreRadio('Appels (1)')).toBeInTheDocument()
    expect(filtreRadio('Messages (1)')).toBeInTheDocument()
    expect(filtreRadio('Tâches (1)')).toBeInTheDocument()
  })

  it('une TÂCHE est comptée comme tâche, jamais comme appel, même sur le canal appel', async () => {
    expect(TACHE.est_tache).toBe(true)
    expect(TACHE.canal).toBe('appel')
    mount()
    await attendreListe()
    fireEvent.click(filtreRadio('Appels (1)'))
    expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(1)
    expect(screen.getByText(APPEL.lead_nom)).toBeInTheDocument()
    expect(screen.queryByText(TACHE.lead_nom)).not.toBeInTheDocument()
  })

  it('« Messages » ne montre que les touches par écrit, « Tâches » que les tâches', async () => {
    mount()
    await attendreListe()
    fireEvent.click(filtreRadio('Messages (1)'))
    expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(1)
    expect(screen.getByText(MESSAGE.lead_nom)).toBeInTheDocument()
    fireEvent.click(filtreRadio('Tâches (1)'))
    expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(1)
    expect(screen.getByText(TACHE.lead_nom)).toBeInTheDocument()
    fireEvent.click(filtreRadio('Tout (3)'))
    expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(3)
  })

  it('un filtre sans correspondance le dit, sans vider la file', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([APPEL, MESSAGE]))
    mount()
    await attendreListe()
    fireEvent.click(filtreRadio('Tâches (0)'))
    expect(screen.getByTestId('file-filtre-vide')).toHaveTextContent('Aucune tâche dans cette liste.')
    expect(screen.queryByTestId('relance-etape-row')).not.toBeInTheDocument()
    fireEvent.click(filtreRadio('Tout (2)'))
    expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(2)
  })

  it('le filtre suit la liste quand une touche est traitée (compteurs recalculés sur ce qui reste)', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([APPEL, MESSAGE]))
    crmApi.marquerRelanceEtapeSautee.mockResolvedValue({ data: { statut: 'sautee' } })
    mount()
    await attendreListe()
    const ligne = screen.getAllByTestId('relance-etape-row')[0]
    fireEvent.click(within(ligne).getByRole('button', { name: /Sauter/ }))
    fireEvent.click(within(ligne).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(filtreRadio('Tout (1)')).toBeInTheDocument())
    expect(filtreRadio('Appels (0)')).toBeInTheDocument()
    expect(filtreRadio('Messages (1)')).toBeInTheDocument()
  })

  it('aucun filtre quand la file est vide', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([]))
    mount()
    await screen.findByTestId('file-vide')
    expect(screen.queryByRole('radiogroup', { name: 'Filtrer par type' })).not.toBeInTheDocument()
  })
})

describe('« À faire aujourd\'hui » — progression sobre', () => {
  it('« 8 traitées aujourd\'hui · 6 restantes » + une barre fine, depuis `file`', async () => {
    mount()
    await attendreListe()
    const progression = screen.getByTestId('file-progression')
    expect(progression).toHaveTextContent(
      `${FILE.traitees_aujourdhui} traitées aujourd'hui · ${FILE.maintenant} restantes`)
    const barre = within(progression).getByRole('progressbar', { name: 'Avancement de la journée' })
    const total = FILE.traitees_aujourdhui + FILE.maintenant
    expect(Number(barre.getAttribute('aria-valuenow')))
      .toBe(Math.round((FILE.traitees_aujourdhui / total) * 100))
  })

  it('accord au singulier (« 1 traitée · 1 restante »)', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse(
      [APPEL], { ...FILE, traitees_aujourdhui: 1, maintenant: 1 }))
    mount()
    await attendreListe()
    expect(screen.getByTestId('file-progression'))
      .toHaveTextContent('1 traitée aujourd\'hui · 1 restante')
  })

  it('rien du tout quand les deux valent 0', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse(
      [APPEL], { ...FILE, traitees_aujourdhui: 0, maintenant: 0 }))
    mount()
    await attendreListe()
    expect(screen.queryByTestId('file-progression')).not.toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
  })

  it('journée à zéro traitée : la ligne reste, la barre est vide', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse(
      [APPEL], { ...FILE, traitees_aujourdhui: 0, maintenant: 5 }))
    mount()
    await attendreListe()
    const progression = screen.getByTestId('file-progression')
    expect(progression).toHaveTextContent('0 traitée aujourd\'hui · 5 restantes')
    expect(within(progression).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
  })
})

describe('« À faire aujourd\'hui » — état vide utile', () => {
  it('« Tout est traité pour maintenant. » + « Voir demain (n) » quand demain a des touches', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([]))
    mount()
    const vide = await screen.findByTestId('file-vide')
    expect(vide).toHaveTextContent('Tout est traité pour maintenant.')
    const bouton = within(vide).getByRole('button', { name: `Voir demain (${FILE.demain})` })
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([APPEL], FILE))
    fireEvent.click(bouton)
    await waitFor(() => expect(crmApi.getRelanceEtapesDues).toHaveBeenCalledWith({ scope: 'tomorrow' }))
    expect(scopeRadio(`Demain (${FILE.demain})`)).toHaveAttribute('aria-checked', 'true')
    await attendreListe()
  })

  it('pas de bouton quand rien n\'est prévu demain (`file.demain` = 0)', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([], { ...FILE, demain: 0 }))
    mount()
    const vide = await screen.findByTestId('file-vide')
    expect(vide).toHaveTextContent('Tout est traité pour maintenant.')
    expect(within(vide).queryByRole('button')).not.toBeInTheDocument()
  })

  it('sans bloc `file` (ancien serveur) : le message reste, sans bouton', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([], null))
    mount()
    const vide = await screen.findByTestId('file-vide')
    expect(vide).toHaveTextContent('Tout est traité pour maintenant.')
    expect(within(vide).queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('« À faire aujourd\'hui » — le sous-bloc « leads sans cadence » a disparu', () => {
  it('plus de compteur cliquable, et `getKpiAdherence` n\'est plus appelé', async () => {
    mount()
    await attendreListe()
    expect(screen.queryByTestId('cad117-sans-cadence')).not.toBeInTheDocument()
    expect(screen.queryByText(/sans cadence/)).not.toBeInTheDocument()
    expect(crmApi.getKpiAdherence).not.toHaveBeenCalled()
  })

  it('« cadences échues à clore » reste', async () => {
    crmApi.getCadencesEchues.mockResolvedValue({
      data: { count: 1, results: [{ etape_id: 9, lead_id: 5, lead: 'Dossier X', ville: '', libelle: 'Dernier essai', jours_de_retard: 9 }] },
    })
    mount()
    await attendreListe()
    expect(await screen.findByTestId('cad99-cadences-echues')).toBeInTheDocument()
    expect(screen.getByText('1 cadence échue à clore')).toBeInTheDocument()
  })
})

describe('« À faire aujourd’hui » — la file prévient la page quand elle a écrit (le contrôle voisin se relit)', () => {
  it('`onChange` après un geste RÉUSSI ; la ligne « Annuler » dit « Sautée », pas l’ancien « À faire »', async () => {
    const onChange = vi.fn()
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([APPEL, MESSAGE]))
    crmApi.marquerRelanceEtapeSautee.mockResolvedValue({ data: { statut: 'sautee' } })
    mount({ onChange })
    await attendreListe()
    expect(onChange).not.toHaveBeenCalled()
    const ligne = screen.getAllByTestId('relance-etape-row')[0]
    fireEvent.click(within(ligne).getByRole('button', { name: /Sauter/ }))
    fireEvent.click(within(ligne).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1))
    const annuler = await screen.findByTestId('cad50-annuler-liste')
    expect(annuler).toHaveTextContent(`${APPEL.lead_nom} — Sautée`)
    expect(annuler).not.toHaveTextContent('À faire')
  })

  it('un geste REFUSÉ par le serveur ne prévient pas la page', async () => {
    const onChange = vi.fn()
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([APPEL, MESSAGE]))
    crmApi.marquerRelanceEtapeSautee.mockRejectedValue({
      response: { status: 400, data: { erreurs: { etape: 'Cette étape est déjà traitée.' } } },
    })
    mount({ onChange })
    await attendreListe()
    const ligne = screen.getAllByTestId('relance-etape-row')[0]
    fireEvent.click(within(ligne).getByRole('button', { name: /Sauter/ }))
    fireEvent.click(within(ligne).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(crmApi.marquerRelanceEtapeSautee).toHaveBeenCalled())
    await screen.findByText(/déjà traitée/)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('sans `onChange` (le widget seul), un geste réussi ne casse rien', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([APPEL, MESSAGE]))
    crmApi.marquerRelanceEtapeSautee.mockResolvedValue({ data: { statut: 'sautee' } })
    mount()
    await attendreListe()
    const ligne = screen.getAllByTestId('relance-etape-row')[0]
    fireEvent.click(within(ligne).getByRole('button', { name: /Sauter/ }))
    fireEvent.click(within(ligne).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(filtreRadio('Tout (1)')).toBeInTheDocument())
  })
})

/* La LIGNE dans la file : ce qu'elle dit, les gestes qu'elle offre et le corps
   exact de chaque appel d'API. */

const FAUX_NUMERO = '+212600000000'
const MESSAGE_JOIGNABLE = { ...MESSAGE, lead_telephone: FAUX_NUMERO, lead_whatsapp: FAUX_NUMERO }
const APERCU = exempleContrat('crm', 'relance_etape_message')
const CORPS_SANS_OUVERTURE = 'Marquée faite sans ouverture du message depuis l’ERP.'

const ligne = (etape) => screen.getAllByTestId('relance-etape-row')
  .find((r) => r.textContent.includes(etape.lead_nom))
const bouton = (etape, nom) => within(ligne(etape)).getByRole('button', { name: nom })
const cliquer = (etape, nom) => fireEvent.click(bouton(etape, nom))
const choisir = (nom) => fireEvent.click(screen.getByRole('button', { name: nom }))
/** Les gestes d'une ligne : tous ses boutons, hors le nom du lead. */
const gestes = (etape) => within(ligne(etape)).getAllByRole('button')
  .filter((b) => !b.textContent.includes(etape.lead_nom))
  .map((b) => b.textContent.trim())

/** La date de demain à Casablanca (AAAA-MM-JJ) : un report court, sans veille. */
const demainCasa = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' })
  .format(new Date(Date.now() + 24 * 60 * 60 * 1000))

async function ouvrirFile(etapes = [APPEL, MESSAGE_JOIGNABLE, TACHE]) {
  crmApi.getRelanceEtapesDues.mockResolvedValue(reponse(etapes))
  crmApi.marquerRelanceEtapeFait.mockResolvedValue({ data: {} })
  crmApi.marquerRelanceEtapeSautee.mockResolvedValue({ data: {} })
  crmApi.reporterRelanceEtape.mockResolvedValue({ data: {} })
  crmApi.annulerRelanceEtape.mockResolvedValue({ data: {} })
  crmApi.arreterCadence.mockResolvedValue({ data: {} })
  crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: APERCU })
  crmApi.whatsappRelanceEtape.mockResolvedValue({ data: {} })
  mount()
  await attendreListe()
}

describe('la ligne dans la file — ce qui se lit', () => {
  it.each([
    ['un appel', APPEL, 'Appel'],
    ['un message', MESSAGE_JOIGNABLE, 'WhatsApp'],
    ['une tâche', TACHE, 'Appel'],
  ])('%s montre le nom, le libellé et le canal', async (_, etape, canal) => {
    await ouvrirFile()
    const l = within(ligne(etape))
    expect(ligne(etape)).toHaveTextContent(etape.lead_nom)
    expect(ligne(etape)).toHaveTextContent(etape.libelle)
    expect(l.getByTestId('badge-famille').textContent).not.toBe('')
    expect(l.getAllByText(canal).length).toBeGreaterThan(0)
    expect(l.queryByTestId('badge-tache') !== null).toBe(Boolean(etape.est_tache))
  })
})

describe('la ligne dans la file — les gestes offerts', () => {
  it('un appel : script, Appeler, WhatsApp, Reporter, Pièce reçue, Sauter, Fait', async () => {
    await ouvrirFile()
    expect(gestes(APPEL)).toEqual(
      ['Script d’appel', 'Appeler', 'WhatsApp', 'Reporter', 'Pièce reçue', 'Sauter', 'Fait'])
  })

  it('un message : proposer la visite, Appeler, WhatsApp, Reporter, Sauter, Fait', async () => {
    await ouvrirFile()
    expect(gestes(MESSAGE_JOIGNABLE)).toEqual(
      ['Proposer la visiteSemez la visite', 'Appeler', 'WhatsApp', 'Reporter', 'Sauter', 'Fait'])
  })

  it('constat : une tâche n\'offre pas « Sauter »', async () => {
    await ouvrirFile()
    expect(gestes(TACHE)).toEqual(['Appeler', 'WhatsApp', 'Reporter', 'Fait'])
  })

  it('constat : aucun « Annuler » dans la file avant un geste', async () => {
    await ouvrirFile()
    expect(screen.queryByTestId('cad50-annuler-liste')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull()
  })
})

describe('la ligne dans la file — « Fait » : appel d\'API et corps exact', () => {
  it.each([
    ['un appel', APPEL, 'Client joint', false, { outcome: 'joint' }],
    ['un message déjà ouvert depuis l’ERP', MESSAGE_JOIGNABLE, 'Le client a répondu', false,
      { outcome: 'joint' }],
    ['un message jamais ouvert', { ...MESSAGE_JOIGNABLE, message_ouvert_le: null },
      'Le client a répondu', true, { outcome: 'joint', body: CORPS_SANS_OUVERTURE }],
    ['une tâche', TACHE, 'Le client revient — reprendre', false, {}],
  ])('%s', async (_, etape, reponseClient, caseACocher, corps) => {
    await ouvrirFile([APPEL, etape.id === MESSAGE.id ? etape : MESSAGE_JOIGNABLE, TACHE])
    cliquer(etape, 'Fait')
    choisir(reponseClient)
    if (caseACocher) {
      fireEvent.click(within(screen.getByTestId('confirmer-sans-ouverture')).getByRole('checkbox'))
    }
    choisir('Confirmer')
    await waitFor(() => expect(crmApi.marquerRelanceEtapeFait).toHaveBeenCalledWith(etape.id, corps))
    expect(crmApi.marquerRelanceEtapeFait).toHaveBeenCalledTimes(1)
  })
})

describe('la ligne dans la file — « Sauter » et « Reporter » : corps exact', () => {
  it.each([
    ['un appel', APPEL],
    ['un message', MESSAGE_JOIGNABLE],
  ])('sauter %s envoie la note, vide par défaut', async (_, etape) => {
    await ouvrirFile()
    cliquer(etape, 'Sauter')
    choisir('Confirmer')
    await waitFor(() => expect(crmApi.marquerRelanceEtapeSautee).toHaveBeenCalledWith(etape.id, ''))
  })

  it('sauter avec une note envoie cette note', async () => {
    await ouvrirFile()
    cliquer(APPEL, 'Sauter')
    fireEvent.change(screen.getByPlaceholderText(/pourquoi sauter/), { target: { value: 'Déjà vu' } })
    choisir('Confirmer')
    await waitFor(() => expect(crmApi.marquerRelanceEtapeSautee).toHaveBeenCalledWith(APPEL.id, 'Déjà vu'))
  })

  it.each([
    ['un appel', APPEL],
    ['un message', MESSAGE_JOIGNABLE],
    ['une tâche', TACHE],
  ])('reporter %s envoie la date et 09:00 par défaut', async (_, etape) => {
    await ouvrirFile()
    cliquer(etape, 'Reporter')
    const date = demainCasa()
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: date } })
    choisir('Confirmer')
    await waitFor(() => expect(crmApi.reporterRelanceEtape)
      .toHaveBeenCalledWith(etape.id, { rappel_le: date, rappel_heure: '09:00' }))
  })
})

describe('la ligne dans la file — ouvrir WhatsApp', () => {
  it.each([
    ['un appel', APPEL],
    ['un message', MESSAGE_JOIGNABLE],
    ['une tâche', TACHE],
  ])('%s : aperçu de la touche, puis ouverture tracée sur son identifiant', async (_, etape) => {
    const ouvrir = vi.spyOn(window, 'open').mockReturnValue(null)
    await ouvrirFile()
    cliquer(etape, 'WhatsApp')
    await waitFor(() => expect(crmApi.getRelanceEtapeMessage).toHaveBeenCalledWith(etape.id))
    const envoyer = await screen.findByRole('button', { name: 'Ouvrir WhatsApp' })
    await waitFor(() => expect(envoyer).not.toBeDisabled())
    fireEvent.click(envoyer)
    await waitFor(() => expect(crmApi.whatsappRelanceEtape).toHaveBeenCalledWith(etape.id))
    expect(ouvrir).toHaveBeenCalledWith(APERCU.wa_url, '_blank', 'noopener')
    ouvrir.mockRestore()
  })
})

describe('la ligne dans la file — Annuler et arrêter la cadence', () => {
  it.each([
    ['« Fait »', async () => { cliquer(APPEL, 'Fait'); choisir('Client joint'); choisir('Confirmer') }],
    ['« Sauter »', async () => { cliquer(APPEL, 'Sauter'); choisir('Confirmer') }],
  ])('après %s, « Annuler » appelle l\'annulation de cette touche', async (_, geste) => {
    await ouvrirFile()
    await geste()
    const liste = await screen.findByTestId('cad50-annuler-liste')
    fireEvent.click(within(liste).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(crmApi.annulerRelanceEtape).toHaveBeenCalledWith(APPEL.id))
  })

  it('« Arrêter la cadence » envoie le lead et le motif', async () => {
    await ouvrirFile()
    const bloc = ligne(APPEL).closest('li').nextElementSibling
    fireEvent.click(within(bloc).getByRole('button', { name: 'Arrêter la cadence' }))
    fireEvent.change(screen.getByTestId('cad50-arreter-motif'), { target: { value: 'Client injoignable' } })
    fireEvent.click(within(bloc).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(crmApi.arreterCadence)
      .toHaveBeenCalledWith(APPEL.lead, { motif: 'Client injoignable' }))
  })
})

// Après un geste, la fiche se relit 1 s plus tard (`setTimeout` du widget). Si le
// dernier test finit avant, cette relecture part quand l'environnement du test
// est déjà démonté (« window is not defined », erreur non rattrapée qui rougit
// la suite par intermittence). On laisse donc passer ce délai avant de rendre la main.
afterAll(() => new Promise((resolve) => { setTimeout(resolve, 1100) }))

/* Un geste ne relit que SA fiche (`?lead=`). Le faux serveur ci-dessous tient
   l'état des touches : la file fusionnée à l'écran doit être la même que celle
   qu'une relecture complète du même état afficherait. */
const jourPlus = (n) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' })
  .format(new Date(Date.now() + n * 24 * 60 * 60 * 1000))

function fauxServeur() {
  const touche = (modele, plus, heure, surcharge = {}) => ({
    ...modele, statut: 'a_faire', due_date: jourPlus(plus),
    due_at: `${jourPlus(plus)}T${heure}:00:00Z`, overdue: plus < 0, ...surcharge,
  })
  const etat = {
    traitees: 2,
    touches: [
      touche(APPEL, 0, '09', { lead: 101, lead_nom: 'Client Test A' }),
      touche(APPEL, 3, '09', {
        id: 7001, lead: 101, lead_nom: 'Client Test A', libelle: 'Relance suivante', ordre: 9,
      }),
      touche(MESSAGE_JOIGNABLE, 0, '10', { lead: 102, lead_nom: 'Client Test B' }),
      touche(TACHE, 0, '11', { lead: 103, lead_nom: 'Client Test C' }),
    ],
  }
  const segment = (scope) => etat.touches.filter((e) => e.statut === 'a_faire' && ({
    all: e.due_date <= jourPlus(0) || e.est_tache,
    tomorrow: e.due_date === jourPlus(1) && !e.est_tache,
    week: e.due_date > jourPlus(0) && e.due_date <= jourPlus(7) && !e.est_tache,
  })[scope]).sort((a, b) => a.due_at.localeCompare(b.due_at))
  const lire = (params) => {
    if (params.lead) {
      const results = etat.touches.filter((e) => e.lead === params.lead).map((e) => ({ ...e }))
      return Promise.resolve({ data: { count: results.length, results } })
    }
    return Promise.resolve(reponse(segment(params.scope).map((e) => ({ ...e })), {
      maintenant: segment('all').length, demain: segment('tomorrow').length,
      semaine: segment('week').length, traitees_aujourdhui: etat.traitees,
    }))
  }
  const changer = (id, champs) => {
    const e = etat.touches.find((t) => t.id === id)
    Object.assign(e, champs)
    return Promise.resolve({ data: { ...e } })
  }
  // La clôture fait naître une touche due AUJOURD'HUI, avant toutes les autres.
  const NEE = 7002
  const clore = (id, statut) => {
    etat.touches.push(touche(MESSAGE_JOIGNABLE, 0, '08', {
      id: NEE, lead: 101, lead_nom: 'Client Test A', libelle: 'Message né du geste',
    }))
    if (statut === 'fait') etat.traitees += 1
    return changer(id, { statut })
  }
  crmApi.getRelanceEtapesDues.mockImplementation(lire)
  crmApi.marquerRelanceEtapeFait.mockImplementation((id) => clore(id, 'fait'))
  crmApi.marquerRelanceEtapeSautee.mockImplementation((id) => clore(id, 'sautee'))
  // Reporter décale aussi la touche suivante du même dossier.
  crmApi.reporterRelanceEtape.mockImplementation((id) => {
    changer(7001, { due_date: jourPlus(4), due_at: `${jourPlus(4)}T09:00:00Z` })
    return changer(id, { due_date: jourPlus(1), due_at: `${jourPlus(1)}T09:00:00Z` })
  })
  crmApi.annulerRelanceEtape.mockImplementation((id) => {
    etat.touches = etat.touches.filter((t) => t.id !== NEE)
    etat.traitees -= 1
    return changer(id, { statut: 'a_faire' })
  })
}

/** Ce que la file affiche : les lignes dans l'ordre, et tous ses comptes. */
const affichage = () => ({
  lignes: screen.getAllByTestId('relance-etape-row').map((r) => r.textContent),
  comptes: screen.getAllByRole('radio').map((r) => r.textContent),
  progression: screen.getByTestId('file-progression').textContent,
})
const lecturesEntieres = () => crmApi.getRelanceEtapesDues.mock.calls
  .filter(([params]) => !params.lead)
const lecturesDeFiche = () => crmApi.getRelanceEtapesDues.mock.calls
  .filter(([params]) => params.lead).map(([params]) => params)

const A = { lead_nom: 'Client Test A' }
let avantAnnuler = null
const faireA = () => { cliquer(A, 'Fait'); choisir('Client joint'); choisir('Confirmer') }

describe('« À faire aujourd\'hui » — un geste relit la seule fiche, jamais toute la file', () => {
  // Les blocs précédents laissent des relectures différées en vol : on les
  // laisse partir avant de compter.
  beforeAll(() => new Promise((resolve) => { setTimeout(resolve, 1100) }))

  it.each([
    ['« Fait »', async () => { faireA() }, 'Faite'],
    ['« Sauter »', async () => { cliquer(A, 'Sauter'); choisir('Confirmer') }, 'Sautée'],
    ['« Reporter »', async () => {
      cliquer(A, 'Reporter')
      fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: jourPlus(1) } })
      choisir('Confirmer')
    }, null],
    ['« Annuler »', async () => {
      faireA()
      const liste = await screen.findByTestId('cad50-annuler-liste')
      await screen.findByText(/Message né du geste/, {}, { timeout: 3000 })
      crmApi.getRelanceEtapesDues.mockClear()
      avantAnnuler = affichage()
      fireEvent.click(within(liste).getByRole('button', { name: 'Annuler' }))
    }, null],
  ])('après %s : aucune relecture entière, et la même file qu\'une relecture complète', async (_, geste, mention) => {
    fauxServeur()
    mount()
    await attendreListe()
    avantAnnuler = null
    const avant = affichage()
    crmApi.getRelanceEtapesDues.mockClear()
    await geste()
    await waitFor(() => expect(lecturesDeFiche()).toEqual([{ lead: 101 }]), { timeout: 3000 })
    // Au-delà d'une seconde : aucune relecture différée ne part non plus.
    await new Promise((resolve) => { setTimeout(resolve, 1200) })
    expect(lecturesEntieres()).toEqual([])
    const fusionne = affichage()
    expect(fusionne.lignes).not.toEqual((avantAnnuler ?? avant).lignes)
    // La ligne traitée garde son « Annuler ».
    if (mention) {
      expect(screen.getByTestId('cad50-annuler-liste')).toHaveTextContent(`Client Test A — ${mention}`)
    } else {
      expect(screen.queryByTestId('cad50-annuler-liste')).not.toBeInTheDocument()
    }
    cleanup()
    mount()
    await attendreListe()
    expect(fusionne).toEqual(affichage())
  })

  it('une relecture de fiche en échec ne vide pas la file : les lignes restent, « Réessayer » relit tout', async () => {
    fauxServeur()
    mount()
    await attendreListe()
    crmApi.getRelanceEtapesDues.mockClear()
    crmApi.getRelanceEtapesDues.mockRejectedValueOnce(new Error('réseau'))
    faireA()
    expect(await screen.findByTestId('file-pas-a-jour', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.getByText('Client Test B')).toBeInTheDocument()
    expect(screen.getByText('Client Test C')).toBeInTheDocument()
    expect(lecturesEntieres()).toEqual([])
    choisir('Réessayer')
    await screen.findByText(/Message né du geste/, {}, { timeout: 3000 })
    expect(lecturesEntieres()).toEqual([[{ scope: 'all' }]])
    expect(screen.queryByTestId('file-pas-a-jour')).not.toBeInTheDocument()
  })
})

