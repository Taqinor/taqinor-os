import { describe, it, expect, vi, beforeEach, afterEach, afterAll } from 'vitest'
import { ouvrirLigne, lignesDeLaFile } from '../../features/crm/relances/ouvrirLigne.testutil'
import {
  act,
  render, screen, cleanup, waitFor, fireEvent, within,
} from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
import { mockMatchMedia } from '../../test/matchMedia'
import DispositionSuivi from '../../features/crm/relances/ColonneSuivi'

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
    updateLead: vi.fn(),
    getLead: vi.fn((id) => Promise.resolve({ data: { id, nom: 'Essai' } })),
  },
}))
// La vraie fiche a ses propres suites : ici, sa croix et un geste qui vient d'écrire.
vi.mock('../../features/crm/workspace/LeadWorkspace', () => ({
  default: ({ lead, variant, onClose, onSaved }) => (
    <div data-testid="vraie-fiche" data-lead={lead.id} data-variant={variant}>
      <button type="button" onClick={onClose}>Fermer la vraie fiche</button>
      <button type="button" onClick={() => onSaved(undefined, lead.id)}>Écrire dans la fiche</button>
    </div>
  ),
}))

import crmApi from '../../api/crmApi'
import RelancesDuJourWidget from './RelancesDuJourWidget'
import { TOUCHES_FILE } from '../../features/crm/relances/clavierFile'
import suiviApi from '../../features/crm/relances/suiviApi'
import { STAGE_LABELS } from '../../features/crm/stages'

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
// L5S-136 — les filtres sont des pastilles (bouton, `aria-pressed`) : « Tout (3) » s'y lit « Tout 3 ».
const filtreRadio = (nom) => within(screen.getByRole('group', { name: 'Filtrer par type' }))
  .getByRole('button', { name: new RegExp(`^${nom.replace(/ \((\d+)\)$/, '\\s*$1')}$`) })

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
    expect(crmApi.getRelanceEtapesDues).toHaveBeenCalledWith({ scope: 'all', limite: 50 })
  })

  it('L5S-173 autre période : aucun nombre d’avant pendant son chargement, ni après sa panne', async () => {
    mount()
    await attendreListe()
    let rater
    crmApi.getRelanceEtapesDues.mockImplementation(() => new Promise((_, non) => { rater = non }))
    fireEvent.click(scopeRadio(`Demain (${FILE.demain})`))
    await waitFor(() => expect(scopeRadio('Demain')).toHaveAttribute('aria-checked', 'true'))
    expect(scopeRadio('Maintenant')).toBeInTheDocument()
    rater(new Error('réseau'))
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
    expect(screen.getAllByRole('radio').map((r) => r.textContent).join()).not.toMatch(/\d+\)/)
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
    expect(filtreRadio('Tout (3)')).toHaveAttribute('aria-pressed', 'true')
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
    const ligne = ouvrirLigne(screen.getAllByTestId('relance-etape-row')[0])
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
    expect(screen.queryByRole('group', { name: 'Filtrer par type' })).not.toBeInTheDocument()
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

describe('L5S-157 — l\'appel a son issue', () => {
  it('un geste enregistré sur l\'étape : la question du retour ne reviendra pas', async () => {
    window.localStorage.setItem('taqinor.relance.appel', String(APPEL.id))
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([APPEL]))
    mount()
    const question = await screen.findByRole('dialog', { name: 'Alors, cet appel ?' })
    fireEvent.click(within(question).getAllByRole('button')[0])
    await waitFor(() => expect(window.localStorage.getItem('taqinor.relance.appel')).toBeNull())
  })
})

describe('L5S-173/174 — relue en place', () => {
  const widget = (rafraichir) => <MemoryRouter><RelancesDuJourWidget rafraichir={rafraichir} /></MemoryRouter>

  it('une relecture voisine garde les lignes à l\'écran, sans repasser par les lignes grises', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([APPEL]))
    const { rerender } = render(widget(0))
    await attendreListe()
    crmApi.getRelanceEtapesDues.mockReturnValue(new Promise(() => {}))
    rerender(widget(1))
    await waitFor(() => expect(crmApi.getRelanceEtapesDues).toHaveBeenCalledTimes(2))
    await new Promise((fini) => { setTimeout(fini, 20) })
    expect(screen.queryByTestId('file-chargement')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(1)
  })

  it('au premier chargement, les lignes grises gardent la place de la phrase d\'ordre et du titre de groupe', async () => {
    crmApi.getRelanceEtapesDues.mockReturnValue(new Promise(() => {}))
    render(widget(0))
    const attente = await screen.findByTestId('file-chargement')
    expect(attente.querySelectorAll('.cs-attente__groupe')).toHaveLength(1)
    expect(attente.querySelectorAll('li.cs-ligne')).toHaveLength(4)
  })

  it('file vide, puis relecture en échec : jamais « c\'est fait »', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([]))
    const { rerender } = render(widget(0))
    await screen.findByRole('heading', { name: 'C’est fait pour aujourd’hui' })
    crmApi.getRelanceEtapesDues.mockRejectedValue(new Error('réseau'))
    rerender(widget(1))
    expect(await screen.findByRole('heading', { name: 'Liste vide à la dernière lecture' })).toBeInTheDocument()
    expect(screen.queryByText(/C’est fait|Tout est traité/)).not.toBeInTheDocument()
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
    expect(screen.getByText('1 suivi en retard à clore')).toBeInTheDocument()
  })
})

describe('« À faire aujourd’hui » — la file prévient la page quand elle a écrit (le contrôle voisin se relit)', () => {
  it('`onChange` après un geste RÉUSSI ; « Dernier geste » dit « sautée », pas l’ancien « À faire »', async () => {
    const onChange = vi.fn()
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([APPEL, MESSAGE]))
    crmApi.marquerRelanceEtapeSautee.mockResolvedValue({ data: { statut: 'sautee' } })
    mount({ onChange })
    await attendreListe()
    expect(onChange).not.toHaveBeenCalled()
    const ligne = ouvrirLigne(screen.getAllByTestId('relance-etape-row')[0])
    fireEvent.click(within(ligne).getByRole('button', { name: /Sauter/ }))
    fireEvent.click(within(ligne).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1))
    const annuler = await screen.findByTestId('bandeau-geste')
    expect(annuler).toHaveTextContent(APPEL.lead_nom)
    expect(annuler).toHaveTextContent('étape sautée')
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
    const ligne = ouvrirLigne(screen.getAllByTestId('relance-etape-row')[0])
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
    const ligne = ouvrirLigne(screen.getAllByTestId('relance-etape-row')[0])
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

const ligne = (etape) => ouvrirLigne(lignesDeLaFile(screen.getAllByTestId('relance-etape-row'))
  .find((r) => r.textContent.includes(etape.lead_nom)))
const bouton = (etape, nom) => within(ligne(etape)).getByRole('button', { name: nom })
const cliquer = (etape, nom) => fireEvent.click(bouton(etape, nom))
const choisir = (nom) => fireEvent.click(screen.getByRole('button', { name: nom }))
/** Les gestes d'une ligne : tous ses boutons, hors le nom du lead. */
/** L5S-286 — les gestes que la ligne ouverte garde dans ses colonnes ; `gestes` : ceux de son panneau. */
const colonnes = (etape) => [...ligne(etape).querySelectorAll('.cs-ligne__gestes > [data-code]')].map((b) => b.textContent.trim())
const gestes = (etape) => within(ligne(etape).querySelector('[data-dessous]')).getAllByRole('button')
  .filter((b) => !b.textContent.includes(etape.lead_nom))
  .map((b) => b.textContent.trim())

/** La date de demain à Casablanca (AAAA-MM-JJ) : un report court, sans veille. */
const demainCasa = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' })
  .format(new Date(Date.now() + 24 * 60 * 60 * 1000))

async function ouvrirFile(etapes = [APPEL, MESSAGE_JOIGNABLE, TACHE]) {
  crmApi.getRelanceEtapesDues.mockResolvedValue(reponse(etapes))
  crmApi.marquerRelanceEtapeFait.mockResolvedValue({ data: { annulation: { possible: true } } })
  crmApi.marquerRelanceEtapeSautee.mockResolvedValue({ data: { annulation: { possible: true } } })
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
  it('L5S-286 un appel ouvert : ses quatre gestes sur la ligne ; dans le panneau, ceux qu’elle ne montre pas', async () => {
    await ouvrirFile()
    expect(colonnes(APPEL)).toEqual(['Appeler', 'Pas joint', 'Il a répondu', 'Reporter'])
    expect(gestes(APPEL)).toEqual(['Script d’appel', 'WhatsApp', 'Pièce reçue', 'Sauter', 'Fait'])
  })

  it('L5S-286 un message ouvert : ses quatre gestes sur la ligne ; le panneau garde « Appeler »', async () => {
    await ouvrirFile()
    expect(colonnes(MESSAGE_JOIGNABLE)).toEqual(['WhatsApp', 'Sans réponse', 'Il a répondu', 'Reporter'])
    expect(gestes(MESSAGE_JOIGNABLE)).toEqual(['Proposer la visiteSemez la visite', 'Appeler', 'Sauter', 'Fait'])
  })

  it('constat : une tâche n\'offre pas « Sauter »', async () => {
    await ouvrirFile()
    expect(gestes(TACHE)).toEqual(['Appeler', 'WhatsApp', 'Fait'])
    expect(colonnes(TACHE).at(-1)).toBe('Reporter')
  })

  it('constat : aucun « Annuler » dans la file avant un geste', async () => {
    await ouvrirFile()
    expect(screen.queryByTestId('bandeau-geste')).toBeNull()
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

  it('D2 « Dernier geste » dit la date rendue par le serveur, pas celle envoyée', async () => {
    await ouvrirFile()
    crmApi.reporterRelanceEtape.mockResolvedValue({ data: { ...APPEL, due_at: '2099-01-06T09:30:00Z' } })
    cliquer(APPEL, 'Reporter')
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: demainCasa() } })
    choisir('Confirmer')
    expect((await screen.findAllByText(/reportée au mardi 6 janvier 2099, 09:30/)).length).toBeGreaterThan(0)
  })

  it.each([
    ['un appel', APPEL],
    ['un message', MESSAGE_JOIGNABLE],
    ['une tâche', TACHE],
  ])('reporter %s envoie la date seule, sans heure inventée', async (_, etape) => {
    await ouvrirFile()
    cliquer(etape, 'Reporter')
    const date = demainCasa()
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: date } })
    choisir('Confirmer')
    await waitFor(() => expect(crmApi.reporterRelanceEtape)
      .toHaveBeenCalledWith(etape.id, { rappel_le: date }))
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
    const liste = await screen.findByTestId('bandeau-geste')
    fireEvent.click(within(liste).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(crmApi.annulerRelanceEtape).toHaveBeenCalledWith(APPEL.id))
  })

  it('« Arrêter la cadence » envoie le lead et le motif', async () => {
    await ouvrirFile()
    const bloc = ligne(APPEL).closest('li')
    fireEvent.click(within(bloc).getByRole('button', { name: /^Plus de gestes pour/ }))
    fireEvent.click(within(bloc).getByRole('button', { name: 'Arrêter le suivi' }))
    fireEvent.change(screen.getByTestId('cad50-arreter-motif'), { target: { value: 'Client injoignable' } })
    fireEvent.click(within(bloc).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(crmApi.arreterCadence)
      .toHaveBeenCalledWith(APPEL.lead, { motif: 'Client injoignable' }))
  })
})

/* Un serveur qui retient ce qu'on lui dit : la file servie perd l'étape traitée et la rend, à SA place,
   après une annulation. */
function serveurVivant(etapes) {
  const faites = new Set()
  crmApi.getRelanceEtapesDues.mockImplementation(() => Promise.resolve(
    reponse(etapes.filter((e) => !faites.has(e.id)))))
  const clore = (statut) => (id) => {
    faites.add(id)
    return Promise.resolve({ data: { ...etapes.find((e) => e.id === id), statut, annulation: { possible: true } } })
  }
  crmApi.marquerRelanceEtapeFait.mockImplementation(clore('fait'))
  crmApi.marquerRelanceEtapeSautee.mockImplementation(clore('sautee'))
  crmApi.annulerRelanceEtape.mockImplementation((id) => {
    faites.delete(id)
    return Promise.resolve({ data: etapes.find((e) => e.id === id) })
  })
  return faites
}
const nomsDeLaFile = () => lignesDeLaFile(screen.queryAllByTestId('relance-etape-row'))
  .map((li) => li.querySelector('.cs-ligne__nom').textContent)
