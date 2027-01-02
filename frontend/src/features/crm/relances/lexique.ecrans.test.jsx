import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ouvrirLaFile } from './ouvrirLigne.testutil'
import {
  render, screen, cleanup, waitFor, fireEvent, within, act,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { isAdminOrResponsableMock } from '../../../test/relancesSuiviMocks'
import { mount } from '../../../test/relancesSuiviHarness'
import { documentContrat, exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import RelancesDuJourWidget from '../../../pages/crm/RelancesDuJourWidget'
import RelancesSuiviPage from '../../../pages/crm/RelancesSuiviPage'
import ControleSuiviPanel from '../../../pages/crm/ControleSuiviPanel'
import CockpitEquipePage from '../../../pages/crm/CockpitEquipePage'
import ListeFroideCard from '../../../pages/crm/ListeFroideCard'
import PlacementAnciensLeadsCard from '../../../pages/crm/PlacementAnciensLeadsCard'
import KpiRelancesPanel from '../../../pages/crm/KpiRelancesPanel'
import crmApi from '../../../api/crmApi'
import RelanceEtapeRow from './RelanceEtapeRow'
import TABLE from './parcours_suivi.json'
import { CONSIGNE_ISSUE, ISSUE_EN_AVANCE } from './appelGuidance'
import { emploieMotInterdit, emploieSynonyme } from './lexique'
import AideClavier from './AideClavier'
import ToucheMessageDialog from './ToucheMessageDialog'
import { decouperQuestion } from './appelGuidance'

/** L'exemple servi à l'écran, par fichier de contrat (défaut : `exemple`). */
const VARIANTES = vi.hoisted(() => new Map())

/* Les ÉCRANS du suivi, montés avec les exemples committés du serveur : rien de
   ce qui se lit (texte, `aria-label`, `title`, `placeholder`) n'emploie un mot
   interdit par le lexique. */

vi.mock('../../../api/crmApi', async () => {
  const { exempleContrat: ex, reponseContrat: rep } = await import('../../../test/fixtures/contractSamples')
  const sert = (nom) => vi.fn(() => Promise.resolve(rep('crm', nom, VARIANTES.get(nom))))
  const controle = vi.fn((params) => Promise.resolve(params?.liste
    ? { data: { ...ex('crm', 'controle_suivi'), liste: ex('crm', 'controle_suivi', 'exemple_liste') } }
    : rep('crm', 'controle_suivi', VARIANTES.get('controle_suivi'))))
  return (await import('../../../test/relancesSuiviMocks')).crmApiSuivi({
    getRelanceEtapesSuivi: sert('relance_etapes_suivi'),
    getRelanceEtapesDues: vi.fn(() => Promise.resolve({ data: ex('crm', 'relance_etape_v2') })),
    getCadencesEchues: sert('cadences_echues'),
    getMesureCadence: sert('mesure_cadence'),
    getControleSuivi: controle,
    getCockpitEquipe: sert('cockpit_equipe'),
    getPermanences: sert('dispatch_permanences'),
    getListeFroide: sert('liste_froide'),
    placerAnciensLeads: sert('placement_anciens_leads'),
    getKpiPremierContact: sert('kpi_premier_contact'),
    getKpiCadences: sert('kpi_cadences'),
    prendreListeFroide: vi.fn(() => Promise.reject({ response: { data: ex('crm', 'liste_froide', 'exemple_refus') } })),
    getMotifsPerte: vi.fn(() => Promise.resolve({ data: [] })),
    getPanneauAppel: vi.fn(() => Promise.reject(new Error('indisponible'))),
    aToucheExempleAFaire: vi.fn(() => Promise.resolve(false)),
  })
})

beforeEach(() => { isAdminOrResponsableMock.mockReturnValue(true) })
afterEach(() => { cleanup(); VARIANTES.clear(); vi.clearAllMocks() })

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

/* L5S-272 — LA seule exception, désignée par sa SOURCE : la consigne de la
   question « Qui décide » (`champs_a_poser[champ=decideur].question`, que le
   serveur tire du `help_text` de `crm.Lead.decideur`) dit encore « touche du
   dimanche ». Elle se corrige côté serveur, pas ici. Tout autre texte rougit. */
const CONTRAT_APPEL = documentContrat('crm', 'panneau_appel')
const TEXTES_DE_SOURCE = new Set(clesExemple(CONTRAT_APPEL)
  .flatMap((nom) => CONTRAT_APPEL[nom].champs_a_poser || [])
  .filter((e) => e.champ === 'decideur')
  .map((e) => decouperQuestion(e.question).consigne))

function clesExemple(contrat) {
  return Object.keys(contrat).filter((cle) => cle.startsWith('exemple'))
}

function sansMotInterdit(ecran) {
  const lus = textesLus()
  expect(lus.length, `${ecran} : écran vide`).toBeGreaterThan(3)
  expect(lus.filter((t) => !TEXTES_DE_SOURCE.has(t.trim())
    && (emploieMotInterdit(t) || (emploieSynonyme(t) && !synonymeDeLaTable(t)))), ecran).toEqual([])
}

/* L5S-183, hors « touche » et « cadence » : des libellés de `parcours_suivi.json`
   disent encore « dossier » ; le guide PDF les épingle
   (`apps/ged/tests_guide_suivi_a_jour.py`). Tolérés par cette source, pour ce
   seul synonyme : un mot interdit y reste rouge. */
function synonymeDeLaTable(texte) {
  return libellesDeLaTable(TABLE).includes(texte.trim())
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
    sansMotInterdit('placement')
  })
})

