import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { documentContrat, exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import { initState } from './draftCore'
import IdentityRail from '../../../test/FicheIdentite'
import { chipsAComplete } from './missingFields'
import CinClientLie from './CinClientLie'
import crmApi from '../../../api/crmApi'
import calepinageApi from '../../../api/calepinageApi'
import api from '../../../api/axios'
import { EVENEMENT_OUVRIR } from '../../ia/copilotMessages'
import { CANAL_LABELS, formatMAD } from '../stages'

// PUB53 — badge « Vient de la pub » gaté au rôle voyant /publicite. Comme
// ViewsManagerPopover.test.jsx, on mocke le hook plutôt que de monter un vrai
// Provider redux (ce fichier n'en a jamais eu besoin jusqu'ici) ; défaut à
// `true` pour ne rien changer aux tests LW14/LW15/LW17/LW18 existants (aucun
// n'affecte meta_ad_id, donc le badge reste absent chez eux quel que soit
// le rôle).
const isAdminOrResponsableMock = vi.fn(() => true)
vi.mock('../../../hooks/useHasPermission', () => ({
  useIsAdminOrResponsable: () => isAdminOrResponsableMock(),
}))

/* crmApi mocké → aucune requête réelle au montage ; chaque test peut surcharger
   le retour (mockResolvedValueOnce) pour les bannières LW18. */
vi.mock('../../../api/crmApi', () => ({
  default: {
    getLeadDuplicates: vi.fn(() => Promise.resolve({ data: [] })),
    getLeadClientMatch: vi.fn(() => Promise.resolve({ data: [] })),
    mergeLeads: vi.fn(() => Promise.resolve({ data: {} })),
    // QJR590 — réponse fournie par le test depuis lead_client_ecart.json.
    synchroniserClient: vi.fn(),
    // CAD152 — le panneau d'appel guidé (réponse = l'exemple COMMITTÉ).
    getPanneauAppel: vi.fn(),
    updateLead: vi.fn(),
    // SUIVI-BLOCAGE — la fenêtre d'appel embarque la frise (touches du lead) :
    // aucune touche ouverte ici → le script seul, comme avant.
    getRelanceEtapesLead: vi.fn(() => Promise.resolve({ data: { results: [] } })),
    getRelanceEtapeMessage: vi.fn(() => Promise.resolve({ data: {} })),
    marquerRelanceEtapeFait: vi.fn(),
    getMessagePremiereTouche: vi.fn(() => Promise.resolve({ data: {} })),
    getLeadVisites: vi.fn(() => Promise.resolve({ data: { visites: [] } })),
    recontacterLead: vi.fn(),
    // Le CIN de la fiche client liée (CinClientLie) : lu au clic, écrit par PATCH.
    getClient: vi.fn(),
    patchClient: vi.fn(),
  },
}))
// ACAL904 — la porte « Dessiner le toit » (calepinage du lead, idempotente).
vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { depuisLead: vi.fn(() => Promise.resolve({ data: { calepinage: 77 } })) } },
}))
vi.mock('../../../ui/confirm', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, toast: { ...actual.toast, success: vi.fn(), error: vi.fn() } }
})
vi.mock('../../../hooks/useDuplicateCheck', () => ({ useDuplicateCheck: () => [] }))
// AssigneePicker mocké en bouton cliquable pour tester le PATCH du responsable.
// ACAL1245 — `pickerReel.current = true` rend le VRAI sélecteur sous le rail.
const pickerReel = vi.hoisted(() => ({ current: false }))
vi.mock('../../../components/AssigneePicker', async (importOriginal) => {
  const { default: Reel } = await importOriginal()
  return {
    default: (props) => {
      const { value, onChange, disabled, nomServi } = props
      return pickerReel.current ? <Reel {...props} /> : (
        <button type="button" data-testid="assignee" data-nom-servi={nomServi ?? ''} disabled={disabled} onClick={() => onChange(9)}>{String(value ?? '')}</button>
      )
    },
  }
})
// ADRG20 — droits des gestes (code fin, sinon palier) : tous accordés par
// défaut ; un cas les retire pour simuler un store du registre.
const droitsRefuses = vi.hoisted(() => new Set())
vi.mock('../../sav/useDroitMetier', () => ({ default: (code) => !droitsRefuses.has(code) }))
// DatePicker (relance) → input date natif pour émettre onChange(Date) simplement.
// Le reste du barrel ui reste RÉEL (Button/Badge/Avatar/FieldSavedPulse).
vi.mock('../../../ui', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    DatePicker: ({ value, onChange, min, disabled, ...reste }) => (
      <input
        min={min ? [min.getFullYear(), min.getMonth() + 1, min.getDate()]
          .map((n) => String(n).padStart(2, '0')).join('-') : undefined}
        data-aide={reste['data-aide']}
        data-testid="relance-input"
        disabled={disabled}
        type="date"
        defaultValue={value instanceof Date && !Number.isNaN(value.getTime())
          ? value.toISOString().slice(0, 10) : ''}
        onChange={(e) => onChange(e.target.value ? new Date(`${e.target.value}T00:00:00`) : null)}
      />
    ),
  }
})

afterEach(() => { cleanup(); vi.clearAllMocks() })

const PANNEAU = exempleContrat('crm', 'panneau_appel')

