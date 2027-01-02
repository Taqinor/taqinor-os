// CKP4/CKP6 (fondateur 2026-09-10) — un canal APPEL clôturé « Fait » exige
// TOUJOURS une issue (Joint/Pas de réponse existantes + Répondeur/Occupé
// ajoutées) ; un 400 `{erreurs: {outcome}}` s'affiche SOUS le contrôle ; le
// message de confirmation vient de LA RÉPONSE serveur, jamais calculé ici ;
// les badges « Sautée · qui · quand » et « Annulée (moteur) · motif » ne se
// confondent jamais (vérité des sautées, CKP1). Étape de départ = le premier
// résultat du contrat COMMITTÉ `relance_etape_v2.json` (canal appel) —
// jamais un objet retapé à la main.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import RelanceEtapeRow from './RelanceEtapeRow'
import crmApi from '../../../api/crmApi'
import { typeEtape } from './parcours'

vi.mock('../../../lib/toast', () => ({ toastInfo: vi.fn() }))
import { toastInfo } from '../../../lib/toast'

// La saisie « Fait » est gardée dans la session : chaque test repart à vide.
afterEach(() => window.sessionStorage.clear())

// Une réponse rangée derrière un groupe (« Pas joint », « Plus tard… ») ou derrière
// « Autre réponse » : on ouvre d'abord son groupe, puis on clique la réponse.
function cliquerDans(groupe, nom) {
  fireEvent.click(screen.getByRole('button', { name: groupe }))
  fireEvent.click(screen.getByRole('button', { name: nom }))
}

// 17/11/2026 — « Ne plus me contacter » : la case « Le client me l’a demandé
// lui-même » doit être cochée avant « Confirmer ».
function cocherDemandeClient() {
  fireEvent.click(within(screen.getByTestId('confirmation-reponse')).getByRole('checkbox'))
}

// CAD10 — la liste des motifs de perte (Paramètres → CRM), lue au premier
// refus choisi. Forme du `MotifPerteSerializer` (id, nom, archived, est_junk).
vi.mock('../../../api/crmApi', () => ({
  default: {
    getMotifsPerte: vi.fn(() => Promise.resolve({
      data: [
        { id: 1, nom: 'Prix', archived: false, est_junk: false },
        { id: 2, nom: 'Numéro invalide', archived: false, est_junk: true },
        { id: 3, nom: 'Ancien motif', archived: true, est_junk: false },
      ],
    })),
  },
}))

const ETAPE_APPEL = exempleContrat('crm', 'relance_etape_v2').results[0]

afterEach(() => { cleanup(); vi.clearAllMocks() })

function noop() {}

describe('CKP4 RelanceEtapeRow — issue obligatoire sur un appel', () => {
  it('un canal appel propose « Client joint » et « Pas joint », qui range Pas de réponse, Répondeur, Occupé', () => {
    render(
      <RelanceEtapeRow etape={ETAPE_APPEL} onFait={noop} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    expect(screen.getByRole('button', { name: 'Client joint' })).toBeInTheDocument()
    // Au premier regard : ni Répondeur ni Occupé — ils sont derrière « Pas joint ».
    expect(screen.queryByRole('button', { name: 'Répondeur' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Occupé' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Pas joint' }))
    expect(screen.getByRole('button', { name: 'Pas de réponse' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Répondeur' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Occupé' })).toBeInTheDocument()
  })

  it('Confirmer reste désactivé tant qu\'aucune issue n\'est choisie (obligatoire)', () => {
    render(
      <RelanceEtapeRow etape={ETAPE_APPEL} onFait={noop} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled()
  })

  it('« Répondeur » envoie l’issue SERVEUR non_joint avec sa précision en note (réconciliation CKP2↔CKP4 : le serveur ne connaît que LeadActivity.OUTCOMES)', async () => {
    const onFait = vi.fn(() => Promise.resolve({}))
    render(
      <RelanceEtapeRow etape={ETAPE_APPEL} onFait={onFait} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    cliquerDans('Pas joint', 'Répondeur')
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(
      ETAPE_APPEL.id, { outcome: 'non_joint', note: 'Répondeur' }))
  })

  // CAD13 — la précision n'est plus effacée par la note tapée : elle l'ouvre.
  it('« Répondeur » + note tapée : la note finale COMMENCE par la précision', async () => {
    const onFait = vi.fn(() => Promise.resolve({}))
    render(
      <RelanceEtapeRow etape={ETAPE_APPEL} onFait={onFait} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    cliquerDans('Pas joint', 'Répondeur')
    fireEvent.change(screen.getByPlaceholderText('Note (optionnelle)'),
      { target: { value: '  sonne dans le vide, à retenter le soir  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalled())
    const { note } = onFait.mock.calls[0][1]
    expect(note.startsWith('Répondeur')).toBe(true)
    expect(note).toBe('Répondeur — sonne dans le vide, à retenter le soir')
    expect(onFait.mock.calls[0][1].outcome).toBe('non_joint')
  })

  it('une note tapée sans précision part telle quelle', async () => {
    const onFait = vi.fn(() => Promise.resolve({}))
    render(
      <RelanceEtapeRow etape={ETAPE_APPEL} onFait={onFait} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    cliquerDans('Pas joint', 'Pas de réponse')
    fireEvent.change(screen.getByPlaceholderText('Note (optionnelle)'),
      { target: { value: 'rappel prévu jeudi' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(
      ETAPE_APPEL.id, { outcome: 'non_joint', note: 'rappel prévu jeudi' }))
  })

  it('une réponse 400 {erreurs: {outcome}} s\'affiche SOUS le contrôle, jamais un toast générique', async () => {
    const erreur = {
      response: { status: 400, data: { erreurs: { outcome: 'Une issue est requise pour un appel.' } } },
    }
    const onFait = vi.fn(() => Promise.reject(erreur))
    render(
      <RelanceEtapeRow etape={ETAPE_APPEL} onFait={onFait} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    expect(await screen.findByTestId('erreur-outcome'))
      .toHaveTextContent('Une issue est requise pour un appel.')
    expect(toastInfo).not.toHaveBeenCalled()
  })

  it('le message de confirmation vient de la RÉPONSE serveur (prochaine_touche.due_at), jamais calculé localement', async () => {
    const onFait = vi.fn(() => Promise.resolve({
      prochaine_touche: { due_at: new Date(Date.now() + 2 * 864e5).toISOString(), canal: 'appel' },
    }))
    render(
      <RelanceEtapeRow etape={ETAPE_APPEL} onFait={onFait} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    cliquerDans('Pas joint', 'Pas de réponse')
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(toastInfo).toHaveBeenCalled())
    expect(toastInfo.mock.calls[0][0]).toMatch(/Prochain appel programmé le/)
  })

  it.each([
    ['un appel', { canal: 'appel' }, 'Appel'],
    ['une étape nommée', { canal: 'appel', cle: 'devis', libelle: 'Préparer et envoyer le devis' }, 'Préparer et envoyer le devis'],
  ])('une échéance PASSÉE servie pour %s est dite en retard, jamais « programmée »', async (_nom, touche, nom) => {
    const passee = new Date(Date.now() - 36 * 864e5)
    const onFait = vi.fn(() => Promise.resolve({ prochaine_touche: { due_at: passee.toISOString(), ...touche } }))
    render(<RelanceEtapeRow etape={ETAPE_APPEL} onFait={onFait} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />)
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    cliquerDans('Pas joint', 'Pas de réponse')
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(toastInfo).toHaveBeenCalled())
    const dit = toastInfo.mock.calls[0][0]
    expect(dit).toContain(`Étape suivante déjà en retard : « ${nom} », prévue le `)
    expect(dit).toMatch(/\(il y a 36 jours\)\.$/)
    expect(dit).not.toMatch(/programmé|pour le/)
  })

  it('une échéance de l’instant même n’est ni « programmée » ni « en retard » : à faire dès maintenant', async () => {
    const onFait = vi.fn(() => Promise.resolve({ prochaine_touche: { due_at: new Date().toISOString(), canal: 'appel' } }))
    render(<RelanceEtapeRow etape={ETAPE_APPEL} onFait={onFait} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />)
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    cliquerDans('Pas joint', 'Pas de réponse')
    await new Promise((r) => { setTimeout(r, 5) })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(toastInfo).toHaveBeenCalledWith('Étape suivante : « Appel », à faire dès maintenant.'))
  })

  it('sans prochaine_touche dans la réponse (dernière touche, cadence arrêtée) : aucun message inventé', async () => {
    const onFait = vi.fn(() => Promise.resolve({}))
    render(
      <RelanceEtapeRow etape={ETAPE_APPEL} onFait={onFait} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalled())
    expect(toastInfo).not.toHaveBeenCalled()
  })
})

describe('CKP1/CKP4 RelanceEtapeRow — badges honnêtes (sautée ≠ annulée)', () => {
  it('« sautee » affiche « Sautée · qui · HH:MM » (auteur ET heure visibles)', () => {
    const etape = {
      ...ETAPE_APPEL, statut: 'sautee', traite_par_nom: 'Commerciale Test', traite_le: '2026-09-10T09:05:00Z',
    }
    render(
      <RelanceEtapeRow etape={etape} onFait={noop} onSauter={noop} onReporter={noop}
        onOuvrirMessage={noop} showStatut readOnly />,
    )
    expect(screen.getByText(/^Sautée · Commerciale Test · \d{2}:\d{2}$/)).toBeInTheDocument()
  })

  it('« annulee » affiche « Annulée automatiquement · motif », jamais un auteur', () => {
    const etape = { ...ETAPE_APPEL, statut: 'annulee', note: 'devis accepté', traite_par_nom: '' }
    render(
      <RelanceEtapeRow etape={etape} onFait={noop} onSauter={noop} onReporter={noop}
        onOuvrirMessage={noop} showStatut readOnly />,
    )
    expect(screen.getByText('Annulée automatiquement · devis accepté')).toBeInTheDocument()
    expect(screen.queryByText(/Sautée/)).not.toBeInTheDocument()
  })
})

// CAD5 — « Ne plus me contacter » sur TOUTES les cadences. Les deux touches du
// contrat committé `relance_etape_v2.json` servent de départ : la première est
// un appel de prise de contact, la seconde un WhatsApp du suivi de proposition.
const ETAPE_APRES_DEVIS = exempleContrat('crm', 'relance_etape_v2').results[1]

// CAD16 — sur le DERNIER réveil (rang 2, J60), « Pas de réponse » ne promet
// plus un réveil suivant qui n'existe pas. L'état « dernier réveil » est une
// variante COMMITTÉE du contrat (même forme), affirmée par le test back.
describe('CAD16 RelanceEtapeRow — le dernier réveil annonce la fin', () => {
  const [DERNIER_REVEIL] = exempleContrat(
    'crm', 'relance_etape_v2', 'exemple_dernier_reveil').results

  it('rang 2 de la cadence réveil : « Pas de réponse » affiche la phrase de fin', () => {
    expect(DERNIER_REVEIL.cadence).toBe('reveil')
    expect(DERNIER_REVEIL.ordre).toBe(2)
    ouvrirFait(DERNIER_REVEIL)
    // Touche message de réveil : « Pas de réponse » est seule de son groupe — pastille ordinaire.
    fireEvent.click(screen.getByRole('button', { name: 'Pas de réponse' }))
    const suite = screen.getByTestId('suite-reponse')
    expect(suite).toHaveTextContent(
      'C’était le dernier réveil : plus aucune relance n’est programmée, le dossier reste au Froid.')
    expect(suite).not.toHaveTextContent(/réveil suivant/)
    expect(suite).not.toHaveTextContent(/étape suivante est programmée/)
  })

  // SUIVI E17 (30/09/2026) — la date choisie sur le dernier réveil n'est plus perdue : la
  // touche est close et « Rappeler le client — rappel convenu » est posée à cette date.
  it('« À rappeler le… » sur le dernier réveil annonce le rappel convenu posé à la date', () => {
    ouvrirFait(DERNIER_REVEIL)
    cliquerDans('Plus tard…', 'À rappeler le…')
    expect(screen.getByTestId('suite-reponse')).toHaveTextContent(/rappel convenu/)
    expect(screen.getByTestId('suite-reponse'))
      .not.toHaveTextContent(/n’est reportée sur aucune relance/)
  })
})

// CAD44 — agir en avance : sur une touche À VENIR, Appeler/WhatsApp/Reporter
// sont ouverts (et le coaching de l'appel), « Fait »/« Sauter » verrouillés.
describe('CAD44 RelanceEtapeRow — agir en avance', () => {
  it('enAvance : les trois gestes présents, « Fait » et « Sauter » absents', () => {
    render(
      <RelanceEtapeRow etape={ETAPE_APPEL} onFait={noop} onSauter={noop} onReporter={noop}
        onOuvrirMessage={noop} enAvance />,
    )
    expect(screen.getByRole('button', { name: /Appeler/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /WhatsApp/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Reporter/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Fait$/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Sauter/ })).not.toBeInTheDocument()
    expect(screen.getByTestId('touche-en-avance')).toHaveTextContent(/s’ouvrira à son échéance/)
  })

  it('enAvance : « Reporter » s’ouvre et reporte la touche', async () => {
    const onReporter = vi.fn(() => Promise.resolve({}))
    render(
      <RelanceEtapeRow etape={ETAPE_APPEL} onFait={noop} onSauter={noop} onReporter={onReporter}
        onOuvrirMessage={noop} enAvance />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Reporter/ }))
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: '2099-03-02' } })
    fireEvent.click(screen.getByRole('button', { name: 'Décaler ce rappel' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onReporter).toHaveBeenCalledWith(
      ETAPE_APPEL.id, { rappel_le: '2099-03-02', rappel_heure: '09:00' }))
  })

  it('L5S-265 : « Reporter » a un champ de note, envoyé avec la date, puis relu sur la ligne', async () => {
    const onReporter = vi.fn(() => Promise.resolve({}))
    const { rerender } = render(
      <RelanceEtapeRow etape={ETAPE_APPEL} onFait={noop} onSauter={noop} onReporter={onReporter}
        onOuvrirMessage={noop} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Reporter/ }))
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: '2099-03-02' } })
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: '  Rentre de voyage le 2  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Décaler ce rappel' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onReporter).toHaveBeenCalledWith(
      ETAPE_APPEL.id, { rappel_le: '2099-03-02', rappel_heure: '09:00', note: 'Rentre de voyage le 2' }))
    // Le serveur rend la note sur l'étape : la frise de la fiche la montre (la file la montre sous la
    // ligne dépliée, `LigneDepliee`).
    rerender(
      <RelanceEtapeRow etape={{ ...ETAPE_APPEL, note: 'Rentre de voyage le 2' }} onFait={noop} onSauter={noop}
        onReporter={onReporter} onOuvrirMessage={noop} showStatut />,
    )
    expect(screen.getByText('Rentre de voyage le 2')).toBeInTheDocument()
  })

  it('L5S-265 : sans note écrite, aucune clé `note` n’est envoyée', async () => {
    const onReporter = vi.fn(() => Promise.resolve({}))
    render(
      <RelanceEtapeRow etape={ETAPE_APPEL} onFait={noop} onSauter={noop} onReporter={onReporter}
        onOuvrirMessage={noop} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Reporter/ }))
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: '2099-03-02' } })
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Décaler ce rappel' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onReporter).toHaveBeenCalledWith(
      ETAPE_APPEL.id, { rappel_le: '2099-03-02', rappel_heure: '09:00' }))
  })

  it('le coaching « Proposer la visite » reste proposé sur une touche après-devis à venir', () => {
    render(
      <RelanceEtapeRow etape={{ ...ETAPE_APRES_DEVIS, message_ouvert_le: null }}
        onFait={noop} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} enAvance />,
    )
    expect(screen.getByTestId('panneau-proposer-visite')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Fait$/ })).not.toBeInTheDocument()
  })

  // T5-02 — visite planifiée ou faite (clé SERVIE, aucune règle d'écran) : le
  // coaching « Proposer la visite » disparaît ; le texte ne la propose plus non plus.
  it('T5-02 — plus de « Proposer la visite » quand le serveur dit la visite planifiée ou faite', () => {
    const [debrief] = exempleContrat('crm', 'relance_etape_v2', 'exemple_debrief_visite').results
    expect(ETAPE_APRES_DEVIS.lead_visite_prevue_ou_faite).toBe(false)
    expect(debrief.lead_visite_prevue_ou_faite).toBe(true)
    for (const etape of [debrief, { ...ETAPE_APRES_DEVIS, lead_visite_prevue_ou_faite: true }]) {
      const { unmount } = render(
        <RelanceEtapeRow etape={etape} onFait={noop} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />,
      )
      expect(screen.queryByTestId('panneau-proposer-visite')).not.toBeInTheDocument()
      expect(screen.queryByText("Client d'accord → Planifier la visite")).not.toBeInTheDocument()
      unmount()
    }
  })

  // SUIVI-BLOCAGE (30/09/2026) — le verrou protège un geste NON fait : un
  // message déjà ouvert depuis l'ERP (trace serveur RLC3) sur une touche à
  // venir A eu lieu — « Fait » s'ouvre, avec la mention « traitée en avance ».
  it('touche message à venir MAIS déjà ouverte depuis l’ERP : « Fait » disponible', () => {
    expect(ETAPE_APRES_DEVIS.message_ouvert_le).toBeTruthy()
    render(
      <RelanceEtapeRow etape={ETAPE_APRES_DEVIS} onFait={noop} onSauter={noop} onReporter={noop}
        onOuvrirMessage={noop} enAvance />,
    )
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    expect(screen.getByTestId('reponse-en-avance')).toHaveTextContent(/traitée en avance/)
    // « Sauter » reste verrouillé : on ne saute pas une touche à venir.
    expect(screen.queryByRole('button', { name: /Sauter/ })).not.toBeInTheDocument()
  })
})

