// MRY15 — frise de cadence de la fiche lead : TOUTES les étapes du lead
// (tous statuts, toutes cadences), depuis le contrat committé
// `apps/crm/contract_samples/relance_etape_v2.json` (PACT10) filtré côté
// `crmApi.getRelanceEtapesLead` (jamais un objet retapé à la main).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { exempleContrat, reponseContrat } from '../../../../test/fixtures/contractSamples'
import { formatDate } from '../../../../lib/format'
import { PARCOURS } from '../../relances/parcours'

const famille = (typeId) => PARCOURS.etapes.find((t) => t.id === typeId).famille
const ETAPES = exempleContrat('crm', 'relance_etape_v2').results

// MRY32 — la frise fait désormais elle-même Fait/Sauter/Reporter/WhatsApp
// sur ses touches actionnables : le mock crmApi doit couvrir ces appels en
// plus de la lecture (`getRelanceEtapesLead`).
vi.mock('../../../../api/crmApi', async () => (await import('../../../../test/cadenceFriseMocks')).crmApiFrise({
}))
vi.mock('../../../../lib/toast', () => ({ toastError: vi.fn() }))

import crmApi from '../../../../api/crmApi'
import CadenceFrise from './CadenceFrise'

// Une réponse rangée derrière un groupe (« Pas joint », « Plus tard… ») ou derrière
// « Autre réponse » : on ouvre d'abord son groupe, puis on clique la réponse.
function cliquerDans(groupe, nom) {
  fireEvent.click(screen.getByRole('button', { name: groupe }))
  fireEvent.click(screen.getByRole('button', { name: nom }))
}