// LWC2 — les actions secondaires vivent dans le menu « ⋯ ». Radix ouvre au
// clavier comme au pointeur ; le clavier est le chemin stable en jsdom.
const ouvrirPlus = () => {
  fireEvent.keyDown(screen.getByRole('button', { name: /Plus d'actions/ }), { key: 'Enter' })
}

const makeState = (over = {}) => initState({
  lead: {
    id: 7, nom: 'Karim', prenom: 'B.', societe: 'Ferme Atlas', ville: 'Agadir',
    telephone: '0612345678', email: 'karim@ex.ma', is_archived: false,
    devis_auto: { pret: false, message: 'Renseignez la facture.' },
    ...over,
  },
  mode: 'edit',
})

describe('LW14 — IdentityRail identité + actions', () => {
  let onAction
  beforeEach(() => { onAction = vi.fn() })

  it('affiche le nom, la société/ville et le testid du rail', () => {
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    expect(screen.getByTestId('lw-identity-rail')).toBeInTheDocument()
    expect(screen.getByText('Karim B.')).toBeInTheDocument()
    expect(screen.getByText('Ferme Atlas')).toBeInTheDocument()
    expect(screen.getByText('· Agadir')).toBeInTheDocument()
  })

  it('un lead en standby affiche sa date de reprise', () => {
    // ACVI74 — les trois formes du contrat lead.json.
    const contrat = documentContrat('crm', 'lead')
    const { unmount } = render(
      <IdentityRail state={makeState(contrat.exemple_standby)} onAction={onAction} users={[]} />,
    )
    expect(screen.getByTestId('badge-parcage').textContent).toBe("En attente jusqu'au 15/12/2026")
    unmount()
    const nurture = render(
      <IdentityRail state={makeState(contrat.exemple)} onAction={onAction} users={[]} />,
    )
    expect(screen.getByTestId('badge-parcage').textContent).toBe('Nurture')
    expect(screen.getByTestId('badge-parcage').getAttribute('title')).toBe('Injoignable après plusieurs essais')
    nurture.unmount()
    render(<IdentityRail state={makeState(contrat.exemple_vide)} onAction={onAction} users={[]} />)
    expect(screen.queryByTestId('badge-parcage')).toBeNull()
  })

  it('rend les liens de contact tel:/mailto:', () => {
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    expect(document.querySelector('a[href="tel:0612345678"]')).toBeInTheDocument()
    expect(document.querySelector('a[href="mailto:karim@ex.ma"]')).toBeInTheDocument()
  })

  it('WhatsApp armé sur un numéro valide, désactivé sur un numéro invalide', async () => {
    const { rerender } = render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    expect(await screen.findByRole('button', { name: 'WhatsApp' })).not.toBeDisabled()
    rerender(<IdentityRail state={makeState({ telephone: '123', whatsapp: '' })} onAction={onAction} users={[]} />)
    expect(screen.getByRole('button', { name: 'WhatsApp' })).toBeDisabled()
  })

  it('A-12 — la raison vraie est écrite à côté des boutons : aucun numéro, ou numéro invalide', async () => {
    const rail = (over) => <IdentityRail state={makeState(over)} onAction={onAction} users={[]} />
    const { rerender } = render(rail({ telephone: '', whatsapp: '' }))
    // Dans le bandeau, puis dans le panneau une fois les étapes lues : sans numéro, ni Appeler ni WhatsApp.
    await waitFor(() => expect(screen.getAllByText('Aucun numéro sur cette fiche')).toHaveLength(2))
    expect(screen.queryByText('Numéro de téléphone invalide')).toBeNull()
    expect(screen.queryByRole('button', { name: /WhatsApp|^Appeler$/ })).toBeNull()
    rerender(rail({ telephone: '123', whatsapp: '' }))
    expect(screen.getByText('Numéro de téléphone invalide')).toBeVisible()
    expect(screen.queryByText('Aucun numéro sur cette fiche')).toBeNull()
    rerender(rail())
    expect(screen.queryByText(/Numéro de téléphone invalide|Aucun numéro sur cette fiche/)).toBeNull()
  })

  it('Devis auto verrouillé tant que devis_auto.pret est faux', () => {
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    expect(screen.getByRole('button', { name: /Devis auto/ })).toBeDisabled()
  })

  it('Devis auto déverrouillé appelle onAction(open-devis, auto)', () => {
    render(<IdentityRail state={makeState({ devis_auto: { pret: true } })} onAction={onAction} users={[]} />)
    fireEvent.click(screen.getByRole('button', { name: /Devis auto/ }))
    expect(onAction).toHaveBeenCalledWith('open-devis', 'auto')
  })

  // LWC2 — les 4 actions secondaires ont quitté la pile pour le menu « ⋯ » ;
  // les handlers, eux, sont les mêmes (mêmes clés onAction).
  it("AIC34 — « Demander à l'assistant » émet l'événement avec lead_id et ecran", async () => {
    const recu = vi.fn()
    window.addEventListener(EVENEMENT_OUVRIR, recu)
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    ouvrirPlus()
    fireEvent.click(await screen.findByRole('menuitem', { name: /Demander à l'assistant/ }))
    window.removeEventListener(EVENEMENT_OUVRIR, recu)
    expect(recu).toHaveBeenCalledTimes(1)
    const detail = recu.mock.calls[0][0].detail
    expect(detail.lead_id).toBe(makeState().server.id)
    expect(detail.ecran).toBe(window.location.pathname)
    expect(detail.envoyer).toBe(true)
    expect(detail.question).toMatch(/Résume-moi ce lead/)
    expect(onAction).not.toHaveBeenCalled()
  })

  it('ACAL904 — « Dessiner le toit » visible sans menu ouvre le calepinage ; plus de porte jumelle', async () => {
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => null)
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    fireEvent.click(screen.getByRole('button', { name: /Dessiner le toit/ }))
    await waitFor(() => expect(ouvrir).toHaveBeenCalledWith('/calepinage/77', '_blank', 'noopener'))
    expect(onAction).not.toHaveBeenCalledWith('toiture-3d')
    ouvrirPlus()
    await screen.findByRole('menuitem', { name: /Convertir en client/ })
    expect(screen.queryByRole('menuitem', { name: /Concevoir la toiture/ })).toBeNull()
    expect(screen.queryByRole('menuitem', { name: /module Calepinage/ })).toBeNull()
    ouvrir.mockRestore()
  })

  // ACAL1271 — Safari iOS bloque un window.open posé APRÈS un await : l'onglet est pré-ouvert dans le tap.
  it('ACAL1271 — « Dessiner le toit » pré-ouvre l’onglet AVANT la réponse du serveur, puis le dirige vers l’atelier', async () => {
    let resoudre
    calepinageApi.calepinages.depuisLead.mockImplementationOnce(
      () => new Promise((r) => { resoudre = r }),
    )
    const onglet = { location: { href: '' }, close: vi.fn(), opener: {} }
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => onglet)
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    fireEvent.click(screen.getByRole('button', { name: /Dessiner le toit/ }))
    // Le serveur n'a pas encore répondu : l'onglet est déjà ouvert (dans le geste).
    expect(ouvrir).toHaveBeenCalledTimes(1)
    expect(onglet.location.href).toBe('')
    resoudre({ data: { calepinage: 77 } })
    await waitFor(() => expect(onglet.location.href).toBe('/calepinage/77'))
    expect(ouvrir).toHaveBeenCalledTimes(1)
    expect(onglet.close).not.toHaveBeenCalled()
    ouvrir.mockRestore()
  })

  it('ACAL1271 — refus du serveur : l’onglet pré-ouvert est refermé', async () => {
    calepinageApi.calepinages.depuisLead.mockRejectedValueOnce({ response: { data: { lead: ['Refusé.'] } } })
    const onglet = { location: { href: '' }, close: vi.fn(), opener: {} }
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => onglet)
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    fireEvent.click(screen.getByRole('button', { name: /Dessiner le toit/ }))
    await waitFor(() => expect(onglet.close).toHaveBeenCalledTimes(1))
    expect(onglet.location.href).toBe('')
    ouvrir.mockRestore()
  })

  it('ACAL1271 — refus du serveur : le motif est dit, précédé du nom du geste', async () => {
    const { toast } = await import('../../../ui/confirm')
    toast.error.mockClear()
    calepinageApi.calepinages.depuisLead.mockRejectedValueOnce({ response: { data: { lead: ['Refusé.'] } } })
    const onglet = { location: { href: '' }, close: vi.fn(), opener: {} }
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => onglet)
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    fireEvent.click(screen.getByRole('button', { name: /Dessiner le toit/ }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Module Calepinage : Refusé.'))
    ouvrir.mockRestore()
  })

  it('ACAL1271 — le serveur ne rend aucun calepinage : l’onglet pré-ouvert est refermé et c’est dit', async () => {
    const { toast } = await import('../../../ui/confirm')
    toast.error.mockClear()
    calepinageApi.calepinages.depuisLead.mockResolvedValueOnce({ data: {} })
    const onglet = { location: { href: '' }, close: vi.fn(), opener: {} }
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => onglet)
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    fireEvent.click(screen.getByRole('button', { name: /Dessiner le toit/ }))
    await waitFor(() => expect(onglet.close).toHaveBeenCalledTimes(1))
    expect(onglet.location.href).toBe('')
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/^Module Calepinage : .*rien n’a été ouvert/))
    ouvrir.mockRestore()
  })

  // ACAL1271 — l'ordre se lit par l'ORDRE DES APPELS des faux : l'onglet est ouvert AVANT la requête du serveur (jamais après).
  it('ACAL1271 — ordre des appels : window.open (onglet vide) PUIS la requête depuisLead, jamais l’inverse', async () => {
    const appels = []
    calepinageApi.calepinages.depuisLead.mockImplementationOnce(() => {
      appels.push('depuisLead')
      return Promise.resolve({ data: { calepinage: 77 } })
    })
    const onglet = { location: { href: '' }, close: vi.fn(), opener: {} }
    const ouvrir = vi.spyOn(window, 'open').mockImplementation((...args) => { appels.push(['open', ...args]); return onglet })
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    fireEvent.click(screen.getByRole('button', { name: /Dessiner le toit/ }))
    await waitFor(() => expect(onglet.location.href).toBe('/calepinage/77'))
    expect(appels).toEqual([['open', '', '_blank'], 'depuisLead'])
    ouvrir.mockRestore()
  })

  // ACAL1271 — un refus 4xx comme une panne 5xx : l'onglet pré-ouvert est refermé, rien n'y est chargé, et c'est dit.
  it.each([
    ['4xx avec motif (403)', { response: { status: 403, data: { detail: 'Accès refusé.' } } }, 'Module Calepinage : Accès refusé.'],
    ['4xx sur le lead (400)', { response: { status: 400, data: { lead: ['Lead introuvable.'] } } }, 'Module Calepinage : Lead introuvable.'],
    ['5xx sans motif lisible (502, page HTML vide)', { response: { status: 502, data: '' } }, 'Module Calepinage : le calepinage n’a pas pu être ouvert.'],
    ['5xx (500, corps vide)', { response: { status: 500, data: {} } }, 'Module Calepinage : le calepinage n’a pas pu être ouvert.'],
  ])('ACAL1271 — refus du serveur %s : l’onglet pré-ouvert est refermé et le motif est dit', async (_nom, erreur, phrase) => {
    const { toast } = await import('../../../ui/confirm')
    toast.error.mockClear()
    const appels = []
    calepinageApi.calepinages.depuisLead.mockImplementationOnce(() => { appels.push('depuisLead'); return Promise.reject(erreur) })
    const onglet = { location: { href: '' }, close: vi.fn(() => appels.push('close')), opener: {} }
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => { appels.push('open'); return onglet })
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    fireEvent.click(screen.getByRole('button', { name: /Dessiner le toit/ }))
    await waitFor(() => expect(onglet.close).toHaveBeenCalledTimes(1))
    expect(appels).toEqual(['open', 'depuisLead', 'close']) // ouvert avant la requête, refermé après le refus
    expect(onglet.location.href).toBe('')
    expect(ouvrir).toHaveBeenCalledTimes(1) // aucune seconde fenêtre « de secours »
    expect(toast.error).toHaveBeenCalledWith(phrase)
    ouvrir.mockRestore()
  })

  it('Convertir route par onAction depuis le menu « ⋯ »', async () => {
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    ouvrirPlus()
    fireEvent.click(await screen.findByRole('menuitem', { name: /Convertir en client/ }))
    expect(onAction).toHaveBeenCalledWith('convert')
  })

  it('Archiver route par onAction depuis le menu « ⋯ »', async () => {
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    ouvrirPlus()
    fireEvent.click(await screen.findByRole('menuitem', { name: /Archiver/ }))
    expect(onAction).toHaveBeenCalledWith('archive')
  })

  it('Archiver reste inerte pendant archiveBusy (garde destructive conservée)', async () => {
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} archiveBusy />)
    ouvrirPlus()
    const item = await screen.findByRole('menuitem', { name: /Archiver/ })
    expect(item).toHaveAttribute('data-disabled')
    fireEvent.click(item)
    expect(onAction).not.toHaveBeenCalledWith('archive')
  })

  it('masque « Convertir » quand le lead est déjà rattaché à un client', async () => {
    render(<IdentityRail state={makeState({ client: 42 })} onAction={onAction} users={[]} />)
    ouvrirPlus()
    await screen.findByRole('menuitem', { name: /Archiver/ })
    expect(screen.queryByRole('menuitem', { name: /Convertir en client/ })).toBeNull()
  })

  it('affiche « Restaurer » pour un lead archivé', async () => {
    render(<IdentityRail state={makeState({ is_archived: true })} onAction={onAction} users={[]} />)
    ouvrirPlus()
    expect(await screen.findByRole('menuitem', { name: /Restaurer/ })).toBeInTheDocument()
  })

  it('rend les chips QX28 selon les données prêtes', () => {
    render(<IdentityRail
      state={makeState({ roof_point: { lat: 30, lng: -9 }, facture_hiver: 650, devis_auto: { pret: true } })}
      onAction={onAction}
      users={[]}
    />)
    expect(screen.getByText(/Toit épinglé/)).toBeInTheDocument()
    expect(screen.getByText(/Facture saisie/)).toBeInTheDocument()
    expect(screen.getByText(/Prêt à deviser/)).toBeInTheDocument()
  })

  // ACAL1269 — pompage (agricole) : champ au sol, gasoil — ni toit ni facture d'électricité.
  it('ACAL1269 — lead agricole : ni « Toit non épinglé » ni « Facture manquante », « Prêt à deviser » reste', () => {
    render(<IdentityRail
      state={makeState({ type_installation: 'agricole', devis_auto: { pret: true, manquants: [], requis: [] } })}
      onAction={onAction}
      users={[]}
    />)
    expect(screen.queryByText(/Toit/)).toBeNull()
    expect(screen.queryByText(/Facture (manquante|saisie)/)).toBeNull()
    expect(screen.getByText(/Prêt à deviser/)).toBeInTheDocument()
  })

  // R11-30 — la carte Conception refuse tant que le relevé du point d'eau manque : la fiche dit la même chose.
  it('R11-30 — relevé du point d\'eau requis : ni « Prêt à deviser » ni « Devis auto » actif, raison et puce', () => {
    const etat = makeState({ type_installation: 'agricole', devis_auto: {
      pret: true, manquants: [], manquants_detail: [], requis: [],
      visite_point_eau_avant_devis: { requise: true, motifs: ["niveau d'eau du forage inconnu"],
        motifs_detail: [{ champ: 'niveau_statique_m', libelle: "niveau d'eau du forage (visite)" }] },
    } })
    render(<IdentityRail state={etat} onAction={onAction} users={[]} />)
    expect(screen.queryByText(/Prêt à deviser/)).toBeNull()
    expect(screen.getByText(/Devis non prêt/)).toBeInTheDocument()
    const bouton = screen.getByRole('button', { name: /Devis automatique/ })
    expect(bouton).toBeDisabled()
    expect(bouton.title).toBe("Relevé du point d'eau à faire avant le devis : niveau d'eau du forage inconnu")
    expect(chipsAComplete(etat)).toContainEqual({
      id: 'devis:niveau_statique_m', label: "niveau d'eau du forage (visite)",
      section: 'pompage', field: 'lf-niveau-statique',
    })
  })

  it('ACAL1269 — lead résidentiel : les deux badges restent', () => {
    render(<IdentityRail state={makeState({ type_installation: 'residentiel' })} onAction={onAction} users={[]} />)
    expect(screen.getByText(/Toit non épinglé/)).toBeInTheDocument()
    expect(screen.getByText(/Facture manquante/)).toBeInTheDocument()
  })

  // T4-U1-022 — un lead résidentiel déclaré en kWh, sans facture : le serveur le dit prêt (groupe
  // facture_hiver OU conso_mensuelle_kwh) ; la fiche ne dit plus « Facture manquante » à côté de « Prêt à deviser ».
  it('consommation déclarée en kWh, sans facture : « Consommation saisie (kWh) », prêt selon le serveur', () => {
    render(<IdentityRail
      state={makeState({ conso_mensuelle_kwh: 450, facture_hiver: null, devis_auto: { pret: true, manquants: [], requis: [['facture_hiver', 'conso_mensuelle_kwh']] } })}
      onAction={onAction}
      users={[]}
    />)
    expect(screen.queryByText(/Facture manquante/)).toBeNull()
    expect(screen.getByText(/Consommation saisie \(kWh\)/)).toBeInTheDocument()
    expect(screen.getByText(/Prêt à deviser/)).toBeInTheDocument()
  })

  // T4-U3-017 — l'avertissement SERVI (kWh contredit par les factures) retire « Prêt à deviser » et grise le bouton.
  it('avertissement kwh_factures servi : « Devis non prêt », bouton grisé avec la raison', () => {
    const avertissements = { kwh_factures: '« Consommation mensuelle (kWh) » contredit les factures déclarées : corrigez la fiche.' }
    render(<IdentityRail
      state={makeState({ facture_hiver: 300, conso_mensuelle_kwh: 2000, devis_auto: { pret: true, manquants: [] }, avertissements })}
      onAction={onAction}
      users={[]}
    />)
    expect(screen.getByText(/Devis non prêt/)).toBeInTheDocument()
    expect(screen.queryByText(/Prêt à deviser/)).toBeNull()
  })

  // LW45 — état « manquant » discret RÉTABLI (l'ancien en-tête stylait aussi
  // ces chips en négatif ; le refactor LW14 les avait réduits à une absence
  // silencieuse, seule l'infobulle du CTA « Devis automatique » restait).
  it('rend les chips QX28 en état « manquant » discret quand les données sont absentes', () => {
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    expect(screen.getByText(/Toit non épinglé/)).toBeInTheDocument()
    expect(screen.getByText(/Facture manquante/)).toBeInTheDocument()
    expect(screen.getByText(/Devis non prêt/)).toBeInTheDocument()
  })
})

