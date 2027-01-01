// SUIVI-REFUS (30/09/2026) — « Sauter » et « Reporter » DISENT leur refus,
// comme « Fait ». Incident : sur un double clic (deux onglets, liste périmée),
// le serveur répond 400 `{erreurs: {etape: "Cette étape est déjà traitée — …"}}`
// (SUIVI E8). Le parent avalait l'erreur de ces deux gestes (seul « Fait » la
// relançait) : le panneau « Reporter » se refermait « comme réussi » et seul un
// toast générique « Action impossible pour le moment. » passait. Règle fondateur
// du 08/09 : l'erreur NOMME le champ, SOUS le champ — jamais un toast seul.
//
// Ces tests montent la ligne SEULE avec un parent qui rejette ; le cockpit, la
// frise de la fiche et l'écran de suivi ont leurs propres cas (monter le vrai
// parent est ce qui prouve que l'erreur arrive bien jusqu'à la ligne). Étape de
// départ = le premier résultat du contrat COMMITTÉ `relance_etape_v2.json`.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import crmApi from '../../../api/crmApi'
import { DelegationDialog } from './DelegationDialog'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import RelanceEtapeRow from './RelanceEtapeRow'

vi.mock('../../../lib/toast', () => ({ toastInfo: vi.fn(), toastSuccess: vi.fn() }))
vi.mock('../../../api/crmApi', () => ({
  default: {
    getMotifsPerte: vi.fn(() => Promise.resolve({ data: [] })),
    getAssignableUsers: vi.fn(() => Promise.resolve({ data: [{ id: 7, username: 'collegue_test' }] })),
    apercuDelegation: vi.fn(),
    deleguerDossiers: vi.fn(),
  },
}))

import { toastInfo } from '../../../lib/toast'

// La saisie « Fait » est gardée dans la session : chaque test repart à vide.
afterEach(() => window.sessionStorage.clear())

const ETAPE_APPEL = exempleContrat('crm', 'relance_etape_v2').results[0]

// Le message EXACT du serveur (`views.MESSAGE_ETAPE_DEJA_TRAITEE`).
const DEJA_TRAITEE = 'Cette étape est déjà traitée — rechargez la liste.'
const MESSAGE_ROLE = 'Votre rôle ne permet pas de traiter les relances (responsable ou administrateur requis).'
const MESSAGE_RESEAU = 'Pas de connexion au serveur — vérifiez le réseau et réessayez.'
const MESSAGE_SERVEUR = 'Le serveur n’a pas pu enregistrer la réponse — réessayez dans un instant.'

// CAD27 — l'écran REFUSE un report dans le passé : la date des tests de report
// est DEMAIN à Casablanca, jamais une date figée qui finit par passer.
const DEMAIN = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Casablanca', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date(Date.now() + 24 * 3600 * 1000))

afterEach(() => { cleanup(); vi.clearAllMocks() })

const refus = (status, data) => ({ response: { status, data } })
const refus400 = (erreurs) => refus(400, { erreurs })

function monter({ onSauter, onReporter, ...props } = {}) {
  return render(
    <RelanceEtapeRow
      etape={ETAPE_APPEL} onFait={vi.fn()} onSauter={onSauter ?? vi.fn()}
      onReporter={onReporter ?? vi.fn()} onOuvrirMessage={vi.fn()} {...props}
    />,
  )
}

function ouvrirReporter() {
  fireEvent.click(screen.getByRole('button', { name: /Reporter/ }))
  fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: DEMAIN } })
}
function ouvrirSauter(note = '') {
  fireEvent.click(screen.getByRole('button', { name: /Sauter/ }))
  if (note) {
    fireEvent.change(screen.getByPlaceholderText(/Note \(optionnelle\)/), { target: { value: note } })
  }
}
const confirmer = () => fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))