const ligneDe = (nom) => screen.getAllByText(nom, { selector: '.cs-ligne__nom' })[0].closest('[data-ligne]')
const CINQ = ['Un', 'Deux', 'Trois', 'Quatre', 'Cinq'].map((n, i) => ({
  ...APPEL, id: 700 + i, lead: 800 + i, lead_nom: `Client ${n}`, libelle: `Appel ${n}`,
}))
// La file dans sa disposition, comme au cockpit.
const monterDisposee = (props = {}) => mount({
  habiller: ({ carte, lignes, entiere, bandeau, mouvement, ouvrirMessage, onSuite }) => (
    <DispositionSuivi
      onSuite={onSuite} file={carte} lignes={lignes} entiere={entiere} onOuvrirMessage={ouvrirMessage}
      bandeau={bandeau} mouvement={mouvement}
    />
  ),
  ...props,
})

describe('L5S-124 un geste se fusionne dans la file, sans la relire', () => {
  const [UN, ...AUTRES] = CINQ
  const SUITE = { ...UN, id: 710, libelle: 'Suite Un' }
  const bloc = (retirees, ajouts, count) => ({
    lignes_retirees: retirees, lignes_ajoutees: ajouts, comptes: { ...FILE, count, maintenant: count },
  })
  const dans = (geste) => () => cliquer(UN, geste)
  const confirmer = () => choisir('Confirmer')
  const joint = () => { cliquer(UN, 'Fait'); choisir('Client joint'); confirmer() }
  const phrases = () => lignesDeLaFile(screen.queryAllByTestId('relance-etape-row'))
    .map((li) => li.querySelector('.cs-ligne__phrase').textContent)
  const monter = async () => {
    // Les relectures différées (1 s) des essais d'avant sont passées.
    await act(() => new Promise((r) => { setTimeout(r, 1100) }))
    await ouvrirFile(CINQ)
    crmApi.getRelanceEtapesDues.mockClear()
  }

  it.each([
    ['Fait', 'marquerRelanceEtapeFait', joint, [SUITE], [...AUTRES, SUITE]],
    ['Sauter', 'marquerRelanceEtapeSautee', () => { dans('Sauter')(); confirmer() }, [], AUTRES],
    ['Reporter', 'reporterRelanceEtape', () => {
      dans('Reporter')()
      fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: demainCasa() } })
      confirmer()
    }, [], AUTRES],
  ])('« %s » puis « Annuler » : aucune lecture, la liste et les comptes du serveur', async (_, methode, geste, suites, attendu) => {
    await monter()
    crmApi[methode].mockResolvedValue({ data: { ...UN, statut: 'fait', annulation: { possible: true }, annulation_report: 'jeton',
      file: bloc([UN.id], suites.map((ligne) => ({ apres: 704, ligne })), attendu.length) } })
    const annulee = { data: { ...UN, file: bloc(suites.map((e) => e.id), [{ apres: null, ligne: UN }], CINQ.length) } }
    crmApi.annulerRelanceEtape.mockResolvedValue(annulee)
    const report = vi.spyOn(suiviApi, 'annulerReport').mockResolvedValue(annulee)
    geste()
    await waitFor(() => expect(phrases()).toEqual(attendu.map((e) => e.libelle)))
    expect(scopeRadio(`Maintenant (${attendu.length})`)).toBeInTheDocument()
    fireEvent.click(within(screen.getByTestId('bandeau-geste')).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(phrases()).toEqual(CINQ.map((e) => e.libelle)))
    expect(scopeRadio(`Maintenant (${CINQ.length})`)).toBeInTheDocument()
    await act(() => new Promise((r) => { setTimeout(r, 1100) }))
    expect(crmApi.getRelanceEtapesDues).not.toHaveBeenCalled()
    report.mockRestore()
  })

  it('un serveur sans bloc `file` sur le geste : la seule fiche est relue, ses comptes repris', async () => {
    await monter()
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([{ ...UN, statut: 'fait' }, SUITE], { ...FILE, maintenant: 9 }))
    joint()
    await waitFor(() => expect(scopeRadio('Maintenant (9)')).toBeInTheDocument(), { timeout: 3000 })
    expect(crmApi.getRelanceEtapesDues.mock.calls.map(([p]) => p)).toEqual([{ lead: UN.lead, scope: 'all' }])
    expect(phrases()).toEqual([...AUTRES, SUITE].map((e) => e.libelle))
  })
})

describe('L5S-145 la ligne suivante, et le repli de la ligne faite', () => {
  const animer = vi.fn()
  beforeEach(() => { animer.mockReset(); window.HTMLElement.prototype.animate = animer })
  afterEach(() => { delete window.HTMLElement.prototype.animate; vi.unstubAllGlobals() })
  const moinsDAnimations = (oui) => vi.stubGlobal('matchMedia', (q) => ({
    matches: q.includes('reduced-motion') ? oui : q.includes('1280'), addEventListener() {}, removeEventListener() {},
  }))
  // Un vrai clic pose d'abord le pointeur ; au clavier, une frappe précède le même « click ».
  const jouer = (nom, annonce) => {
    const bouton = within(ligneDe(nom)).getByRole('button', { name: 'Pas joint' })
    annonce(bouton)
    fireEvent.click(bouton)
  }
  const clic = (b) => fireEvent.pointerDown(b)
  const frappe = (b) => fireEvent.keyDown(b, { key: 'Enter' })
  const monterFileVivante = async (reduit = false) => {
    moinsDAnimations(reduit)
    serveurVivant(CINQ)
    monterDisposee()
    await attendreListe()
  }

  it('clic : la suivante est marquée et reçoit le clavier pendant le repli ; « Prochaine action » la montre', async () => {
    await monterFileVivante()
    jouer('Client Deux', clic)
    await waitFor(() => expect(animer).toHaveBeenCalledTimes(1))
    expect(animer.mock.calls[0][1]).toMatchObject({ duration: 200 })
    // La ligne faite est encore là : la suivante n'attend pas la fin du repli.
    expect(nomsDeLaFile()).toContain('Client Deux')
    expect(ligneDe('Client Trois')).toHaveAttribute('aria-current', 'true')
    expect(ligneDe('Client Trois').contains(document.activeElement)).toBe(true)
    expect(screen.getByRole('region', { name: 'Prochaine action' })).toHaveTextContent('Client Trois')
    expect(screen.getByTestId('annonce-geste')).toHaveTextContent('Client Deux, Appel Deux : Pas de réponse.')
    await waitFor(() => expect(nomsDeLaFile()).not.toContain('Client Deux'))
  })

  it.each([['au clavier', frappe, false], ['« moins d’animations » demandé', clic, true]])(
    '%s : aucun repli, la ligne part d’un coup et la suivante est marquée', async (_nom, entree, reduit) => {
      await monterFileVivante(reduit)
      jouer('Client Deux', entree)
      await waitFor(() => expect(nomsDeLaFile()).not.toContain('Client Deux'))
      expect(animer).not.toHaveBeenCalled()
      // La marque suit le départ de la ligne au rendu d'après.
      await waitFor(() => expect(ligneDe('Client Trois')).toHaveAttribute('aria-current', 'true'))
      expect(ligneDe('Client Trois').contains(document.activeElement)).toBe(true)
    })

  it('rien ne bouge avant l’accord du serveur, ni sur un refus', async () => {
    await monterFileVivante()
    crmApi.marquerRelanceEtapeFait.mockRejectedValueOnce({ response: { status: 400, data: { erreurs: { etape: 'Déjà traitée.' } } } })
    jouer('Client Deux', clic)
    expect(nomsDeLaFile()).toContain('Client Deux')
    expect(await screen.findByTestId('refus-ligne')).toHaveTextContent('Déjà traitée.')
    expect(animer).not.toHaveBeenCalled()
    expect(ligneDe('Client Deux')).toHaveAttribute('aria-current', 'true')
  })

  it('la dernière de la file : la marque revient à la première qui reste ; une saisie en cours garde le clavier', async () => {
    await monterFileVivante()
    fireEvent.click(ligneDe('Client Un').querySelector('.cs-ligne__phrase'))
    const menu = within(ligneDe('Client Un')).getByRole('button', { name: /^Plus de gestes/ })
    jouer('Client Cinq', clic)
    menu.focus()
    await waitFor(() => expect(nomsDeLaFile()).not.toContain('Client Cinq'))
    expect(ligneDe('Client Un')).toHaveAttribute('aria-current', 'true')
    expect(menu).toHaveFocus()
  })
})

describe('L5S-149 « Passer » et « Noter »', () => {
  const choisirAuMenu = (nom, geste) => {
    fireEvent.click(within(ligneDe(nom)).getByRole('button', { name: /^Plus de gestes/ }))
    fireEvent.click(within(ligneDe(nom)).getByRole('button', { name: geste }))
  }
  // Tout ce que le banc sait appeler sur le réseau, compté d'un coup.
  const appels = () => Object.values(crmApi).reduce((n, f) => n + (f?.mock?.calls.length ?? 0), 0)
  // Les relectures différées (1 s) des essais d'avant et les lectures du panneau d'appel sont passées.
  const auCalme = () => act(() => new Promise((r) => { setTimeout(r, 1100) }))
  const monterFileVivante = async () => {
    window.matchMedia = mockLarge
    serveurVivant(CINQ)
    monterDisposee()
    await attendreListe()
  }
  const mockLarge = (q) => ({ matches: q.includes('1280'), addEventListener() {}, removeEventListener() {} })
  const avant = window.matchMedia
  afterEach(() => { window.matchMedia = avant })

  it('« Passer » : la suivante est marquée et reçoit le clavier, zéro appel d’API, la ligne reste à faire', async () => {
    await monterFileVivante()
    await auCalme()
    const compte = appels()
    choisirAuMenu('Client Deux', 'Passer à la suivante, sans rien écrire')
    await waitFor(() => expect(ligneDe('Client Trois')).toHaveAttribute('aria-current', 'true'))
    expect(ligneDe('Client Trois').contains(document.activeElement)).toBe(true)
    await new Promise((r) => { setTimeout(r, 50) })
    expect(ligneDe('Client Trois').contains(document.activeElement)).toBe(true)
    expect(nomsDeLaFile()).toEqual(CINQ.map((e) => e.lead_nom))
    expect(screen.getByTestId('avis-file')).toHaveTextContent('Client Deux : rien n’est noté, l’étape reste à faire. Ligne suivante : Client Trois.')
    expect(appels()).toBe(compte)
    expect(screen.queryByTestId('bandeau-geste')).toBeNull()
    // L'avis suit la marque : dès qu'on choisit une autre ligne, il se tait.
    fireEvent.click(ligneDe('Client Cinq').querySelector('.cs-ligne__phrase'))
    expect(screen.getByTestId('avis-file')).toBeEmptyDOMElement()
  })

  it('« Passer » après un appel ouvert : l’étape reste due, avec ses réponses', async () => {
    await monterFileVivante()
    fireEvent.click(within(ligneDe('Client Un')).getByRole('button', { name: 'Appeler' }))
    await screen.findByText('Composer le numéro')
    await auCalme()
    const compte = appels()
    choisirAuMenu('Client Un', 'Passer à la suivante, sans rien écrire')
    await waitFor(() => expect(ligneDe('Client Deux')).toHaveAttribute('aria-current', 'true'))
    expect(appels()).toBe(compte)
    expect(ligneDe('Client Un')).toHaveAttribute('data-ouverte', 'oui')
    expect(nomsDeLaFile()).toContain('Client Un')
  })

  it('« Passer » sur la dernière ligne le dit, et la marque ne bouge pas', async () => {
    await monterFileVivante()
    choisirAuMenu('Client Cinq', 'Passer à la suivante, sans rien écrire')
    expect(screen.getByTestId('avis-file')).toHaveTextContent(/C’est la dernière ligne de la liste\.$/)
    expect(ligneDe('Client Cinq')).toHaveAttribute('aria-current', 'true')
  })

  it('« Noter » écrit une note libre : la ligne reste, les comptes ne bougent pas', async () => {
    crmApi.noterLead = vi.fn().mockResolvedValue({ data: {} })
    await monterFileVivante()
    const comptes = () => screen.getByRole('group', { name: 'Filtrer par type' }).textContent
    const avantNote = comptes()
    choisirAuMenu('Client Deux', 'Noter (une note libre)')
    fireEvent.change(screen.getByLabelText('Note pour la fiche'), { target: { value: 'Toit en terrasse' } })
    fireEvent.click(screen.getByRole('button', { name: 'Écrire la note' }))
    await waitFor(() => expect(crmApi.noterLead).toHaveBeenCalledWith(CINQ[1].lead, 'Toit en terrasse'))
    await waitFor(() => expect(screen.queryByTestId('panneau-noter')).toBeNull())
    expect(nomsDeLaFile()).toContain('Client Deux')
    expect(comptes()).toBe(avantNote)
    expect(crmApi.marquerRelanceEtapeFait).not.toHaveBeenCalled()
    expect(screen.queryByTestId('bandeau-geste')).toBeNull()
  })
})