describe('LW15 — triade responsable · prochaine action · relance', () => {
  let onAction
  beforeEach(() => { onAction = vi.fn() })

  it('affiche le badge d\'alerte quand le lead n\'a pas de prochaine action', () => {
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    expect(screen.getByText('Sans prochaine action')).toBeInTheDocument()
  })

  it('« Planifier » (sans prochaine action) ouvre le plan via onAction(plan)', () => {
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    fireEvent.click(screen.getByRole('button', { name: /Planifier/ }))
    expect(onAction).toHaveBeenCalledWith('plan')
  })

  it('affiche le résumé de la prochaine action quand elle existe', () => {
    const state = makeState({
      next_activity: { state: 'today', due_date: '2026-08-01', summary: 'Rappeler le client' },
    })
    render(<IdentityRail state={state} onAction={onAction} users={[]} />)
    expect(screen.getByText(/Rappeler le client/)).toBeInTheDocument()
    expect(screen.queryByText('Sans prochaine action')).toBeNull()
  })

  it('changer le responsable PATCHe via onAction(set-field, owner)', () => {
    render(<IdentityRail state={makeState()} onAction={onAction} users={[{ id: 9, username: 'Meriem' }]} />)
    fireEvent.click(screen.getByTestId('assignee'))
    expect(onAction).toHaveBeenCalledWith('set-field', { key: 'owner', value: 9 })
  })

  it('ACAL1245 — le rail passe le nom du responsable servi (owner_nom) au sélecteur, liste vide', () => {
    render(<IdentityRail state={makeState({ owner_nom: 'Sami Alami' })} onAction={onAction} users={[]} />)
    expect(screen.getByTestId('assignee')).toHaveAttribute('data-nom-servi', 'Sami Alami')
  })

  it('ACAL1245 — rail et VRAI sélecteur, liste des utilisateurs vide : le nom du responsable servi, jamais « Non assigné »', () => {
    pickerReel.current = true
    try {
      const { container, unmount } = render(
        <IdentityRail state={makeState({ owner: 70, owner_nom: 'Sami Alami' })} onAction={onAction} users={[]} />)
      const triade = container.querySelector('.lw-bandeau-suivi')
      expect(triade).toHaveTextContent('Sami Alami')
      expect(triade).not.toHaveTextContent('Non assigné')
      unmount()
      // Sans responsable, le nom servi n’est pas inventé.
      const vide = render(
        <IdentityRail state={makeState({ owner: null, owner_nom: null })} onAction={onAction} users={[]} />)
      expect(vide.container.querySelector('.lw-bandeau-suivi')).toHaveTextContent('Non assigné')
    } finally {
      pickerReel.current = false
    }
  })

  it('changer la relance PATCHe via onAction(set-field, relance_date) en date locale', () => {
    render(<IdentityRail state={makeState({ exemple: true })} onAction={onAction} users={[]} />)
    fireEvent.change(screen.getByTestId('relance-input'), { target: { value: '2026-08-01' } })
    expect(onAction).toHaveBeenCalledWith('set-field', { key: 'relance_date', value: '2026-08-01' })
  })
})

describe('LW17 — score expliqué (popover des raisons)', () => {
  let onAction
  beforeEach(() => { onAction = vi.fn() })

  it('le badge de score ouvre un popover listant les raisons + le pied', async () => {
    const state = makeState({
      score: 72,
      score_label: 'Chaud',
      score_reasons: [
        { facteur: 'facture', label: 'Facture élevée', points: 20 },
        { facteur: 'canal', label: 'Canal direct', points: 15 },
        { facteur: 'recence', label: 'Lead récent', points: -8 },
        { facteur: 'completude', label: 'Profil complété', points: 45 },
      ],
    })
    render(<IdentityRail state={state} onAction={onAction} users={[]} />)
    fireEvent.click(screen.getByRole('button', { name: /Score de qualité 72/ }))
    expect(await screen.findByText('Facture élevée')).toBeInTheDocument()
    expect(screen.getByText('Canal direct')).toBeInTheDocument()
    expect(screen.getByText('Lead récent')).toBeInTheDocument()
    expect(screen.getByText(/Le score se recalcule/)).toBeInTheDocument()
    // Chaque raison servie a sa ligne, et la somme des points écrits est le score écrit.
    const points = [...document.querySelectorAll('.lw-rail-score-reasons li')].map((li) => Number.parseInt(li.textContent, 10))
    expect(points).toEqual([20, 15, -8, 45])
    expect(points.reduce((a, b) => a + b, 0)).toBe(72)
  })

  it('n\'affiche pas le bloc score quand le lead n\'a pas de score', () => {
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    expect(screen.queryByRole('button', { name: /Score de qualité/ })).toBeNull()
  })
})