// CAD46 — « Reporter au » et « À rappeler le… » déplacent TOUT le plan : la
// même phrase le dit sous les deux champs.
describe('CAD46 RelanceEtapeRow — le report fait glisser tout le suivi', () => {
  const GLISSEMENT = 'Le reste du suivi glisse du même nombre de jours.'

  it('la phrase est présente sous « Reporter au »', () => {
    render(
      <RelanceEtapeRow etape={ETAPE_APPEL} onFait={noop} onSauter={noop} onReporter={noop}
        onOuvrirMessage={noop} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Reporter/ }))
    expect(screen.getByLabelText('Reporter au')).toBeInTheDocument()
    expect(screen.getByTestId('glissement-plan')).toHaveTextContent(GLISSEMENT)
  })

  it('la phrase est présente sous « À rappeler le… »', () => {
    ouvrirFait(ETAPE_APPEL)
    cliquerDans('Plus tard…', 'À rappeler le…')
    expect(screen.getByLabelText('Rappeler le')).toBeInTheDocument()
    expect(screen.getByTestId('glissement-plan')).toHaveTextContent(GLISSEMENT)
  })

  it('« Plus tard » (la veille) garde SA suite, sans cette phrase', () => {
    ouvrirFait(ETAPE_APPEL)
    cliquerDans('Plus tard…', 'Plus tard — pas maintenant')
    expect(screen.queryByTestId('glissement-plan')).not.toBeInTheDocument()
  })
})

// CAD84 — « message ouvert ? » ne présume plus le canal suggéré : le
// libellé est neutre (appeler à la place est normal).
describe('CAD84 RelanceEtapeRow — une question qui ne présume pas le canal', () => {
  it('message non ouvert : le libellé neutre est rendu', () => {
    ouvrirFait({ ...ETAPE_APRES_DEVIS, message_ouvert_le: null })
    const question = screen.getByTestId('confirmer-sans-ouverture')
    expect(question).toHaveTextContent(
      'Vous n’avez pas ouvert de message WhatsApp pour cette étape — c’est normal si vous avez appelé à la place.')
    expect(question).not.toHaveTextContent(/marquer faite sans avoir ouvert/)
  })

  it('message ouvert : aucune question', () => {
    ouvrirFait(ETAPE_APRES_DEVIS)
    expect(screen.queryByTestId('confirmer-sans-ouverture')).not.toBeInTheDocument()
  })
})

// CAD97 — cadence générique : « Fait — passer à la suite » n'annonce plus
// « demain » à tort. État committé `exemple_generique` (même forme) : un
// barreau du gabarit, puis une étape posée par le filet.
describe('CAD97 RelanceEtapeRow — « Fait — passer à la suite » sur la générique', () => {
  const [BARREAU, FILET] = exempleContrat('crm', 'relance_etape_v2', 'exemple_generique').results

  it('barreau générique → la touche suivante « à son délai », jamais « demain »', () => {
    ouvrirFait(BARREAU)
    fireEvent.click(screen.getByRole('button', { name: 'Fait — passer à la suite' }))
    const suite = screen.getByTestId('suite-reponse')
    expect(suite).toHaveTextContent(/à son délai/)
    expect(suite).not.toHaveTextContent(/demain/)
  })

  it('étape de filet → la suite est posée « demain »', () => {
    // SUIVI-PARCOURS — l'exemple `exemple_generique.results[1]` est l'étape
    // « Décider la suite » : sa réponse « passer à la suite » s'appelle
    // « Le client revient — reprendre » (table du parcours), même issue vide.
    ouvrirFait(FILET)
    fireEvent.click(screen.getByRole('button', { name: 'Le client revient — reprendre' }))
    const suite = screen.getByTestId('suite-reponse')
    expect(suite).toHaveTextContent(/demain/)
    expect(suite).not.toHaveTextContent(/à son délai/)
  })
})