describe('L5S-148 un échec se dit sur sa ligne', () => {
  const SANS_REPONSE = Object.assign(new Error('timeout of 20000ms exceeded'), { code: 'ECONNABORTED' })
  const etat = (nom) => within(ligneDe(nom)).queryByTestId('echec-ligne')
  const pasJoint = (nom) => fireEvent.click(within(ligneDe(nom)).getByRole('button', { name: 'Pas joint' }))
  const envois = (i) => crmApi.marquerRelanceEtapeFait.mock.calls.filter(([id]) => id === CINQ[i].id).length
  // `relues` : ce que répond la relecture d'une fiche (`scope=lead`) ; la file, elle, reste servie.
  const monterAvec = async (envoi, relues) => {
    const faites = serveurVivant(CINQ)
    const file = crmApi.getRelanceEtapesDues.getMockImplementation()
    const clore = crmApi.marquerRelanceEtapeFait.getMockImplementation()
    crmApi.getRelanceEtapesDues.mockImplementation((p) => (p?.scope === 'lead' ? relues(p.lead, faites) : file(p)))
    crmApi.marquerRelanceEtapeFait.mockImplementation((id) => envoi(id, faites, clore))
    monterDisposee()
    await attendreListe()
  }
  const fiche = (lead, faites) => Promise.resolve(reponse(CINQ.filter((e) => e.lead === lead)
    .map((e) => (faites.has(e.id) ? { ...e, statut: 'fait', annulation: { possible: true } } : e))))

  it('trois lignes en échec disent chacune leur état', async () => {
    let finir
    await monterAvec((id) => Promise.reject(id === CINQ[0].id ? new Error('Network Error') : SANS_REPONSE),
      (lead) => (lead === CINQ[1].lead ? new Promise((r) => { finir = r }) : lead === CINQ[0].lead ? Promise.resolve(reponse([CINQ[0]])) : Promise.reject(new Error('Network Error'))))
    for (const nom of ['Client Un', 'Client Deux', 'Client Trois']) pasJoint(nom)
    await waitFor(() => expect(etat('Client Un')).toHaveTextContent('Non enregistré : « Pas de réponse ». Votre saisie est gardée.'))
    await waitFor(() => expect(etat('Client Deux')).toHaveTextContent('Peut-être enregistré : on vérifie avant de renvoyer.'))
    await waitFor(() => expect(etat('Client Trois')).toHaveTextContent('Peut-être enregistré : la fiche n’a pas pu être relue'))
    expect(within(etat('Client Un')).getByRole('button')).toHaveTextContent('Réessayer')
    // Pendant la vérification : aucun « Réessayer », et la ligne n'envoie plus rien.
    expect(within(etat('Client Deux')).getByRole('button')).toBeDisabled()
    expect(within(etat('Client Deux')).queryByText('Réessayer')).toBeNull()
    expect(within(ligneDe('Client Deux')).getByRole('button', { name: 'Pas joint' })).toBeDisabled()
    expect(within(etat('Client Trois')).getByRole('button')).toHaveTextContent('Vérifier')
    expect(etat('Client Quatre')).toBeNull()
    finir(reponse([CINQ[1]]))
    await waitFor(() => expect(etat('Client Deux')).toHaveTextContent('Non enregistré'))
  })

  it('un geste reçu sans réponse n’est jamais renvoyé : la fiche relue dit qu’il est enregistré', async () => {
    await monterAvec((id, faites) => { faites.add(id); return Promise.reject(SANS_REPONSE) }, fiche)
    pasJoint('Client Deux')
    await waitFor(() => expect(nomsDeLaFile()).not.toContain('Client Deux'))
    expect(screen.getByTestId('bandeau-geste')).toHaveTextContent('Vérifié : c’était bien enregistré, rien à renvoyer.')
    expect(envois(1)).toBe(1)
  })

  it.each([['502', { response: { status: 502 } }], ['500', { response: { status: 500 } }], ['sans réponse lisible', new Error('Network Error')]])(
    'erreur %s après l’écriture : la ligne n’est jamais dite « Non enregistré »', async (_nom, err) => {
      const dits = []
      await monterAvec((id, faites) => { faites.add(id); return Promise.reject(err) }, fiche)
      const veille = new MutationObserver(() => dits.push(document.body.textContent))
      veille.observe(document.body, { subtree: true, childList: true, characterData: true })
      pasJoint('Client Deux')
      await waitFor(() => expect(nomsDeLaFile()).not.toContain('Client Deux'))
      veille.disconnect()
      expect(dits.filter((t) => t.includes('Non enregistré'))).toEqual([])
      expect(envois(1)).toBe(1)
    })

  it('« Réessayer » relit la fiche, puis renvoie le même geste une seule fois', async () => {
    let coupe = true
    const relues = vi.fn(fiche)
    await monterAvec((id, _f, clore) => (coupe ? Promise.reject(new Error('Network Error')) : clore(id)), relues)
    pasJoint('Client Deux')
    await waitFor(() => expect(etat('Client Deux')).not.toBeNull())
    coupe = false
    fireEvent.click(within(etat('Client Deux')).getByRole('button'))
    await waitFor(() => expect(nomsDeLaFile()).not.toContain('Client Deux'))
    // Une relecture après l'erreur, une autre avant de renvoyer.
    expect(relues).toHaveBeenCalledTimes(2)
    expect(crmApi.marquerRelanceEtapeFait.mock.calls.map(([, corps]) => corps)).toEqual([{ outcome: 'non_joint' }, { outcome: 'non_joint' }])
  })

  it('relecture ratée, puis « Vérifier » : enregistré, donc aucun second envoi', async () => {
    let coupe = true
    await monterAvec((id, faites) => { faites.add(id); return Promise.reject(SANS_REPONSE) },
      (lead, faites) => (coupe ? Promise.reject(new Error('Network Error')) : fiche(lead, faites)))
    pasJoint('Client Deux')
    await waitFor(() => expect(etat('Client Deux')).toHaveAttribute('data-etat', 'doute'))
    coupe = false
    fireEvent.click(within(etat('Client Deux')).getByRole('button'))
    await waitFor(() => expect(nomsDeLaFile()).not.toContain('Client Deux'))
    expect(envois(1)).toBe(1)
  })
})

describe('une ligne retirée part tout de suite', () => {
  // La relecture de la file ne répond jamais ici : ce qui part est parti sans elle.
  const figer = () => crmApi.getRelanceEtapesDues.mockReturnValue(new Promise(() => {}))
  const jumelle = { ...CINQ[1], id: 790, lead: CINQ[0].lead, lead_nom: 'Client Un', libelle: 'Message jumeau' }

  it('les autres étapes que le geste a retirées', async () => {
    serveurVivant([...CINQ, jumelle])
    crmApi.marquerRelanceEtapeFait.mockResolvedValue({ data: { ...CINQ[0], statut: 'fait', annulation: { possible: true }, etapes_retirees: [{ id: 790, libelle: 'Message jumeau' }] } })
    monterDisposee()
    await attendreListe()
    figer()
    fireEvent.click(within(ligneDe('Client Un')).getByRole('button', { name: 'Pas joint' }))
    await waitFor(() => expect(nomsDeLaFile()).toEqual(['Client Deux', 'Client Trois', 'Client Quatre', 'Client Cinq']))
  })

  it('une fiche classée : toutes ses lignes, sans attendre la relecture', async () => {
    crmApi.updateLead.mockResolvedValue({ data: {} })
    serveurVivant([...CINQ, jumelle])
    monterDisposee()
    await attendreListe()
    figer()
    fireEvent.click(within(ligneDe('Client Un')).getByRole('button', { name: /^Plus de gestes/ }))
    fireEvent.click(within(ligneDe('Client Un')).getByRole('button', { name: 'Classer' }))
    fireEvent.click(within(screen.getByTestId('panneau-classer')).getByRole('button', { name: 'Trop cher pour lui' }))
    await waitFor(() => expect(nomsDeLaFile()).not.toContain('Client Un'))
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
  })
})