describe('LW18 — bannières intelligentes (doublons · client_match)', () => {
  let onAction
  beforeEach(() => { onAction = vi.fn() })

  it('2 doublons → bannière + dialog listant 2 lignes « Fusionner ici »', async () => {
    crmApi.getLeadDuplicates.mockResolvedValueOnce({ data: [
      { id: 11, nom: 'Karim', prenom: 'B.', telephone: '0612345678', ville: 'Agadir' },
      { id: 12, nom: 'Karim', prenom: 'C.', telephone: '0612345679', ville: 'Rabat' },
    ] })
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    expect(await screen.findByText(/2 doublons probables/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Examiner/ }))
    expect(await screen.findByText('Doublons probables')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Fusionner ici/ })).toHaveLength(2)
  })

  // Le webhook du site ne fusionne plus les soumissions (règle fondateur
  // 18/08/2026) : c'est ce bandeau qui porte le rapprochement. `match_fort`
  // (même e-mail ET même téléphone) doit le dire — et rester muet sans lui.
  it('match_fort → la bannière dit « très probablement le même client »', async () => {
    crmApi.getLeadDuplicates.mockResolvedValueOnce({ data: [
      { id: 11, nom: 'Karim', prenom: 'B.', telephone: '0612345678', match_fort: true },
    ] })
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    expect(await screen.findByText(/très probablement le même client/)).toBeInTheDocument()
  })

  it('sans match_fort → libellé strictement inchangé', async () => {
    crmApi.getLeadDuplicates.mockResolvedValueOnce({ data: [
      { id: 11, nom: 'Karim', prenom: 'B.', telephone: '0612345678', match_fort: false },
    ] })
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    expect(await screen.findByText(/1 doublon probable/)).toBeInTheDocument()
    expect(screen.queryByText(/très probablement le même client/)).toBeNull()
  })

  // APX1 — la cible était `/crm/clients/42`, une route INEXISTANTE (404 réel).
  // Le lien profond vivant est `?id=` (VX220, lu par ClientList.jsx).
  it('client_match → bannière avec lien profond vers /crm?id=<pk> (jamais le 404 /crm/clients/:id)', async () => {
    crmApi.getLeadClientMatch.mockResolvedValueOnce({ data: [
      { id: 42, nom: 'Atlas Agri SARL', nb_devis: 3, nb_chantiers: 1 },
    ] })
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    expect(await screen.findByText(/correspond au client Atlas Agri SARL/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Ouvrir la fiche/ })).toHaveAttribute('href', '/crm?id=42')
  })

  // T4-X9-017 — le client que le lead porte DÉJÀ n'est pas une correspondance trouvée :
  // un seul encart sur lui (« Client lié »), jamais « Ce contact correspond … Ouvrir la fiche ».
  it('client_match = le client déjà lié → seul l’encart « Client lié »', async () => {
    crmApi.getLeadClientMatch.mockResolvedValueOnce({ data: [{ id: 42, nom: 'Atlas Agri SARL' }] })
    render(<IdentityRail state={makeState({ client: 42, client_nom: 'Atlas Agri SARL' })}
      onAction={onAction} users={[]} />)
    expect(await screen.findByTestId('lw-client-lie')).toBeInTheDocument()
    await waitFor(() => expect(crmApi.getLeadClientMatch).toHaveBeenCalled())
    expect(screen.queryByText(/correspond au client/)).toBeNull()
  })

  it('aucune bannière quand ni doublon ni client correspondant (silencieux)', async () => {
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    expect(await screen.findByText('Karim B.')).toBeInTheDocument()
    expect(screen.queryByText(/doublon/)).toBeNull()
    expect(screen.queryByText(/correspond au client/)).toBeNull()
  })

  // LW43 — garde d'identité : une réponse doublons LENTE pour le lead A ne
  // doit plus jamais peindre la bannière sur le lead B après un J/K rapide
  // (course reproduite en gardant la promesse de A EN VOL pendant le rerender
  // vers B — même patron `cancelled` que LeadDetailPage.jsx).
  it('réponse doublons du lead A résolue APRÈS navigation vers B → jamais peinte sur B', async () => {
    let resolveA
    crmApi.getLeadDuplicates.mockImplementationOnce(() => new Promise((res) => { resolveA = res }))
    const { rerender } = render(<IdentityRail state={makeState({ id: 7 })} onAction={onAction} users={[]} />)
    rerender(<IdentityRail state={makeState({ id: 8 })} onAction={onAction} users={[]} />)
    await waitFor(() => expect(crmApi.getLeadDuplicates).toHaveBeenCalledTimes(2))
    resolveA({ data: [{ id: 99, nom: 'Doublon de A', telephone: '0600000000', ville: 'Casablanca' }] })
    await screen.findByText('Karim B.')
    expect(screen.queryByText(/doublon/)).toBeNull()
  })
})

describe('LWC2 — bande « Faits clés » (remplace la pile de boutons)', () => {
  let onAction
  beforeEach(() => { onAction = vi.fn() })

  const DEVIS = [{
    id: 5, reference: 'DEV-2026-07-0003', statut: 'envoye',
    total_ttc: '48500.00', date_creation: '2026-07-30T12:00:00Z',
    retenu: true, // L5F-294 : le serveur marque le devis retenu, l'écran ne choisit plus
  }]

  it('affiche le montant du dernier devis, son statut et sa référence', () => {
    const { container } = render(<IdentityRail state={makeState({ devis: DEVIS })} onAction={onAction} users={[]} />)
    expect(screen.getByText('Montant du devis')).toBeInTheDocument()
    // `formatMAD` sépare les milliers par une espace fine insécable : on
    // compare des textes NORMALISÉS (le matcher texte de RTL, lui, normalise
    // le DOM mais pas la chaîne attendue — piège classique).
    const norm = (s) => s.replace(/\s/g, ' ')
    expect(norm(container.querySelector('.lw-facts-amount').textContent))
      .toBe(norm(formatMAD(48500)))
    expect(screen.getByText('Envoyé')).toBeInTheDocument()
    expect(screen.getByText('DEV-2026-07-0003')).toBeInTheDocument()
  })

  // Du plus récent au plus ancien : le refusé et le remplacé ne valent pas
  // pour le lead ; montant, statut et référence sont ceux d'UN MÊME devis.
  const ECARTE = (statut, champs) => ({
    id: 9, reference: 'DEV-2026-08-0009', statut, total_ttc: '90000.00',
    date_creation: '2026-08-30T12:00:00Z', ...champs,
  })

  it.each([
    ['refusé', ECARTE('refuse')],
    ['remplacé', ECARTE('envoye', { is_active: false, superseded_by: 5 })],
  ])('devis le plus récent %s : montant, statut et référence du devis retenu', (_cas, ecarte) => {
    const { container } = render(<IdentityRail state={makeState({ devis: [ecarte, ...DEVIS] })} onAction={onAction} users={[]} />)
    expect(container.querySelector('.lw-facts-amount').textContent).toBe(formatMAD(48500))
    expect(screen.getByTestId('lw-lien-devis')).toHaveTextContent('DEV-2026-07-0003')
    expect(screen.getByTestId('lw-lien-devis')).toHaveAttribute('href', '/ventes/devis?devis=5')
    expect(screen.getByText('Envoyé')).toBeInTheDocument()
    expect(screen.queryByText('DEV-2026-08-0009')).toBeNull()
  })

  it('aucun devis retenu : pas de ligne « Montant du devis » (jamais « 0 MAD »)', () => {
    render(<IdentityRail state={makeState({ devis: [ECARTE('refuse')], canal: 'site_web' })} onAction={onAction} users={[]} />)
    expect(screen.getByText('Canal')).toBeInTheDocument()
    expect(screen.queryByText('Montant du devis')).toBeNull()
  })

  it('n’affiche JAMAIS un prix d’achat ni une marge (total TTC client seulement)', () => {
    const state = makeState({ devis: [{ ...DEVIS[0], prix_achat: '31000.00', marge: '17500.00' }] })
    const { container } = render(<IdentityRail state={state} onAction={onAction} users={[]} />)
    const facts = container.querySelector('.lw-facts')
    expect(facts.textContent).not.toMatch(/31\s?000|17\s?500|marge/i)
  })

  it('affiche le canal via CANAL_LABELS (jamais la clé brute)', () => {
    render(<IdentityRail state={makeState({ canal: 'meta_ads' })} onAction={onAction} users={[]} />)
    expect(screen.getByText('Canal')).toBeInTheDocument()
    expect(screen.getByText(CANAL_LABELS.meta_ads)).toBeInTheDocument()
  })

  // Le chatter embarqué (LW30) est trié ÉPINGLÉS D'ABORD : la 1re ligne n'est
  // pas la plus récente, et un log automatique n'est pas un « échange ».
  it('« Dernier échange » = touche humaine la PLUS RÉCENTE du chatter embarqué', () => {
    const state = makeState({
      chatter_recent: [
        { id: 1, kind: 'note', body: 'épinglée', created_at: '2026-06-01T12:00:00Z' },
        { id: 2, kind: 'modification', body: 'stage', created_at: '2026-07-31T12:00:00Z' },
        { id: 3, kind: 'appel', body: 'rappel', created_at: '2026-07-28T12:00:00Z' },
      ],
    })
    render(<IdentityRail state={state} onAction={onAction} users={[]} />)
    expect(screen.getByText('Dernier échange')).toBeInTheDocument()
    expect(screen.getByText('28/07/2026')).toBeInTheDocument()
  })

  it.each([
    ['un seul appel non joint', [{ id: 1, kind: 'appel', outcome: 'non_joint', created_at: '2026-07-28T12:00:00Z' }]],
    ['une note après un vieil appel', [
      { id: 2, kind: 'note', created_at: '2026-07-28T12:00:00Z' },
      { id: 1, kind: 'appel', outcome: 'joint', created_at: '2026-07-01T12:00:00Z' }]],
  ])('%s : « Dernière activité », pas « Dernier échange »', (_cas, chatter_recent) => {
    render(<IdentityRail state={makeState({ chatter_recent })} onAction={onAction} users={[]} />)
    expect(screen.getByText('Dernière activité')).toBeInTheDocument()
    expect(screen.getByText('28/07/2026')).toBeInTheDocument()
    expect(screen.queryByText('Dernier échange')).toBeNull()
  })

  it('omet « Dernier échange » quand le chatter embarqué ne porte aucune touche humaine', () => {
    const state = makeState({
      chatter_recent: [{ id: 2, kind: 'creation', body: 'créé', created_at: '2026-07-31T12:00:00Z' }],
      canal: 'site_web',
    })
    render(<IdentityRail state={state} onAction={onAction} users={[]} />)
    expect(screen.queryByText('Dernier échange')).toBeNull()
  })

  it('aucune bande du tout quand le lead ne porte aucun fait', () => {
    const { container } = render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    expect(container.querySelector('.lw-facts')).toBeNull()
  })

  // La bande est un pur rendu du payload déjà chargé : elle ne doit RIEN
  // déclencher de plus que les 2 GET des bannières LW18.
  it('n’émet AUCUN appel réseau supplémentaire', async () => {
    const state = makeState({
      devis: DEVIS, canal: 'meta_ads',
      chatter_recent: [{ id: 3, kind: 'appel', body: 'rappel', created_at: '2026-07-28T12:00:00Z' }],
    })
    render(<IdentityRail state={state} onAction={onAction} users={[]} />)
    await screen.findByText('Montant du devis')
    expect(crmApi.getLeadDuplicates).toHaveBeenCalledTimes(1)
    expect(crmApi.getLeadClientMatch).toHaveBeenCalledTimes(1)
    // `points-contact/` (l'autre source « dernier échange ») reste l'affaire de
    // l'onglet Historique : le rail ne peut structurellement pas l'appeler.
    expect(crmApi.getLeadPointsContact).toBeUndefined()
  })
})

