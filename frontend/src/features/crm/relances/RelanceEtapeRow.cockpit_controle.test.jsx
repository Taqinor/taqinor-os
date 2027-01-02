// COCKPIT-CONTRÔLE F3 — « la ligne d'étape dit ce qu'elle est ».
//   · le badge de tête affiche la FAMILLE du type lue dans la table du parcours
//     (`typeEtape(etape).famille`), plus la cadence stockée (« Générique » pour
//     une tâche devis posée par le filet) ;
//   · un badge « Tâche » quand la table dit que le type en est une ;
//   · un badge « Reportée N× » (titre : l'échéance d'origine) quand
//     `nb_reports >= 1`.
// Lignes = exemples COMMITTÉS de `relance_etape_v2.json` (PACT10), qui portent
// désormais `type_etape`, `est_tache`, `nb_reports`, `due_initial_at` ; un test
// ne change que le champ qu'il éprouve, jamais la forme.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import RelanceEtapeRow from './RelanceEtapeRow'
import { PARCOURS, typeEtape } from './parcours'
import crmApi from '../../../api/crmApi'

vi.mock('../../../lib/toast', () => ({ toastInfo: vi.fn() }))
vi.mock('../../../api/crmApi', () => ({
  default: { getMotifsPerte: vi.fn(() => Promise.resolve({ data: [] })) },
}))

const V2 = exempleContrat('crm', 'relance_etape_v2')
const APPEL = V2.results[0] // contact_appel, cadence contact
const MESSAGE_SUIVI = V2.results[1] // suivi_message, cadence apres_devis
const GENERIQUE = exempleContrat('crm', 'relance_etape_v2', 'exemple_generique').results
const PREMIER_RAPPEL = GENERIQUE[0] // generique, pas une tâche
const DECIDER = GENERIQUE[1] // decider_suite, cadence generique, TÂCHE
const REVEIL = exempleContrat('crm', 'relance_etape_v2', 'exemple_dernier_reveil').results[0]
const DEBRIEF = exempleContrat('crm', 'relance_etape_v2', 'exemple_debrief_visite').results[0]

const famille = (typeId) => PARCOURS.etapes.find((t) => t.id === typeId).famille

afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers() })

function noop() {}

function monter(etape) {
  return render(
    <RelanceEtapeRow
      etape={etape} onFait={noop} onSauter={noop} onReporter={noop} onOuvrirMessage={noop}
    />,
  )
}

describe('F3 — badge de tête : la famille du type, lue dans la table', () => {
  it.each([
    ['contact_appel', APPEL],
    ['suivi_message', MESSAGE_SUIVI],
    ['generique', PREMIER_RAPPEL],
    ['decider_suite', DECIDER],
    ['reveil_message', REVEIL],
    ['debrief', DEBRIEF],
  ])('%s : le badge affiche la famille de la table', (typeId, etape) => {
    // Le contrat sert bien ce type, et la table le retrouve comme l'écran.
    expect(etape.type_etape).toBe(typeId)
    expect(typeEtape(etape).id).toBe(typeId)
    monter(etape)
    // L5S-232 — la table garde « dossier » (clé du serveur et du guide), l'écran dit « fiche ».
    expect(screen.getByTestId('badge-famille')).toHaveTextContent(famille(typeId).replace('dossier', 'fiche'))
  })

  it('une tâche posée par le filet (cadence stockée « generique ») ne dit plus « Générique »', () => {
    expect(DECIDER.cadence).toBe('generique')
    monter(DECIDER)
    expect(screen.queryByText('Générique')).not.toBeInTheDocument()
    expect(screen.getByTestId('badge-famille')).toHaveTextContent(famille('decider_suite'))
  })

  it('les anciens libellés de cadence (« Contact », « Après devis », « Réveil ») ne sont plus affichés', () => {
    monter(MESSAGE_SUIVI)
    const ligne = screen.getByTestId('relance-etape-row')
    expect(within(ligne).queryByText('Après devis')).not.toBeInTheDocument()
    expect(within(ligne).queryByText('Contact')).not.toBeInTheDocument()
    expect(within(ligne).queryByText('Réveil')).not.toBeInTheDocument()
  })

  it('rien d\'autre ne change dans la ligne : canal, heure et boutons restent', () => {
    monter(APPEL)
    const ligne = screen.getByTestId('relance-etape-row')
    expect(within(ligne).getByText('Appel')).toBeInTheDocument()
    expect(within(ligne).getByRole('button', { name: /^Fait$/ })).toBeInTheDocument()
    expect(within(ligne).getByRole('button', { name: /Reporter/ })).toBeInTheDocument()
  })
})