describe('L5S-146 « Dernier geste »', () => {
  const sauterLigne = (nom) => {
    const li = ligneDe(nom)
    fireEvent.click(within(li).getByRole('button', { name: /^Plus de gestes/ }))
    fireEvent.click(within(li).getByRole('button', { name: 'Sauter' }))
    return waitFor(() => fireEvent.click(within(ligneDe(nom)).getByRole('button', { name: 'Confirmer' })))
  }
  const bandeau = () => screen.queryByTestId('bandeau-geste')

  it('cinq gestes, puis cinq annulations dans l’ordre inverse : chaque ligne reprend sa place, marquée', async () => {
    serveurVivant(CINQ)
    monterDisposee()
    await attendreListe()
    // Dans le désordre : l'ordre rendu doit venir de la file, jamais de l'ordre des gestes.
    const ordre = [2, 0, 4, 1, 3].map((i) => CINQ[i].lead_nom)
    for (const nom of ordre) {
      await sauterLigne(nom)
      await waitFor(() => expect(bandeau()).toHaveTextContent(`${nom} `))
      expect(nomsDeLaFile()).not.toContain(nom)
    }
    expect(nomsDeLaFile()).toEqual([])
    for (const nom of [...ordre].reverse()) {
      expect(bandeau()).toHaveTextContent(`${nom} `)
      fireEvent.click(within(bandeau()).getByRole('button', { name: 'Annuler' }))
      // La marque est posée par un effet, juste après le retour de la ligne.
      await waitFor(() => expect(ligneDe(nom)).toHaveAttribute('aria-current', 'true'))
    }
    expect(crmApi.annulerRelanceEtape.mock.calls.map(([id]) => id))
      .toEqual([3, 1, 4, 0, 2].map((i) => CINQ[i].id))
    expect(nomsDeLaFile()).toEqual(CINQ.map((e) => e.lead_nom))
    expect(bandeau()).toBeNull()
  })

  it('il ne prend jamais le clavier, ne part pas seul, et sa croix cache sans rien annuler', async () => {
    serveurVivant(CINQ)
    monterDisposee()
    await attendreListe()
    await sauterLigne('Client Un')
    await waitFor(() => expect(bandeau()).not.toBeNull())
    expect(bandeau().contains(document.activeElement)).toBe(false)
    expect(screen.getByTestId('annonce-geste')).toHaveTextContent('Client Un, Appel Un : étape sautée.')
    await new Promise((r) => { setTimeout(r, 1300) }) // la file s'est relue : le bandeau reste
    expect(bandeau()).not.toBeNull()
    fireEvent.click(within(bandeau()).getByRole('button', { name: /^Cacher ce message/ }))
    expect(bandeau()).toBeNull()
    expect(crmApi.annulerRelanceEtape).not.toHaveBeenCalled()
  })

  it('une annulation refusée dit la phrase du serveur ; refus définitif : plus de bouton ; panne : il reste', async () => {
    serveurVivant(CINQ)
    monterDisposee()
    await attendreListe()
    await sauterLigne('Client Un')
    await waitFor(() => expect(bandeau()).not.toBeNull())
    crmApi.annulerRelanceEtape.mockRejectedValueOnce(new Error('Network Error'))
    fireEvent.click(within(bandeau()).getByRole('button', { name: 'Annuler' }))
    expect(await within(bandeau()).findByRole('alert')).toHaveTextContent('Pas de connexion')
    const motif = 'Le devis est déjà parti : ce geste ne se défait plus.'
    crmApi.annulerRelanceEtape.mockRejectedValueOnce({ response: { status: 409, data: { erreurs: { statut: motif } } } })
    fireEvent.click(within(bandeau()).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(within(bandeau()).getByRole('alert')).toHaveTextContent(motif))
    expect(within(bandeau()).queryByRole('button', { name: 'Annuler' })).toBeNull()
  })

  it('L5S-054 les autres étapes retirées par le geste sont nommées, et le retard de la suite est en jours ouvrés', async () => {
    serveurVivant(CINQ)
    crmApi.marquerRelanceEtapeFait.mockResolvedValue({ data: {
      ...CINQ[0], statut: 'fait', annulation: { possible: true },
      etape_fermee: { id: CINQ[0].id, libelle: CINQ[0].libelle },
      etapes_retirees: [{ id: 419, libelle: '2e appel' }, { id: 420, libelle: 'Dernier message' }],
      prochaine_touche: { due_at: '2026-09-01T09:00:00Z', canal: 'appel', libelle: 'Appel de suivi', cle: '', jours_ouvres_retard: 7 },
    } })
    monterDisposee()
    await attendreListe()
    fireEvent.click(within(ligneDe('Client Un')).getByRole('button', { name: 'Pas joint' }))
    await waitFor(() => expect(bandeau()).toHaveTextContent('2 autres étapes retirées : « 2e appel », « Dernier message ».'))
    expect(bandeau()).toHaveTextContent('(7 jours ouvrés de retard)')
  })

  it('un report sans jeton d’annulation (longue veille) est dit avec sa date, sans « Annuler »', async () => {
    serveurVivant(CINQ)
    crmApi.reporterRelanceEtape.mockResolvedValue({ data: { ...CINQ[0], due_at: '2099-03-02T09:00:00Z' } })
    monterDisposee()
    await attendreListe()
    fireEvent.click(within(ligneDe('Client Un')).getByRole('button', { name: 'Reporter' }))
    fireEvent.change(await screen.findByLabelText('Reporter au'), { target: { value: '2099-03-02' } })
    fireEvent.click(within(ligneDe('Client Un')).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(bandeau()).toHaveTextContent('en veille jusqu’au lundi 2 mars 2099, 09:00'))
    expect(within(bandeau()).queryByRole('button', { name: 'Annuler' })).toBeNull()
  })

  it('un report s’annule avec le jeton que le serveur vient de rendre ; un refus dit sa phrase et retire le bouton', async () => {
    serveurVivant(CINQ)
    const annulerReport = vi.spyOn(suiviApi, 'annulerReport')
    crmApi.reporterRelanceEtape.mockResolvedValue({ data: { ...CINQ[0], due_at: '2099-03-02T09:00:00Z', annulation_report: 'jeton-essai' } })
    monterDisposee()
    await attendreListe()
    fireEvent.click(within(ligneDe('Client Un')).getByRole('button', { name: 'Reporter' }))
    fireEvent.change(await screen.findByLabelText('Reporter au'), { target: { value: '2099-03-02' } })
    fireEvent.click(within(ligneDe('Client Un')).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(bandeau()).not.toBeNull())
    const motif = 'Cette fiche a changé depuis le report : choisissez une nouvelle date.'
    annulerReport.mockRejectedValueOnce(new Error('Network Error'))
    fireEvent.click(within(bandeau()).getByRole('button', { name: 'Annuler' }))
    expect(await within(bandeau()).findByRole('alert')).toHaveTextContent('Pas de connexion')
    annulerReport.mockRejectedValueOnce({ response: { status: 409, data: { erreurs: { jeton: motif } } } })
    fireEvent.click(within(bandeau()).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(within(bandeau()).getByRole('alert')).toHaveTextContent(motif))
    expect(within(bandeau()).queryByRole('button', { name: 'Annuler' })).toBeNull()
    expect(annulerReport.mock.calls).toEqual([[CINQ[0].id, 'jeton-essai'], [CINQ[0].id, 'jeton-essai']])
    expect(crmApi.annulerRelanceEtape).not.toHaveBeenCalled()
    annulerReport.mockRestore()
  })

  it('R1 « Plus tard » laisse l’étape à faire : aucun « Annuler », le motif servi se lit', async () => {
    serveurVivant(CINQ)
    const motif = 'Cette étape est à faire : rien à annuler.'
    crmApi.marquerRelanceEtapeFait.mockResolvedValue({ data: {
      ...CINQ[0], statut: 'a_faire', due_at: '2099-03-02T09:00:00Z', annulation: { possible: false, motif, jusqu_a: null },
    } })
    monterDisposee()
    await attendreListe()
    fireEvent.click(within(ligneDe('Client Un')).getByRole('button', { name: 'Pas joint' }))
    await waitFor(() => expect(bandeau()).toHaveTextContent(motif))
    expect(within(bandeau()).queryByRole('button', { name: 'Annuler' })).toBeNull()
    expect(screen.getByTestId('annonce-geste')).not.toHaveTextContent('Annuler est possible')
  })

  it('L5S-142 deux gestes jusqu’au message : « Pas joint », puis « Ouvrir le WhatsApp prêt » ; rien ne part seul', async () => {
    const ouvrir = vi.spyOn(window, 'open').mockReturnValue(null)
    serveurVivant(CINQ)
    // Ce que le serveur pose après l'appel : le message, puis un autre appel. C'est le message qui s'ouvre, jamais le script.
    const suivant = { ...CINQ[1], id: 790, canal: 'whatsapp', libelle: 'Message d’identité', statut: 'a_faire' }
    const rendre = crmApi.marquerRelanceEtapeFait.getMockImplementation()
    crmApi.marquerRelanceEtapeFait.mockImplementation((id) => rendre(id).then((r) => (
      { data: { ...r.data, prochaine_touche: { due_at: '2099-03-02T09:00:00Z', canal: id === CINQ[1].id ? 'whatsapp' : 'appel', libelle: suivant.libelle, cle: '' } } })))
    monterDisposee()
    await attendreListe()
    fireEvent.click(within(ligneDe('Client Un')).getByRole('button', { name: 'Pas joint' }))
    await waitFor(() => expect(bandeau()).toHaveTextContent('Client Un Appel Un : Pas de réponse.'))
    expect(within(bandeau()).queryByRole('button', { name: 'Ouvrir le WhatsApp prêt' })).toBeNull()
    crmApi.marquerRelanceEtapeFait.mockClear()
    fireEvent.click(within(ligneDe('Client Deux')).getByRole('button', { name: 'Pas joint' }))
    await waitFor(() => expect(bandeau()).toHaveTextContent('Client Deux Appel Deux : Pas de réponse.'))
    expect(crmApi.marquerRelanceEtapeFait.mock.calls).toEqual([[CINQ[1].id, { outcome: 'non_joint' }]])
    crmApi.getRelanceEtapesDues.mockImplementation(({ lead }) => Promise.resolve(reponse(lead === CINQ[1].lead ? [{ ...suivant, id: 791, canal: 'appel' }, suivant] : CINQ)))
    expect(crmApi.getRelanceEtapeMessage).not.toHaveBeenCalled()
    fireEvent.click(within(bandeau()).getByRole('button', { name: 'Ouvrir le WhatsApp prêt' }))
    await waitFor(() => expect(crmApi.getRelanceEtapeMessage).toHaveBeenCalledWith(suivant.id))
    expect(await screen.findByRole('button', { name: 'Ouvrir WhatsApp' })).toBeInTheDocument()
    expect(crmApi.whatsappRelanceEtape).not.toHaveBeenCalled()
    expect(ouvrir).not.toHaveBeenCalled()
    ouvrir.mockRestore()
  })

  it('le bandeau flotte 16 px au-dessus du pied et la file lui garde sa place (rien n’est couvert)', () => {
    const css = readFileSync(resolve(cwd(), 'src/styles/lead/46-suivi.css'), 'utf8')
    expect(css).toMatch(/\[data-disposition='large'\] \.cs-dernier \{[^}]*bottom: 16px; left: 50%/)
    expect(css).toMatch(/\[data-disposition='large'\] \.cs-file:has\(\.cs-dernier\) \.cs-file__cadre \{[^}]*scroll-padding-bottom: 96px/)
    expect(css).toMatch(/\.cs-file:has\(\.cs-dernier\) li\.cs-ligne \{ scroll-margin-block: 72px 140px/)
    expect(css).toMatch(/\.cs-dernier \{[^}]*gap: 8px/)
    // `.cs-bandeau` est l'en-tête de la coque : les deux bandeaux ne partagent aucune classe.
    expect(readFileSync('src/features/crm/relances/BandeauAnnuler.jsx', 'utf8')).not.toContain('cs-bandeau')
  })
})

// Après un geste, la file se relit 1 s plus tard (`setTimeout` du widget). Si le
// dernier test finit avant, cette relecture part quand l'environnement du test
// est déjà démonté (« window is not defined », erreur non rattrapée qui rougit
// la suite par intermittence). On laisse donc passer ce délai avant de rendre la main.
afterAll(() => new Promise((resolve) => { setTimeout(resolve, 1100) }))

/* L5S-286 / L5S-147 — la liste vient du serveur (`scope=faites`, mêmes lignes que la file) : seuls changent
   les champs d'une étape faite. */
describe('« Fait aujourd\'hui »', () => {
  const faite = (base, champs) => ({
    ...base, statut: 'fait', statut_libelle: 'Faite', traite_le: '2026-09-06T10:12:00Z', traite_par_nom: 'agent',
    annulation: { possible: true, motif: '', jusqu_a: '2026-09-07T10:12:00Z' }, ...champs,
  })
  const DEFAISABLE = faite(V2.results[0], { id: 901, lead_nom: 'Client Un' })
  const MOTIF = 'Annulation possible dans les 24 h suivant le traitement : ce délai est dépassé.'
  const FIGEE = faite(V2.results[1], {
    id: 902, lead_nom: 'Client Deux', annulation: { possible: false, motif: MOTIF, jusqu_a: null },
  })

  // Le serveur simulé : ce qui est fait vit ICI, jamais dans la page.
  let faites
  let panne
  beforeEach(() => {
    faites = [DEFAISABLE, FIGEE]
    panne = false
    crmApi.getRelanceEtapesDues.mockImplementation(({ scope }) => {
      if (scope !== 'faites') {
        return Promise.resolve({ data: { ...V2, file: { ...V2.file, traitees_aujourdhui: faites.length } } })
      }
      return panne ? Promise.reject(new Error('réseau')) : Promise.resolve({ data: { count: faites.length, results: faites } })
    })
    crmApi.annulerRelanceEtape.mockImplementation((id) => {
      faites = faites.filter((e) => e.id !== id)
      return Promise.resolve({ data: {} })
    })
  })
  const monter = (props) => render(<MemoryRouter><RelancesDuJourWidget {...props} /></MemoryRouter>)
  const titre = () => screen.findByRole('button', { name: /^Fait aujourd'hui/ })
  const ouvrir = async () => { fireEvent.click(await titre()) }
  const lignes = () => screen.queryAllByTestId('ligne-faite')
  const lecturesFaites = () => crmApi.getRelanceEtapesDues.mock.calls.filter(([p]) => p.scope === 'faites').length

  it('repliée : le compte du serveur, aucune lecture de plus ; ouverte : heure, nom et étape', async () => {
    monter()
    expect(await titre()).toHaveTextContent("Fait aujourd'hui 2 étapes faites, annulables pendant 24 h")
    expect(await titre()).toHaveAttribute('aria-expanded', 'false')
    expect(lecturesFaites()).toBe(0)
    await ouvrir()
    await waitFor(() => expect(lignes()).toHaveLength(2))
    expect(lignes()[0]).toHaveTextContent(`Client Un ${DEFAISABLE.libelle}, par agent`)
    expect(lignes()[0]).toHaveTextContent(/\d{1,2}\sh\s12/)
  })

  it('L5S-147 recharger la page puis annuler marche ; la file et le contrôle sont relus', async () => {
    monter()
    await ouvrir()
    await waitFor(() => expect(lignes()).toHaveLength(2))
    cleanup() // rechargement : plus rien en mémoire
    const onChange = vi.fn()
    monter({ onChange })
    await ouvrir()
    await waitFor(() => expect(lignes()).toHaveLength(2))
    fireEvent.click(within(lignes()[0]).getByRole('button', { name: /^Annuler/ }))
    await waitFor(() => expect(lignes()).toHaveLength(1))
    expect(crmApi.annulerRelanceEtape.mock.calls).toEqual([[901]])
    expect(onChange).toHaveBeenCalledTimes(1)
    await waitFor(async () => expect(await titre()).toHaveTextContent('1 étape faite'))
  })

  it('L5S-147 un geste qui ne se défait plus montre sa raison, sans bouton', async () => {
    monter()
    await ouvrir()
    await waitFor(() => expect(lignes()).toHaveLength(2))
    expect(lignes()[1]).toHaveTextContent(MOTIF)
    expect(within(lignes()[1]).queryByRole('button')).toBeNull()
  })

  it.each([409, 403])('refus %i : la phrase du serveur sur la ligne, qui reste', async (status) => {
    const phrase = 'Seul l’auteur du geste ou son responsable peut l’annuler.'
    crmApi.annulerRelanceEtape.mockRejectedValue({ response: { status, data: { erreurs: { traite_par: phrase } } } })
    monter()
    await ouvrir()
    await waitFor(() => expect(lignes()).toHaveLength(2))
    fireEvent.click(within(lignes()[0]).getByRole('button', { name: /^Annuler/ }))
    expect(await within(lignes()[0]).findByRole('alert')).toHaveTextContent(phrase)
    expect(lignes()).toHaveLength(2)
  })

  it('une relecture ratée garde les lignes et le dit ; « Réessayer » relit', async () => {
    const vue = monter({ rafraichir: 0 })
    await ouvrir()
    await waitFor(() => expect(lignes()).toHaveLength(2))
    panne = true
    vue.rerender(<MemoryRouter><RelancesDuJourWidget rafraichir={1} /></MemoryRouter>)
    const section = screen.getByTestId('fait-aujourdhui')
    expect(await within(section).findByRole('status')).toHaveTextContent('Pas à jour')
    expect(lignes()).toHaveLength(2)
    panne = false
    fireEvent.click(within(section).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(within(section).queryByRole('status')).toBeNull())
  })

  it('un serveur qui ne sert pas encore la liste : la file due n’est JAMAIS montrée comme faite', async () => {
    faites = [V2.results[0]] // statut « à faire »
    monter()
    await ouvrir()
    expect(await within(screen.getByTestId('fait-aujourdhui')).findByRole('alert')).toHaveTextContent('n’ont pas pu être chargées')
    expect(lignes()).toHaveLength(0)
  })

  it('la fiche d’exemple, servie en tête et encore à faire, ne casse ni ne grossit la liste', async () => {
    faites = [{ ...V2.results[0], id: 1, exemple: true }, DEFAISABLE]
    monter()
    await ouvrir()
    await waitFor(() => expect(lignes()).toHaveLength(1))
    expect(lignes()[0]).toHaveTextContent('Client Un')
    expect(within(screen.getByTestId('fait-aujourdhui')).queryByRole('alert')).toBeNull()
  })

  it('sans compte servi, la section n’est pas affichée', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue({ data: { count: 1, results: [V2.results[0]] } })
    monter()
    await screen.findAllByTestId('relance-etape-row')
    expect(screen.queryByTestId('fait-aujourdhui')).toBeNull()
  })
})

describe('L5S-135 la file en groupes, dans l’ordre servi', () => {
  const { groupes, ordre_phrase } = exempleContrat('crm', 'relance_etape_v2', 'ajout_l5s063_groupes_de_la_file').exemple.file
  const [ATTEND, RETARD, JOUR] = groupes.map((g) => g.cle)
  const rangees = [ATTEND, RETARD, RETARD, JOUR, JOUR].map((groupe, i) => ({ ...CINQ[i], groupe, promis_le: null }))
  const servir = (lignes, plus = {}) => crmApi.getRelanceEtapesDues.mockResolvedValue(reponse(lignes, { ...FILE, groupes, ordre_phrase, ...plus }))
  const groupe = (titre) => screen.getByRole('region', { name: titre })
  const nomsDe = (zone) => [...zone.querySelectorAll('.cs-ligne__nom')].map((n) => n.textContent)

  it('les titres et l’ordre du serveur, le compte servi de chaque groupe, la phrase de l’ordre', async () => {
    servir(rangees)
    monterDisposee()
    await attendreListe()
    expect(groupes.map((g) => nomsDe(groupe(g.titre)))).toEqual([['Client Un'], ['Client Deux', 'Client Trois'], ['Client Quatre', 'Client Cinq']])
    expect(within(groupe('En retard')).getByRole('heading')).toHaveTextContent(`En retard · ${groupes[1].compte}`)
    expect(nomsDeLaFile()).toEqual(CINQ.map((e) => e.lead_nom))
    expect(screen.getByText(ordre_phrase)).toBeInTheDocument()
  })

  it('L5S-135 une relecture garde l’ordre servi, et la pastille choisie reste choisie', async () => {
    vi.spyOn(suiviApi, 'depuisLaLecture').mockResolvedValue({ data: { nouvelles: 1, promis_dus: 0 } })
    servir(rangees)
    monterDisposee()
    await attendreListe()
    await act(async () => {})
    const avant = nomsDeLaFile()
    const lues = crmApi.getRelanceEtapesDues.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: /^Appels/ }))
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
    fireEvent.click(await screen.findByRole('button', { name: 'Afficher' }))
    await waitFor(() => expect(crmApi.getRelanceEtapesDues.mock.calls.length).toBeGreaterThan(lues))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Afficher' })).toBeNull())
    expect(screen.getByRole('button', { name: /^Appels/ })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: /^Tout/ }))
    expect(nomsDeLaFile()).toEqual(avant)
  })

  it('« En retard » seul se replie : son nombre reste, ses lignes partent, les autres groupes restent', async () => {
    servir(rangees)
    monterDisposee()
    await attendreListe()
    expect(within(groupe("Aujourd'hui")).queryByRole('button', { expanded: true, name: /Aujourd/ })).toBeNull()
    fireEvent.click(within(groupe('En retard')).getByRole('button', { name: /^En retard/ }))
    expect(within(groupe('En retard')).getByRole('button', { name: /^En retard/ })).toHaveAttribute('aria-expanded', 'false')
    expect(groupe('En retard')).toHaveTextContent(`En retard · ${groupes[1].compte}`)
    expect(nomsDeLaFile()).toEqual(['Client Un', 'Client Quatre', 'Client Cinq'])
  })

  it('tous les groupes repliés ne disent jamais « aucune relance »', async () => {
    servir([rangees[1]])
    monterDisposee()
    await attendreListe()
    fireEvent.click(within(groupe('En retard')).getByRole('button', { name: /^En retard/ }))
    expect(nomsDeLaFile()).toEqual([])
    expect(screen.queryByTestId('file-filtre-vide')).toBeNull()
    expect(groupe('En retard')).toHaveTextContent(`En retard · ${groupes[1].compte}`)
  })

  it('un serveur sans groupes, ou une autre période : une seule liste, sans titre ni phrase', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse(CINQ))
    monterDisposee()
    await attendreListe()
    expect(document.querySelector('.cs-groupe')).toBeNull()
    expect(screen.queryByTestId('ordre-file')).toBeNull()
    expect(nomsDeLaFile()).toHaveLength(5)
  })

  it('D-SUIVI-24 un rappel posé à la main est montré à part, hors des lignes et des comptes, et ouvre la fiche', async () => {
    servir(rangees, { rappels_manuels: [{ lead: 1517, lead_nom: 'Essai suivi 001', lead_stage: 'CONTACTED', owner_nom: 'commerciale', libelle: 'Rappel prévu à la main', relance_date: '2026-09-28', jours_ouvres_retard: 2 }] })
    monterDisposee()
    await attendreListe()
    const zone = screen.getByRole('region', { name: 'Rappels posés à la main' })
    expect(within(zone).getByRole('link', { name: /Essai suivi 001/ })).toHaveAttribute('href', '/crm/leads?lead=1517')
    expect(zone).toHaveTextContent('En retard, rappel prévu')
    expect(nomsDeLaFile()).toHaveLength(5)
    // `file.en_retard` non servi : aucun total de retards écrit.
    expect(screen.queryByTestId('file-retards-manuels')).toBeNull()
  })

  it('D-SUIVI-24 la file dit LE nombre de retards et sa part de rappels posés à la main, quand le serveur les sert', async () => {
    servir(rangees, { en_retard: { total: 878, etapes: 762, rappels_manuels: 116 } })
    monterDisposee()
    await attendreListe()
    expect(screen.getByTestId('file-retards-manuels').textContent).toBe('878 retards en tout, dont 116 rappels posés à la main.')
  })

  it('D-SUIVI-24 aucun rappel posé à la main en retard : la file n’ajoute rien', async () => {
    servir(rangees, { en_retard: { total: 5, etapes: 5, rappels_manuels: 0 } })
    monterDisposee()
    await attendreListe()
    expect(screen.queryByTestId('file-retards-manuels')).toBeNull()
  })
})