describe('CAD152 — les tel: du rail ouvrent le panneau d’appel AVANT de composer', () => {
  let onAction
  beforeEach(() => {
    onAction = vi.fn()
    crmApi.getPanneauAppel.mockResolvedValue(reponseContrat('crm', 'panneau_appel'))
  })

  it('le lien du numéro ouvre la modale d’appel (script + questions), sans composer', async () => {
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    fireEvent.click(document.querySelector('a[href="tel:0612345678"]'))
    const modale = await screen.findByRole('dialog')
    expect(modale).toHaveTextContent('Appel — Karim B.')
    await waitFor(() => expect(crmApi.getPanneauAppel).toHaveBeenCalledWith(7))
    expect(await screen.findByTestId('script-accroche'))
      .toHaveTextContent(PANNEAU.script.message)
    expect(screen.getByRole('button', { name: /Composer le numéro/ })).toBeInTheDocument()
  })

  it('« Appeler » du menu « ⋯ » ouvre la même modale', async () => {
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    ouvrirPlus()
    fireEvent.click(await screen.findByRole('menuitem', { name: /Appeler/ }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('Appel — Karim B.')
  })

  it('lecture des étapes en échec : avis + Réessayer, jamais « relancez la cadence » (AERR102)', async () => {
    crmApi.getRelanceEtapesLead.mockRejectedValueOnce(new Error('délai'))
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    fireEvent.click(document.querySelector('a[href="tel:0612345678"]'))
    expect(await screen.findByTestId('lw-appel-etapes-illisibles')).toHaveTextContent('Étapes de suivi illisibles')
    expect(screen.queryByTestId('lw-appel-sans-touche')).not.toBeInTheDocument()
    fireEvent.click(within(screen.getByTestId('lw-appel-etapes-illisibles')).getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('lw-appel-sans-touche')).toBeInTheDocument()
  })

  it('issue notée et plus aucune touche : « Appel noté », jamais « Aucune étape » (A6-01)', async () => {
    const touche = exempleContrat('crm', 'relance_etape_v2').results
      .find((e) => e.statut === 'a_faire' && e.canal === 'appel')
    crmApi.getRelanceEtapesLead.mockResolvedValueOnce({ data: { results: [touche] } })
    crmApi.marquerRelanceEtapeFait.mockResolvedValue({ data: {} })
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    fireEvent.click(document.querySelector('a[href="tel:0612345678"]'))
    const zone = await screen.findByTestId('lw-appel-touches')
    fireEvent.click(await within(zone).findByRole('button', { name: /^Fait$/ }))
    fireEvent.click(within(zone).getByRole('button', { name: 'Pas joint' }))
    fireEvent.click(within(zone).getByRole('button', { name: 'Pas de réponse' }))
    fireEvent.click(within(zone).getByRole('button', { name: 'Confirmer' }))
    expect(await screen.findByTestId('lw-appel-note')).toHaveTextContent('Appel noté')
    expect(screen.queryByTestId('lw-appel-sans-touche')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Fermer et continuer' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('une réponse enregistrée depuis la modale rafraîchit la fiche (onAction refresh)', async () => {
    crmApi.updateLead.mockResolvedValue({ data: { id: 7, score: 55 } })
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    fireEvent.click(document.querySelector('a[href="tel:0612345678"]'))
    const bandeau = await screen.findByTestId('bandeau-profil-suppose')
    const occupation = PANNEAU.champs_a_poser.find((q) => q.champ === 'occupation_jour')
    fireEvent.click(within(bandeau).getByRole('button', { name: occupation.choix[0].libelle }))
    await waitFor(() => expect(crmApi.updateLead)
      .toHaveBeenCalledWith(7, { occupation_jour: occupation.choix[0].valeur }))
    await waitFor(() => expect(onAction).toHaveBeenCalledWith('refresh'))
  })
})

describe('ERR-QAH-CRM-CHATTER-STAGE-CHANGE-MISSING — refresh après changement d’étape', () => {
  let onAction
  beforeEach(() => { onAction = vi.fn(() => Promise.resolve()) })

  // Le PATCH d'étape (`crmApi.updateLead`) répond avec le sérialiseur
  // d'ÉCRITURE, qui n'embarque PAS `chatter_recent` (LW30 : réservé au
  // RETRIEVE) — SET_SERVER remplace `state.server` tel quel côté moteur,
  // vidant l'historique affiché (« Historique » + « Historique en un coup
  // d'œil ») jusqu'au rechargement, alors que le serveur a bien écrit
  // l'entrée « Étape : … ». La fiche doit donc rafraîchir la vérité serveur
  // (onAction('refresh'), même geste que CAD152) juste après le changement
  // d'étape — SANS quoi l'historique déjà affiché reste perdu jusqu'à F5.
  it('changer l’étape depuis le menu du rail enchaîne onAction(refresh) après onAction(change-stage)', async () => {
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    fireEvent.keyDown(screen.getByTitle("Changer l'étape du lead"), { key: 'Enter' })
    const items = await screen.findAllByTitle(/^Passer à/)
    fireEvent.click(items[0])
    expect(onAction).toHaveBeenCalledWith('change-stage', expect.any(String))
    await waitFor(() => expect(onAction).toHaveBeenCalledWith('refresh'))
  })
})

describe('PUB53 — badge « Vient de la pub » (traçabilité retour lead Meta → ad)', () => {
  let onAction
  beforeEach(() => {
    onAction = vi.fn()
    isAdminOrResponsableMock.mockReturnValue(true)
  })

  it('affiche le badge + lien vers /publicite/ad/:id pour un lead Meta, rôle autorisé', () => {
    render(<IdentityRail
      state={makeState({ meta_ad_id: '120210000000001' })}
      onAction={onAction}
      users={[]}
    />)
    const link = screen.getByRole('link', { name: /Vient de la pub/ })
    expect(link).toHaveAttribute('href', '/publicite/ad/120210000000001')
    expect(link).toHaveAttribute('target', '_blank')
  })

  it('masque le badge quand le lead n\'a pas de meta_ad_id (lead non-Meta)', () => {
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    expect(screen.queryByRole('link', { name: /Vient de la pub/ })).toBeNull()
  })

  it('masque le badge pour un rôle qui ne voit pas /publicite, même sur un lead Meta', () => {
    isAdminOrResponsableMock.mockReturnValue(false)
    render(<IdentityRail
      state={makeState({ meta_ad_id: '120210000000001' })}
      onAction={onAction}
      users={[]}
    />)
    expect(screen.queryByRole('link', { name: /Vient de la pub/ })).toBeNull()
  })
})

/* QJR590 — le client lié et l'écart lead ↔ fiche client (contrat
   lead_client_ecart.json : GET lead {client, client_nom, client_ecart} ;
   POST synchroniser-client -> {client_ecart, champs_mis_a_jour}). */
describe('IdentityRail — QJR590 fiche client liée', () => {
  const GET_LEAD = exempleContrat('crm', 'lead_client_ecart', 'exemple_get_lead')

  it('affiche le client lié et, s’il y a un écart, l’avertissement + le bouton', async () => {
    const onAction = vi.fn()
    crmApi.synchroniserClient.mockResolvedValueOnce({ data: exempleContrat('crm', 'lead_client_ecart') })
    render(<IdentityRail state={makeState(GET_LEAD)} onAction={onAction} users={[]} />)
    const bandeau = screen.getByTestId('lw-client-lie')
    expect(bandeau.textContent).toContain(`Client lié : ${GET_LEAD.client_nom}`)
    expect(bandeau.textContent).toContain('La fiche client diffère du lead')
    fireEvent.click(within(bandeau).getByRole('button', { name: 'Mettre à jour la fiche client' }))
    await waitFor(() => expect(crmApi.synchroniserClient).toHaveBeenCalledWith(7))
    await waitFor(() => expect(onAction).toHaveBeenCalledWith('refresh'))
  })

  it('aucun écart → client lié sans avertissement ni bouton', () => {
    render(<IdentityRail state={makeState({ ...GET_LEAD, client_ecart: [] })} onAction={vi.fn()} users={[]} />)
    const bandeau = screen.getByTestId('lw-client-lie')
    expect(bandeau.textContent).not.toContain('diffère')
    expect(within(bandeau).queryByRole('button', { name: 'Mettre à jour la fiche client' })).toBeNull()
    // Le seul geste du bandeau sans écart : le CIN de la fiche client liée.
    expect(within(bandeau).getAllByRole('button')).toHaveLength(1)
    expect(within(bandeau).getByTestId('lw-cin-ouvrir')).toBeInTheDocument()
  })

  it('pas de client lié → pas de bandeau', () => {
    render(<IdentityRail state={makeState()} onAction={vi.fn()} users={[]} />)
    expect(screen.queryByTestId('lw-client-lie')).toBeNull()
  })
})

/* AGR417 (D-AGR-9) — incohérence de segment (AGR405) et segment suggéré
   (AGR406), fixtures importées du contrat partagé lead_pompage.json. Le
   changement de type est TOUJOURS manuel : confirmation, puis un PATCH
   {type_installation} seul. */
describe('IdentityRail — AGR417 bandeaux de segment', () => {
  const INCOHERENT = exempleContrat('crm', 'lead_pompage', 'exemple_incoherent')

  it('le bandeau d’incohérence s’affiche avec le message du serveur', () => {
    render(<IdentityRail state={makeState(INCOHERENT)} onAction={vi.fn()} users={[]} />)
    const bandeau = screen.getByTestId('lw-incoherence-segment')
    expect(bandeau.textContent).toContain(INCOHERENT.incoherence_segment.message)
    expect(within(bandeau).getByRole('button', { name: 'Passer en Agricole' })).toBeInTheDocument()
  })

  it('le segment suggéré s’affiche « à confirmer » avec sa raison', () => {
    render(<IdentityRail state={makeState(INCOHERENT)} onAction={vi.fn()} users={[]} />)
    const bandeau = screen.getByTestId('lw-segment-suggere')
    expect(bandeau.textContent).toContain('Segment probable : agricole')
    expect(bandeau.textContent).toContain(INCOHERENT.segment_suggere.raison)
    expect(bandeau.textContent).toContain('à confirmer')
  })

  it('sans clic, aucun PATCH', () => {
    render(<IdentityRail state={makeState(INCOHERENT)} onAction={vi.fn()} users={[]} />)
    expect(crmApi.updateLead).not.toHaveBeenCalled()
  })

  it('confirmation refusée → aucun PATCH', async () => {
    const spy = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<IdentityRail state={makeState(INCOHERENT)} onAction={vi.fn()} users={[]} />)
    fireEvent.click(within(screen.getByTestId('lw-incoherence-segment'))
      .getByRole('button', { name: 'Passer en Agricole' }))
    await waitFor(() => expect(spy).toHaveBeenCalled())
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    spy.mockRestore()
  })

  it('après confirmation : PATCH {type_installation: agricole} seul, puis refresh', async () => {
    const spy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    crmApi.updateLead.mockResolvedValueOnce({ data: {} })
    const onAction = vi.fn()
    render(<IdentityRail state={makeState(INCOHERENT)} onAction={onAction} users={[]} />)
    fireEvent.click(within(screen.getByTestId('lw-incoherence-segment'))
      .getByRole('button', { name: 'Passer en Agricole' }))
    await waitFor(() => expect(crmApi.updateLead)
      .toHaveBeenCalledWith(INCOHERENT.id, { type_installation: 'agricole' }))
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(onAction).toHaveBeenCalledWith('refresh'))
    spy.mockRestore()
  })

  it('null côté serveur → aucun bandeau', () => {
    render(<IdentityRail
      state={makeState({ ...INCOHERENT, incoherence_segment: null, segment_suggere: null })}
      onAction={vi.fn()} users={[]}
    />)
    expect(screen.queryByTestId('lw-incoherence-segment')).toBeNull()
    expect(screen.queryByTestId('lw-segment-suggere')).toBeNull()
  })
})

/* CIQ419 — bandeaux C&I : lead pro à confirmer, et devis commercial/industriel
   porté par un lead d'un autre type. Fixtures importées du contrat partagé
   lead_pro.json. Changement TOUJOURS manuel : deux boutons (celui du mode du
   devis en premier), confirmation, puis un PATCH {type_installation} seul. */
describe('IdentityRail — CIQ419 bandeaux de segment C&I', () => {
  const INCOHERENT = exempleContrat('crm', 'lead_pro', 'exemple_incoherent')

  it('le bandeau C&I affiche le message du serveur et deux boutons, le mode du devis en premier', () => {
    render(<IdentityRail state={makeState(INCOHERENT)} onAction={vi.fn()} users={[]} />)
    const bandeau = screen.getByTestId('lw-incoherence-segment')
    expect(bandeau.textContent).toContain(INCOHERENT.incoherence_segment.message)
    const noms = within(bandeau).getAllByRole('button').map((b) => b.textContent)
    expect(noms).toEqual(['Passer en Commercial', 'Passer en Industriel'])
  })

  it('devis industriel → « Passer en Industriel » en premier', () => {
    const inc = { ...INCOHERENT.incoherence_segment, mode_devis: 'industriel' }
    render(<IdentityRail state={makeState({ ...INCOHERENT, incoherence_segment: inc })} onAction={vi.fn()} users={[]} />)
    const noms = within(screen.getByTestId('lw-incoherence-segment'))
      .getAllByRole('button').map((b) => b.textContent)
    expect(noms).toEqual(['Passer en Industriel', 'Passer en Commercial'])
  })

  it('le segment pro suggéré s’affiche « à confirmer » avec sa raison', () => {
    render(<IdentityRail state={makeState(INCOHERENT)} onAction={vi.fn()} users={[]} />)
    const bandeau = screen.getByTestId('lw-segment-suggere')
    expect(bandeau.textContent).toContain('Segment probable : commercial')
    expect(bandeau.textContent).toContain(INCOHERENT.segment_suggere.raison)
    expect(bandeau.textContent).toContain('à confirmer')
  })

  it('sans clic, aucun PATCH', () => {
    render(<IdentityRail state={makeState(INCOHERENT)} onAction={vi.fn()} users={[]} />)
    expect(crmApi.updateLead).not.toHaveBeenCalled()
  })

  it('après confirmation : PATCH {type_installation: industriel} seul', async () => {
    const spy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    crmApi.updateLead.mockResolvedValueOnce({ data: {} })
    const onAction = vi.fn()
    render(<IdentityRail state={makeState(INCOHERENT)} onAction={onAction} users={[]} />)
    fireEvent.click(within(screen.getByTestId('lw-incoherence-segment'))
      .getByRole('button', { name: 'Passer en Industriel' }))
    await waitFor(() => expect(crmApi.updateLead)
      .toHaveBeenCalledWith(INCOHERENT.id, { type_installation: 'industriel' }))
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(onAction).toHaveBeenCalledWith('refresh'))
    spy.mockRestore()
  })

  it('null côté serveur → aucun bandeau', () => {
    const lead = exempleContrat('crm', 'lead_pro')
    render(<IdentityRail state={makeState(lead)} onAction={vi.fn()} users={[]} />)
    expect(screen.queryByTestId('lw-incoherence-segment')).toBeNull()
    expect(screen.queryByTestId('lw-segment-suggere')).toBeNull()
  })
})