// CAD47 — « Sauter » dit ce qu'il fait : la cadence continue, la touche
// suivante est programmée (phrase du serveur, `etape.suites.sauter`).
describe('CAD47 RelanceEtapeRow — « Sauter » dit ce qu’il fait', () => {
  function ouvrirSauter(etape) {
    render(
      <RelanceEtapeRow etape={etape} onFait={noop} onSauter={noop} onReporter={noop}
        onOuvrirMessage={noop} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Sauter/ }))
  }

  it('la phrase « la cadence continue — la touche suivante sera programmée » est dans le panneau', () => {
    ouvrirSauter(ETAPE_APPEL)
    expect(ETAPE_APPEL.suites.sauter).toEqual(['touche_suivante'])
    expect(screen.getByTestId('suite-sauter')).toHaveTextContent(
      'Le suivi continue : son étape suivante est programmée à son délai prévu.')
  })

  it('sur le DERNIER réveil, le panneau dit la vérité : plus aucune relance', () => {
    const [dernier] = exempleContrat('crm', 'relance_etape_v2', 'exemple_dernier_reveil').results
    ouvrirSauter(dernier)
    expect(screen.getByTestId('suite-sauter')).toHaveTextContent(/dernier réveil/)
    expect(screen.getByTestId('suite-sauter')).not.toHaveTextContent(/Le suivi continue/)
  })
})

// CAD12 — « Le client accepte » sans quitter la touche : un LIEN vers la fiche
// du devis rattaché (jamais une action de statut depuis le CRM, règle #4).
describe('CAD12 RelanceEtapeRow — le client accepte', () => {
  it('sur une touche après-devis portant un devis, le lien pointe vers la fiche de CE devis', () => {
    ouvrirFait(ETAPE_APRES_DEVIS)
    const lien = screen.getByRole('link', { name: /Marquer le devis .* accepté/ })
    expect(ETAPE_APRES_DEVIS.devis).toBeTruthy()
    expect(lien).toHaveAttribute('href', `/ventes/devis?devis=${ETAPE_APRES_DEVIS.devis}`)
    expect(lien).toHaveTextContent(ETAPE_APRES_DEVIS.devis_reference)
  })

  it('le clic passe par la navigation de l’application quand elle est fournie', () => {
    const navigate = vi.fn()
    ouvrirFait(ETAPE_APRES_DEVIS, { navigate })
    fireEvent.click(screen.getByRole('link', { name: /Marquer le devis .* accepté/ }))
    expect(navigate).toHaveBeenCalledWith(`/ventes/devis?devis=${ETAPE_APRES_DEVIS.devis}`)
  })

  it('sans devis dans l’ERP, l’aide d’origine reste (aucun lien inventé)', () => {
    ouvrirFait({ ...ETAPE_APRES_DEVIS, devis: null, devis_reference: '' })
    expect(screen.queryByRole('link', { name: /Marquer le devis/ })).not.toBeInTheDocument()
    expect(screen.getByText(/Marquez le devis accepté dans Ventes/)).toBeInTheDocument()
  })
})

// CAD4 — « Client joint » est LE mot des trois cadences : une seule issue
// serveur (`joint`), jamais une seconde étiquette pour le même effet moteur.
describe('CAD4 RelanceEtapeRow — un seul mot pour « je l’ai eu »', () => {
  const ETAPE_REVEIL = { ...ETAPE_APPEL, cadence: 'reveil', ordre: 1, libelle: 'Réveil J30' }

  // SUIVI-PARCOURS (30/09/2026) — sur une touche MESSAGE (l'exemple du suivi
  // de proposition est un WhatsApp), le mot est « Le client a répondu » :
  // même issue serveur `joint`, la suite dit alors « l'appeler ».
  it.each([
    ['prise de contact', ETAPE_APPEL, 'Client joint'],
    ['suivi de proposition', ETAPE_APRES_DEVIS, 'Le client a répondu'],
    ['réveil', ETAPE_REVEIL, 'Client joint'],
  ])('%s : « Client joint » envoie l’issue `joint`, aucune seconde étiquette', async (_nom, etape, libelle) => {
    const onFait = vi.fn(() => Promise.resolve({}))
    render(
      <RelanceEtapeRow etape={etape} onFait={onFait} onSauter={noop} onReporter={noop}
        onOuvrirMessage={noop} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    // L'ancienne seconde étiquette (écrite en motif : le mot lui-même ne doit
    // plus apparaître dans ce dossier, hors historique).
    expect(screen.queryByRole('button', { name: /^Int.ress.$/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: libelle }))
    // Touche message du suivi : la confirmation « sans ouverture » n'est pas
    // demandée (message ouvert dans le contrat) — le geste part directement.
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(
      etape.id, expect.objectContaining({ outcome: 'joint' })))
  })
})

function ouvrirFait(etape, props = {}) {
  render(
    <RelanceEtapeRow etape={etape} onFait={noop} onSauter={noop} onReporter={noop}
      onOuvrirMessage={noop} {...props} />,
  )
  fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
}

describe('CAD5 RelanceEtapeRow — « Ne plus me contacter »', () => {
  it('la réponse est proposée sur une touche de prise de contact ET sur le suivi de proposition', () => {
    ouvrirFait(ETAPE_APPEL)
    expect(screen.queryByRole('button', { name: 'Ne plus me contacter' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Autre réponse' }))
    expect(screen.getByRole('button', { name: 'Ne plus me contacter' })).toBeInTheDocument()
    cleanup()
    ouvrirFait(ETAPE_APRES_DEVIS)
    fireEvent.click(screen.getByRole('button', { name: 'Autre réponse' }))
    expect(screen.getByRole('button', { name: 'Ne plus me contacter' })).toBeInTheDocument()
  })

  it('envoie la CLÉ de réponse (jamais une issue inventée côté écran)', async () => {
    const onFait = vi.fn(() => Promise.resolve({ prochaine_touche: null }))
    ouvrirFait(ETAPE_APPEL, { onFait })
    cliquerDans('Autre réponse', 'Ne plus me contacter')
    expect(screen.getByTestId('suite-reponse')).toHaveTextContent(/sans étape de décision/)
    cocherDemandeClient()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(
      ETAPE_APPEL.id, { reponse: 'ne_plus_contacter' }))
  })

  it('propose ensuite l’accusé « stop_contact » dans la modale d’aperçu (jamais envoyé seul)', async () => {
    const onFait = vi.fn(() => Promise.resolve({ prochaine_touche: null }))
    const onOuvrirMessage = vi.fn()
    ouvrirFait(ETAPE_APPEL, { onFait, onOuvrirMessage })
    cliquerDans('Autre réponse', 'Ne plus me contacter')
    cocherDemandeClient()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onOuvrirMessage).toHaveBeenCalledWith(
      { ...ETAPE_APPEL, message_cle: 'stop_contact' }))
  })

  it('un refus serveur {erreurs: {reponse}} s’affiche SOUS les réponses', async () => {
    const erreur = {
      response: { status: 400, data: { erreurs: { reponse: 'Cette touche est déjà traitée.' } } },
    }
    const onFait = vi.fn(() => Promise.reject(erreur))
    ouvrirFait(ETAPE_APPEL, { onFait })
    cliquerDans('Autre réponse', 'Ne plus me contacter')
    cocherDemandeClient()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    expect(await screen.findByTestId('erreur-outcome'))
      .toHaveTextContent('Cette touche est déjà traitée.')
  })
})

// CAD6 — « Plus tard — pas maintenant » : date convenue obligatoire, la CLÉ
// part (jamais l'issue), puis le texte `rappel_plus_tard` est PROPOSÉ.
describe('CAD6 RelanceEtapeRow — « Plus tard — pas maintenant »', () => {
  afterEach(() => { vi.useRealTimers() })

  it('est proposée sur la prise de contact ET le suivi de proposition', () => {
    ouvrirFait(ETAPE_APPEL)
    expect(screen.queryByRole('button', { name: 'Plus tard — pas maintenant' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Plus tard…' }))
    expect(screen.getByRole('button', { name: 'Plus tard — pas maintenant' })).toBeInTheDocument()
    cleanup()
    ouvrirFait(ETAPE_APRES_DEVIS)
    fireEvent.click(screen.getByRole('button', { name: 'Plus tard…' }))
    expect(screen.getByRole('button', { name: 'Plus tard — pas maintenant' })).toBeInTheDocument()
  })

  it('exige la date convenue puis envoie {reponse, rappel_le} et propose le texte', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-23T09:00:00Z'))
    const onFait = vi.fn(() => Promise.resolve({ prochaine_touche: null }))
    const onOuvrirMessage = vi.fn()
    ouvrirFait(ETAPE_APPEL, { onFait, onOuvrirMessage })
    cliquerDans('Plus tard…', 'Plus tard — pas maintenant')
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Rappeler le'), { target: { value: '2026-10-14' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(
      ETAPE_APPEL.id, { reponse: 'plus_tard', rappel_le: '2026-10-14' }))
    await waitFor(() => expect(onOuvrirMessage).toHaveBeenCalledWith(
      { ...ETAPE_APPEL, message_cle: 'rappel_plus_tard' }))
  })
})