describe('F3 — badge « Tâche »', () => {
  it('présent quand la table dit que le type est une tâche (decider_suite)', () => {
    expect(DECIDER.est_tache).toBe(true)
    monter(DECIDER)
    expect(screen.getByTestId('badge-tache')).toHaveTextContent('Tâche')
  })

  it('présent aussi pour une étape « Préparer le devis » posée avec une cadence d\'appel', () => {
    monter({ ...DECIDER, type_etape: 'devis', cle: 'devis', libelle: 'Préparer et envoyer le devis (ou fixer un rappel)' })
    expect(screen.getByTestId('badge-tache')).toBeInTheDocument()
    expect(screen.getByTestId('badge-famille')).toHaveTextContent(famille('devis'))
  })

  it.each([
    ['un appel de prise de contact', APPEL],
    ['un message de suivi', MESSAGE_SUIVI],
    ['une étape générique', PREMIER_RAPPEL],
    ['un débrief de visite', DEBRIEF],
  ])('absent sur %s', (unused, etape) => {
    monter(etape)
    expect(screen.queryByTestId('badge-tache')).not.toBeInTheDocument()
  })
})

describe('F3 — badge « Reportée N× »', () => {
  // Le jour est fixé : une échéance d'une AUTRE année s'écrit avec son année (essais rouges le 1er janvier 2027).
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-01T09:00:00Z') }) })
  afterEach(() => { vi.useRealTimers() })

  it('une échéance d\'origine de l\'année passée porte son année', () => {
    vi.setSystemTime(new Date('2027-01-04T09:00:00Z'))
    monter({ ...APPEL, nb_reports: 2, due_initial_at: '2026-09-03T09:00:00Z' })
    expect(screen.getByTestId('badge-reportee')).toHaveAttribute('title', 'Prévue à l\'origine le 03/09/2026')
  })

  it('absent tant que l\'échéance n\'a jamais été repoussée (nb_reports = 0)', () => {
    expect(APPEL.nb_reports).toBe(0)
    monter(APPEL)
    expect(screen.queryByTestId('badge-reportee')).not.toBeInTheDocument()
    expect(screen.queryByText(/Reportée/)).not.toBeInTheDocument()
  })

  it('« Reportée 2× », avec l\'échéance d\'origine en titre (JJ/MM à Casablanca)', () => {
    // Horloge figée à la date que les données supposent : l'écran écrit l'année
    // (ou le mois) dès que la date n'est plus dans l'année (le mois) en cours.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-09-15T10:00:00Z') })
    monter({ ...APPEL, nb_reports: 2, due_initial_at: '2026-09-03T09:00:00Z' })
    const badge = screen.getByTestId('badge-reportee')
    expect(badge).toHaveTextContent('Reportée 2×')
    expect(badge).toHaveAttribute('title', 'Prévue à l\'origine le 03/09')
  })

  it('« Reportée 1× » dès le premier report', () => {
    monter({ ...APPEL, nb_reports: 1, due_initial_at: '2026-09-30T08:00:00Z' })
    expect(screen.getByTestId('badge-reportee')).toHaveTextContent('Reportée 1×')
  })

  it('l\'échéance d\'origine se lit à l\'heure de Casablanca, pas en UTC (23:30 UTC = le lendemain)', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-09-15T10:00:00Z') })
    monter({ ...APPEL, nb_reports: 3, due_initial_at: '2026-09-03T23:30:00Z' })
    expect(screen.getByTestId('badge-reportee')).toHaveAttribute('title', 'Prévue à l\'origine le 04/09')
  })

  it('sans échéance d\'origine servie : le badge reste, sans titre inventé', () => {
    monter({ ...APPEL, nb_reports: 2, due_initial_at: null })
    const badge = screen.getByTestId('badge-reportee')
    expect(badge).toHaveTextContent('Reportée 2×')
    expect(badge).not.toHaveAttribute('title')
  })

  it('tâche reportée : les deux badges cohabitent', () => {
    monter({ ...DECIDER, nb_reports: 2, due_initial_at: '2026-09-20T09:00:00Z' })
    expect(screen.getByTestId('badge-tache')).toBeInTheDocument()
    expect(screen.getByTestId('badge-reportee')).toHaveTextContent('Reportée 2×')
  })
})