/* ADRG20 (C-ADRG-047) — la fiche n'offre que les gestes que la route accepte :
   réaffecter (`owner`) exige `crm_reassign` ; convertir / archiver / relances
   exigent `crm_modifier`. Store Commercial du registre : `crm_modifier` sans
   `crm_reassign` ; Viewer : ni l'un ni l'autre. */
describe('ADRG20 — droits de la fiche lead', () => {
  afterEach(() => { droitsRefuses.clear() })

  it("Viewer : aucun geste d'écriture du rail (relance, segment, fiche client, doublons)", async () => {
    droitsRefuses.add('crm_modifier')
    const GET_LEAD = exempleContrat('crm', 'lead_client_ecart', 'exemple_get_lead')
    const INCOHERENT = exempleContrat('crm', 'lead_pompage', 'exemple_incoherent')
    crmApi.getLeadDuplicates.mockResolvedValueOnce({ data: [{ id: 11, nom: 'Karim', telephone: '0612345678' }] })
    render(<IdentityRail state={makeState({ ...GET_LEAD, ...INCOHERENT, id: 7 })} onAction={vi.fn()} users={[]} />)
    expect(screen.getByTitle("Vous n'avez pas le droit de modifier l'étape")).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Mettre à jour la fiche client' })).toBeDisabled()
    for (const b of screen.getAllByRole('button', { name: /^Passer en / })) expect(b).toBeDisabled()
    expect(await screen.findByRole('button', { name: /Examiner/ })).toBeDisabled()
  })

  it('sans crm_reassign : le sélecteur « Responsable » est inerte (Commercial)', () => {
    droitsRefuses.add('crm_reassign')
    const onAction = vi.fn()
    render(<IdentityRail state={makeState()} onAction={onAction} users={[{ id: 9, username: 'Meriem' }]} />)
    const picker = screen.getByTestId('assignee')
    expect(picker).toBeDisabled()
    fireEvent.click(picker)
    expect(onAction).not.toHaveBeenCalled()
  })

  it('avec crm_reassign : le sélecteur reste actif', () => {
    render(<IdentityRail state={makeState()} onAction={vi.fn()} users={[]} />)
    expect(screen.getByTestId('assignee')).not.toBeDisabled()
  })

  it('sans crm_modifier : ni Convertir, ni Archiver, ni relances actifs (Viewer)', async () => {
    droitsRefuses.add('crm_reassign')
    droitsRefuses.add('crm_modifier')
    render(<IdentityRail state={makeState()} onAction={vi.fn()} users={[]} />)
    ouvrirPlus()
    await screen.findByRole('menuitem', { name: /Convertir en client/ })
    for (const nom of [/Convertir en client/, /^Archiver$/, /Relancer la cadence/, /Arrêter la cadence/]) {
      expect(screen.getByRole('menuitem', { name: nom })).toHaveAttribute('aria-disabled', 'true')
    }
  })
})