describe('L5S-137 ce qui arrive est annoncé, rien ne bouge sans clic', () => {
  const compter = vi.spyOn(suiviApi, 'depuisLaLecture')
  afterAll(() => compter.mockRestore())
  const revenir = () => act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
  const annonce = () => within(screen.getByTestId('relances-du-jour-widget')).getAllByRole('status').find((z) => z.closest('.cs-ordre'))
  const file = { ...FILE, ordre_phrase: 'Ordre servi.' }

  it('au retour sur l’onglet : le nombre servi est dit, la file ne change qu’au clic', async () => {
    compter.mockResolvedValue({ data: { nouvelles: 2, promis_dus: 0 } })
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse(CINQ, file))
    monterDisposee()
    await attendreListe()
    await act(async () => {}) // l’écoute se pose après le dessin
    expect(compter).not.toHaveBeenCalled()
    // Dès maintenant une relecture rendrait la fiche neuve : tant que personne ne clique, elle n’est pas là.
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([{ ...APPEL, id: 799, lead: 899, lead_nom: 'Client Neuf' }, ...CINQ], file))
    await revenir()
    expect(compter).toHaveBeenCalledTimes(1)
    expect(Number.isNaN(Date.parse(compter.mock.calls[0][0]))).toBe(false)
    await waitFor(() => expect(annonce()).toHaveTextContent('2 nouvelles demandes.'))
    expect(nomsDeLaFile()).toEqual(CINQ.map((e) => e.lead_nom))
    fireEvent.click(screen.getByRole('button', { name: 'Afficher' }))
    await waitFor(() => expect(nomsDeLaFile()[0]).toBe('Client Neuf'))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Afficher' })).toBeNull())
    expect(screen.getByText('Ordre servi.')).toBeInTheDocument()
  })

  it('C3 « Afficher » déplie le groupe, va au-delà des 50 premières lignes et mène à la demande neuve', async () => {
    compter.mockResolvedValue({ data: { nouvelles: 1, promis_dus: 0 } })
    const vus = []
    const dorigine = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function voir() { vus.push(this.getAttribute('data-ligne')) }
    try {
      const groupee = { ...file, groupes: [{ cle: 'en_retard', titre: 'En retard' }] }
      const vieilles = Array.from({ length: 60 }, (_, i) => ({ ...APPEL, id: 2000 + i, lead: 3000 + i, lead_nom: `Ancien ${i}`, groupe: 'en_retard' }))
      crmApi.getRelanceEtapesDues.mockResolvedValue(reponse(vieilles, groupee))
      monterDisposee()
      const plier = await screen.findByRole('button', { name: /^En retard/ })
      fireEvent.click(plier)
      await act(async () => {})
      const neuve = { ...APPEL, id: 799, lead: 899, lead_nom: 'Client Neuf', groupe: 'en_retard' }
      crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([...vieilles, neuve], groupee))
      await revenir()
      fireEvent.click(await screen.findByRole('button', { name: 'Afficher' }))
      await waitFor(() => expect(document.querySelector('[data-ligne="799"]')?.contains(document.activeElement)).toBe(true))
      expect(vus).toContain('799')
      expect(screen.getByRole('button', { name: /^En retard/ })).toHaveAttribute('aria-expanded', 'true')
    } finally { Element.prototype.scrollIntoView = dorigine }
  })

  it('un compte qui n’arrive pas ne dit rien et ne vide rien', async () => {
    compter.mockRejectedValue(new Error('Network Error'))
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse(CINQ, file))
    monterDisposee()
    await attendreListe()
    await act(async () => {}) // l’écoute se pose après le dessin
    await revenir()
    expect(annonce()).toBeEmptyDOMElement()
    expect(nomsDeLaFile()).toHaveLength(5)
  })

  it('un rappel promis s’annonce à son heure, sans recharger ni déplacer', async () => {
    crmApi.getRelanceEtapesDues.mockImplementation(() => Promise.resolve(reponse(
      [...CINQ.slice(0, 4), { ...CINQ[4], promis_le: new Date(Date.now() + 400).toISOString() }], file)))
    monterDisposee()
    await attendreListe()
    await act(async () => {}) // l’écoute se pose après le dessin
    expect(annonce()).toBeEmptyDOMElement()
    await waitFor(() => expect(annonce()).toHaveTextContent('1 rappel promis est dû : Client Cinq'), { timeout: 2000 })
    expect(nomsDeLaFile()).toEqual(CINQ.map((e) => e.lead_nom))
  })
})

