import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ouvrirLaFile } from './ouvrirLigne.testutil'
import {
  render, screen, cleanup, waitFor, fireEvent, within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { isAdminOrResponsableMock } from '../../../test/relancesSuiviMocks'
import { mount } from '../../../test/relancesSuiviHarness'
import { documentContrat, exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import RelancesDuJourWidget from '../../../pages/crm/RelancesDuJourWidget'
import ControleSuiviPanel from '../../../pages/crm/ControleSuiviPanel'
import CockpitEquipePage from '../../../pages/crm/CockpitEquipePage'
import ListeFroideCard from '../../../pages/crm/ListeFroideCard'
import PlacementAnciensLeadsCard from '../../../pages/crm/PlacementAnciensLeadsCard'
import KpiRelancesPanel from '../../../pages/crm/KpiRelancesPanel'
import crmApi from '../../../api/crmApi'
import RelanceEtapeRow from './RelanceEtapeRow'
import TABLE from './parcours_suivi.json'
import { CONSIGNE_ISSUE, ISSUE_EN_AVANCE, MENTION_D7, NON_COMPTE_FUTURES_CHARGES, NON_COMPTE_TRANCHE_ONEE } from './appelGuidance'
import { emploieMotInterdit, emploieSynonyme } from './lexique'

/* Les ÉCRANS du suivi, montés avec les exemples committés du serveur : rien de
   ce qui se lit (texte, `aria-label`, `title`, `placeholder`) n'emploie un mot
   interdit par le lexique. */

vi.mock('../../../api/crmApi', async () => {
  const { exempleContrat: ex, reponseContrat: rep } = await import('../../../test/fixtures/contractSamples')
  const sert = (nom, variante) => vi.fn(() => Promise.resolve(rep('crm', nom, variante)))
  return (await import('../../../test/relancesSuiviMocks')).crmApiSuivi({
    getRelanceEtapesSuivi: sert('relance_etapes_suivi'),
    getRelanceEtapesDues: vi.fn(() => Promise.resolve({ data: ex('crm', 'relance_etape_v2') })),
    getCadencesEchues: sert('cadences_echues'),
    getMesureCadence: sert('mesure_cadence'),
    getControleSuivi: sert('controle_suivi'),
    getCockpitEquipe: sert('cockpit_equipe', 'exemple'),
    getPermanences: sert('dispatch_permanences'),
    getListeFroide: sert('liste_froide'),
    placerAnciensLeads: sert('placement_anciens_leads'),
    getKpiPremierContact: sert('kpi_premier_contact'),
    getKpiCadences: sert('kpi_cadences'),
    getMotifsPerte: vi.fn(() => Promise.resolve({ data: [] })),
    getPanneauAppel: vi.fn(() => Promise.reject(new Error('indisponible'))),
    aToucheExempleAFaire: vi.fn(() => Promise.resolve(false)),
  })
})

beforeEach(() => { isAdminOrResponsableMock.mockReturnValue(true) })
afterEach(() => { cleanup(); vi.clearAllMocks() })

/** Ce qui se lit : le texte propre de chaque élément (les morceaux interpolés
    sont recollés, deux cellules voisines ne le sont pas) et les attributs. */
function textesLus() {
  const lus = []
  for (const el of document.body.querySelectorAll('*')) {
    lus.push([...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(''))
    for (const a of ['aria-label', 'title', 'placeholder']) lus.push(el.getAttribute(a) || '')
  }
  return lus.filter((t) => t.trim())
}

// Dérivées mot pour mot de `messages_meryem.md` : elles changent là-bas, pas ici.
const DU_DOCUMENT_SOURCE = [MENTION_D7, NON_COMPTE_FUTURES_CHARGES, NON_COMPTE_TRANCHE_ONEE]

/** `servis` : liste fermée de textes écrits par le SERVEUR, que l'écran affiche
    tels quels (il ne les réécrit pas). */
function sansMotInterdit(ecran, servis = []) {
  const lus = textesLus()
  expect(lus.length, `${ecran} : écran vide`).toBeGreaterThan(3)
  expect(lus.filter((t) => (emploieMotInterdit(t) || (emploieSynonyme(t) && !DU_DOCUMENT_SOURCE.includes(t))) && !servis.includes(t)), ecran).toEqual([])
}

const dans = (el) => render(<MemoryRouter><ConfirmProvider>{el}</ConfirmProvider></MemoryRouter>)
const premier = (nom) => screen.getAllByRole('button', { name: nom })[0]

describe('lexique du suivi — les écrans', () => {
  it('page du suivi : chacun de ses onglets, la vue d’équipe et la mesure', async () => {
    mount()
    await screen.findByTestId('mesure-cadence-panel')
    const onglets = screen.getAllByRole('tab').map((t) => t.textContent)
    expect(onglets.length).toBeGreaterThan(3)
    for (const nom of onglets) {
      const onglet = screen.getByRole('tab', { name: nom })
      fireEvent.mouseDown(onglet, { button: 0 })
      fireEvent.click(onglet)
      await waitFor(() => expect(onglet).toHaveAttribute('aria-selected', 'true'))
      await waitFor(() => expect(screen.queryAllByRole('status', { name: /Chargement/ })).toHaveLength(0))
      sansMotInterdit(`onglet ${nom}`)
    }
  })

  it('file du jour : liste, suivis en retard, « Fait », « Reporter », « Sauter », arrêt du suivi', async () => {
    const file = async () => {
      cleanup()
      dans(<RelancesDuJourWidget />)
      await ouvrirLaFile()
    }
    await file()
    fireEvent.click(within(await screen.findByTestId('cad99-cadences-echues')).getByRole('button'))
    sansMotInterdit('file du jour')
    for (const geste of [/^Fait$/, /^Reporter$/, /^Sauter$/]) {
      await file()
      fireEvent.click(premier(geste))
      sansMotInterdit(`panneau ${geste}`)
    }
    await file()
    fireEvent.click(premier(/^Plus de gestes pour/))
    sansMotInterdit('menu de la ligne')
    fireEvent.click(premier('Arrêter le suivi'))
    expect(screen.getByTestId('cad50-arreter-motif')).toBeInTheDocument()
    sansMotInterdit('arrêt du suivi')
  })

  it('contrôle, vue d’équipe, liste froide, placement et mesures du cockpit', async () => {
    const ecrans = [
      ['contrôle', <ControleSuiviPanel key="c" />, () => screen.findAllByRole('button')],
      ['cockpit d’équipe', <CockpitEquipePage key="e" />, () => screen.findByText(
        exempleContrat('crm', 'cockpit_equipe', 'exemple').equipe.nom, { exact: false })],
      ['liste froide', <ListeFroideCard key="f" />, () => screen.findByTestId('liste-froide-card')],
      ['premier contact', <KpiRelancesPanel key="k" />, () => screen.findByText('Relances complètes')],
    ]
    for (const [nom, el, pret] of ecrans) {
      dans(el)
      await pret()
      sansMotInterdit(nom)
      cleanup()
    }
    dans(<PlacementAnciensLeadsCard />)
    fireEvent.click(screen.getByRole('button', { name: 'Aperçu' }))
    const etapes = exempleContrat('crm', 'placement_anciens_leads').par_etape
    await screen.findByText(etapes[0].libelle)
    sansMotInterdit('placement', etapes.map((e) => e.libelle))
  })
})

const ETAPE_APPEL = exempleContrat('crm', 'relance_etape_v2').results.find((t) => t.canal === 'appel')
const rien = () => {}

/** La ligne d'un appel, son script ouvert et servi. */
async function appelOuvert(props = {}) {
  cleanup()
  crmApi.getPanneauAppel.mockResolvedValue({ data: exempleContrat('crm', 'panneau_appel') })
  crmApi.getRelanceEtapeMessage = vi.fn(() => Promise.resolve(reponseContrat('crm', 'relance_etape_message')))
  render(<RelanceEtapeRow etape={ETAPE_APPEL} onFait={rien} onSauter={rien} onReporter={rien}
    onOuvrirMessage={rien} {...props} />)
  fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
  await screen.findByTestId('consigne-issue')
  await screen.findByTestId('questions-appel')
}

/** Les libellés de la table que l'écran affiche (`effet` et `_doc` ne se
    lisent nulle part : la suite annoncée vient de `suite_phrases.json`). */
const CLES_LUES = ['label', 'precision', 'question', 'aide', 'famille', 'nom', 'titre',
  'libelle', 'message', 'avertissement', 'confirmation']
function libellesDeLaTable(noeud, cle = '', lus = []) {
  if (typeof noeud === 'string') {
    if (CLES_LUES.includes(cle)) lus.push(noeud)
  } else if (noeud && typeof noeud === 'object') {
    for (const [k, v] of Object.entries(noeud)) {
      libellesDeLaTable(v, Array.isArray(noeud) ? cle : k, lus)
    }
  }
  return lus
}

/* L5S-272 — plus aucune liste d'exceptions : les deux consignes du panneau d'appel et les deux
   précisions de « Pas joint » disent « étape ». Un mot interdit de plus fait échouer ces tests. */
describe('lexique du suivi — le panneau d’appel, les réponses et la table', () => {
  it('panneau d’appel : script ouvert, à l’heure et en avance', async () => {
    for (const enAvance of [false, true]) {
      await appelOuvert({ enAvance })
      const consigne = enAvance ? ISSUE_EN_AVANCE : CONSIGNE_ISSUE
      expect(screen.getByTestId('consigne-issue')).toHaveTextContent(consigne)
      expect(consigne).toMatch(/étape/i)
      sansMotInterdit(`script d’appel (en avance : ${enAvance})`)
    }
  })

  it('« Fait » : chaque réponse, « Pas joint » déplié et la suite annoncée', async () => {
    await appelOuvert()
    fireEvent.click(screen.getByRole('button', { name: /Saisir l’issue/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Pas joint' }))
    const sous = within(screen.getByTestId('sous-reponses-pas_joint'))
    const noms = sous.getAllByRole('button').map((b) => b.textContent)
    expect(noms).toEqual(expect.arrayContaining(['Numéro invalide', 'A bloqué / signalé']))
    for (const nom of noms) {
      fireEvent.click(sous.getByRole('button', { name: nom }))
      // La suite annoncée = la phrase du serveur, puis la précision de la table.
      expect(screen.getByTestId('suite-reponse').textContent.trim()).not.toBe('')
      sansMotInterdit(`Pas joint > ${nom}`)
    }
    for (const nom of ['Numéro invalide', 'A bloqué / signalé']) {
      fireEvent.click(sous.getByRole('button', { name: nom }))
      expect(screen.getByTestId('suite-reponse')).toHaveTextContent(`L’étape est close « non joint » avec la note « ${nom} ».`)
    }
  })

  // Ce nom de famille dit « dossier » (le lexique veut « fiche »), mais il sert aussi de CLÉ au serveur
  // (`parcours_suivi_outils.py`) et au guide : il se renomme des deux côtés à la fois, pas depuis l'écran.
  const FAMILLE_CLE_DU_SERVEUR = ['Réveil (dossier au Froid)']

  it('L5S-273 : chaque exemple du contrat de l’étape, monté dans la ligne', () => {
    const contrat = documentContrat('crm', 'relance_etape_v2')
    const exemples = Object.keys(contrat).filter((cle) => cle.startsWith('exemple'))
    expect(exemples).toEqual(expect.arrayContaining(['exemple', 'exemple_fixe_email']))
    let montees = 0
    for (const nom of exemples) {
      for (const etape of contrat[nom].results || []) {
        cleanup()
        render(<MemoryRouter><RelanceEtapeRow etape={etape} onFait={rien} onSauter={rien} onReporter={rien}
          onOuvrirMessage={rien} /></MemoryRouter>)
        if (etape.canal_adapte) expect(screen.getByTestId('canal-adapte')).toHaveTextContent(etape.canal_adapte)
        sansMotInterdit(`${nom} · ${etape.template_cle || etape.cle || etape.id}`, FAMILLE_CLE_DU_SERVEUR)
        montees += 1
      }
    }
    expect(montees).toBeGreaterThan(exemples.length - 2)
  })

  it('les libellés de la table du parcours', () => {
    const lus = libellesDeLaTable(TABLE)
    expect(lus.length).toBeGreaterThan(40)
    expect(lus.filter(emploieMotInterdit)).toEqual([])
  })
})