describe('SUIVI-REFUS — « Reporter » refusé par le serveur', () => {
  it('double clic (400 erreurs.etape) : le panneau RESTE ouvert et le message exact est sous le geste', async () => {
    const onReporter = vi.fn(() => Promise.reject(refus400({ etape: DEJA_TRAITEE })))
    monter({ onReporter })
    ouvrirReporter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(DEJA_TRAITEE)
    expect(onReporter).toHaveBeenCalledTimes(1)
    // Jamais refermé « comme réussi » : la date saisie et « Confirmer » restent.
    expect(screen.getByLabelText('Reporter au')).toHaveValue(DEMAIN)
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Fait$/ })).not.toBeInTheDocument()
    expect(toastInfo).not.toHaveBeenCalled()
  })

  it('refus d’ÉTAT (409 erreurs.etape, ERR-ENF11-FUZZ-CRM) : même affichage sous le geste qu’un 400', async () => {
    const onReporter = vi.fn(() => Promise.reject(refus(409, { erreurs: { etape: DEJA_TRAITEE } })))
    monter({ onReporter })
    ouvrirReporter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(DEJA_TRAITEE)
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeInTheDocument()
  })

  it('le refus de DATE du serveur (erreurs.rappel_le) s’affiche SOUS « Reporter au » et s’efface à la retouche de la date', async () => {
    const refusDate = '« Reporter au » : le 22/09/2026 est déjà passé — choisissez aujourd’hui ou une date à venir.'
    const onReporter = vi.fn(() => Promise.reject(refus400({ rappel_le: refusDate })))
    monter({ onReporter })
    ouvrirReporter()
    confirmer()
    expect(await screen.findByTestId('erreur-report-date')).toHaveTextContent(refusDate)
    expect(screen.getByLabelText('Reporter au')).toHaveAttribute('aria-invalid', 'true')
    // La date refusée n'est pas une erreur « générale » : un seul message.
    expect(screen.queryByTestId('erreur-outcome')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: '2099-03-02' } })
    expect(screen.queryByTestId('erreur-report-date')).not.toBeInTheDocument()
  })

  it('E1 un refus porté par la seule échéance (erreurs.due_at) se lit SOUS « Reporter au »', async () => {
    monter({ onReporter: vi.fn(() => Promise.reject(refus(409, { erreurs: { due_at: 'Le dimanche est fermé.' } }))) })
    ouvrirReporter()
    confirmer()
    expect(await screen.findByTestId('erreur-report-date')).toHaveTextContent('« Reporter au » : Le dimanche est fermé.')
    expect(screen.queryByTestId('erreur-outcome')).not.toBeInTheDocument()
  })

  it('403 : le message de rôle est en clair sous le geste', async () => {
    monter({ onReporter: vi.fn(() => Promise.reject(refus(403, { detail: 'Interdit.' }))) })
    ouvrirReporter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(MESSAGE_ROLE)
    expect(screen.getByLabelText('Reporter au')).toBeInTheDocument()
  })

  it('400 avec detail (hors erreurs) : le detail du serveur est affiché tel quel', async () => {
    monter({ onReporter: vi.fn(() => Promise.reject(refus(400, { detail: 'Report impossible ce jour-là.' }))) })
    ouvrirReporter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent('Report impossible ce jour-là.')
  })

  it('erreur réseau : phrase claire sous le geste, panneau ouvert', async () => {
    monter({ onReporter: vi.fn(() => Promise.reject(new Error('Network Error'))) })
    ouvrirReporter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(MESSAGE_RESEAU)
    expect(screen.getByLabelText('Reporter au')).toHaveValue(DEMAIN)
  })

  it('500 : phrase claire sous le geste, panneau ouvert', async () => {
    monter({ onReporter: vi.fn(() => Promise.reject(refus(500, {}))) })
    ouvrirReporter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(MESSAGE_SERVEUR)
  })

  it('une clé d’erreur que l’écran ne connaît pas (mode) n’est JAMAIS muette', async () => {
    const message = 'Geste inconnu : « x ». Choisir « decaler » ou « veille ».'
    monter({ onReporter: vi.fn(() => Promise.reject(refus400({ mode: message }))) })
    ouvrirReporter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(message)
  })

  it('un 2e envoi efface le refus du 1er ; le succès referme le panneau', async () => {
    const onReporter = vi.fn()
      .mockRejectedValueOnce(refus400({ etape: DEJA_TRAITEE }))
      .mockResolvedValueOnce({})
    monter({ onReporter })
    ouvrirReporter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(DEJA_TRAITEE)
    // Le 2e envoi part une fois le rendu du refus stabilisé : un clic lancé
    // pendant ce rendu s'est perdu une fois en CI (lane vitest 4, 30/09/2026)
    // sans jamais se reproduire en local — `waitFor` rejoue le clic tant que
    // l'envoi n'est pas parti, ce qui reste la preuve attendue (2 envois).
    await waitFor(() => {
      confirmer()
      expect(onReporter).toHaveBeenCalledTimes(2)
    })
    await waitFor(() => expect(screen.queryByLabelText('Reporter au')).not.toBeInTheDocument())
    expect(screen.queryByTestId('erreur-outcome')).not.toBeInTheDocument()
  })

  it('succès : le panneau se referme et les gestes reviennent (comportement inchangé)', async () => {
    const onReporter = vi.fn(() => Promise.resolve({}))
    monter({ onReporter })
    ouvrirReporter()
    confirmer()
    await waitFor(() => expect(onReporter).toHaveBeenCalledWith(
      ETAPE_APPEL.id, { rappel_le: DEMAIN, rappel_heure: '09:00' }))
    await waitFor(() => expect(screen.queryByLabelText('Reporter au')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: /Reporter/ })).toBeInTheDocument()
    expect(screen.queryByTestId('erreur-outcome')).not.toBeInTheDocument()
  })

  it('« Annuler » referme le panneau ET efface le refus affiché', async () => {
    monter({ onReporter: vi.fn(() => Promise.reject(refus400({ etape: DEJA_TRAITEE }))) })
    ouvrirReporter()
    confirmer()
    await screen.findByTestId('erreur-outcome')
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(screen.queryByTestId('erreur-outcome')).not.toBeInTheDocument()
    // Rouvert : plus aucune trace du refus précédent.
    fireEvent.click(screen.getByRole('button', { name: /Reporter/ }))
    expect(screen.queryByTestId('erreur-outcome')).not.toBeInTheDocument()
  })
})