// CAD7 — « Question de prix » : sur toute étape où le client répond (table
// 2.0, L5S-077), toujours derrière « Autre réponse », jamais sur une tâche ;
// la CLÉ part, et aucun texte n'est proposé (l'offre du fondateur attend sa
// décision).
describe('CAD7 RelanceEtapeRow — « Question de prix — veut négocier »', () => {
  it('existe sur la prise de contact comme sur le suivi de proposition, derrière « Autre réponse »', () => {
    for (const etape of [ETAPE_APPEL, ETAPE_APRES_DEVIS]) {
      ouvrirFait(etape)
      expect(screen.queryByRole('button', { name: 'Question de prix — veut négocier' }))
        .not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Autre réponse' }))
      expect(screen.getByRole('button', { name: 'Question de prix — veut négocier' }))
        .toBeInTheDocument()
      cleanup()
    }
  })

  it('n’existe pas sur une tâche sans client au bout du fil', () => {
    ouvrirFait({
      ...ETAPE_APPEL, cle: 'devis', cadence: 'generique',
      libelle: 'Préparer et envoyer le devis (ou fixer un rappel)',
    })
    expect(screen.queryByRole('button', { name: 'Autre réponse' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Question de prix — veut négocier' }))
      .not.toBeInTheDocument()
  })

  it('envoie la clé et ne propose AUCUN message', async () => {
    const onFait = vi.fn(() => Promise.resolve({ prochaine_touche: null }))
    const onOuvrirMessage = vi.fn()
    ouvrirFait(ETAPE_APRES_DEVIS, { onFait, onOuvrirMessage })
    cliquerDans('Autre réponse', 'Question de prix — veut négocier')
    expect(screen.getByTestId('suite-reponse')).toHaveTextContent(/aucun message ne part/)
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(
      ETAPE_APRES_DEVIS.id, { reponse: 'question_prix' }))
    expect(onOuvrirMessage).not.toHaveBeenCalled()
  })
})

// CAD8 — « Demande un devis modifié » : atteignable sur toute touche du
// suivi de proposition (plus seulement après une visite).
describe('CAD8 RelanceEtapeRow — « Demande un devis modifié »', () => {
  it('est proposée sur le suivi de proposition, jamais en prise de contact', () => {
    ouvrirFait(ETAPE_APPEL)
    fireEvent.click(screen.getByRole('button', { name: 'Autre réponse' }))
    expect(screen.queryByRole('button', { name: 'Demande un devis modifié' }))
      .not.toBeInTheDocument()
    cleanup()
    ouvrirFait(ETAPE_APRES_DEVIS)
    fireEvent.click(screen.getByRole('button', { name: 'Autre réponse' }))
    expect(screen.getByRole('button', { name: 'Demande un devis modifié' })).toBeInTheDocument()
  })

  it('envoie la clé de réponse', async () => {
    const onFait = vi.fn(() => Promise.resolve({ prochaine_touche: null }))
    ouvrirFait(ETAPE_APRES_DEVIS, { onFait })
    cliquerDans('Autre réponse', 'Demande un devis modifié')
    expect(screen.getByTestId('suite-reponse')).toHaveTextContent(/Préparer le devis modifié/)
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(
      ETAPE_APRES_DEVIS.id, { reponse: 'devis_modifie' }))
  })
})

// CAD9 — « Décision à plusieurs » : deux nuances sur le suivi de proposition,
// chacune sous sa propre CLÉ (la note typée est composée côté serveur).
describe('CAD9 RelanceEtapeRow — « Décision à plusieurs »', () => {
  it('propose la famille ET le propriétaire sur le suivi de proposition', () => {
    ouvrirFait(ETAPE_APRES_DEVIS)
    fireEvent.click(screen.getByRole('button', { name: 'Autre réponse' }))
    expect(screen.getByRole('button', { name: 'Décision à plusieurs — en famille' }))
      .toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Décision à plusieurs — le propriétaire' }))
      .toBeInTheDocument()
  })

  it('envoie la clé de la nuance choisie', async () => {
    const onFait = vi.fn(() => Promise.resolve({ prochaine_touche: null }))
    ouvrirFait(ETAPE_APRES_DEVIS, { onFait })
    cliquerDans('Autre réponse', 'Décision à plusieurs — le propriétaire')
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(
      ETAPE_APRES_DEVIS.id, { reponse: 'decision_proprietaire' }))
  })
})

// CAD10 — le motif de refus, FACULTATIF, proposé au seul moment où il est
// connu : le refus sans motif passe toujours ; le motif choisi part avec lui.
describe('CAD10 RelanceEtapeRow — motif de refus facultatif', () => {
  it('le refus propose la liste paramétrée (sans les archivés) et passe sans motif', async () => {
    const onFait = vi.fn(() => Promise.resolve({ prochaine_touche: null }))
    ouvrirFait(ETAPE_APPEL, { onFait })
    fireEvent.click(screen.getByRole('button', { name: 'Client refuse' }))
    expect(screen.getByLabelText('Motif du refus (facultatif)')).toBeInTheDocument()
    expect(await screen.findByRole('option', { name: 'Prix' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Ancien motif' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(
      ETAPE_APPEL.id, { outcome: 'refuse' }))
  })

  it('le motif choisi part avec le refus', async () => {
    const onFait = vi.fn(() => Promise.resolve({ prochaine_touche: null }))
    ouvrirFait(ETAPE_APRES_DEVIS, { onFait })
    fireEvent.click(screen.getByRole('button', { name: 'Refuse la proposition' }))
    await screen.findByRole('option', { name: 'Prix' })
    fireEvent.change(screen.getByLabelText('Motif du refus (facultatif)'), { target: { value: 'Prix' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(
      ETAPE_APRES_DEVIS.id, { outcome: 'refuse', motif_refus: 'Prix' }))
  })

  it('aucune liste n’est proposée hors refus', () => {
    ouvrirFait(ETAPE_APPEL)
    cliquerDans('Pas joint', 'Pas de réponse')
    expect(screen.queryByLabelText('Motif du refus (facultatif)')).not.toBeInTheDocument()
  })
})

// CAD11 — « Numéro invalide / a bloqué » : raccourci sur une touche APPEL
// (patron Répondeur/Occupé, aucune nouvelle issue), « perdu, motif junk »
// proposé en un clic, et `lead_est_junk` (contrat committé) visible.
describe('CAD11 RelanceEtapeRow — numéro invalide et junk', () => {
  it('le raccourci apparaît sur une touche appel, pas sur un WhatsApp', () => {
    ouvrirFait(ETAPE_APPEL)
    fireEvent.click(screen.getByRole('button', { name: 'Pas joint' }))
    expect(screen.getByRole('button', { name: 'Numéro invalide' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'A bloqué / signalé' })).toBeInTheDocument()
    cleanup()
    ouvrirFait(ETAPE_APRES_DEVIS)
    expect(screen.queryByRole('button', { name: 'Numéro invalide' })).not.toBeInTheDocument()
  })

  it('sans la case, seule l’issue non_joint + la note typée partent', async () => {
    const onFait = vi.fn(() => Promise.resolve({ prochaine_touche: null }))
    ouvrirFait(ETAPE_APPEL, { onFait })
    cliquerDans('Pas joint', 'Numéro invalide')
    await screen.findByTestId('proposition-perdu-junk')
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(
      ETAPE_APPEL.id, { outcome: 'non_joint', note: 'Numéro invalide' }))
  })

  it('la case cochée propose « perdu, motif junk » en un clic', async () => {
    const onFait = vi.fn(() => Promise.resolve({ prochaine_touche: null }))
    ouvrirFait(ETAPE_APPEL, { onFait })
    cliquerDans('Pas joint', 'Numéro invalide')
    await screen.findByTestId('proposition-perdu-junk')
    fireEvent.click(screen.getByRole('checkbox', { name: /Marquer le lead perdu/ }))
    // Seuls les motifs JUNK de la liste sont proposés.
    expect(screen.queryByRole('option', { name: 'Prix' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(ETAPE_APPEL.id, {
      outcome: 'non_joint', note: 'Numéro invalide', perdu_junk: 'Numéro invalide',
    }))
  })

  it('`lead_est_junk` du contrat est visible sur la touche', () => {
    render(
      <RelanceEtapeRow etape={{ ...ETAPE_APPEL, lead_est_junk: true }} onFait={noop}
        onSauter={noop} onReporter={noop} onOuvrirMessage={noop} readOnly showStatut />,
    )
    expect(screen.getByText('Junk')).toBeInTheDocument()
    cleanup()
    render(
      <RelanceEtapeRow etape={ETAPE_APPEL} onFait={noop} onSauter={noop}
        onReporter={noop} onOuvrirMessage={noop} readOnly showStatut />,
    )
    expect(ETAPE_APPEL.lead_est_junk).toBe(false)
    expect(screen.queryByText('Junk')).not.toBeInTheDocument()
  })
})

// CAD26 — « Reporter » offre DEUX gestes ; au-delà de 7 jours, la mise en
// veille est proposée d'elle-même. Horloge figée (seul `Date` est simulé) :
// mercredi 23/09/2026 à Casablanca.
describe('CAD26 RelanceEtapeRow — décaler ou mettre en veille', () => {
  afterEach(() => { vi.useRealTimers() })

  function ouvrirReporter(onReporter) {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-23T09:00:00Z'))
    render(
      <RelanceEtapeRow etape={ETAPE_APPEL} onFait={noop} onSauter={noop}
        onReporter={onReporter} onOuvrirMessage={noop} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Reporter/ }))
  }

  it('un report de quelques jours reste un décalage (corps inchangé)', async () => {
    const onReporter = vi.fn(() => Promise.resolve({}))
    ouvrirReporter(onReporter)
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: '2026-09-25' } })
    expect(screen.queryByTestId('veille-proposee')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onReporter).toHaveBeenCalledWith(
      ETAPE_APPEL.id, { rappel_le: '2026-09-25', rappel_heure: '09:00' }))
  })

  it('au-delà de 7 jours, la veille est proposée et part avec mode=veille', async () => {
    const onReporter = vi.fn(() => Promise.resolve({ ...ETAPE_APPEL, due_date: '2026-10-14' }))
    ouvrirReporter(onReporter)
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: '2026-10-14' } })
    expect(screen.getByTestId('veille-proposee')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Mettre en veille/ }))
      .toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onReporter).toHaveBeenCalledWith(
      ETAPE_APPEL.id, { rappel_le: '2026-10-14', rappel_heure: '09:00', mode: 'veille' }))
    await waitFor(() => expect(toastInfo).toHaveBeenCalledWith(
      'Fiche en veille : le suivi reprendra à cette même étape.'))
  })

  // CAD27 — une date passée est REFUSÉE par l'écran (champ borné, message qui
  // nomme le champ, Confirmer désactivé).
  it('CAD27 — « Reporter au » refuse hier et le dit sous le champ', () => {
    const onReporter = vi.fn()
    ouvrirReporter(onReporter)
    expect(screen.getByLabelText('Reporter au')).toHaveAttribute('min', '2026-09-23')
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: '2026-09-22' } })
    expect(screen.getByTestId('erreur-report-date')).toHaveTextContent('« Reporter au »')
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    expect(onReporter).not.toHaveBeenCalled()
  })

  it('CAD27 — « À rappeler le… » refuse hier ; aujourd’hui reste accepté', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-23T09:00:00Z'))
    ouvrirFait(ETAPE_APPEL)
    cliquerDans('Plus tard…', 'À rappeler le…')
    fireEvent.change(screen.getByLabelText('Rappeler le'), { target: { value: '2026-09-22' } })
    expect(screen.getByTestId('erreur-rappel-le')).toHaveTextContent('« Rappeler le »')
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Rappeler le'), { target: { value: '2026-09-23' } })
    expect(screen.queryByTestId('erreur-rappel-le')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeEnabled()
  })

  it('CAD27 — le refus serveur {erreurs: {rappel_le}} s’affiche sous le champ', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-23T09:00:00Z'))
    const refus = '« Rappeler le » : le 22/09/2026 est déjà passé — choisissez aujourd’hui ou une date à venir.'
    const onFait = vi.fn(() => Promise.reject({
      response: { status: 400, data: { erreurs: { rappel_le: refus } } },
    }))
    ouvrirFait(ETAPE_APPEL, { onFait })
    cliquerDans('Plus tard…', 'À rappeler le…')
    fireEvent.change(screen.getByLabelText('Rappeler le'), { target: { value: '2026-09-24' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    expect(await screen.findByTestId('erreur-rappel-le')).toHaveTextContent(refus)
  })

  it('le choix explicite « Décaler ce rappel » prime sur la proposition', async () => {
    const onReporter = vi.fn(() => Promise.resolve({}))
    ouvrirReporter(onReporter)
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: '2026-10-14' } })
    fireEvent.click(screen.getByRole('button', { name: 'Décaler ce rappel' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onReporter).toHaveBeenCalledWith(
      ETAPE_APPEL.id, { rappel_le: '2026-10-14', rappel_heure: '09:00' }))
  })
})