describe('L5S-187 le passage d’étape causé par un geste est dit', () => {
  const bandeau = () => screen.queryByTestId('bandeau-geste')
  const passer = async (lead_stage, plus = {}) => {
    serveurVivant(CINQ.map((e) => ({ ...e, lead_stage: 'NEW' })))
    crmApi.marquerRelanceEtapeFait.mockResolvedValue({ data: { ...CINQ[0], statut: 'fait', annulation: { possible: true }, lead_stage, ...plus } })
    monterDisposee()
    await attendreListe()
    fireEvent.click(within(ligneDe('Client Un')).getByRole('button', { name: 'Pas joint' }))
    await waitFor(() => expect(bandeau()).not.toBeNull())
    await within(bandeau()).findByRole('button', { name: 'Annuler' })
  }
  it('la réponse porte une autre étape : les deux sont nommées', async () => {
    await passer('CONTACTED')
    expect(bandeau()).toHaveTextContent(`Ce geste a fait passer la fiche de « ${STAGE_LABELS.NEW} » à « ${STAGE_LABELS.CONTACTED} ».`)
  })
  it('« Client joint » sur un premier contact : le passage est dit aussi', async () => {
    serveurVivant(CINQ.map((e) => ({ ...e, lead_stage: 'NEW' })))
    crmApi.marquerRelanceEtapeFait.mockResolvedValue({ data: { ...CINQ[0], statut: 'fait', annulation: { possible: true }, lead_stage: 'CONTACTED' } })
    monterDisposee()
    await attendreListe()
    fireEvent.click(within(ligneDe('Client Un')).getByRole('button', { name: 'Il a répondu' }))
    fireEvent.click(within(ligneDe('Client Un')).getByRole('button', { name: /^Client joint/ }))
    await waitFor(() => expect(bandeau()).toHaveTextContent(`« ${STAGE_LABELS.NEW} » à « ${STAGE_LABELS.CONTACTED} »`))
    expect(crmApi.marquerRelanceEtapeFait.mock.calls[0][0]).toBe(700)
  })
  it('L5S-088 `passage` servi : les deux étapes et la raison ; null : aucune phrase, même si l’étape relue diffère', async () => {
    const { passage } = exempleContrat('crm', 'relance_etape_v2', 'ajout_l5s088_passage').exemple
    await passer('NEW', { passage })
    expect(bandeau()).toHaveTextContent(`« ${STAGE_LABELS[passage.avant]} » à « ${STAGE_LABELS[passage.apres]} » (${passage.raison}).`)
    cleanup()
    await passer('CONTACTED', { passage: null })
    expect(bandeau()).not.toHaveTextContent('fait passer la fiche')
  })
  it('L5S-187 « Annuler » du bandeau : la fiche est relue à son étape d’avant, et la phrase part', async () => {
    await passer('CONTACTED')
    crmApi.annulerRelanceEtape.mockResolvedValue({ data: { ...CINQ[0], statut: 'a_faire', lead_stage: 'NEW' } })
    fireEvent.click(within(bandeau()).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(crmApi.annulerRelanceEtape.mock.calls[0][0]).toBe(700))
    await waitFor(() => expect(bandeau()).toBeNull())
    fireEvent.click(ligneDe('Client Un').querySelector('.cs-ligne__phrase'))
    expect(ligneDe('Client Un')).toHaveTextContent(STAGE_LABELS.NEW)
    expect(ligneDe('Client Un')).not.toHaveTextContent(STAGE_LABELS.CONTACTED)
  })
  it('la même étape : aucune phrase', async () => {
    await passer('NEW')
    expect(bandeau()).not.toHaveTextContent('fait passer la fiche')
  })
})

describe('L5S-158/159 — la fiche à côté de la file', () => {
  const matchMediaDorigine = window.matchMedia
  afterEach(() => { window.matchMedia = matchMediaDorigine })
  const Adresse = () => {
    const aller = useNavigate()
    return <button type="button" data-testid="adresse" onClick={() => aller(-1)}>{useLocation().search}</button>
  }
  const adresse = () => screen.getByTestId('adresse').textContent
  const monterAvecFiche = async (adresses = ['/crm/cockpit?vu=oui']) => {
    mockMatchMedia((q) => q.includes('min-width'))
    render(
      <MemoryRouter initialEntries={adresses}>
        <RelancesDuJourWidget habiller={({ carte, lignes, entiere, ouvrirMessage, relireLead }) => (
          <DispositionSuivi file={carte} lignes={lignes} entiere={entiere} onOuvrirMessage={ouvrirMessage} onFicheModifiee={relireLead} />
        )} />
        <Adresse />
      </MemoryRouter>,
    )
    await attendreListe()
  }
  const lien = (etape) => within(document.querySelector(`[data-ligne="${etape.id}"]`)).getByRole('link', { name: etape.lead_nom })
  const colonne = () => document.querySelector('.cs-colonne')
  const cadre = () => document.querySelector('.cs-file__cadre')

  it.each([['la croix de la fiche', () => screen.getByRole('button', { name: 'Fermer la vraie fiche' })], ['Retour', () => screen.getByTestId('adresse')]])(
    'L5S-158 le nom ouvre la fiche à droite ; %s rend la même ligne, la même place et les mêmes filtres', async (_nom, geste) => {
      await monterAvecFiche()
      fireEvent.click(filtreRadio('Messages (1)'))
      cadre().scrollTop = 37
      fireEvent.click(lien(MESSAGE))
      expect(await screen.findByTestId('vraie-fiche')).toHaveAttribute('data-variant', 'page')
      expect(adresse()).toBe(`?vu=oui&lead=${MESSAGE.lead}&file=suivi&etape=${MESSAGE.id}`)
      expect(colonne()).toHaveAttribute('hidden')
      cadre().scrollTop = 0
      const lectures = crmApi.getRelanceEtapesDues.mock.calls.length
      fireEvent.click(geste())
      await waitFor(() => expect(screen.queryByTestId('vraie-fiche')).toBeNull())
      expect(adresse()).toBe('?vu=oui')
      expect(colonne()).not.toHaveAttribute('hidden')
      expect(cadre().scrollTop).toBe(37)
      expect(lien(MESSAGE)).toHaveFocus()
      expect(document.querySelector('[data-marquee]').dataset.ligne).toBe(String(MESSAGE.id))
      expect(filtreRadio('Messages (1)')).toHaveAttribute('aria-pressed', 'true')
      expect(crmApi.getRelanceEtapesDues).toHaveBeenCalledTimes(lectures)
    })

  it('L5S-158 un lien direct ouvre la fiche ; la fermer retire l’adresse sans quitter l’écran', async () => {
    await monterAvecFiche([`/crm/cockpit?lead=${APPEL.lead}&file=suivi&etape=${APPEL.id}`])
    fireEvent.click(await screen.findByRole('button', { name: 'Fermer la vraie fiche' }))
    await waitFor(() => expect(adresse()).toBe(''))
  })

  it('L5S-158 une fiche illisible le dit, et se ferme', async () => {
    crmApi.getLead.mockRejectedValueOnce({ response: { status: 404 } })
    await monterAvecFiche()
    fireEvent.click(lien(APPEL))
    expect(await screen.findByText('Cette fiche n’existe plus.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Fermer la fiche' }))
    await waitFor(() => expect(screen.queryByTestId('fiche-a-cote')).toBeNull())
  })

  it('L5S-189 numéro corrigé dans la fiche : « Appeler » revient, sur le numéro neuf', async () => {
    const sans = { ...APPEL, lead_telephone: '', lead_whatsapp: '' }
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([sans]))
    await monterAvecFiche()
    const action = () => within(screen.getByRole('region', { name: 'Prochaine action', hidden: true }))
    const appeler = () => action().queryByRole('button', { name: 'Appeler', hidden: true })
    expect(appeler()).toBeNull()
    fireEvent.click(lien(sans))
    const ecrire = await screen.findByRole('button', { name: 'Écrire dans la fiche' })
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([{ ...sans, lead_telephone: '+212611000011' }]))
    fireEvent.click(ecrire)
    await waitFor(() => expect(appeler()).toBeInTheDocument())
    expect(action().getByText('06 11 00 00 11')).toBeInTheDocument()
  })

  it('L5S-159 un geste dans la fiche change SA ligne seule, sans relire la file', async () => {
    await monterAvecFiche()
    fireEvent.click(lien(APPEL))
    const ecrire = await screen.findByRole('button', { name: 'Écrire dans la fiche' })
    crmApi.getRelanceEtapesDues.mockClear()
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([{ ...APPEL, libelle: 'Étape changée dans la fiche' }], null))
    fireEvent.click(ecrire)
    await waitFor(() => expect(document.querySelector(`[data-ligne="${APPEL.id}"] .cs-ligne__phrase`)).toHaveTextContent('Étape changée dans la fiche'))
    expect(crmApi.getRelanceEtapesDues.mock.calls.map(([p]) => p)).toEqual([{ lead: APPEL.lead, scope: 'all' }])
    expect(lien(MESSAGE)).toBeInTheDocument()
    // L'étape n'est plus à faire : la ligne part ; une lecture ratée, elle, ne vide rien.
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([{ ...APPEL, statut: 'fait' }], null))
    fireEvent.click(ecrire)
    await waitFor(() => expect(document.querySelector(`[data-ligne="${APPEL.id}"]`)).toBeNull())
    crmApi.getRelanceEtapesDues.mockRejectedValue(new Error('panne'))
    fireEvent.click(ecrire)
    await act(async () => {})
    expect(lien(MESSAGE)).toBeInTheDocument()
  })
})