describe('SUIVI-REFUS — « Sauter » refusé par le serveur', () => {
  it('400 erreurs.etape : le panneau RESTE ouvert (note conservée) et le message exact est sous le geste', async () => {
    const onSauter = vi.fn(() => Promise.reject(refus400({ etape: DEJA_TRAITEE })))
    monter({ onSauter })
    ouvrirSauter('Client en congé')
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(DEJA_TRAITEE)
    expect(onSauter).toHaveBeenCalledWith(ETAPE_APPEL.id, 'Client en congé')
    // Panneau toujours là : phrase de suite, note saisie, bouton « Confirmer ».
    expect(screen.getByTestId('suite-sauter')).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/Note \(optionnelle\)/)).toHaveValue('Client en congé')
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeInTheDocument()
  })

  it('403 : le message de rôle est en clair sous le geste', async () => {
    monter({ onSauter: vi.fn(() => Promise.reject(refus(403, { detail: 'Interdit.' }))) })
    ouvrirSauter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(MESSAGE_ROLE)
  })

  it('erreur réseau : phrase claire sous le geste', async () => {
    monter({ onSauter: vi.fn(() => Promise.reject(new Error('Network Error'))) })
    ouvrirSauter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(MESSAGE_RESEAU)
  })

  it('500 : phrase claire sous le geste', async () => {
    monter({ onSauter: vi.fn(() => Promise.reject(refus(500, {}))) })
    ouvrirSauter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(MESSAGE_SERVEUR)
  })

  it('un 2e envoi efface le refus du 1er ; le succès referme le panneau', async () => {
    const onSauter = vi.fn()
      .mockRejectedValueOnce(refus400({ etape: DEJA_TRAITEE }))
      .mockResolvedValueOnce(undefined)
    monter({ onSauter })
    ouvrirSauter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(DEJA_TRAITEE)
    // Même garde que « Reporter » : un clic lancé pendant le rendu du refus
    // s'est perdu en CI (shard vitest 2, 27/10/2026) — on rejoue le clic tant
    // que le 2e envoi n'est pas parti.
    await waitFor(() => {
      confirmer()
      expect(onSauter).toHaveBeenCalledTimes(2)
    })
    await waitFor(() => expect(screen.queryByTestId('suite-sauter')).not.toBeInTheDocument())
    expect(screen.queryByTestId('erreur-outcome')).not.toBeInTheDocument()
  })

  // Avant, la ligne ne refermait pas elle-même le panneau « Sauter » : elle
  // comptait sur le parent (cockpit : ligne retirée ; suivi/fiche : relecture).
  // Sur une liste relue qui garde la touche `a_faire` (liste périmée), le
  // panneau restait alors ouvert avec « Confirmer » cliquable — comme « Reporter »
  // avant SUIVI-BLOCAGE. Les parents, eux, retirent/relisent toujours (cas
  // cockpit / suivi / fiche de leurs suites).
  it('succès : le panneau se referme et les gestes reviennent', async () => {
    const onSauter = vi.fn(() => Promise.resolve({}))
    monter({ onSauter })
    ouvrirSauter('Pas joignable')
    confirmer()
    await waitFor(() => expect(onSauter).toHaveBeenCalledWith(ETAPE_APPEL.id, 'Pas joignable'))
    await waitFor(() => expect(screen.queryByTestId('suite-sauter')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: /Sauter/ })).toBeInTheDocument()
    expect(screen.queryByTestId('erreur-outcome')).not.toBeInTheDocument()
  })

  it('un parent qui ne renvoie pas de promesse (retour vide) referme quand même le panneau', async () => {
    const onSauter = vi.fn()
    monter({ onSauter })
    ouvrirSauter()
    confirmer()
    await waitFor(() => expect(screen.queryByTestId('suite-sauter')).not.toBeInTheDocument())
    expect(onSauter).toHaveBeenCalledTimes(1)
  })
})