describe('Recontact d’un lead Froid — « Le client a répondu »', () => {
  afterEach(() => { droitsRefuses.clear() })
  const FROID = { stage: 'COLD' }
  const rendre = (over = {}, onAction = vi.fn()) => {
    render(<IdentityRail state={makeState({ ...FROID, ...over })} onAction={onAction} users={[]} />)
    return onAction
  }

  it('absent hors Froid, ou perdu / archivé / ne plus contacter', () => {
    for (const over of [{ stage: 'CONTACTED' }, { perdu: true }, { is_archived: true }, { ne_plus_contacter: true }]) {
      cleanup()
      rendre(over)
      expect(screen.queryByTestId('recontact-ouvrir')).toBeNull()
    }
  })

  it('présent au Froid', () => {
    rendre()
    expect(screen.getByTestId('recontact-ouvrir')).toBeInTheDocument()
  })

  it('absent sans le droit crm_modifier', () => {
    droitsRefuses.add('crm_modifier')
    rendre()
    expect(screen.queryByTestId('recontact-ouvrir')).toBeNull()
  })

  it('Au téléphone + Rouvrir : envoie le corps du contrat et rafraîchit', async () => {
    crmApi.recontacterLead.mockResolvedValue(reponseContrat('crm', 'lead_recontact'))
    const onAction = rendre()
    fireEvent.click(screen.getByTestId('recontact-ouvrir'))
    fireEvent.click(screen.getByLabelText('Au téléphone'))
    fireEvent.change(screen.getByLabelText(/Note/), { target: { value: 'Rappelle ce soir' } })
    fireEvent.click(screen.getByText('Rouvrir le dossier'))
    await waitFor(() => expect(crmApi.recontacterLead).toHaveBeenCalledWith(
      7, { canal: 'appel', note: 'Rappelle ce soir' }, { suppressErrorToast: true }))
    await waitFor(() => expect(onAction).toHaveBeenCalledWith('cadence-refresh'))
  })

  it('un 409 affiche la phrase du serveur dans le panneau', async () => {
    const detail = 'Ce dossier n’est pas au Froid.'
    crmApi.recontacterLead.mockRejectedValue({ response: { status: 409, data: { detail } } })
    const onAction = rendre()
    fireEvent.click(screen.getByTestId('recontact-ouvrir'))
    fireEvent.click(screen.getByLabelText('Sur WhatsApp'))
    fireEvent.click(screen.getByText('Rouvrir le dossier'))
    expect(await screen.findByTestId('recontact-erreur')).toHaveTextContent(detail)
    expect(onAction).not.toHaveBeenCalled()
  })
})

const ouvrirCin = async () => {
  fireEvent.click(screen.getByTestId('lw-cin-ouvrir'))
  await screen.findByTestId('lw-cin-panneau')
}