// GEL — l'appel : « Appeler » ouvre le panneau, « Composer le numéro » compte
// le geste (`appelerRelanceEtape`) puis cède la main au téléphone (`tel:`),
// et l'issue notée part en « Fait ». La ligne n'appelle pas elle-même l'API du
// « Fait » : elle rend `onFait`, que ce banc branche comme les écrans parents
// sur `marquerRelanceEtapeFait`. Aucun appel réel : tout est simulé.
describe('GEL — appeler, revenir, noter l’issue', () => {
  const ECRITURES = [
    'appelerRelanceEtape', 'marquerRelanceEtapeFait', 'marquerRelanceEtapeSautee',
    'reporterRelanceEtape', 'whatsappRelanceEtape', 'updateLead',
  ]
  const LIEN = `tel:${APPEL.lead_telephone}`
  let lieu

  beforeEach(() => {
    for (const nom of ECRITURES) crmApi[nom] = vi.fn(() => Promise.resolve({ data: {} }))
    crmApi.getRelanceEtapeMessage = vi.fn(() => Promise.resolve({ data: { message: 'Texte simulé' } }))
    lieu = { href: '' }
    vi.stubGlobal('location', lieu)
  })
  afterEach(() => {
    for (const nom of [...ECRITURES, 'getRelanceEtapeMessage']) delete crmApi[nom]
    vi.unstubAllGlobals()
    window.sessionStorage.clear()
  })

  function monterAvecGestes() {
    const onFait = vi.fn((id, payload) => crmApi.marquerRelanceEtapeFait(id, payload).then((r) => r.data))
    const onSauter = vi.fn()
    const onReporter = vi.fn()
    render(
      <RelanceEtapeRow
        etape={APPEL} onFait={onFait} onSauter={onSauter} onReporter={onReporter}
        onOuvrirMessage={noop}
      />,
    )
    return { onFait, onSauter, onReporter }
  }

  const cliquer = (nom) => fireEvent.click(screen.getByRole('button', { name: nom }))
  const bascule = () => screen.getByRole('button', { name: /Script d’appel/ })
  const rienDEcrit = (sauf = []) => {
    for (const nom of ECRITURES.filter((n) => !sauf.includes(n))) expect(crmApi[nom]).not.toHaveBeenCalled()
  }

  it('constat : « Appeler » ouvre le panneau sans rien enregistrer ni composer', () => {
    monterAvecGestes()
    cliquer(/^Appeler$/)
    expect(bascule()).toHaveAttribute('aria-expanded', 'true')
    expect(lieu.href).toBe('')
    rienDEcrit()
  })

  it('« Composer le numéro » enregistre par appelerRelanceEtape et compose', () => {
    monterAvecGestes()
    cliquer(/^Appeler$/)
    cliquer(/Composer le numéro/)
    expect(crmApi.appelerRelanceEtape).toHaveBeenCalledTimes(1)
    expect(crmApi.appelerRelanceEtape).toHaveBeenCalledWith(APPEL.id)
    expect(lieu.href).toBe(LIEN)
    rienDEcrit(['appelerRelanceEtape'])
  })

  it('refermer sans issue n’écrit rien d’autre que le compteur d’appel', () => {
    const { onFait, onSauter, onReporter } = monterAvecGestes()
    cliquer(/^Appeler$/)
    cliquer(/Composer le numéro/)
    cliquer(/Saisir l’issue/)
    cliquer('Client joint')
    cliquer('Annuler')
    fireEvent.click(bascule())
    expect(bascule()).toHaveAttribute('aria-expanded', 'false')
    expect(onFait).not.toHaveBeenCalled()
    expect(onSauter).not.toHaveBeenCalled()
    expect(onReporter).not.toHaveBeenCalled()
    rienDEcrit(['appelerRelanceEtape'])
  })

  it('ouvrir puis refermer le panneau sans composer n’écrit rien du tout', () => {
    const { onFait } = monterAvecGestes()
    cliquer(/^Appeler$/)
    fireEvent.click(bascule())
    expect(onFait).not.toHaveBeenCalled()
    rienDEcrit()
  })

  it('noter l’issue envoie Fait, APRÈS l’enregistrement de l’appel', async () => {
    const { onFait } = monterAvecGestes()
    cliquer(/^Appeler$/)
    cliquer(/Composer le numéro/)
    cliquer(/Saisir l’issue/)
    cliquer('Pas joint')
    cliquer('Confirmer')
    await waitFor(() => expect(crmApi.marquerRelanceEtapeFait).toHaveBeenCalledTimes(1))
    expect(onFait).toHaveBeenCalledWith(APPEL.id, { outcome: 'non_joint' })
    expect(crmApi.marquerRelanceEtapeFait).toHaveBeenCalledWith(APPEL.id, { outcome: 'non_joint' })
    expect(crmApi.appelerRelanceEtape.mock.invocationCallOrder[0])
      .toBeLessThan(crmApi.marquerRelanceEtapeFait.mock.invocationCallOrder[0])
  })

  it('un échec d’appelerRelanceEtape n’empêche pas de composer ni de noter l’issue', async () => {
    crmApi.appelerRelanceEtape.mockImplementation(() => Promise.reject(new Error('panne simulée')))
    monterAvecGestes()
    cliquer(/^Appeler$/)
    cliquer(/Composer le numéro/)
    expect(lieu.href).toBe(LIEN)
    await expect(crmApi.appelerRelanceEtape.mock.results[0].value).rejects.toThrow('panne simulée')
    // Le panneau et le numéro restent utilisables : on recompose (après le court
    // verrou anti-double-clic du bouton).
    expect(bascule()).toHaveAttribute('aria-expanded', 'true')
    lieu.href = ''
    await waitFor(() => {
      cliquer(/Composer le numéro/)
      expect(lieu.href).toBe(LIEN)
    })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    cliquer(/Saisir l’issue/)
    cliquer('Client joint')
    cliquer('Confirmer')
    await waitFor(() => expect(crmApi.marquerRelanceEtapeFait).toHaveBeenCalledWith(APPEL.id, { outcome: 'joint' }))
  })

  // Le SECOND bouton d'appel, dans le panneau « Fait » : il ne passe pas par le
  // panneau d'appel, il enregistre et compose tout de suite, la note gardée.
  const CLE_NOTE = `taqinor.relance.brouillon.${APPEL.id}`
  const ouvrirFaitAvecNote = (texte) => {
    cliquer(/^Appeler$/)
    cliquer(/Saisir l’issue/)
    fireEvent.change(screen.getByPlaceholderText('Note (optionnelle)'), { target: { value: texte } })
  }

  it('« Appeler (note gardée) » enregistre par appelerRelanceEtape, garde la note, puis compose', () => {
    const { onFait } = monterAvecGestes()
    ouvrirFaitAvecNote('Rappeler après 18 h')
    rienDEcrit()
    cliquer(/Appeler \(note gardée\)/)
    expect(crmApi.appelerRelanceEtape).toHaveBeenCalledTimes(1)
    expect(crmApi.appelerRelanceEtape).toHaveBeenCalledWith(APPEL.id)
    expect(lieu.href).toBe(LIEN)
    expect(JSON.parse(window.sessionStorage.getItem(CLE_NOTE)))
      .toEqual({ note: 'Rappeler après 18 h', parAppel: true })
    expect(onFait).not.toHaveBeenCalled()
    rienDEcrit(['appelerRelanceEtape'])
  })

  it('constat : au retour du téléphone, page restée ouverte, rien ne se passe tout seul', () => {
    const { onFait } = monterAvecGestes()
    cliquer(/^Appeler$/)
    cliquer(/Composer le numéro/)
    // Le navigateur rend la main : l'onglet redevient visible et reprend le focus.
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('focus'))
    window.dispatchEvent(new Event('pageshow'))
    expect(crmApi.appelerRelanceEtape).toHaveBeenCalledTimes(1)
    expect(bascule()).toHaveAttribute('aria-expanded', 'true')
    expect(screen.queryByPlaceholderText('Note (optionnelle)')).not.toBeInTheDocument()
    expect(onFait).not.toHaveBeenCalled()
    rienDEcrit(['appelerRelanceEtape'])
  })

  it('au retour du téléphone, page rechargée : le panneau « Fait » et la note reviennent, sans nouvel appel', () => {
    monterAvecGestes()
    ouvrirFaitAvecNote('Rappeler après 18 h')
    cliquer(/Appeler \(note gardée\)/)
    cleanup()
    const { onFait } = monterAvecGestes()
    expect(screen.getByPlaceholderText('Note (optionnelle)')).toHaveValue('Rappeler après 18 h')
    expect(crmApi.appelerRelanceEtape).toHaveBeenCalledTimes(1)
    expect(lieu.href).toBe(LIEN)
    expect(onFait).not.toHaveBeenCalled()
    rienDEcrit(['appelerRelanceEtape'])
  })
})