describe('SUIVI-REFUS — « Fait » et le raccourci d’issue', () => {
  it('« Fait » : une clé d’erreur inconnue n’est plus muette non plus (le parent ne double plus le refus par un toast)', async () => {
    const message = 'Nouveau refus du serveur.'
    const onFait = vi.fn(() => Promise.reject(refus400({ nouvelle_cle: message })))
    monter({ onFait })
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(message)
  })

  it('« Fait » : erreurs.etape (déjà traitée) reste affiché sous les réponses', async () => {
    const onFait = vi.fn(() => Promise.reject(refus400({ etape: DEJA_TRAITEE })))
    monter({ onFait })
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(DEJA_TRAITEE)
  })

  it('« Saisir l’issue de l’appel » n’hérite pas du refus d’un « Reporter » resté à l’écran', async () => {
    monter({
      onReporter: vi.fn(() => Promise.reject(refus400({ etape: DEJA_TRAITEE }))),
      panneauAppelInitial: true,
    })
    ouvrirReporter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(DEJA_TRAITEE)
    fireEvent.click(screen.getByRole('button', { name: /Saisir l’issue de l’appel/ }))
    // Le panneau « Fait » s'ouvre (ses réponses sont là) sans le refus périmé.
    expect(await screen.findByRole('button', { name: 'Client joint' })).toBeInTheDocument()
    expect(screen.queryByTestId('erreur-outcome')).not.toBeInTheDocument()
  })
})