// ── SIMPLIFICATION DES RÉPONSES (17/11/2026) — groupes, « Autre réponse »,
// avertissement, cases à cocher. Présentation seulement : chaque réponse envoie
// EXACTEMENT ce qu'elle envoyait avant (mêmes clés serveur). ───────────────────
describe('Groupes « Pas joint » et « Plus tard… » — première réponse déjà choisie', () => {
  const MEMBRES_PAS_JOINT = [
    ['Pas de réponse', { outcome: 'non_joint' }],
    ['Répondeur', { outcome: 'non_joint', note: 'Répondeur' }],
    ['Occupé', { outcome: 'non_joint', note: 'Occupé' }],
    ['Numéro invalide', { outcome: 'non_joint', note: 'Numéro invalide' }],
    ['A bloqué / signalé', { outcome: 'non_joint', note: 'A bloqué / signalé' }],
  ]

  it('« Pas joint » : sa seconde rangée a son titre, la première réponse est choisie et Confirmer envoie le même corps qu’avant', async () => {
    const onFait = vi.fn(() => Promise.resolve({}))
    ouvrirFait(ETAPE_APPEL, { onFait })
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Pas joint' }))
    const sous = screen.getByTestId('sous-reponses-pas_joint')
    expect(sous).toHaveTextContent('Précision (facultatif)')
    expect(screen.getByRole('button', { name: 'Pas de réponse' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Répondeur' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(ETAPE_APPEL.id, { outcome: 'non_joint' }))
  })

  it.each(MEMBRES_PAS_JOINT)('« Pas joint » → « %s » envoie le même corps qu’avant le regroupement', async (nom, corps) => {
    const onFait = vi.fn(() => Promise.resolve({}))
    ouvrirFait(ETAPE_APPEL, { onFait })
    cliquerDans('Pas joint', nom)
    expect(screen.getByRole('button', { name: nom })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(ETAPE_APPEL.id, corps))
  })

  it('re-cliquer « Pas joint » referme la rangée et vide le choix', () => {
    ouvrirFait(ETAPE_APPEL)
    fireEvent.click(screen.getByRole('button', { name: 'Pas joint' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pas joint' }))
    expect(screen.queryByTestId('sous-reponses-pas_joint')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled()
    expect(screen.getByTestId('raison-confirmer')).toHaveTextContent('Choisissez une réponse.')
  })

  it('17/11/2026 — la réponse choisie survit à un nouveau filtrage (retenue par son identifiant)', async () => {
    const onFait = vi.fn(() => Promise.resolve({ prochaine_touche: null }))
    const sans = { ...ETAPE_APPEL, visite_prevue_le: null }
    const { rerender } = render(
      <RelanceEtapeRow etape={sans} onFait={onFait} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    expect(screen.getByRole('button', { name: 'Visite acceptée' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Client refuse' }))
    // Une visite est planifiée pendant que le panneau est ouvert : « Visite acceptée »
    // disparaît et les positions se décalent — le choix, lui, ne bouge pas.
    rerender(
      <RelanceEtapeRow etape={{ ...sans, visite_prevue_le: '2099-01-05' }} onFait={onFait}
        onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />,
    )
    expect(screen.queryByRole('button', { name: 'Visite acceptée' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(ETAPE_APPEL.id, { outcome: 'refuse' }))
  })

  it('choisir une pastille ordinaire referme la seconde rangée', () => {
    ouvrirFait(ETAPE_APPEL)
    fireEvent.click(screen.getByRole('button', { name: 'Pas joint' }))
    fireEvent.click(screen.getByRole('button', { name: 'Client refuse' }))
    expect(screen.queryByTestId('sous-reponses-pas_joint')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Répondeur' })).not.toBeInTheDocument()
  })

  const DATE = '2099-10-14'
  it.each([
    ['À rappeler le…', { outcome: 'rappel', rappel_le: DATE }],
    ['Plus tard — pas maintenant', { reponse: 'plus_tard', rappel_le: DATE }],
    ["En attente d'un accord (banque)",
      { reponse: 'attente_accord', rappel_le: DATE, raison_attente: 'financement' }],
  ])('« Plus tard… » → « %s » envoie le même corps qu’avant', async (nom, corps) => {
    const onFait = vi.fn(() => Promise.resolve({ prochaine_touche: null }))
    ouvrirFait(ETAPE_APPEL, { onFait })
    cliquerDans('Plus tard…', nom)
    fireEvent.change(screen.getByLabelText('Rappeler le'), { target: { value: DATE } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(ETAPE_APPEL.id, corps))
  })

  it('« Plus tard… » préselectionne « À rappeler le… » : Confirmer attend seulement la date', () => {
    ouvrirFait(ETAPE_APPEL)
    fireEvent.click(screen.getByRole('button', { name: 'Plus tard…' }))
    expect(screen.getByRole('button', { name: 'À rappeler le…' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled()
    expect(screen.getByTestId('raison-confirmer')).toHaveTextContent('Indiquez la date convenue.')
    fireEvent.change(screen.getByLabelText('Rappeler le'), { target: { value: '2099-10-14' } })
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeEnabled()
  })
})

describe('D-SUIVI-28 — un signal à appeler', () => {
  it.each(['Proposition rouverte — appeler', 'Questionnaire complété — appeler'])('« %s » : « Client joint », sa suite servie, l’issue `joint` envoyée ; jamais « Fait » à vide', async (libelle) => {
    const onFait = vi.fn(() => Promise.resolve({ prochaine_touche: null }))
    ouvrirFait({
      ...ETAPE_APPEL, libelle, cle: '', cadence: 'generique', ordre: 0,
      suites: { joint: ['etape_infos_devis_sauf_suivi'], non_joint: [], refuse: [] },
    }, { onFait })
    expect(screen.queryByRole('button', { name: /^Fait —/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    expect(screen.getByText(/compléter les informations du devis/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(ETAPE_APPEL.id, { outcome: 'joint' }))
  })
})

describe('« Autre réponse » — les réponses secondaires, rien de choisi d’avance', () => {
  it('révèle Question de prix, Devis modifié, les deux décisions à plusieurs, Numéro invalide et Ne plus me contacter', () => {
    ouvrirFait(ETAPE_APRES_DEVIS)
    for (const nom of ['Question de prix — veut négocier', 'Demande un devis modifié',
      'Décision à plusieurs — en famille', 'Décision à plusieurs — le propriétaire',
      'Numéro invalide', 'Pas sur WhatsApp', 'Ne plus me contacter']) {
      expect(screen.queryByRole('button', { name: nom })).not.toBeInTheDocument()
    }
    fireEvent.click(screen.getByRole('button', { name: 'Autre réponse' }))
    const sous = screen.getByTestId('sous-reponses-autre')
    expect([...sous.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Question de prix — veut négocier', 'Demande un devis modifié',
      'Décision à plusieurs — en famille', 'Décision à plusieurs — le propriétaire',
      'Numéro invalide', 'Pas sur WhatsApp', 'Ne plus me contacter'])
    // Aucune n'est choisie d'avance (une opposition légale ne se présélectionne pas).
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled()
    expect(screen.getByTestId('raison-confirmer')).toHaveTextContent('Choisissez une réponse.')
  })

  it.each(['Numéro invalide', 'Pas sur WhatsApp'])('D-SUIVI-31 message : « %s » part en « non joint » avec sa propre note', async (reponse) => {
    const onFait = vi.fn(() => Promise.resolve({ prochaine_touche: null }))
    ouvrirFait({ ...ETAPE_APRES_DEVIS, message_ouvert_le: '2026-11-17T09:00:00Z' }, { onFait })
    cliquerDans('Autre réponse', reponse)
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(
      ETAPE_APRES_DEVIS.id, { outcome: 'non_joint', note: reponse }))
  })

  it('même avec UNE seule réponse secondaire, elle reste derrière « Autre réponse » (planifier la visite)', () => {
    // Table 2.0 (L5S-077) : le premier contact en a deux ; « Planifier la
    // visite » est le type qui n'en garde qu'une.
    ouvrirFait({
      ...ETAPE_APPEL, cle: 'planifier', cadence: 'visite',
      libelle: 'Planifier la visite technique convenue',
    })
    expect(screen.queryByRole('button', { name: 'Ne plus me contacter' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Autre réponse' }))
    expect([...screen.getByTestId('sous-reponses-autre').querySelectorAll('button')]
      .map((b) => b.textContent)).toEqual(['Ne plus me contacter'])
  })

  it('premier contact : les deux réponses secondaires, dans l’ordre de la table', () => {
    ouvrirFait(ETAPE_APPEL)
    expect(screen.queryByRole('button', { name: 'Ne plus me contacter' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Autre réponse' }))
    expect([...screen.getByTestId('sous-reponses-autre').querySelectorAll('button')]
      .map((b) => b.textContent)).toEqual(['Question de prix — veut négocier', 'Ne plus me contacter'])
  })

  it('17/11/2026 — aucune opposition sur une TÂCHE sans client au bout du fil (devis, décider la suite…)', () => {
    for (const [cle, libelle] of [
      ['devis', 'Préparer et envoyer le devis (ou fixer un rappel)'],
      ['decider_suite', 'Décider la suite — perdu (motif) ou relance ultérieure'],
      ['devis_modifie', 'Préparer le devis modifié — rappeler le client']]) {
      ouvrirFait({ ...ETAPE_APPEL, cle, libelle, cadence: 'generique' })
      expect(screen.queryByRole('button', { name: 'Autre réponse' }), cle).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Ne plus me contacter' }), cle).not.toBeInTheDocument()
      cleanup()
    }
  })

  it('17/11/2026 — « Ne plus me contacter » : Confirmer grisé tant que « le client me l’a demandé » n’est pas coché', async () => {
    const onFait = vi.fn(() => Promise.resolve({ prochaine_touche: null }))
    ouvrirFait(ETAPE_APPEL, { onFait })
    cliquerDans('Autre réponse', 'Ne plus me contacter')
    expect(screen.getByTestId('avertissement-reponse')).toBeInTheDocument()
    expect(screen.getByTestId('confirmation-reponse')).toHaveTextContent('Le client me l’a demandé lui-même')
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled()
    expect(screen.getByTestId('raison-confirmer'))
      .toHaveTextContent('Cochez la case « Le client me l’a demandé lui-même » ci-dessus.')
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    expect(onFait).not.toHaveBeenCalled()
    cocherDemandeClient()
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeEnabled()
    // Changer de réponse puis revenir : la case est à recocher.
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    expect(screen.queryByTestId('confirmation-reponse')).not.toBeInTheDocument()
    cliquerDans('Autre réponse', 'Ne plus me contacter')
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled()
  })

  it('« Ne plus me contacter » affiche l’avertissement d’opposition légale, et lui seul', () => {
    const AVERTISSEMENT = 'Opposition légale : ce client ne pourra plus jamais être relancé. À choisir seulement s’il l’a demandé.'
    ouvrirFait(ETAPE_APPEL)
    expect(screen.queryByTestId('avertissement-reponse')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Autre réponse' }))
    expect(screen.queryByTestId('avertissement-reponse')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ne plus me contacter' }))
    expect(screen.getByTestId('avertissement-reponse')).toHaveTextContent(AVERTISSEMENT)
    // Une autre réponse (Refus) : plus d'avertissement.
    fireEvent.click(screen.getByRole('button', { name: 'Client refuse' }))
    expect(screen.queryByTestId('avertissement-reponse')).not.toBeInTheDocument()
  })
})

describe('Case « message non ouvert » — ne bloque pas un refus ni une opposition', () => {
  const NON_OUVERT = { ...ETAPE_APRES_DEVIS, message_ouvert_le: null }

  it('le motif grisé de Confirmer CITE le libellé réel de la case', () => {
    ouvrirFait(NON_OUVERT)
    fireEvent.click(screen.getByRole('button', { name: 'Le client a répondu' }))
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled()
    const libelle = screen.getByTestId('confirmer-sans-ouverture').textContent.trim()
    expect(libelle).toMatch(/^Vous n’avez pas ouvert de message WhatsApp/)
    expect(screen.getByTestId('raison-confirmer')).toHaveTextContent(`Cochez la case « ${libelle} » ci-dessus.`)
    fireEvent.click(within(screen.getByTestId('confirmer-sans-ouverture')).getByRole('checkbox'))
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeEnabled()
  })

  it('« Refuse la proposition » : Confirmer est actif sans cocher, le corps part comme avant', async () => {
    const onFait = vi.fn(() => Promise.resolve({}))
    ouvrirFait(NON_OUVERT, { onFait })
    fireEvent.click(screen.getByRole('button', { name: 'Refuse la proposition' }))
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeEnabled()
    expect(screen.queryByTestId('raison-confirmer')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(NON_OUVERT.id, {
      outcome: 'refuse', body: 'Marquée faite sans ouverture du message depuis l’ERP.' }))
  })

  it('« Ne plus me contacter » : la case du message n’est pas exigée (seule « le client me l’a demandé » l’est)', async () => {
    const onFait = vi.fn(() => Promise.resolve({}))
    ouvrirFait(NON_OUVERT, { onFait })
    cliquerDans('Autre réponse', 'Ne plus me contacter')
    cocherDemandeClient()
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(NON_OUVERT.id, {
      reponse: 'ne_plus_contacter', body: 'Marquée faite sans ouverture du message depuis l’ERP.' }))
  })

  it('une autre réponse (« Pas de réponse ») garde l’exigence de la case', () => {
    ouvrirFait(NON_OUVERT)
    fireEvent.click(screen.getByRole('button', { name: 'Pas de réponse' }))
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled()
  })
})

// CADV119 — l'appel de décision exige le frein principal quand le client est
// joint. La touche, les six valeurs, les corps et le 409 viennent du contrat
// COMMITTÉ (`ajout_cadv117_frein_decision`) — jamais retapés à la main.
const ETAPE_DECISION = exempleContrat('crm', 'relance_etape_v2', 'exemple_appel_decision').results[0]
const FREIN = exempleContrat('crm', 'relance_etape_v2', 'ajout_cadv117_frein_decision')

function ouvrirDecision(etape = ETAPE_DECISION, onFait = vi.fn(() => Promise.resolve({}))) {
  render(<RelanceEtapeRow etape={etape} onFait={onFait} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />)
  fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
  return onFait
}

describe('CADV119 RelanceEtapeRow — frein principal sur l’appel de décision', () => {
  it('joint sur l’appel de décision exige le frein (liste du contrat) et l’envoie', async () => {
    const onFait = ouvrirDecision()
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    const champ = screen.getByLabelText('Frein principal (obligatoire)')
    const options = [...champ.querySelectorAll('option')].filter((o) => o.value)
    expect(options.map((o) => [o.value, o.textContent]))
      .toEqual(FREIN.freins.map((f) => [f.valeur, f.libelle]))
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled()
    // T5-03 — avant tout geste : une aide NEUTRE en clair, jamais un refus rouge.
    expect(screen.getByTestId('aide-frein-principal'))
      .toHaveTextContent('Choisissez le frein principal du client avant de confirmer.')
    expect(screen.queryByTestId('erreur-frein-principal')).not.toBeInTheDocument()
    expect(champ).not.toHaveClass('is-invalid')
    fireEvent.change(champ, { target: { value: FREIN.corps_fait.frein_principal } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(ETAPE_DECISION.id, FREIN.corps_fait))
  })

  it('T5-01 — le frein déjà posé sur le lead est présélectionné, Confirmer actif ; il se change et part', async () => {
    const etape = { ...ETAPE_DECISION, lead_frein_principal: 'compare' }
    const onFait = ouvrirDecision(etape)
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    const champ = screen.getByLabelText('Frein principal (obligatoire)')
    expect(champ).toHaveValue('compare')
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeEnabled()
    fireEvent.change(champ, { target: { value: FREIN.corps_fait.frein_principal } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(etape.id, FREIN.corps_fait))
  })

  it('T5-01 — le frein connu, gardé tel quel, part avec « Client joint »', async () => {
    const etape = { ...ETAPE_DECISION, lead_frein_principal: 'compare' }
    const onFait = ouvrirDecision(etape)
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(
      etape.id, { outcome: 'joint', frein_principal: 'compare' }))
  })

  it('non joint (et « Ne plus me contacter ») n’exige aucun frein', () => {
    ouvrirDecision()
    fireEvent.click(screen.getByRole('button', { name: 'Pas joint' }))
    for (const nom of ['Pas de réponse', 'Répondeur', 'Occupé', 'Numéro invalide']) {
      fireEvent.click(screen.getByRole('button', { name: nom }))
      expect(screen.queryByTestId('frein-principal')).not.toBeInTheDocument()
    }
    cliquerDans('Autre réponse', 'Ne plus me contacter')
    expect(screen.queryByTestId('frein-principal')).not.toBeInTheDocument()
  })

  it('« Classer la fiche » poste perdu + le motif de perte choisi', async () => {
    const onFait = ouvrirDecision()
    fireEvent.click(screen.getByRole('button', { name: 'Classer la fiche' }))
    const motif = await screen.findByLabelText('Motif de perte (obligatoire)')
    await screen.findByRole('option', { name: 'Prix' })
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled()
    fireEvent.change(motif, { target: { value: 'Prix' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(
      ETAPE_DECISION.id, { reponse: FREIN.corps_classer.reponse, motif_perte: 'Prix' }))
  })

  it('le 409 du serveur s’affiche SOUS le champ, la touche reste ouverte et le choix gardé', async () => {
    const onFait = vi.fn(() => Promise.reject({ response: { status: 409, data: FREIN.exemple_409 } }))
    ouvrirDecision(ETAPE_DECISION, onFait)
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    fireEvent.change(screen.getByLabelText('Frein principal (obligatoire)'), { target: { value: 'prix' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    const message = await screen.findByTestId('erreur-frein-principal')
    // T5-03 — une phrase en clair avec les six LIBELLÉS, jamais le nom technique ni les clés.
    expect(message).toHaveTextContent('Le frein principal du client n’a pas été enregistré : choisissez-le parmi '
      + `${FREIN.freins.map((f) => f.libelle).join(', ')}.`)
    expect(message.textContent).not.toMatch(/frein_principal|compare,|valeur requise/)
    expect(screen.getByTestId('frein-principal')).toContainElement(message)
    expect(screen.queryByTestId('aide-frein-principal')).not.toBeInTheDocument()
    expect(screen.queryByTestId('erreur-outcome')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Frein principal (obligatoire)')).toHaveValue('prix')
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeInTheDocument()
    expect(toastInfo).not.toHaveBeenCalled()
  })

  it('sur toute autre touche rien ne change : ni frein ni « Classer la fiche »', () => {
    ouvrirDecision(ETAPE_APPEL)
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    expect(screen.queryByTestId('frein-principal')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Classer la fiche' })).not.toBeInTheDocument()
  })
})

// PEM16 — les ancres de la prise en main : une seule ligne de la file les porte.
describe('PEM16 RelanceEtapeRow — ancres d’aide', () => {
  it('porte les ancres d’aide une seule fois', () => {
    const rangee = (id, porteAncres) => (
      <RelanceEtapeRow key={id} etape={{ ...ETAPE_APPEL, id }} porteAncres={porteAncres}
        onFait={noop} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />
    )
    const { container } = render(<ul>{[rangee(1, true), rangee(2, false)]}</ul>)
    const attendues = {
      'geste-noter-appel': /Appeler$/,
      'geste-envoyer-whatsapp': /WhatsApp$/,
      'geste-fixer-rappel': /Reporter$/,
    }
    Object.entries(attendues).forEach(([ancre, nom]) => {
      const porteurs = container.querySelectorAll(`[data-aide="${ancre}"]`)
      expect(porteurs).toHaveLength(1)
      expect(porteurs[0]).toHaveAccessibleName(nom)
      expect(porteurs[0]).toBeVisible()
    })
  })
})

// ════════════════════════════════════════════════════════════════════════════
// GEL — la ligne avec les réglages des deux écrans qui l'embarquent sans être à
// nous : la frise de la fiche et la carte de l'assistant. Une propriété que la
// ligne cesserait de lire rend le test rouge.
// Rendu direct, et non par `test/relanceEtapeRowHarness` : le banc pose ses
// propres `vi.mock` sur `toast` et `crmApi`, qui doubleraient ceux de ce fichier.
// ════════════════════════════════════════════════════════════════════════════

const PANNEAU_APPEL = exempleContrat('crm', 'panneau_appel')

// Les lectures et écritures dont les gestes ci-dessous ont besoin, ajoutées au
// faux `crmApi` du fichier le temps de ces deux blocs seulement.
function armerApiEmbarquee() {
  crmApi.getPanneauAppel = vi.fn(() => Promise.resolve({ data: PANNEAU_APPEL }))
  crmApi.getRelanceEtapeMessage = vi.fn(() => Promise.resolve({ data: { message: 'Texte simulé' } }))
  crmApi.updateLead = vi.fn(() => Promise.resolve({ data: { id: ETAPE_APPEL.lead, score: 51 } }))
  crmApi.enregistrerPieceRecue = vi.fn(() => Promise.resolve({ data: { piece: 'facture' } }))
}

function desarmerApiEmbarquee() {
  delete crmApi.getPanneauAppel
  delete crmApi.getRelanceEtapeMessage
  delete crmApi.updateLead
  delete crmApi.enregistrerPieceRecue
  window.sessionStorage.clear()
}

const bouton = (nom) => screen.getByRole('button', { name: nom })
const sansBouton = (nom) => expect(screen.queryByRole('button', { name: nom })).not.toBeInTheDocument()
const aujourdhuiMaroc = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date())

// Propriétés lues dans `workspace/sections/CadenceFrise.jsx` : etape, busyId,
// compact, enAvance, panneauAppelInitial, onFait, onSauter, onReporter,
// onOuvrirMessage, onVisiteChanged, onPieceRecue.
describe('GEL RelanceEtapeRow — réglages de la frise', () => {
  beforeEach(armerApiEmbarquee)
  afterEach(desarmerApiEmbarquee)

  function frise(props = {}) {
    const espions = {
      onFait: vi.fn(() => Promise.resolve({})),
      onSauter: vi.fn(() => Promise.resolve({})),
      onReporter: vi.fn(() => Promise.resolve({})),
      onOuvrirMessage: vi.fn(),
      onVisiteChanged: vi.fn(),
      onPieceRecue: vi.fn(),
    }
    const reglages = {
      etape: ETAPE_APPEL, busyId: null, compact: true, enAvance: false,
      panneauAppelInitial: false, ...espions, ...props,
    }
    return { ...render(<RelanceEtapeRow {...reglages} />), ...espions }
  }

  it('etape : la famille et le canal de CETTE touche sont à l’écran', () => {
    frise()
    expect(screen.getByTestId('badge-famille')).toHaveTextContent(typeEtape(ETAPE_APPEL).famille)
    expect(screen.getByText('Appel')).toBeInTheDocument()
  })

  it('busyId : la touche en cours d’envoi grise ses gestes', () => {
    frise({ busyId: ETAPE_APPEL.id })
    for (const nom of [/^Appeler$/, /Reporter/, /^Sauter$/, /^Fait$/]) expect(bouton(nom)).toBeDisabled()
  })

  it('compact : ni nom du lead ni badge de priorité', () => {
    frise({ etape: { ...ETAPE_APPEL, lead_nom: 'Client Test', lead_priorite: 'haute' } })
    expect(screen.queryByText('Client Test')).not.toBeInTheDocument()
    expect(screen.queryByText('Haute')).not.toBeInTheDocument()
  })

  it('enAvance : « Fait » et « Sauter » absents, la raison est dite', () => {
    frise({ enAvance: true })
    sansBouton(/^Fait$/)
    sansBouton(/^Sauter$/)
    expect(screen.getByTestId('touche-en-avance')).toBeInTheDocument()
  })

  it('panneauAppelInitial : le panneau d’appel est déplié au montage, et lu', async () => {
    frise({ panneauAppelInitial: true })
    expect(bouton(/Script d’appel/)).toHaveAttribute('aria-expanded', 'true')
    await waitFor(() => expect(crmApi.getPanneauAppel).toHaveBeenCalledWith(ETAPE_APPEL.lead))
  })

  it('onFait : reçoit l’identifiant et l’issue', async () => {
    const { onFait } = frise()
    fireEvent.click(bouton(/^Fait$/))
    fireEvent.click(bouton('Client joint'))
    fireEvent.click(bouton('Confirmer'))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(ETAPE_APPEL.id, { outcome: 'joint' }))
  })

  it('onSauter : reçoit l’identifiant et la note', async () => {
    const { onSauter } = frise()
    fireEvent.click(bouton(/^Sauter$/))
    fireEvent.change(screen.getByPlaceholderText(/pourquoi sauter/), { target: { value: 'doublon' } })
    fireEvent.click(bouton('Confirmer'))
    await waitFor(() => expect(onSauter).toHaveBeenCalledWith(ETAPE_APPEL.id, 'doublon'))
  })

  it('onReporter : reçoit l’identifiant, la date et l’heure', async () => {
    const { onReporter } = frise()
    const jour = aujourdhuiMaroc()
    fireEvent.click(bouton(/Reporter/))
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: jour } })
    fireEvent.click(bouton('Confirmer'))
    await waitFor(() => expect(onReporter).toHaveBeenCalledWith(
      ETAPE_APPEL.id, { rappel_le: jour, rappel_heure: '09:00' }))
  })

  it('onOuvrirMessage : « WhatsApp » remonte la touche, sans écrire', () => {
    const { onOuvrirMessage } = frise()
    fireEvent.click(bouton(/WhatsApp/))
    expect(onOuvrirMessage).toHaveBeenCalledWith(ETAPE_APPEL)
  })

  it('onVisiteChanged : une réponse écrite sur la fiche depuis le panneau le prévient', async () => {
    const { onVisiteChanged, onPieceRecue } = frise({ panneauAppelInitial: true })
    const question = PANNEAU_APPEL.champs_a_poser.find((q) => q.champ === 'occupation_jour')
    const bandeau = await screen.findByTestId('bandeau-profil-suppose')
    fireEvent.click(within(bandeau).getByRole('button', { name: question.choix[0].libelle }))
    await waitFor(() => expect(onVisiteChanged).toHaveBeenCalledWith(ETAPE_APPEL.id))
    expect(onPieceRecue).not.toHaveBeenCalled()
  })

  it('onPieceRecue : la pièce enregistrée le prévient, lui et non onVisiteChanged', async () => {
    const { onPieceRecue, onVisiteChanged } = frise()
    fireEvent.click(bouton(/Pièce reçue/))
    fireEvent.click(bouton('Facture'))
    fireEvent.click(bouton('Confirmer'))
    await waitFor(() => expect(onPieceRecue).toHaveBeenCalledWith(ETAPE_APPEL.id, { piece: 'facture' }))
    expect(crmApi.enregistrerPieceRecue).toHaveBeenCalledWith(
      ETAPE_APPEL.id, { type_piece: 'facture', note: undefined, fichier: undefined })
    expect(onVisiteChanged).not.toHaveBeenCalled()
  })
})

// Propriétés lues dans `features/ia/cartes/CarteTouche.jsx` : etape, busyId,
// navigate, showStatut, readOnly, onFait, onSauter, onReporter, onOuvrirMessage.
describe('GEL RelanceEtapeRow — réglages de l’assistant', () => {
  beforeEach(armerApiEmbarquee)
  afterEach(desarmerApiEmbarquee)

  const ETAPE_CARTE = { ...ETAPE_APPEL, lead_nom: 'Client Test', statut: 'a_faire', overdue: false }

  function assistant(props = {}) {
    const espions = {
      navigate: vi.fn(),
      onFait: vi.fn(() => Promise.resolve({})),
      onSauter: vi.fn(() => Promise.resolve({})),
      onReporter: vi.fn(() => Promise.resolve({})),
      onOuvrirMessage: vi.fn(),
    }
    const reglages = {
      etape: ETAPE_CARTE, busyId: null, showStatut: true, readOnly: false, ...espions, ...props,
    }
    return { ...render(<RelanceEtapeRow {...reglages} />), ...espions }
  }

  it('etape : le nom du lead et la famille de CETTE touche sont à l’écran', () => {
    assistant()
    expect(screen.getByText('Client Test')).toBeInTheDocument()
    expect(screen.getByTestId('badge-famille')).toHaveTextContent(typeEtape(ETAPE_CARTE).famille)
  })

  it('busyId : la touche en cours d’envoi grise ses gestes', () => {
    assistant({ busyId: ETAPE_CARTE.id })
    for (const nom of [/^Appeler$/, /Reporter/, /^Sauter$/, /^Fait$/]) expect(bouton(nom)).toBeDisabled()
  })

  it('navigate : le nom du lead ouvre sa fiche', () => {
    const { navigate } = assistant()
    fireEvent.click(screen.getByText('Client Test'))
    expect(navigate).toHaveBeenCalledWith(`/crm/leads?lead=${ETAPE_CARTE.lead}`)
  })

  it('showStatut : le statut et la note servie sont affichés', () => {
    assistant({ etape: { ...ETAPE_CARTE, note: 'note servie' } })
    expect(screen.getByText('À faire')).toBeInTheDocument()
    expect(screen.getByText('note servie')).toBeInTheDocument()
  })

  it('readOnly : une touche traitée se lit, sans aucun geste', () => {
    assistant({ etape: { ...ETAPE_CARTE, statut: 'fait' }, readOnly: true })
    for (const nom of [/^Appeler$/, /WhatsApp/, /Reporter/, /^Sauter$/, /^Fait$/, /Script d’appel/]) sansBouton(nom)
  })

  it('onFait : reçoit l’identifiant et l’issue', async () => {
    const { onFait } = assistant()
    fireEvent.click(bouton(/^Fait$/))
    fireEvent.click(bouton('Client joint'))
    fireEvent.click(bouton('Confirmer'))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(ETAPE_CARTE.id, { outcome: 'joint' }))
  })

  it('onSauter : reçoit l’identifiant et la note', async () => {
    const { onSauter } = assistant()
    fireEvent.click(bouton(/^Sauter$/))
    fireEvent.click(bouton('Confirmer'))
    await waitFor(() => expect(onSauter).toHaveBeenCalledWith(ETAPE_CARTE.id, ''))
  })

  it('onReporter : reçoit l’identifiant, la date et l’heure', async () => {
    const { onReporter } = assistant()
    const jour = aujourdhuiMaroc()
    fireEvent.click(bouton(/Reporter/))
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: jour } })
    fireEvent.click(bouton('Confirmer'))
    await waitFor(() => expect(onReporter).toHaveBeenCalledWith(
      ETAPE_CARTE.id, { rappel_le: jour, rappel_heure: '09:00' }))
  })

  it('onOuvrirMessage : « WhatsApp » remonte la touche à la carte', () => {
    const { onOuvrirMessage } = assistant()
    fireEvent.click(bouton(/WhatsApp/))
    expect(onOuvrirMessage).toHaveBeenCalledWith(ETAPE_CARTE)
  })
})

// ── Le « aujourd'hui » de la ligne autour de minuit (Casablanca) ────────────
describe('RelanceEtapeRow — le jour lu autour de minuit à Casablanca', () => {
  afterEach(() => { vi.useRealTimers() })

  it.each([
    ['hiver, 23 h 30', '2026-01-14T22:30:00Z', '2026-01-14', '2026-01-13'],
    ['hiver, 0 h 30', '2026-01-14T23:30:00Z', '2026-01-15', '2026-01-14'],
    ['été, 23 h 30', '2026-07-14T22:30:00Z', '2026-07-14', '2026-07-13'],
    ['été, 0 h 30', '2026-07-14T23:30:00Z', '2026-07-15', '2026-07-14'],
  ])('%s : « Reporter au » est borné à ce jour et refuse la veille', (_, instant, jour, veille) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(instant))
    render(
      <RelanceEtapeRow etape={ETAPE_APPEL} onFait={noop} onSauter={noop} onReporter={noop}
        onOuvrirMessage={noop} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Reporter/ }))
    const champ = screen.getByLabelText('Reporter au')
    expect(champ).toHaveAttribute('min', jour)
    fireEvent.change(champ, { target: { value: jour } })
    expect(screen.queryByText(/cette date est déjà passée/)).not.toBeInTheDocument()
    fireEvent.change(champ, { target: { value: veille } })
    expect(screen.getByText(/cette date est déjà passée/)).toBeInTheDocument()
  })
})

// ── Le libellé du canal affiché sur la ligne ────────────────────────────────
describe('RelanceEtapeRow — le libellé du canal', () => {
  it.each([
    ['appel', 'Appel'],
    ['whatsapp', 'WhatsApp'],
    ['email', 'E-mail'],
    ['visite', 'Visite'],
    ['pigeon', 'pigeon'],
  ])('canal « %s » : la pastille dit « %s »', (canal, libelle) => {
    render(
      <RelanceEtapeRow etape={{ ...ETAPE_APPEL, canal }} onFait={noop} onSauter={noop}
        onReporter={noop} onOuvrirMessage={noop} />,
    )
    const ligne = screen.getByTestId('relance-etape-row')
    expect(within(ligne).getAllByText(libelle, { selector: 'span' }).length).toBeGreaterThan(0)
  })
})

// ── Le brouillon de la saisie « Fait » : réponse, motif et date ─────────────
describe('RelanceEtapeRow — la saisie « Fait » se retrouve après fermeture de la ligne', () => {
  beforeEach(() => window.sessionStorage.clear())
  afterEach(() => { window.sessionStorage.clear(); vi.useRealTimers() })

  const monterLigne = (onFait = vi.fn(() => Promise.resolve({}))) => render(
    <RelanceEtapeRow etape={ETAPE_APPEL} onFait={onFait} onSauter={noop} onReporter={noop}
      onOuvrirMessage={noop} />,
  )

  it('la réponse, la date et l’heure de rappel reviennent ; l’envoi accepté vide le brouillon', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-23T09:00:00Z'))
    const premier = monterLigne()
    fireEvent.click(bouton(/^Fait$/))
    cliquerDans('Plus tard…', 'À rappeler le…')
    fireEvent.change(screen.getByLabelText('Rappeler le'), { target: { value: '2026-09-25' } })
    fireEvent.change(screen.getByLabelText('Heure'), { target: { value: '15:30' } })
    premier.unmount()

    const onFait = vi.fn(() => Promise.resolve({}))
    const second = monterLigne(onFait)
    expect(bouton('À rappeler le…')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Rappeler le')).toHaveValue('2026-09-25')
    expect(screen.getByLabelText('Heure')).toHaveValue('15:30')

    fireEvent.click(bouton('Confirmer'))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(ETAPE_APPEL.id,
      expect.objectContaining({ outcome: 'rappel', rappel_le: '2026-09-25', rappel_heure: '15:30' })))
    await waitFor(() => expect(window.sessionStorage.length).toBe(0))
    second.unmount()
    monterLigne()
    expect(screen.queryByRole('button', { name: 'Confirmer' })).not.toBeInTheDocument()
  })

  it('le refus choisi et son motif reviennent', async () => {
    const premier = monterLigne()
    fireEvent.click(bouton(/^Fait$/))
    fireEvent.click(bouton('Client refuse'))
    await screen.findByRole('option', { name: 'Prix' })
    fireEvent.change(screen.getByLabelText('Motif du refus (facultatif)'), { target: { value: 'Prix' } })
    premier.unmount()

    monterLigne()
    await screen.findByRole('option', { name: 'Prix' })
    expect(screen.getByLabelText('Motif du refus (facultatif)')).toHaveValue('Prix')
  })

  it.each([
    ['sans champ', { detail: 'Refus net.' }, 'false'],
    ['sous la date', { erreurs: { rappel_le: '« Rappeler le » : date passée.' } }, 'true'],
  ])('N3 : réponse refusée (%s), rouverte : rien de choisi, le message a été lisible', async (_, data, pressee) => {
    const onFait = vi.fn(() => Promise.reject({ response: { status: 400, data } }))
    const premier = monterLigne(onFait)
    fireEvent.click(bouton(/^Fait$/))
    cliquerDans('Plus tard…', 'À rappeler le…')
    fireEvent.change(screen.getByLabelText('Rappeler le'), { target: { value: '2027-02-25' } })
    fireEvent.click(bouton('Confirmer'))
    expect(await screen.findByText(data.detail ?? data.erreurs.rappel_le)).toBeInTheDocument()
    const choisie = screen.queryByRole('button', { name: 'À rappeler le…' })?.getAttribute('aria-pressed') ?? 'false'
    expect(choisie).toBe(pressee)
    premier.unmount()

    monterLigne()
    expect(screen.queryByRole('button', { name: 'À rappeler le…', pressed: true })).not.toBeInTheDocument()
  })

  const monterEtape = (etape) => render(
    <RelanceEtapeRow etape={etape} onFait={vi.fn()} onSauter={noop} onReporter={noop}
      onOuvrirMessage={noop} />,
  )

  it('la raison de l’attente et la date reviennent', () => {
    const industriel = { ...ETAPE_APPEL, lead_segment: 'industriel' }
    const premier = monterEtape(industriel)
    fireEvent.click(bouton(/^Fait$/))
    cliquerDans('Plus tard…', 'En attente d\'un accord')
    fireEvent.change(screen.getByLabelText('Rappeler le'), { target: { value: '2027-02-25' } })
    fireEvent.change(screen.getByLabelText('Raison de l’attente'), { target: { value: 'financement' } })
    premier.unmount()

    monterEtape(industriel)
    expect(screen.getByLabelText('Rappeler le')).toHaveValue('2027-02-25')
    expect(screen.getByLabelText('Raison de l’attente')).toHaveValue('financement')
  })

  it('le frein principal choisi et la case « darija » reviennent', () => {
    const decision = exempleContrat('crm', 'relance_etape_v2', 'exemple_appel_decision').results[0]
    const premier = monterEtape(decision)
    fireEvent.click(bouton(/^Fait$/))
    fireEvent.click(bouton('Client joint'))
    fireEvent.change(screen.getByLabelText('Frein principal (obligatoire)'), { target: { value: 'prix' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /ne parle que darija/ }))
    premier.unmount()

    monterEtape(decision)
    expect(screen.getByLabelText('Frein principal (obligatoire)')).toHaveValue('prix')
    expect(screen.getByRole('checkbox', { name: /ne parle que darija/ })).toBeChecked()
  })

  it('stockage refusé par le navigateur : la saisie reste à l’écran et l’envoi part', async () => {
    const refus = () => { throw new DOMException('refusé', 'SecurityError') }
    const espions = ['getItem', 'setItem', 'removeItem']
      .map((nom) => vi.spyOn(Storage.prototype, nom).mockImplementation(refus))
    const avis = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const onFait = vi.fn(() => Promise.resolve({}))
      monterLigne(onFait)
      fireEvent.click(bouton(/^Fait$/))
      cliquerDans('Plus tard…', 'À rappeler le…')
      fireEvent.change(screen.getByLabelText('Rappeler le'), { target: { value: '2027-02-25' } })
      expect(screen.getByLabelText('Rappeler le')).toHaveValue('2027-02-25')
      fireEvent.click(bouton('Confirmer'))
      await waitFor(() => expect(onFait).toHaveBeenCalledWith(ETAPE_APPEL.id,
        expect.objectContaining({ outcome: 'rappel', rappel_le: '2027-02-25' })))
      for (const espion of espions) expect(espion).toHaveBeenCalled()
    } finally {
      espions.forEach((espion) => espion.mockRestore())
      avis.mockRestore()
    }
  })
})

describe('L5S-228 RelanceEtapeRow — le retard sans badge de statut (file du jour)', () => {
  it('dit « En retard » une seule fois, sans « maintenant »', () => {
    render(<RelanceEtapeRow etape={{ ...ETAPE_APPEL, overdue: true, due_at: '2020-01-06T09:00:00Z' }}
      onFait={noop} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />)
    expect(screen.getAllByText(/En retard/).map((n) => n.textContent)).toEqual(['En retard'])
  })

  it.each([
    [1, 'En retard de 1 jour ouvré'],
    [4, 'En retard de 4 jours ouvrés'],
  ])('dit depuis combien de jours ouvrés quand le serveur le sert (%i), une seule fois', (jours, mention) => {
    const etape = { ...ETAPE_APPEL, overdue: true, due_at: '2020-01-06T09:00:00Z', jours_ouvres_retard: jours }
    for (const showStatut of [false, true]) {
      cleanup()
      render(<RelanceEtapeRow etape={etape} showStatut={showStatut}
        onFait={noop} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />)
      expect(screen.getAllByText(/En retard/).map((n) => n.textContent)).toEqual([mention])
    }
  })

  it.each([0, null, undefined, 2.5, '3'])('nombre non servi ou non entier (%s) : « En retard » seul, rien de calculé', (jours) => {
    render(<RelanceEtapeRow etape={{ ...ETAPE_APPEL, overdue: true, due_at: '2020-01-06T09:00:00Z', jours_ouvres_retard: jours }}
      onFait={noop} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />)
    expect(screen.getAllByText(/En retard/).map((n) => n.textContent)).toEqual(['En retard'])
  })
})