describe('L5S-179/180 — la file sans souris, une annonce par geste', () => {
  const matchMediaDorigine = window.matchMedia
  beforeEach(() => window.localStorage.clear())
  afterEach(() => { window.matchMedia = matchMediaDorigine; window.localStorage.clear() })
  const ouvrirAuClavier = async () => {
    mockMatchMedia((q) => q.includes('min-width'))
    serveurVivant(CINQ)
    monterDisposee()
    await attendreListe()
  }
  const touche = (key, options) => fireEvent.keyDown(document.activeElement ?? document.body, { key, ...options })
  const marquee = () => document.querySelector('[data-marquee] .cs-ligne__nom').textContent
  const phrase = (nom) => ligneDe(nom).querySelector('.cs-ligne__phrase')
  const ecritures = () => [crmApi.marquerRelanceEtapeFait, crmApi.marquerRelanceEtapeSautee, crmApi.reporterRelanceEtape,
    crmApi.arreterCadence, crmApi.annulerRelanceEtape].reduce((n, f) => n + f.mock.calls.length, 0)

  it('L5S-179 flèches, J et K : la file entière se parcourt, sans sortir de ses bords', async () => {
    await ouvrirAuClavier()
    for (const [t, nom] of [['ArrowDown', 'Deux'], ['j', 'Trois'], ['ArrowDown', 'Quatre'], ['j', 'Cinq'], ['j', 'Cinq'],
      ['k', 'Quatre'], ['ArrowUp', 'Trois'], ['k', 'Deux'], ['k', 'Un'], ['ArrowUp', 'Un']]) {
      touche(t)
      expect(marquee()).toBe(`Client ${nom}`)
      expect(phrase(`Client ${nom}`)).toHaveFocus()
    }
  })

  it('L5S-179 Entrée ouvre la ligne marquée, Échap la ferme et lui rend le clavier', async () => {
    await ouvrirAuClavier()
    fireEvent.keyDown(document.body, { key: 'Enter' })
    expect(phrase('Client Un')).toHaveAttribute('aria-expanded', 'true')
    fireEvent.keyDown(phrase('Client Un'), { key: 'Escape' })
    expect(phrase('Client Un')).toHaveAttribute('aria-expanded', 'false')
    expect(phrase('Client Un')).toHaveFocus()
    // Le panneau d'un geste se ferme de même, sans rien envoyer.
    const avant = ecritures()
    fireEvent.click(within(ligneDe('Client Un')).getByRole('button', { name: 'Reporter' }))
    fireEvent.keyDown(ligneDe('Client Un').querySelector('[data-dessous] button'), { key: 'Escape' })
    expect(document.querySelector('[data-dessous]')).toBeNull()
    expect(ecritures()).toBe(avant)
  })

  it('L5S-179 P passe la ligne pour cette session, sans rien écrire', async () => {
    await ouvrirAuClavier()
    const avant = ecritures()
    touche('p')
    await waitFor(() => expect(marquee()).toBe('Client Deux'))
    expect(ecritures()).toBe(avant)
  })

  it('L5S-179 dans un champ, avec « g » ou sous une fenêtre, aucune lettre n’agit ; aucune touche seule n’écrit', async () => {
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: {} })
    await ouvrirAuClavier()
    const avant = ecritures()
    const champ = document.body.appendChild(document.createElement('textarea'))
    for (const key of ['j', 'k', 'p', 'ArrowDown', 'Enter', '?']) fireEvent.keyDown(champ, { key })
    champ.remove()
    touche('g'); touche('p')
    expect(marquee()).toBe('Client Un')
    expect(screen.queryByTestId('aide-clavier')).toBeNull()
    for (const key of 'abcdefhiklmnoqrstuvwxyz0123456789'.split('').concat(['Delete', 'Backspace', ' '])) fireEvent.keyDown(document.body, { key })
    expect(ecritures()).toBe(avant)
    expect(nomsDeLaFile()).toHaveLength(5)
    touche('?')
    fireEvent.keyDown(await screen.findByTestId('aide-clavier'), { key: 'j' })
    expect(marquee()).toBe('Client Un')
  })

  it.each([['a', '[data-dessous]'], ['i', '.cs-ligne__hors'], ['r', '[data-dessous]']])('L5S-179 la touche « %s » ouvre le panneau de la ligne marquée, sans rien envoyer, composer ni masquer', async (key, panneau) => {
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: {} })
    await ouvrirAuClavier()
    const [avant, file] = [ecritures(), nomsDeLaFile()]
    touche('j')
    touche(key)
    await waitFor(() => expect(ligneDe('Client Deux').querySelector(panneau)).not.toBeNull())
    expect(document.querySelectorAll('.cs-ligne :is(.cs-ligne__hors, [data-dessous])')).toHaveLength(1)
    const textes = { a: 'Script d’appel', i: 'Qu’a-t-il répondu ?', r: 'Reporter au' }
    expect(ligneDe('Client Deux').querySelector(panneau)).toHaveTextContent(textes[key])
    expect(ecritures()).toBe(avant)
    expect(nomsDeLaFile()).toEqual(file)
    // Listée dans l'aide ; muette dans un champ, et une fois les touches éteintes.
    expect(TOUCHES_FILE.flatMap((t) => t.touches)).toContain(key.toUpperCase())
    cleanup()
    await ouvrirAuClavier()
    const champ = document.body.appendChild(document.createElement('input'))
    fireEvent.keyDown(champ, { key })
    champ.remove()
    expect(document.querySelector(panneau)).toBeNull()
    touche('?')
    fireEvent.click(within(await screen.findByTestId('aide-clavier')).getByRole('checkbox', { name: 'Utiliser ces raccourcis dans la file' }))
    fireEvent.keyDown(screen.getByTestId('aide-clavier'), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByTestId('aide-clavier')).toBeNull())
    touche(key)
    expect(document.querySelector(panneau)).toBeNull()
  })

  it('L5S-179 A n’ouvre un appel que sur une étape d’appel', async () => {
    mockMatchMedia((q) => q.includes('min-width'))
    serveurVivant([{ ...MESSAGE, id: 790, lead_nom: 'Client Message' }])
    monterDisposee()
    await attendreListe()
    touche('a')
    expect(document.querySelector('[data-dessous]')).toBeNull()
  })

  it('L5S-179 « ? » montre l’aide ; on y éteint les touches, et le choix est gardé', async () => {
    await ouvrirAuClavier()
    touche('?')
    fireEvent.click(within(await screen.findByTestId('aide-clavier')).getByRole('checkbox', { name: 'Utiliser ces raccourcis dans la file' }))
    fireEvent.keyDown(screen.getByTestId('aide-clavier'), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByTestId('aide-clavier')).toBeNull())
    touche('j')
    expect(marquee()).toBe('Client Un')
    cleanup()
    await ouvrirAuClavier()
    touche('j')
    expect(marquee()).toBe('Client Un')
    fireEvent.click(screen.getByRole('button', { name: /^Clavier/ }))
    expect(await screen.findByRole('checkbox', { name: 'Utiliser ces raccourcis dans la file' })).not.toBeChecked()
  })

  it('L5S-180 un geste : une seule annonce, et « Annuler » s’atteint et se joue au clavier', async () => {
    await ouvrirAuClavier()
    const dites = new Set()
    const veille = new MutationObserver(() => document.querySelectorAll('[role="status"], [role="alert"], [aria-live]')
      .forEach((z) => { if (/Client Un|Appel Un/.test(z.textContent)) dites.add(z.textContent) }))
    veille.observe(document.body, { subtree: true, childList: true, characterData: true })
    fireEvent.click(within(ligneDe('Client Un')).getByRole('button', { name: 'Pas joint' }))
    await waitFor(() => expect(nomsDeLaFile()).not.toContain('Client Un'))
    await act(async () => {})
    veille.disconnect()
    expect([...dites]).toEqual(['Client Un, Appel Un : Pas de réponse. Annuler est possible.'])
    const annuler = within(screen.getByTestId('bandeau-geste')).getByRole('button', { name: 'Annuler' })
    annuler.focus()
    expect(annuler).toHaveFocus()
    touche('z', { ctrlKey: true })
    await waitFor(() => expect(nomsDeLaFile()).toContain('Client Un'))
  })
})

describe('L5S-189 — « Pas sur WhatsApp » dans la file du cockpit', () => {
  it('ni case « perdu » ni bouton Perdu, et le corps envoyé n’en porte pas', async () => {
    const message = { ...MESSAGE_JOIGNABLE, message_ouvert_le: '2026-11-17T09:00:00Z' }
    crmApi.getRelanceEtapesDues.mockResolvedValue(reponse([message]))
    crmApi.marquerRelanceEtapeFait.mockResolvedValue({ data: {} })
    mount()
    await waitFor(() => expect(screen.getAllByTestId('relance-etape-row').length).toBeGreaterThan(0))
    cliquer(message, 'Fait')
    choisir('Autre réponse')
    choisir('Pas sur WhatsApp')
    const l = within(ligne(message))
    const perdus = [l.queryByRole('checkbox', { name: /perdu/i }), l.queryByTestId('proposition-perdu-junk'), l.queryByTestId('motif-perte')]
    expect(perdus).toEqual([null, null, null])
    expect(l.queryAllByRole('button', { name: /perdu|classer la fiche/i })).toEqual([])
    choisir('Confirmer')
    await waitFor(() => expect(crmApi.marquerRelanceEtapeFait.mock.calls)
      .toEqual([[message.id, { outcome: 'non_joint', note: 'Pas sur WhatsApp' }]]))
  })
})

/* L5S-227 / L5S-136 — la file par pages. Un petit serveur au contrat `ajout_l5s074_pages` : 120 étapes, deux types de
   gestes, trois groupes, des suites servies une fois par type. */