describe('Prise en main — un appel noté depuis une touche message (D6)', () => {
  const ETAPE_MESSAGE = { ...ETAPE_APPEL, canal: 'whatsapp', message_ouvert_le: null }
  const repondre = () => fireEvent.click(screen.getByRole('button', { name: 'Pas de réponse' }))

  it('« Saisir l’issue de l’appel » : la réponse part comme un APPEL, sans exiger de message ouvert', async () => {
    const onFait = vi.fn(() => Promise.resolve())
    monter({ etape: ETAPE_MESSAGE, onFait, panneauAppelInitial: true })
    fireEvent.click(screen.getByRole('button', { name: /Saisir l’issue de l’appel/ }))
    repondre()
    confirmer()
    await waitFor(() => expect(onFait).toHaveBeenCalled())
    expect(onFait.mock.calls[0][1]).toMatchObject({ outcome: 'non_joint', canal_reel: 'appel' })
    expect(onFait.mock.calls[0][1]).not.toHaveProperty('body')
  })

  it('le bouton « Fait » ordinaire ne déclare aucun canal', async () => {
    const onFait = vi.fn(() => Promise.resolve())
    monter({ etape: { ...ETAPE_MESSAGE, message_ouvert_le: '2026-09-06T09:00:00+01:00' }, onFait })
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    repondre()
    confirmer()
    await waitFor(() => expect(onFait).toHaveBeenCalled())
    expect(onFait.mock.calls[0][1]).not.toHaveProperty('canal_reel')
  })
})