beforeEach(() => {
  crmApi.getRelanceEtapesLead.mockResolvedValue({ data: { count: ETAPES.length, results: ETAPES } })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('MRY15 CadenceFrise', () => {
  it('charge la frise du lead avec ?lead=<id>&scope=lead', async () => {
    render(<CadenceFrise leadId={1489} />)
    await waitFor(() => expect(crmApi.getRelanceEtapesLead).toHaveBeenCalledWith(1489))
    expect(await screen.findByText(ETAPES[0].libelle)).toBeInTheDocument()
    expect(screen.getByText(ETAPES[1].libelle)).toBeInTheDocument()
    expect(screen.getAllByTestId('cadence-frise-etape')).toHaveLength(2)
  })

  it('rien à afficher quand le lead n\'a pas de cadence', async () => {
    crmApi.getRelanceEtapesLead.mockResolvedValue({ data: { count: 0, results: [] } })
    render(<CadenceFrise leadId={1} />)
    expect(await screen.findByText(/Aucune cadence sur ce lead/)).toBeInTheDocument()
  })

  it('ne charge rien sans leadId (mode création)', () => {
    render(<CadenceFrise leadId={null} />)
    expect(crmApi.getRelanceEtapesLead).not.toHaveBeenCalled()
  })

  it('recharge quand reloadToken change (après Relancer/Arrêter la cadence)', async () => {
    const { rerender } = render(<CadenceFrise leadId={1489} reloadToken={0} />)
    await waitFor(() => expect(crmApi.getRelanceEtapesLead).toHaveBeenCalledTimes(1))
    rerender(<CadenceFrise leadId={1489} reloadToken={1} />)
    await waitFor(() => expect(crmApi.getRelanceEtapesLead).toHaveBeenCalledTimes(2))
  })

  it('affiche un état d\'erreur si le serveur échoue', async () => {
    crmApi.getRelanceEtapesLead.mockRejectedValue(new Error('boom'))
    render(<CadenceFrise leadId={1489} />)
    expect(await screen.findByText(/Frise de cadence indisponible/)).toBeInTheDocument()
  })

  // F3 — la frise ne montrait que la DATE (formatDate(due_date)) ; l'heure
  // Casablanca de due_at (comme heureDue de RelancesDuJourWidget.jsx, mais
  // SANS son repli « maintenant » — la frise couvre l'historique, une touche
  // passée garde son heure) doit apparaître à côté.
  it('F3 — une étape avec due_at affiche la date PUIS l\'heure Casablanca', async () => {
    render(<CadenceFrise leadId={1489} />)
    const premiere = ETAPES[0]
    const heureAttendue = new Intl.DateTimeFormat('fr-FR', {
      hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Casablanca',
    }).format(new Date(premiere.due_at))
    const texteAttendu = `${formatDate(premiere.due_date)} ${heureAttendue}`
    expect(await screen.findByText(texteAttendu)).toBeInTheDocument()
  })
})

/* MRY32 — la frise agit directement sur la prochaine touche à faire et sur
   toute touche en retard (Appeler/WhatsApp/Fait/Sauter/Reporter, mode
   compact du composant partagé `RelanceEtapeRow.jsx`) : la commerciale fait la
   touche SANS quitter la fiche. Jeu de données DÉDIÉ (dérivé par spread du
   contrat committé, jamais retapé à la main) pour isoler « prochaine à faire »
   vs « déjà faite », ce que l'exemple par défaut (deux étapes À FAIRE) ne
   distingue pas. */
describe('MRY32 — actions directement depuis la frise', () => {
  it('la prochaine touche à faire affiche un bouton Fait ; une touche déjà faite n\'en affiche aucun', async () => {
    const prochaine = { ...ETAPES[0], id: 501, statut: 'a_faire', overdue: false }
    const faite = { ...ETAPES[1], id: 502, statut: 'fait', overdue: false }
    crmApi.getRelanceEtapesLead.mockResolvedValue({ data: { count: 2, results: [prochaine, faite] } })
    render(<CadenceFrise leadId={1489} />)
    // QJ-LISIBILITÉ — les touches passées sont repliées par défaut.
    await waitFor(() => expect(screen.getAllByTestId('cadence-frise-etape')).toHaveLength(1))
    // L5F-216 — une seule touche passée se dit au singulier, jamais « touche(s) ».
    fireEvent.click(screen.getByRole('button', { name: 'Afficher la touche passée' }))
    expect(screen.getAllByTestId('cadence-frise-etape')).toHaveLength(2)
    // Une seule ligne d'action rendue (`relance-etape-row`, mode compact) :
    // celle de la prochaine touche à faire — la touche déjà faite n'en a pas.
    expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(1)
    expect(screen.getByRole('button', { name: /^Fait$/ })).toBeInTheDocument()
  })

  it('une touche en retard affiche aussi ses actions, même si elle n\'est pas la « prochaine »', async () => {
    const prochaine = { ...ETAPES[0], id: 501, statut: 'a_faire', overdue: false }
    const retard = { ...ETAPES[1], id: 503, statut: 'a_faire', overdue: true }
    crmApi.getRelanceEtapesLead.mockResolvedValue({ data: { count: 2, results: [prochaine, retard] } })
    render(<CadenceFrise leadId={1489} />)
    await waitFor(() => expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(2))
  })

  it('clic Fait → Confirmer appelle marquerRelanceEtapeFait et déclenche onChanged (frise ET fiche)', async () => {
    const prochaine = { ...ETAPES[0], id: 501, statut: 'a_faire', overdue: false }
    crmApi.getRelanceEtapesLead.mockResolvedValue({ data: { count: 1, results: [prochaine] } })
    const onChanged = vi.fn()
    render(<CadenceFrise leadId={1489} onChanged={onChanged} />)
    await waitFor(() => expect(screen.getByRole('button', { name: /^Fait$/ })).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    // QJ-QUESTIONS — une réponse est désormais OBLIGATOIRE avant Confirmer.
    cliquerDans('Pas joint', 'Pas de réponse')
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(crmApi.marquerRelanceEtapeFait)
      .toHaveBeenCalledWith(501, { outcome: 'non_joint' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
  })

  it('CADX — deux cadences : la touche actionnable est la plus PROCHE dans le temps, comme le cockpit', async () => {
    // Scénario Med Den (15/09) : le serveur renvoie l'après-devis (demain)
    // AVANT le contact (aujourd'hui) — l'ancien « première dans l'ordre
    // serveur » rendait actionnable la touche de demain pendant que le
    // cockpit affichait celle d'aujourd'hui. La règle est désormais LA MÊME
    // des deux côtés : la plus proche échéance.
    const demain = { ...ETAPES[0], id: 9101, cadence: 'apres_devis', ordre: 7, statut: 'a_faire', libelle: 'Validité de la proposition', due_date: '2099-01-02', due_at: '2099-01-02T07:30:00Z', overdue: false }
    const aujourdhui = { ...ETAPES[0], id: 9102, cadence: 'contact', ordre: 3, statut: 'a_faire', libelle: 'Appel 2 (répondeur)', due_date: '2099-01-01', due_at: '2099-01-01T08:00:00Z', overdue: false }
    crmApi.getRelanceEtapesLead.mockResolvedValue({ data: { count: 2, results: [demain, aujourdhui] } })
    render(<CadenceFrise leadId={348} />)
    await screen.findByText('Appel 2 (répondeur)')
    const lis = screen.getAllByTestId('cadence-frise-etape')
    // Ordre d'affichage : chronologique (le contact d'aujourd'hui d'abord).
    expect(lis[0]).toHaveTextContent('Appel 2 (répondeur)')
    // Actionnable : la ligne compacte est rendue pour LA touche la plus
    // proche — et une seule. CAD44 : ces deux touches sont À VENIR (2099) :
    // la ligne offre Appeler/WhatsApp/Reporter, jamais « Fait » — on la
    // repère donc par « Reporter ».
    const boutonsReporter = screen.getAllByRole('button', { name: 'Reporter' })
    expect(boutonsReporter).toHaveLength(1)
    // La ligne d'action compacte porte le badge de SA famille (COCKPIT-
    // CONTRÔLE F3 : le type lu dans la table du parcours, plus la cadence
    // stockée) : c'est bien la touche « contact » la plus proche qui est
    // actionnable, jamais l'après-devis suivant.
    expect(boutonsReporter[0].closest('li')).toHaveTextContent(famille('contact_appel'))
    expect(boutonsReporter[0].closest('li')).not.toHaveTextContent(famille('suivi_appel'))
  })

  // CAD44 (TRANCHÉ 21/09/2026, MRY32 rouverte) — la frise applique la MÊME
  // règle que le cockpit : une touche À VENIR offre Appeler, WhatsApp et
  // Reporter, « Fait » (et « Sauter ») restent verrouillés jusqu'à son jour.
  it('CAD44 — une prochaine touche À VENIR : les trois gestes d’avance présents, « Fait » absent', async () => {
    const future = {
      ...ETAPES[0], id: 9201, statut: 'a_faire', overdue: false,
      due_date: '2099-03-02', due_at: '2099-03-02T09:00:00Z',
    }
    crmApi.getRelanceEtapesLead.mockResolvedValue({ data: { count: 1, results: [future] } })
    render(<CadenceFrise leadId={1489} />)
    await waitFor(() => expect(screen.getByRole('button', { name: /Reporter/ })).toBeInTheDocument())
    expect(screen.getByRole('button', { name: /Appeler/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /WhatsApp/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Fait$/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Sauter/ })).not.toBeInTheDocument()
  })

  // Décision fondateur du 24/09/2026 — le panneau d'appel reste ouvert d'une
  // réponse à l'autre. Chaque réponse enregistrée fait rafraîchir la fiche
  // (`reloadToken`) : ce rechargement ne remplace plus les lignes par le
  // spinner (qui les démontait, panneau compris) — elles restent montées et
  // se mettent à jour en place.
  it('24/09/2026 — un rechargement (reloadToken) garde la ligne montée et son panneau d’appel ouvert', async () => {
    const prochaine = { ...ETAPES[0], id: 501, statut: 'a_faire', overdue: false }
    crmApi.getRelanceEtapesLead.mockResolvedValue({ data: { count: 1, results: [prochaine] } })
    // Le script de la touche d'appel (contrat committé), lu quand le panneau s'ouvre.
    crmApi.getRelanceEtapeMessage.mockResolvedValue(reponseContrat('crm', 'relance_etape_message'))
    const { rerender } = render(<CadenceFrise leadId={1489} reloadToken={0} />)
    const bascule = await screen.findByRole('button', { name: /Script d’appel/ })
    fireEvent.click(bascule)
    expect(bascule).toHaveAttribute('aria-expanded', 'true')

    // Le rechargement reste EN VOL : c'est pendant cette lecture que la frise
    // affichait son spinner à la place des lignes.
    let resoudre
    crmApi.getRelanceEtapesLead.mockReturnValue(new Promise((r) => { resoudre = r }))
    rerender(<CadenceFrise leadId={1489} reloadToken={1} />)
    await waitFor(() => expect(crmApi.getRelanceEtapesLead).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('status', { name: 'Chargement…' })).not.toBeInTheDocument()
    expect(screen.getByTestId('relance-etape-row')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Script d’appel/ })).toHaveAttribute('aria-expanded', 'true')

    // Lecture aboutie : même ligne, même panneau, toujours ouvert.
    resoudre({ data: { count: 1, results: [prochaine] } })
    await waitFor(() => expect(screen.getByRole('button', { name: /Script d’appel/ }))
      .toHaveAttribute('aria-expanded', 'true'))
    expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(1)
  })
})