describe('L5S-227 la file par pages', () => {
  const canalServi = (e) => (e.canal === 'whatsapp' ? 'message' : 'appel')
  const GROUPES = [['client_attend', 'Le client nous attend', 2], ['en_retard', 'En retard', 70], ['aujourd_hui', "Aujourd'hui", 48]]
  let toutes, pages, refuser
  const fichier = () => ({
    ...FILE, maintenant: toutes.length, canaux: { appel: toutes.filter((e) => e.canal === 'appel').length, message: toutes.filter((e) => e.canal !== 'appel').length, tache: 0, email: 0 },
    groupes: GROUPES.map(([cle, titre]) => ({ cle, titre, compte: toutes.filter((e) => e.groupe === cle).length })),
  })
  const servirPage = ({ limite, curseur, canal }) => {
    // Le curseur est un rang dans la file : il reste lisible quand sa ligne est partie.
    const voulues = toutes.filter((e) => (!canal || canalServi(e) === canal) && (!curseur || e.rang > Number(curseur)))
    const page = voulues.slice(0, limite)
    return {
      data: {
        count: toutes.length, file: fichier(), curseur_suivant: voulues.length > limite ? String(page.at(-1).rang) : null,
        suites_par_type: { contact_appel: APPEL.suites },
        results: page.map((e) => Object.fromEntries(Object.entries({ ...e, suites_ref: 'contact_appel' }).filter(([cle]) => !['suites', 'rang'].includes(cle)))),
      },
    }
  }
  const etape = (i, plus = {}) => ({
    ...APPEL, id: 9000 + i, lead: 8000 + i, rang: i, lead_nom: `Fiche ${i}`, promis_le: null,
    groupe: i <= 2 ? 'client_attend' : i <= 72 ? 'en_retard' : 'aujourd_hui', canal: i % 10 === 0 ? 'whatsapp' : 'appel', ...plus,
  })
  const rangs = (de, a) => Array.from({ length: a - de + 1 }, (_, i) => `Fiche ${de + i}`)
  const demandes = () => crmApi.getRelanceEtapesDues.mock.calls.map(([p]) => p)
  const voirSuite = () => fireEvent.click(screen.getByRole('button', { name: /^Voir les \d+ suivantes$/ }))
  const attendreLignes = (n) => waitFor(() => expect(nomsDeLaFile()).toHaveLength(n))
  const groupe = (titre) => screen.getByRole('region', { name: titre })
  const repondre = (e, nom) => fireEvent.click(within(ligne(e)).getByRole('button', { name: nom }))
  const traiter = (nom) => {
    const etapeDe = toutes.find((e) => e.lead_nom === nom)
    cliquer(etapeDe, 'Fait')
    repondre(etapeDe, etapeDe.canal === 'appel' ? 'Client joint' : 'Le client a répondu')
    repondre(etapeDe, 'Confirmer')
  }
  const rendreApres = (id, ajouts = []) => {
    crmApi.marquerRelanceEtapeFait.mockImplementation(async () => {
      toutes = toutes.filter((e) => e.id !== id)
      ajouts.forEach((a) => { toutes = [...toutes, a.ligne].sort((a1, b1) => a1.rang - b1.rang) })
      return { data: { id, file: { lignes_retirees: [id], lignes_ajoutees: ajouts, comptes: { ...fichier(), count: toutes.length } } } }
    })
  }

  beforeEach(() => {
    toutes = Array.from({ length: 120 }, (_, i) => etape(i + 1))
    window.sessionStorage.clear() // le brouillon d'une réponse vit d'un essai à l'autre
    pages = 0
    refuser = false
    crmApi.getRelanceEtapesDues.mockImplementation(async (p) => {
      if (p.lead) return { data: { count: 1, results: toutes.filter((e) => e.lead === p.lead).map((e) => ({ ...e, groupe: undefined })), file: fichier() } }
      pages += 1
      if (refuser) throw new Error('réseau')
      return servirPage(p)
    })
  })

  it('L5S-136 50 lignes à l’ouverture en UNE lecture de 50, puis la suite au bouton, sans doublon ni oubli', async () => {
    monterDisposee()
    await attendreLignes(50)
    await act(async () => {})
    expect(demandes()).toEqual([{ scope: 'all', limite: 50 }])
    voirSuite()
    await attendreLignes(100)
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 20 suivantes' }))
    await attendreLignes(120)
    expect(nomsDeLaFile()).toEqual(rangs(1, 120))
    expect(demandes().slice(1)).toEqual([{ scope: 'all', limite: 50, curseur: '50' }, { scope: 'all', limite: 50, curseur: '100' }])
    expect(screen.queryByRole('button', { name: /^Voir l/ })).toBeNull()
  })

  it('les nombres des pastilles et des groupes sont ceux de la file entière, pas ceux de la page', async () => {
    mount()
    await attendreLignes(50)
    expect(['Tout (120)', 'Appels (108)', 'Messages (12)'].map((n) => filtreRadio(n))).toHaveLength(3)
    expect(groupe('En retard')).toHaveTextContent('En retard · 70')
    expect(screen.queryByRole('region', { name: "Aujourd'hui" })).toBeNull()
  })

  it('chaque ligne retrouve ses suites, servies une fois par type', async () => {
    mount()
    await attendreLignes(50)
    cliquer(toutes[0], 'Fait')
    choisir('Client joint')
    expect(screen.getByTestId('suite-reponse')).toHaveTextContent('Prochaine étape, demain')
  })

  it('un filtre demande SES lignes au-delà de la page, et « Tout » retrouve la sienne', async () => {
    mount()
    await attendreLignes(50)
    fireEvent.click(filtreRadio('Messages (12)'))
    await attendreLignes(12)
    expect(nomsDeLaFile()).toEqual(Array.from({ length: 12 }, (_, i) => `Fiche ${(i + 1) * 10}`))
    expect(demandes().at(-1)).toEqual({ scope: 'all', limite: 50, curseur: '50', canal: 'message' })
    fireEvent.click(filtreRadio('Tout (120)'))
    expect(nomsDeLaFile()).toEqual(rangs(1, 50))
    voirSuite()
    await attendreLignes(100)
    expect(nomsDeLaFile()).toEqual(rangs(1, 100))
  })

  it('un filtre dont aucune ligne n’est encore lue ne dit jamais « aucun » : il attend, puis les montre', async () => {
    toutes = Array.from({ length: 120 }, (_, i) => etape(i + 1, { canal: i < 100 ? 'appel' : 'whatsapp' }))
    mount()
    await attendreLignes(50)
    fireEvent.click(filtreRadio('Messages (20)'))
    expect(screen.queryByTestId('file-filtre-vide')).toBeNull()
    expect(screen.getByTestId('file-chargement')).toBeInTheDocument()
    await attendreLignes(20)
    expect(nomsDeLaFile()).toEqual(rangs(101, 120))
  })

  it('replier « En retard » lit la suite jusqu’au groupe d’après ; son nombre reste le nombre servi', async () => {
    mount()
    await attendreLignes(50)
    fireEvent.click(within(groupe('En retard')).getByRole('button', { name: /^En retard/ }))
    await waitFor(() => expect(nomsDeLaFile()).toEqual([...rangs(1, 2), ...rangs(73, 120)]))
    expect(groupe('En retard')).toHaveTextContent('En retard · 70')
    expect(groupe("Aujourd'hui")).toHaveTextContent("Aujourd'hui · 48")
  })

  it('L5S-124 la ligne née après une ligne non lue n’est pas posée au bout : elle vient avec sa page', async () => {
    rendreApres(9003, [{ apres: 9090, ligne: etape(90.5, { id: 9990, lead: 8003, lead_nom: 'Née loin' }) }])
    mount()
    await attendreLignes(50)
    traiter('Fiche 3')
    await waitFor(() => expect(nomsDeLaFile()).not.toContain('Fiche 3'))
    // Il manquait une ligne à montrer : la page suivante est lue, la file garde ses 50 lignes.
    await waitFor(() => expect(nomsDeLaFile()).toEqual([...rangs(1, 2), ...rangs(4, 51)]))
    expect(filtreRadio('Tout (120)')).toBeInTheDocument()
    voirSuite()
    await attendreLignes(100)
    expect(nomsDeLaFile().filter((n) => n === 'Née loin')).toHaveLength(1)
    expect(nomsDeLaFile().indexOf('Née loin')).toBe(nomsDeLaFile().indexOf('Fiche 90') + 1)
  })

  it('L5S-124 la ligne née après la DERNIÈRE ligne lue n’est pas doublée par la page suivante', async () => {
    rendreApres(9003, [{ apres: 9050, ligne: etape(50.5, { id: 9990, lead: 8003, lead_nom: 'Née au bord' }) }])
    mount()
    await attendreLignes(50)
    traiter('Fiche 3')
    await waitFor(() => expect(nomsDeLaFile()).toEqual([...rangs(1, 2), ...rangs(4, 50), 'Née au bord']))
    voirSuite()
    await waitFor(() => expect(nomsDeLaFile().length).toBeGreaterThan(51))
    expect(nomsDeLaFile().slice(47, 52)).toEqual(['Fiche 49', 'Fiche 50', 'Née au bord', 'Fiche 51', 'Fiche 52'])
    expect(new Set(nomsDeLaFile()).size).toBe(nomsDeLaFile().length)
  })

  it('sous un filtre, la ligne née entre la page et la suite lue prend sa vraie place', async () => {
    rendreApres(9002, [{ apres: 9070, ligne: etape(70.5, { id: 9990, lead: 8002, lead_nom: 'Née entre' }) }])
    mount()
    await attendreLignes(50)
    fireEvent.click(filtreRadio('Appels (108)'))
    await attendreLignes(50)
    voirSuite()
    await attendreLignes(100)
    traiter('Fiche 2')
    await waitFor(() => expect(nomsDeLaFile()).toContain('Née entre'))
    expect(nomsDeLaFile().slice(60, 66)).toEqual(['Fiche 68', 'Fiche 69', 'Née entre', 'Fiche 71', 'Fiche 72', 'Fiche 73'])
  })

  it('une page partie avant un geste ne ramène pas la ligne traitée', async () => {
    rendreApres(9052)
    mount()
    await attendreLignes(50)
    voirSuite()
    await attendreLignes(100)
    let lacher
    const normal = crmApi.getRelanceEtapesDues.getMockImplementation()
    crmApi.getRelanceEtapesDues.mockImplementationOnce(async (p) => {
      const vieille = { data: { ...servirPage(p).data, results: [...servirPage({ ...p, curseur: '51', limite: 1 }).data.results, ...servirPage(p).data.results] } }
      await new Promise((r) => { lacher = r })
      return vieille
    })
    voirSuite()
    await waitFor(() => expect(lacher).toBeTypeOf('function'))
    crmApi.getRelanceEtapesDues.mockImplementation(normal)
    traiter('Fiche 52')
    await waitFor(() => expect(nomsDeLaFile()).not.toContain('Fiche 52'))
    await act(async () => { lacher() })
    await attendreLignes(119)
    expect(nomsDeLaFile()).not.toContain('Fiche 52')
  })

  it('L5S-125 une fiche relue garde la partie lue : ni ligne au bout, ni file raccourcie, et la ligne née prend sa place', async () => {
    mount()
    await attendreLignes(50)
    voirSuite()
    await attendreLignes(100)
    const normal = crmApi.getRelanceEtapesDues.getMockImplementation()
    const tenues = []
    crmApi.getRelanceEtapesDues.mockImplementation(async (p) => {
      if (!p.lead) await new Promise((r) => { tenues.push(r) })
      return normal(p)
    })
    // Réponse sans bloc `file` : la fiche est relue. Sa suite est plus loin que la partie lue.
    crmApi.marquerRelanceEtapeFait.mockResolvedValue({ data: {} })
    traiter('Fiche 5')
    toutes = [...toutes.filter((e) => e.lead !== 8005), etape(60.5, { id: 9991, lead: 8005, lead_nom: 'Fiche 5 ter' }), etape(110.5, { id: 9990, lead: 8005, lead_nom: 'Fiche 5 bis' })].sort((x, y) => x.rang - y.rang)
    await waitFor(() => expect(demandes()).toContainEqual({ lead: 8005, scope: 'all' }), { timeout: 3000 })
    await act(async () => {})
    expect(nomsDeLaFile()).toEqual([...rangs(1, 4), ...rangs(6, 100)])
    crmApi.getRelanceEtapesDues.mockImplementation(normal)
    await act(async () => { tenues.forEach((lacher) => lacher()) })
    await waitFor(() => expect(nomsDeLaFile()).toEqual([...rangs(1, 4), ...rangs(6, 60), 'Fiche 5 ter', ...rangs(61, 100)]))
  })

  it('L5S-174 la suite qui échoue garde tout et se redemande ; rien ne dit que la file est finie', async () => {
    mount()
    await attendreLignes(50)
    refuser = true
    voirSuite()
    expect(await screen.findByText(/La suite de la file n’est pas arrivée/)).toBeInTheDocument()
    expect(nomsDeLaFile()).toEqual(rangs(1, 50))
    await act(async () => {})
    expect(pages).toBe(2) // jamais de relance en boucle
    refuser = false
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await attendreLignes(100)
    expect(screen.queryByText(/n’est pas arrivée/)).toBeNull()
  })

  it('L5S-174 pendant la lecture de la suite, les lignes ne sont pas redessinées et le bouton garde le clavier', async () => {
    mount()
    await attendreLignes(50)
    const premiere = ligneDe('Fiche 1')
    const bouton = screen.getByRole('button', { name: 'Voir les 50 suivantes' })
    bouton.focus()
    fireEvent.click(bouton)
    expect(bouton).toHaveAttribute('aria-disabled', 'true')
    expect(document.activeElement).toBe(bouton)
    await attendreLignes(100)
    expect(ligneDe('Fiche 1')).toBe(premiere)
    expect(document.activeElement).toBe(bouton)
  })

  it('L5S-149 « Passer » sur la dernière ligne lue charge la page et va à la ligne d’après', async () => {
    monterDisposee()
    await attendreLignes(50)
    fireEvent.click(within(ligneDe('Fiche 50')).getByRole('button', { name: /^Plus de gestes/ }))
    fireEvent.click(within(ligneDe('Fiche 50')).getByRole('button', { name: 'Passer à la suivante, sans rien écrire' }))
    await attendreLignes(100)
    await waitFor(() => expect(ligneDe('Fiche 51')).toHaveAttribute('aria-current', 'true'))
    expect(ligneDe('Fiche 51').contains(document.activeElement)).toBe(true)
    expect(screen.getByTestId('avis-file')).toHaveTextContent('Ligne suivante : Fiche 51.')
  })

  it('L5S-137 « Afficher » mène à la demande neuve rangée plus loin que la partie lue', async () => {
    const compter = vi.spyOn(suiviApi, 'depuisLaLecture').mockResolvedValue({ data: { nouvelles: 1, promis_dus: 0 } })
    const ordre = vi.spyOn(suiviApi, 'ordreDeLaFile').mockImplementation(async () => ({ data: { ordre: toutes.map((e) => ({ lead: e.lead, etape: e.id })) } }))
    mount()
    await attendreLignes(50)
    await act(async () => {})
    toutes = [...toutes, etape(80.5, { id: 9990, lead: 9999, lead_nom: 'Demande neuve' })].sort((a, b) => a.rang - b.rang)
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
    fireEvent.click(await screen.findByRole('button', { name: 'Afficher' }))
    await waitFor(() => expect(nomsDeLaFile()).toContain('Demande neuve'))
    await waitFor(() => expect(ligneDe('Demande neuve').contains(document.activeElement)).toBe(true))
    compter.mockRestore()
    ordre.mockRestore()
  })

  it('L5S-137 un rappel promis dû plus loin que la partie lue est annoncé à son heure servie', async () => {
    const compter = vi.spyOn(suiviApi, 'depuisLaLecture').mockResolvedValue({ data: { nouvelles: 0, promis_dus: 1 } })
    const bientot = new Date(Date.now() + 400).toISOString()
    toutes[99] = { ...toutes[99], promis_le: bientot }
    crmApi.getRelanceEtapesDues.mockImplementation(async (p) => {
      const { data } = servirPage(p)
      return { data: { ...data, file: { ...data.file, prochain_rappel_promis_a: bientot } } }
    })
    mount()
    await attendreLignes(50)
    expect(await screen.findByText(/1 rappel promis est dû/, {}, { timeout: 3000 })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Afficher' }))
    await waitFor(() => expect(ligneDe('Fiche 100').contains(document.activeElement)).toBe(true))
    compter.mockRestore()
  })
})