describe('Un refus nommé se place sous SON champ, avec le nom du champ, la saisie intacte', () => {
  const REFUS = 'Valeur refusée par le serveur.'
  const DECISION = exempleContrat('crm', 'relance_etape_v2', 'exemple_appel_decision').results[0]
  const champ = (libelle) => screen.getByLabelText(libelle)
  const cliquer = (nom) => fireEvent.click(screen.getByRole('button', { name: nom }))
  const saisir = (element, value) => fireEvent.change(element, { target: { value } })
  const rappel = () => {
    cliquer('Plus tard…')
    cliquer('À rappeler le…')
    saisir(champ('Rappeler le'), '2099-03-02')
    saisir(champ('Heure'), '15:30')
  }

  beforeEach(() => {
    crmApi.getMotifsPerte.mockResolvedValue({
      data: [{ id: 1, nom: 'Prix' }, { id: 2, nom: 'Numéro invalide', est_junk: true }],
    })
  })

  async function verifier({ testid, libelle, controles, valeur }) {
    const erreur = await screen.findByTestId(testid)
    expect(erreur).toHaveTextContent(`« ${libelle} » : `)
    expect(erreur.id).not.toBe('')
    for (const controle of controles()) {
      expect(controle).toHaveAttribute('aria-describedby', erreur.id)
    }
    if (valeur !== undefined) expect(controles()[0]).toHaveValue(valeur)
    if (testid !== 'erreur-outcome') {
      expect(screen.queryByTestId('erreur-outcome')).not.toBeInTheDocument()
    }
  }

  it.each([
    ['outcome', {
      saisie: () => cliquer('Client joint'), testid: 'erreur-outcome', libelle: 'Réponse',
      controles: () => [screen.getByRole('button', { name: 'Client joint' }).parentElement],
    }],
    ['rappel_le', {
      saisie: rappel, testid: 'erreur-rappel-le', libelle: 'Rappeler le',
      controles: () => [champ('Rappeler le')], valeur: '2099-03-02',
    }],
    ['rappel_heure', {
      saisie: rappel, testid: 'erreur-rappel-le', libelle: 'Heure',
      controles: () => [champ('Heure')], valeur: '15:30',
    }],
    ['raison_attente', {
      etape: { ...ETAPE_APPEL, lead_segment: 'industriel' },
      saisie: () => {
        cliquer('Plus tard…')
        cliquer("En attente d'un accord")
        saisir(champ('Rappeler le'), '2099-03-02')
        saisir(champ('Raison de l’attente'), 'financement')
      },
      testid: 'erreur-raison-attente', libelle: 'Raison de l’attente',
      controles: () => [champ('Raison de l’attente')], valeur: 'financement',
    }],
    ['frein_principal', {
      etape: DECISION,
      saisie: () => { cliquer('Client joint'); saisir(champ('Frein principal (obligatoire)'), 'prix') },
      testid: 'erreur-frein-principal', libelle: 'Frein principal',
      controles: () => [champ('Frein principal (obligatoire)')], valeur: 'prix',
    }],
    ['motif_refus', {
      saisie: async () => {
        cliquer('Client refuse')
        await screen.findByRole('option', { name: 'Prix' })
        saisir(champ('Motif du refus (facultatif)'), 'Prix')
      },
      testid: 'erreur-motif-refus', libelle: 'Motif du refus',
      controles: () => [champ('Motif du refus (facultatif)')], valeur: 'Prix',
    }],
    ['motif_perte', {
      etape: DECISION,
      saisie: async () => {
        cliquer('Classer la fiche')
        await screen.findByRole('option', { name: 'Prix' })
        saisir(champ('Motif de perte (obligatoire)'), 'Prix')
      },
      testid: 'erreur-motif-perte', libelle: 'Motif de perte',
      controles: () => [champ('Motif de perte (obligatoire)')], valeur: 'Prix',
    }],
    ['perdu_junk', {
      saisie: async () => {
        cliquer('Pas joint')
        cliquer('Numéro invalide')
        fireEvent.click(await screen.findByRole('checkbox', { name: /Marquer le lead perdu/ }))
      },
      testid: 'erreur-perdu-junk', libelle: 'Motif junk',
      controles: () => [champ('Motif junk'), screen.getByRole('checkbox', { name: /Marquer le lead perdu/ })],
      valeur: 'Numéro invalide',
    }],
    ['langue', {
      saisie: () => {
        cliquer('Client joint')
        fireEvent.click(screen.getByRole('checkbox', { name: /ne parle que darija/ }))
      },
      testid: 'erreur-langue', libelle: 'Langue du client',
      controles: () => [screen.getByRole('checkbox', { name: /ne parle que darija/ })],
    }],
  ])('« Fait » refusé sur %s', async (cle, cas) => {
    const onFait = vi.fn(() => Promise.reject(refus400({ [cle]: REFUS })))
    monter({ etape: cas.etape ?? ETAPE_APPEL, onFait })
    cliquer(/^Fait$/)
    await cas.saisie()
    confirmer()
    await verifier(cas)
  })

  // La forme EXACTE du serveur quand la date est illisible : le champ à la
  // racine, sans `erreurs` (`cadence_views`, rappel demandé depuis la touche).
  const DATE_INVALIDE = 'Date invalide (AAAA-MM-JJ attendu, heure HH:MM optionnelle).'

  async function faireRefuser(data, saisie = rappel) {
    monter({ onFait: vi.fn(() => Promise.reject(refus(400, data))) })
    cliquer(/^Fait$/)
    saisie()
    confirmer()
  }

  it.each([
    ['une chaîne', DATE_INVALIDE],
    ['une liste', [DATE_INVALIDE]],
  ])('un champ à la racine (%s) se place sous son champ', async (_forme, message) => {
    await faireRefuser({ rappel_le: message })
    await verifier({
      testid: 'erreur-rappel-le', libelle: 'Rappeler le',
      controles: () => [champ('Rappeler le')], valeur: '2099-03-02',
    })
    expect(screen.getByTestId('erreur-rappel-le')).toHaveTextContent(DATE_INVALIDE)
  })

  it('date ET heure refusées : les deux messages, chacun sous son nom', async () => {
    await faireRefuser({ erreurs: { rappel_le: 'Jour refusé.', rappel_heure: 'Horaire refusé.' } })
    const erreur = await screen.findByTestId('erreur-rappel-le')
    expect(erreur).toHaveTextContent('« Rappeler le » : Jour refusé.')
    expect(erreur).toHaveTextContent('« Heure » : Horaire refusé.')
  })

  it.each([
    ['sous « erreurs »', { erreurs: { rappel_le: REFUS, cle_future: 'Autre refus.' } }],
    ['à la racine', { rappel_le: REFUS, cle_future: 'Autre refus.' }],
  ])('champ connu et clé inconnue (%s) : rien n’est perdu', async (_forme, data) => {
    await faireRefuser(data)
    expect(await screen.findByTestId('erreur-rappel-le')).toHaveTextContent(REFUS)
    expect(screen.getByTestId('erreur-outcome')).toHaveTextContent('Autre refus.')
  })

  it('« Sauter » refusé sur un champ que son panneau ne montre pas : dit quand même', async () => {
    monter({ onSauter: vi.fn(() => Promise.reject(refus400({ rappel_le: REFUS }))) })
    ouvrirSauter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(REFUS)
  })

  it('« Reporter » refusé : le message est décrit par la date, qui reste', async () => {
    monter({ onReporter: vi.fn(() => Promise.reject(refus400({ rappel_le: REFUS }))) })
    ouvrirReporter()
    confirmer()
    await verifier({
      testid: 'erreur-report-date', libelle: 'Reporter au',
      controles: () => [champ('Reporter au')], valeur: DEMAIN,
    })
  })

  async function deleguer(erreurs) {
    crmApi.apercuDelegation.mockResolvedValue({
      data: { dossiers: 2, etapes_ouvertes: 2, etapes_en_retard: 0, vers_nom: 'collegue_test' },
    })
    crmApi.deleguerDossiers.mockRejectedValue(refus(409, erreurs))
    render(<DelegationDialog open onOpenChange={() => {}} />)
    await screen.findByRole('option', { name: 'collegue_test' })
    saisir(champ('Collègue'), '7')
    await screen.findByTestId('delegation-apercu')
    fireEvent.click(screen.getByRole('checkbox'))
    cliquer('Déléguer')
  }

  it.each([
    ['vers', 'Collègue', () => champ('Collègue')],
    ['de', 'Fiches à confier', () => champ('Collègue')],
    ['prevenir_clients', 'Étape de passation', () => screen.getByRole('checkbox')],
  ])('« Déléguer » refusé sur %s', async (cle, libelle, controle) => {
    await deleguer({ [cle]: [REFUS], detail: REFUS })
    const erreur = await screen.findByRole('alert')
    expect(erreur).toHaveTextContent(`« ${libelle} » : ${REFUS}`)
    expect(controle()).toHaveAttribute('aria-describedby', erreur.id)
    expect(champ('Collègue')).toHaveValue('7')
    expect(screen.getByRole('checkbox')).toBeChecked()
    expect(screen.getAllByRole('alert')).toHaveLength(1)
  })

  it('« Étape de passation » : le refus s’efface quand on change la case', async () => {
    await deleguer({ prevenir_clients: [REFUS] })
    await screen.findByRole('alert')
    fireEvent.click(screen.getByRole('checkbox'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox')).not.toHaveAttribute('aria-describedby')
  })

  it('« Déléguer » refusé sur une clé inconnue : le message s’affiche', async () => {
    await deleguer({ cle_future: ['Autre refus.'] })
    expect(await screen.findByRole('alert')).toHaveTextContent('Autre refus.')
  })

  it('« Déléguer » refusé sur un champ et une clé inconnue : les deux s’affichent', async () => {
    await deleguer({ vers: [REFUS], cle_future: ['Autre refus.'] })
    await screen.findByText('Autre refus.')
    expect(screen.getAllByRole('alert').map((a) => a.textContent))
      .toEqual([`« Collègue » : ${REFUS}`, 'Autre refus.'])
  })
})