const attendreCharge = () => waitFor(
  () => expect(screen.queryAllByRole('status', { name: /Chargement/ })).toHaveLength(0))

/** Chaque exemple « servi » d'un contrat (les refus et les listes dépliées ont
    une autre forme : ils sont joués à part). */
function exemplesServis(nom) {
  const contrat = documentContrat('crm', nom)
  return clesExemple(contrat).filter((cle) => Object.keys(contrat.exemple)
    .every((champ) => champ in contrat[cle]))
}

async function chaqueExemple(nom, ecran) {
  for (const variante of exemplesServis(nom)) {
    cleanup()
    VARIANTES.set(nom, variante)
    dans(ecran())
    await act(async () => {})
    await attendreCharge()
    sansMotInterdit(`${nom} · ${variante}`)
  }
  VARIANTES.delete(nom)
}

describe('lexique du suivi — chaque exemple des contrats lus (L5S-273)', () => {
  it('la page du suivi, la file, le contrôle, l’équipe et les mesures', async () => {
    const page = () => <RelancesSuiviPage />
    for (const nom of ['relance_etapes_suivi', 'mesure_cadence', 'dispatch_permanences']) {
      await chaqueExemple(nom, page)
    }
    await chaqueExemple('cadences_echues', () => <RelancesDuJourWidget />)
    await chaqueExemple('controle_suivi', () => <ControleSuiviPanel />)
    await chaqueExemple('cockpit_equipe', () => <CockpitEquipePage />)
    await chaqueExemple('liste_froide', () => <ListeFroideCard />)
    await chaqueExemple('kpi_premier_contact', () => <KpiRelancesPanel />)
    await chaqueExemple('kpi_cadences', () => <KpiRelancesPanel />)
  })

  it('les listes dépliées du contrôle, le refus de la liste froide, le placement vide', async () => {
    dans(<ControleSuiviPanel pleine />)
    const ouvrir = await screen.findAllByRole('button', { name: /ouvrir la liste/ })
    for (const bouton of ouvrir) fireEvent.click(bouton)
    await screen.findAllByTestId(/^controle-liste-/)
    await act(async () => {})
    sansMotInterdit('contrôle, listes dépliées')
    cleanup()
    VARIANTES.set('liste_froide', 'exemple_apercu')
    dans(<ListeFroideCard />)
    fireEvent.click(await screen.findByRole('button', { name: /^Prendre/ }))
    await screen.findByText(exempleContrat('crm', 'liste_froide', 'exemple_refus').detail)
    sansMotInterdit('liste froide, refus')
    cleanup()
    for (const variante of exemplesServis('placement_anciens_leads')) {
      VARIANTES.set('placement_anciens_leads', variante)
      dans(<PlacementAnciensLeadsCard />)
      fireEvent.click(screen.getByRole('button', { name: 'Aperçu' }))
      await act(async () => {})
      sansMotInterdit(`placement · ${variante}`)
      cleanup()
    }
  })

  it('le panneau d’appel : chaque exemple', async () => {
    for (const nom of clesExemple(CONTRAT_APPEL)) {
      await appelOuvert({}, nom)
      sansMotInterdit(`panneau_appel · ${nom}`)
    }
  })

  // Le panneau n'ouvre qu'une étape à la fois : chaque question est servie seule.
  it('le panneau d’appel : chaque question que le serveur peut poser', async () => {
    // La question garde l'exemple d'où elle vient : son segment décide de l'ordre posé.
    const questions = new Map(clesExemple(CONTRAT_APPEL)
      .flatMap((nom) => (CONTRAT_APPEL[nom].champs_a_poser || []).map((e) => [e.question, [nom, e]])))
    const montees = new Set()
    for (const [nom, entree] of questions.values()) {
      await appelOuvert({}, nom, { champs_a_poser: [entree], prefill: {} })
      if (screen.queryByTestId(`question-appel-${entree.champ}`)) montees.add(entree.champ)
      // Une question réservée au rappel ou à un cas ne se monte pas ici : ses
      // deux moitiés servies sont lues telles quelles.
      else expect(Object.values(decouperQuestion(entree.question || entree.libelle))
        .filter((t) => emploieMotInterdit(t) && !TEXTES_DE_SOURCE.has(t)),
        `question ${entree.champ}`).toEqual([])
      sansMotInterdit(`question ${entree.champ}`)
    }
    expect(montees).toContain('decideur')
    expect(montees.size).toBeGreaterThan(20)
  }, 30000)

  it('le dialogue de message : chaque exemple, et l’aide du clavier', async () => {
    for (const nom of clesExemple(documentContrat('crm', 'relance_etape_message'))) {
      cleanup()
      const reponse = reponseContrat('crm', 'relance_etape_message', nom)
      crmApi.getRelanceEtapeMessage = vi.fn(() => Promise.resolve(reponse))
      dans(<ToucheMessageDialog etape={ETAPE_APPEL} open onOpenChange={rien} />)
      // Preuve manquante : le message ne part pas, le dialogue le dit à sa place.
      if (reponse.data.preuve_manquante) await act(async () => {})
      else await screen.findByText((_, el) => el.textContent.includes(reponse.data.message.slice(0, 20))
        && !el.children.length)
      sansMotInterdit(`message · ${nom}`)
    }
    cleanup()
    dans(<AideClavier ouverte actif onOuvrir={rien} onChoisir={rien} />)
    sansMotInterdit('aide du clavier')
  })
})

const ETAPE_APPEL = exempleContrat('crm', 'relance_etape_v2').results.find((t) => t.canal === 'appel')
const rien = () => {}

/** La ligne d'un appel, son script ouvert et servi. */
async function appelOuvert(props = {}, variante = 'exemple', surcharge = {}) {
  cleanup()
  crmApi.getPanneauAppel.mockResolvedValue(
    { data: { ...exempleContrat('crm', 'panneau_appel', variante), ...surcharge } })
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
        sansMotInterdit(`${nom} · ${etape.template_cle || etape.cle || etape.id}`)
        for (const bouton of screen.queryAllByRole('button', { name: /^Fait$/ })) {
          fireEvent.click(bouton)
          sansMotInterdit(`${nom} · « Fait » ${etape.template_cle || etape.cle || etape.id}`)
        }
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