describe('CinClientLie — le CIN du client depuis la fiche du lead', () => {
  afterEach(() => { droitsRefuses.clear() })

  it('ne lit la fiche client qu’au clic, puis montre le CIN déjà saisi', async () => {
    crmApi.getClient.mockResolvedValue({ data: { id: 7, type_client: 'particulier', cin: 'BK123456' } })
    render(<CinClientLie clientId={7} />)
    expect(crmApi.getClient).not.toHaveBeenCalled()
    await ouvrirCin()
    expect(crmApi.getClient).toHaveBeenCalledWith(7)
    expect(screen.getByLabelText('CIN du client')).toHaveValue('BK123456')
  })

  it('enregistre le CIN sur la fiche client liée (PATCH du seul champ cin)', async () => {
    crmApi.getClient.mockResolvedValue({ data: { id: 7, type_client: 'particulier', cin: null } })
    crmApi.patchClient.mockResolvedValue({ data: {} })
    render(<CinClientLie clientId={7} />)
    await ouvrirCin()
    fireEvent.change(screen.getByLabelText('CIN du client'), { target: { value: ' A654321 ' } })
    fireEvent.click(screen.getByTestId('lw-cin-enregistrer'))
    await waitFor(() => expect(crmApi.patchClient).toHaveBeenCalledWith(
      7, { cin: 'A654321' }, { suppressErrorToast: true }))
    await waitFor(() => expect(screen.queryByTestId('lw-cin-panneau')).toBeNull())
  })

  it('un format inhabituel avertit sans bloquer ; un refus du serveur reste sous le champ', async () => {
    crmApi.getClient.mockResolvedValue({ data: { id: 7, type_client: 'particulier', cin: '' } })
    crmApi.patchClient.mockRejectedValue({ response: { status: 400, data: { cin: ['Valeur refusée.'] } } })
    render(<CinClientLie clientId={7} />)
    await ouvrirCin()
    fireEvent.change(screen.getByLabelText('CIN du client'), { target: { value: '12' } })
    expect(screen.getByTestId('lw-cin-avertissement')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('lw-cin-enregistrer'))
    expect(await screen.findByTestId('lw-cin-erreur')).toHaveTextContent('Valeur refusée.')
    expect(screen.getByLabelText('CIN du client')).toHaveValue('12')
  })

  it('client société : pas de champ CIN', async () => {
    crmApi.getClient.mockResolvedValue({ data: { id: 7, type_client: 'entreprise', cin: null } })
    render(<CinClientLie clientId={7} />)
    fireEvent.click(screen.getByTestId('lw-cin-ouvrir'))
    expect(await screen.findByTestId('lw-cin-entreprise')).toBeInTheDocument()
    expect(screen.queryByLabelText('CIN du client')).toBeNull()
  })

  it('sans le droit de voir les coordonnées client, ou sans client lié : rien', () => {
    droitsRefuses.add('client_pii_voir')
    const { container, rerender } = render(<CinClientLie clientId={7} />)
    expect(container).toBeEmptyDOMElement()
    droitsRefuses.clear()
    rerender(<CinClientLie clientId={null} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('sans le droit de modifier le CRM : bouton désactivé', () => {
    render(<CinClientLie clientId={7} peutModifier={false} />)
    expect(screen.getByTestId('lw-cin-ouvrir')).toBeDisabled()
  })
})

describe('PEM21 (A-14) — sur la fiche d’exemple', () => {
  it('les gestes d’une vraie fiche sont absents ou grisés, jamais offerts puis refusés', async () => {
    crmApi.getLeadDuplicates.mockResolvedValueOnce({ data: [{ id: 99, nom: 'Double' }] })
    render(<IdentityRail state={makeState({ exemple: true })} onAction={vi.fn()} users={[]} />)
    await waitFor(() => expect(crmApi.getLeadClientMatch).toHaveBeenCalled())
    expect(screen.queryByText(/doublon/)).toBeNull()
    expect(screen.queryByRole('button', { name: /Dessiner le toit/ })).toBeNull()
    expect(screen.getByTestId('assignee')).toBeDisabled()
    expect(screen.getByText('Fiche d’exemple : elle reste à votre nom.')).toBeInTheDocument()
    ouvrirPlus()
    expect(screen.getByRole('menuitem', { name: /Appeler/ })).toBeInTheDocument()
    for (const nom of [/Archiver/, /Convertir/, /Relancer la cadence/, /Arrêter la cadence/,
      /questionnaire/, /assistant/]) {
      expect(screen.queryByRole('menuitem', { name: nom })).toBeNull()
    }
  })

  // A3-05 — le repère entoure le champ entier : posé sur le bouton de la date, la bande se glissait
  // DANS le champ et sa croix « Effacer la date » flottait au milieu du texte.
  it('le repère « Fixer un rappel » est le champ entier, pas le bouton de la date', () => {
    render(<IdentityRail state={makeState({ exemple: true })} onAction={vi.fn()} users={[]} />)
    const repere = document.querySelector('[data-aide="geste-fixer-rappel"]')
    expect(repere).toHaveClass('lw-rail-field')
    expect(within(repere).getByText('Relance le')).toBeInTheDocument()
  })

  it('F3 : un seul doré — le WhatsApp de l’exemple le demande, « Devis auto » n’est jamais doré', async () => {
    render(<IdentityRail state={makeState({ exemple: true })} onAction={vi.fn()} users={[]} />)
    const whatsapp = await screen.findByRole('button', { name: 'WhatsApp' })
    expect(whatsapp.querySelector('[data-aide]')).toHaveAttribute('data-aide-dore')
    expect(screen.getByRole('button', { name: /Devis auto/ })).toHaveClass('lw-chiffres-geste')
  })
})

// Z10 N-01 — touche d'appel fermée, ce bouton est le seul chemin vers WhatsApp :
// sur la fiche d'exemple, son ouverture est notée (le geste se coche dans les
// deux ordres). Un vrai lead ne note rien.
// Z11 A2-06/07 — le texte préparé est le même que celui de la ligne du suivi.
// Z26 A5-01 — tout WhatsApp ouvert sur l'exemple est noté, texte lu ou non.
describe('Z10 N-01 — WhatsApp ouvert depuis le rail', () => {
  const PREPARE = 'https://wa.me/212661850999?text=Bonjour'
  it.each([
    ['fiche d’exemple', true, 'Bonjour', PREPARE, 1],
    ['fiche d’exemple sans texte', true, '', 'https://wa.me/212661850999', 1],
    ['vrai lead', false, 'Bonjour', 'https://wa.me/212661850999', 0],
  ])('%s', async (_cas, exemple, message, adresse, appels) => {
    crmApi.getMessagePremiereTouche.mockResolvedValueOnce({ data: { message, wa_url: PREPARE } })
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => null)
    const poster = vi.spyOn(api, 'post').mockResolvedValue({ data: null })
    render(<IdentityRail state={makeState({ id: 54, telephone: '0661850999', exemple })}
                         onAction={vi.fn()} users={[]} />)
    const bouton = await screen.findByRole('button', { name: 'WhatsApp' })
    await act(() => new Promise((r) => setTimeout(r, 0)))
    // Z11 A2-05 — « Le faire maintenant » désigne ce bouton, sur l'exemple seulement.
    expect(bouton.querySelector('[data-aide]')?.getAttribute('data-aide') ?? null)
      .toBe(exemple ? 'geste-envoyer-whatsapp' : null)
    expect(screen.queryByTestId('relance-input')?.closest('[data-aide]')?.getAttribute('data-aide') ?? null)
      .toBe(exemple ? 'geste-fixer-rappel' : null)
    fireEvent.click(bouton)
    expect(ouvrir.mock.calls.map(([url]) => url)).toEqual([adresse])
    expect(poster.mock.calls.map(([url]) => url))
      .toEqual(Array(appels).fill('/crm/leads/54/whatsapp-ouvert/'))
    ouvrir.mockRestore()
    poster.mockRestore()
  })

  it('cliqué avant que le texte soit lu : l’ouverture sur l’exemple est notée', async () => {
    // Le « once » d'un vrai lead reste en file (rien ne le lit) : on repart à neuf.
    crmApi.getMessagePremiereTouche.mockReset().mockReturnValueOnce(new Promise(() => {}))
      .mockImplementation(() => Promise.resolve({ data: {} }))
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => null)
    const poster = vi.spyOn(api, 'post').mockResolvedValue({ data: null })
    render(<IdentityRail state={makeState({ id: 54, telephone: '0661850999', exemple: true })}
                         onAction={vi.fn()} users={[]} />)
    fireEvent.click(await screen.findByRole('button', { name: 'WhatsApp' }))
    expect(poster.mock.calls.map(([url]) => url)).toEqual(['/crm/leads/54/whatsapp-ouvert/'])
    ouvrir.mockRestore()
    poster.mockRestore()
  })

  it('la barre du pouce passe par le même chemin', async () => {
    crmApi.getMessagePremiereTouche.mockResolvedValueOnce({ data: { message: 'Bonjour', wa_url: PREPARE } })
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => null)
    const poster = vi.spyOn(api, 'post').mockResolvedValue({ data: null })
    render(<IdentityRail state={makeState({ id: 54, telephone: '0661850999', exemple: true })}
                         onAction={vi.fn()} users={[]} />)
    await new Promise((r) => setTimeout(r, 0))
    window.dispatchEvent(new Event('lw:open-whatsapp'))
    expect(ouvrir.mock.calls.map(([url]) => url)).toEqual([PREPARE])
    expect(poster).toHaveBeenCalledTimes(1)
    ouvrir.mockRestore()
    poster.mockRestore()
  })
})

const RAISON_OPPOSE = 'Ce client ne veut plus être contacté : pas de message WhatsApp.'

describe('D-CHL5-61 — client qui ne veut plus être contacté : le rail', () => {
  it('« WhatsApp » disparaît avec sa raison ; « Appeler » reste', async () => {
    render(<IdentityRail state={makeState({ ne_plus_contacter: true })} onAction={vi.fn()} users={[]} />)
    expect(screen.queryByRole('button', { name: /WhatsApp/ })).toBeNull()
    expect(screen.getByText(RAISON_OPPOSE)).toBeInTheDocument()
    ouvrirPlus()
    expect(await screen.findByRole('menuitem', { name: /Appeler/ })).not.toHaveAttribute('aria-disabled', 'true')
  })
})

describe('A4-07 — « Relance le » n’accepte pas un jour passé', () => {
  it('les jours d’avant aujourd’hui sont fermés au calendrier', () => {
    render(<IdentityRail state={makeState({ exemple: true })} onAction={vi.fn()} users={[]} />)
    const min = screen.getByTestId('relance-input').getAttribute('min')
    const d = new Date()
    const jj = String(d.getDate()).padStart(2, '0')
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    expect(min).toBe(`${d.getFullYear()}-${mm}-${jj}`)
  })
})

describe('Rail de gauche — gestes relayés au cockpit', () => {
  it.each([
    ['Envoyer un questionnaire', 'questionnaire'],
    ['Relancer la cadence', 'relance-cadence'],
    ['Arrêter la cadence', 'relance-arreter'],
  ])('menu « %s » → onAction(%s)', async (libelle, action) => {
    const onAction = vi.fn()
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    ouvrirPlus()
    fireEvent.click(await screen.findByRole('menuitem', { name: libelle }))
    expect(onAction.mock.calls).toEqual([[action]])
  })

  it('« Fusionner ici » confirmé : un seul POST de fusion, puis rafraîchissement', async () => {
    const onAction = vi.fn()
    const oui = vi.spyOn(window, 'confirm').mockReturnValue(true)
    crmApi.getLeadDuplicates.mockResolvedValueOnce({ data: [
      { id: 11, nom: 'Karim', prenom: 'B.', telephone: '0612345678', ville: 'Agadir' },
    ] })
    render(<IdentityRail state={makeState()} onAction={onAction} users={[]} />)
    fireEvent.click(await screen.findByRole('button', { name: /Examiner/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Fusionner ici/ }))
    await waitFor(() => expect(onAction).toHaveBeenCalledWith('refresh'))
    expect(crmApi.mergeLeads.mock.calls).toEqual([[7, [11]]])
    oui.mockRestore()
  })

  it('« lw:open-appel » (barre du pouce) ouvre la fenêtre d’appel guidé du lead', async () => {
    crmApi.getPanneauAppel.mockResolvedValue(reponseContrat('crm', 'panneau_appel'))
    render(<IdentityRail state={makeState()} onAction={vi.fn()} users={[]} />)
    expect(screen.queryByRole('dialog')).toBeNull()
    act(() => { window.dispatchEvent(new CustomEvent('lw:open-appel', { detail: { leadId: 7 } })) })
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    await waitFor(() => expect(crmApi.getPanneauAppel).toHaveBeenCalledWith(7))
  })

  it('« lw:open-whatsapp » n’ouvre rien pour un client qui ne veut plus être contacté', async () => {
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => null)
    render(<IdentityRail state={makeState({ ne_plus_contacter: true })} onAction={vi.fn()} users={[]} />)
    await act(async () => { window.dispatchEvent(new Event('lw:open-whatsapp')) })
    expect(ouvrir).not.toHaveBeenCalled()
    expect(crmApi.getMessagePremiereTouche).not.toHaveBeenCalled()
    ouvrir.mockRestore()
  })
})
