// VISCAD3 — modale « Planifier la visite technique », partagée par les trois
// points d'entrée (panneau de coaching, SectionVisite, issue « Visite
// acceptée »). Contrat FIXÉ (backend construit en parallèle sur EXACTEMENT
// cette forme) :
//   POST /api/django/crm/leads/<id>/visites/planifier/
//   body {date_prevue, commercial?, notes?} -> 201 {visite: {...}}
//   erreurs de validation : {date_prevue: ["…"]} (objet de champs).
import {
  describe, it, expect, vi, afterEach,
} from 'vitest'
import {
  render, screen, cleanup, fireEvent, waitFor,
} from '@testing-library/react'
import { documentContrat, exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/crmApi', () => ({
  default: {
    getAssignableUsers: vi.fn(() => Promise.resolve({
      data: [{ id: 7, username: 'commerciale', first_name: 'Technicien Test' }, { id: 9, username: 'technicien2' }],
    })),
    planifierVisiteLead: vi.fn(),
  },
}))
vi.mock('../../../lib/toast', () => ({ toastSuccess: vi.fn(), toastWarning: vi.fn() }))

import crmApi from '../../../api/crmApi'
import { toastSuccess, toastWarning } from '../../../lib/toast'
import PlanifierVisiteModal from './PlanifierVisiteModal'
import { mockMatchMedia } from '../../../test/matchMedia'

// jsdom n'implémente ni ResizeObserver (utilisé par Radix Dialog/Sheet) ni
// scrollIntoView, et le Dialog responsive lit matchMedia : stubs minimaux —
// même préambule que UsersManagement.test.jsx. Sans eux le CONTENU de la
// modale ne se monte jamais et chaque getByLabelText échoue.
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() {}

    unobserve() {}

    disconnect() {}
  }
}
if (typeof window.HTMLElement !== 'undefined'
    && !window.HTMLElement.prototype.scrollIntoView) {
  window.HTMLElement.prototype.scrollIntoView = () => {}
}
if (typeof window.matchMedia === 'undefined') mockMatchMedia(false)

afterEach(() => { cleanup(); vi.clearAllMocks() })

function monter(props = {}) {
  const onOpenChange = vi.fn()
  const onPlanifie = vi.fn()
  const utils = render(
    <PlanifierVisiteModal
      leadId={1489} open onOpenChange={onOpenChange} onPlanifie={onPlanifie}
      {...props}
    />,
  )
  return { ...utils, onOpenChange, onPlanifie }
}

describe('R2-06 PlanifierVisiteModal — créneaux demandés par le client', () => {
  it('rappelés en tête du formulaire (texte servi par la note de l’étape), absents sinon', async () => {
    monter({ creneauxClient: 'mardi 15 matin, mercredi 16 après-midi' })
    expect(await screen.findByTestId('creneaux-client'))
      .toHaveTextContent('Créneaux demandés par le client : mardi 15 matin, mercredi 16 après-midi')
    cleanup()
    monter()
    await waitFor(() => expect(screen.getByLabelText(/Date prévue/)).toBeInTheDocument())
    expect(screen.queryByTestId('creneaux-client')).not.toBeInTheDocument()
  })
})

describe('PlanifierVisiteModal — durée entière', () => {
  it('« 6,5 » n’est jamais lu comme 65 : rien ne part', async () => {
    monter()
    await waitFor(() => expect(screen.getByLabelText(/Date prévue/)).toBeInTheDocument())
    fireEvent.change(screen.getByLabelText(/Date prévue/), { target: { value: '2026-12-10' } })
    fireEvent.change(screen.getByLabelText(/Heure de début/), { target: { value: '09:30' } })
    const champ = screen.getByLabelText(/Durée/)
    fireEvent.change(champ, { target: { value: '6,5' } })
    fireEvent.blur(champ)
    fireEvent.submit(champ.closest('form'))
    expect(screen.getByRole('alert')).toHaveTextContent('« 6,5 » : nombre entier attendu')
    expect(crmApi.planifierVisiteLead).not.toHaveBeenCalled()
  })
})

describe('AVIS10 PlanifierVisiteModal — créneau', () => {
  const choisirDate = async () => {
    await waitFor(() => expect(screen.getByRole('option', { name: 'Technicien Test' })).toBeInTheDocument())
    fireEvent.change(screen.getByLabelText(/Date prévue/), { target: { value: '2026-12-10' } })
  }

  it('envoie heure_debut + durée par défaut du gabarit (point_eau = 90)', async () => {
    crmApi.planifierVisiteLead.mockResolvedValue({ data: { visite: { id: 1 } } })
    monter()
    await choisirDate()
    fireEvent.change(screen.getByLabelText('Type de visite'), { target: { value: 'point_eau' } })
    expect(screen.getByLabelText(/Durée/).value).toBe('90')
    fireEvent.change(screen.getByLabelText('Heure de début'), { target: { value: '09:30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Planifier la visite' }))
    await waitFor(() => expect(crmApi.planifierVisiteLead).toHaveBeenCalledWith(1489, {
      date_prevue: '2026-12-10', heure_debut: '09:30', duree_minutes: 90,
    }))
  })

  it('les trois gabarits portent 60 / 90 / 120', async () => {
    monter()
    await choisirDate()
    const attendu = { toiture: '60', point_eau: '90', ci: '120' }
    Object.entries(attendu).forEach(([g, d]) => {
      fireEvent.change(screen.getByLabelText('Type de visite'), { target: { value: g } })
      expect(screen.getByLabelText(/Durée/).value).toBe(d)
    })
  })

  it('affiche les conflits renvoyés sans bloquer la planification', async () => {
    crmApi.planifierVisiteLead.mockResolvedValue({
      data: {
        visite: { id: 2 },
        conflits: [{ id: 9, debut: '2026-12-10T09:00:00+01:00', fin: '2026-12-10T10:00:00+01:00', lead_nom: 'Alami' }],
      },
    })
    const { onOpenChange } = monter()
    await choisirDate()
    fireEvent.change(screen.getByLabelText('Heure de début'), { target: { value: '09:30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Planifier la visite' }))
    await waitFor(() => expect(toastWarning).toHaveBeenCalledWith(expect.stringContaining('Alami')))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  })
})

/** Le refus « visite existante » du contrat, le nom servi remplacé par un nom neutre. */
function refusNeutre() {
  const servi = documentContrat('crm', 'lead_visite_planifier').exemple_visite_existante
  return {
    ...servi,
    detail: servi.detail.replace(servi.visite_existante.technicien, 'Technicien Test'),
    visite_existante: { ...servi.visite_existante, technicien: 'Technicien Test' },
  }
}

describe('D-CHL5-74 PlanifierVisiteModal — une visite existe déjà', () => {
  const refus = () => ({
    response: {
      status: 409,
      data: refusNeutre(),
    },
  })
  const planifier = async () => {
    await waitFor(() => expect(screen.getByRole('option', { name: 'Technicien Test' })).toBeInTheDocument())
    fireEvent.change(screen.getByLabelText(/Date prévue/), { target: { value: '2026-12-10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Planifier la visite' }))
  }

  it('dit la visite posée, ne remplace qu’après « Remplacer la visite »', async () => {
    crmApi.planifierVisiteLead.mockRejectedValueOnce(refus())
      .mockResolvedValueOnce({ data: exempleContrat('crm', 'lead_visite_planifier') })
    const { onOpenChange, onPlanifie } = monter({ etapeId: 77, noteEtape: 'ok' })
    await planifier()
    expect(await screen.findByTestId('visite-existante'))
      .toHaveTextContent('Une visite existe le 24/09/2026 à 9h30, avec Technicien Test.')
    expect(crmApi.planifierVisiteLead).toHaveBeenCalledTimes(1)
    expect(onPlanifie).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Remplacer la visite' }))
    await waitFor(() => expect(crmApi.planifierVisiteLead).toHaveBeenLastCalledWith(1489, {
      date_prevue: '2026-12-10', etape: 77, note_etape: 'ok', replanifier: true,
    }))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(toastSuccess).toHaveBeenCalledWith(expect.stringContaining('Visite déplacée'))
  })

  it('« Annuler » garde la visite : aucun second appel', async () => {
    crmApi.planifierVisiteLead.mockRejectedValueOnce(refus())
    const { onOpenChange } = monter()
    await planifier()
    await screen.findByTestId('visite-existante')
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(crmApi.planifierVisiteLead).toHaveBeenCalledTimes(1)
  })
})

describe('AVIS333 PlanifierVisiteModal — formulaire unique', () => {
  it('champ « Technicien » (nom complet), types nommés comme la page, durée 60 / 90', async () => {
    monter()
    expect(await screen.findByRole('option', { name: 'Technicien Test' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Commercial assigné')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Technicien')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Résidentiel · toiture' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Agricole · pompage' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Commercial · site professionnel' })).toBeInTheDocument()
    expect(screen.getByLabelText(/Durée/).value).toBe('60')
    fireEvent.change(screen.getByLabelText('Type de visite'), { target: { value: 'point_eau' } })
    expect(screen.getByLabelText(/Durée/).value).toBe('90')
  })

  it('4 conflits dont un doublon : un seul avertissement, chaque conflit une fois avec son créneau', async () => {
    const c = (id, nom, d, f) => ({ id, lead_nom: nom, debut: `2026-12-10T${d}:00+01:00`, fin: `2026-12-10T${f}:00+01:00` })
    crmApi.planifierVisiteLead.mockResolvedValue({
      data: { visite: { id: 2 }, conflits: [c(1, 'Compte A', '15:00', '16:00'), c(1, 'Compte A', '15:00', '16:00'), c(2, 'A B', '15:30', '16:30'), c(3, 'C D', '14:30', '15:30')] },
    })
    monter()
    await waitFor(() => expect(screen.getByRole('option', { name: 'Technicien Test' })).toBeInTheDocument())
    fireEvent.change(screen.getByLabelText(/Date prévue/), { target: { value: '2026-12-10' } })
    fireEvent.change(screen.getByLabelText('Heure de début'), { target: { value: '15:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Planifier la visite' }))
    await waitFor(() => expect(toastWarning).toHaveBeenCalledTimes(1))
    const phrase = toastWarning.mock.calls[0][0]
    expect(phrase).toContain('Compte A 15:00–16:00')
    expect(phrase.match(/Compte A/g)).toHaveLength(1)
    expect(phrase).toContain('A B 15:30–16:30')
  })
})

describe('VISCAD3 PlanifierVisiteModal', () => {
  it('charge les commerciaux assignables à l\'ouverture (même source que le sélecteur Responsable)', async () => {
    monter()
    await waitFor(() => expect(crmApi.getAssignableUsers).toHaveBeenCalled())
    expect(await screen.findByRole('option', { name: 'Technicien Test' })).toBeInTheDocument()
  })

  it('L5S-260 — panne de la lecture des techniciens : la liste reste, un message, « Réessayer » relit', async () => {
    const { rerender, onOpenChange, onPlanifie } = monter()
    expect(await screen.findByRole('option', { name: 'Technicien Test' })).toBeInTheDocument()
    crmApi.getAssignableUsers.mockRejectedValueOnce(new Error('panne'))
    rerender(<PlanifierVisiteModal leadId={1489} open={false} onOpenChange={onOpenChange} onPlanifie={onPlanifie} />)
    rerender(<PlanifierVisiteModal leadId={1489} open onOpenChange={onOpenChange} onPlanifie={onPlanifie} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('La liste des techniciens n’a pas pu être lue.')
    expect(screen.getByRole('option', { name: 'Technicien Test' })).toBeInTheDocument()
    const lectures = crmApi.getAssignableUsers.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(crmApi.getAssignableUsers.mock.calls.length).toBe(lectures + 1)
  })

  it('succès : appelle planifierVisiteLead avec le payload EXACT, toast, ferme, rappelle onPlanifie', async () => {
    crmApi.planifierVisiteLead.mockResolvedValue({
      data: { visite: { id: 55, statut: 'brouillon', statut_libelle: 'Planifiée' } },
    })
    const { onOpenChange, onPlanifie } = monter()
    // Attend le chargement des commerciaux AVANT de saisir — le formulaire se
    // réinitialise à l'ouverture (`queueMicrotask`, voir le composant) : saisir
    // puis attendre effacerait la date au moment même où ce `await` la laisse
    // s'exécuter.
    await waitFor(() => expect(screen.getByRole('option', { name: 'Technicien Test' })).toBeInTheDocument())
    fireEvent.change(screen.getByLabelText(/Date prévue/), { target: { value: '2026-09-20' } })
    fireEvent.change(screen.getByLabelText('Technicien'), { target: { value: '7' } })
    fireEvent.change(screen.getByLabelText('Note (optionnelle)'), { target: { value: 'Toit difficile d’accès' } })
    fireEvent.click(screen.getByRole('button', { name: 'Planifier la visite' }))
    await waitFor(() => expect(crmApi.planifierVisiteLead).toHaveBeenCalledWith(1489, {
      date_prevue: '2026-09-20', commercial: 7, notes: 'Toit difficile d’accès',
    }))
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith(
      'Visite planifiée — relances décalées après la visite'))
    // SUIVI-PARCOURS — le parent reçoit TOUTE la réponse serveur
    // (`{visite, prochaine_touche}`), jamais la seule visite : c'est elle qui
    // annonce l'étape suivante.
    await waitFor(() => expect(onPlanifie).toHaveBeenCalledWith(
      { visite: { id: 55, statut: 'brouillon', statut_libelle: 'Planifiée' } }))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  })

  it('succès sans commercial/note : le payload ne porte QUE date_prevue', async () => {
    crmApi.planifierVisiteLead.mockResolvedValue({ data: { visite: { id: 56 } } })
    monter()
    fireEvent.change(screen.getByLabelText(/Date prévue/), { target: { value: '2026-09-21' } })
    fireEvent.click(screen.getByRole('button', { name: 'Planifier la visite' }))
    await waitFor(() => expect(crmApi.planifierVisiteLead).toHaveBeenCalledWith(
      1489, { date_prevue: '2026-09-21' }))
  })

  it('erreur 400 de champ : message EXACT sous le champ + bandeau qui nomme le champ', async () => {
    crmApi.planifierVisiteLead.mockRejectedValue({
      response: { status: 400, data: { date_prevue: ['Cette date est déjà passée.'] } },
    })
    monter()
    fireEvent.change(screen.getByLabelText(/Date prévue/), { target: { value: '2026-09-20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Planifier la visite' }))
    // Sous le champ — id déterministe posé par FormField (`${id}-error`) ;
    // `toHaveTextContent` ignore le préfixe sr-only « Champ requis : ».
    await waitFor(() => expect(document.getElementById('pv-date-prevue-error'))
      .toHaveTextContent('Cette date est déjà passée.'))
    // Bandeau — nomme le champ EN FRANÇAIS, jamais la clé technique brute.
    expect(screen.getByText('Date prévue : Cette date est déjà passée.')).toBeInTheDocument()
  })

  // SUIVI-REFUS — `etape` (la touche qui demande la planification, SUIVI E18)
  // n'avait pas de libellé : le bandeau affichait « etape : Étape de relance
  // inconnue… ». La charge utile vient de l'exemple COMMITTÉ du contrat.
  it('erreur 400 sur `etape` (contrat) : le bandeau la nomme « Étape », jamais la clé brute', async () => {
    const refus = exempleContrat('crm', 'lead_visite_planifier', 'exemple_erreur_etape')
    crmApi.planifierVisiteLead.mockRejectedValue({ response: { status: 400, data: refus } })
    monter({ etapeId: 412 })
    fireEvent.change(screen.getByLabelText(/Date prévue/), { target: { value: '2026-09-20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Planifier la visite' }))
    expect(await screen.findByText(`Étape : ${refus.etape[0]}`)).toBeInTheDocument()
    // La touche est bien celle qui est envoyée au serveur.
    expect(crmApi.planifierVisiteLead).toHaveBeenCalledWith(
      1489, { date_prevue: '2026-09-20', etape: 412 })
    expect(screen.queryByText(/^etape\s*:/)).not.toBeInTheDocument()
  })

  // Garde pilotée par le CONTRAT : chaque champ d'un `exemple_erreur_*` de
  // `lead_visite_planifier.json` (date_prevue, commercial, etape… et tout champ
  // ajouté demain) doit avoir un libellé FR dans le bandeau.
  const VARIANTES_ERREUR = Object.keys(documentContrat('crm', 'lead_visite_planifier'))
    .filter((cle) => cle.startsWith('exemple_erreur_'))

  it('le contrat porte bien ses exemples d’erreur (la garde ci-dessous n’est pas vide)', () => {
    expect(VARIANTES_ERREUR).toEqual(expect.arrayContaining([
      'exemple_erreur_date_passee', 'exemple_erreur_commercial', 'exemple_erreur_etape',
    ]))
  })

  it.each(VARIANTES_ERREUR)('contrat %s : chaque champ refusé est nommé en français dans le bandeau', async (variante) => {
    const refus = exempleContrat('crm', 'lead_visite_planifier', variante)
    crmApi.planifierVisiteLead.mockRejectedValue({ response: { status: 400, data: refus } })
    monter()
    fireEvent.change(screen.getByLabelText(/Date prévue/), { target: { value: '2026-09-20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Planifier la visite' }))
    await waitFor(() => expect(screen.getAllByRole('link').length).toBeGreaterThan(0))
    const entrees = screen.getAllByRole('link').map((lien) => lien.textContent)
    expect(entrees).toHaveLength(Object.keys(refus).length)
    for (const [champ, messages] of Object.entries(refus)) {
      const entree = entrees.find((texte) => texte.endsWith(messages[0]))
      expect(entree, `entrée du bandeau pour « ${champ} »`).toBeDefined()
      // « Libellé FR : message exact » — jamais « champ_technique : message ».
      expect(entree.startsWith(`${champ} :`)).toBe(false)
      expect(entree).toMatch(/^[A-ZÉÈÀ][^:]* : /)
    }
  })

  it('erreur inattendue (réseau/500) : une phrase claire, jamais « Non enregistré »', async () => {
    crmApi.planifierVisiteLead.mockRejectedValue(new Error('boom'))
    monter()
    fireEvent.change(screen.getByLabelText(/Date prévue/), { target: { value: '2026-09-20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Planifier la visite' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La planification de la visite a échoué — réessayez.')
  })

  it('le formulaire se réinitialise à chaque RÉOUVERTURE (jamais la saisie d\'un lead précédent)', async () => {
    const { rerender } = render(
      <PlanifierVisiteModal leadId={1489} open onOpenChange={vi.fn()} onPlanifie={vi.fn()} />,
    )
    fireEvent.change(screen.getByLabelText(/Date prévue/), { target: { value: '2026-09-20' } })
    expect(screen.getByLabelText(/Date prévue/).value).toBe('2026-09-20')
    rerender(<PlanifierVisiteModal leadId={1489} open={false} onOpenChange={vi.fn()} onPlanifie={vi.fn()} />)
    rerender(<PlanifierVisiteModal leadId={1489} open onOpenChange={vi.fn()} onPlanifie={vi.fn()} />)
    // Le reset part d'un `queueMicrotask` (même patron que
    // `ToucheMessageDialog.jsx`) — jamais une lecture synchrone immédiate.
    await waitFor(() => expect(screen.getByLabelText(/Date prévue/).value).toBe(''))
  })
})

describe('A4-09 PlanifierVisiteModal — fiche d’exemple', () => {
  it('dit avant et après le clic que rien n’est réellement planifié', async () => {
    crmApi.planifierVisiteLead.mockResolvedValue({ data: { visite: { id: 1 } } })
    monter({ exemple: true })
    expect(await screen.findByText(/rien n’est réellement planifié — aucun rendez-vous/i)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Date prévue/), { target: { value: '2999-01-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Essayer : rien n’est planifié' }))
    await waitFor(() => expect(toastSuccess)
      .toHaveBeenCalledWith('Fiche d’exemple : rien n’est réellement planifié.'))
  })
})

describe('Prise en main — le repère du geste ne vit que sur la fiche d’exemple', () => {
  it('sur un vrai lead, « Planifier la visite » ne porte aucun repère', async () => {
    monter()
    expect(await screen.findByRole('button', { name: 'Planifier la visite' })).not.toHaveAttribute('data-aide')
  })

  it('sur la fiche d’exemple, le bouton le porte', async () => {
    monter({ exemple: true })
    expect(await screen.findByRole('button', { name: 'Essayer : rien n’est planifié' }))
      .toHaveAttribute('data-aide', 'geste-planifier-visite')
  })
})

describe('PlanifierVisiteModal — le jour lu autour de minuit à Casablanca', () => {
  afterEach(() => { vi.useRealTimers() })

  it.each([
    ['hiver, 23 h 30', '2026-01-14T22:30:00Z', '2026-01-14'],
    ['hiver, 0 h 30', '2026-01-14T23:30:00Z', '2026-01-15'],
    ['été, 23 h 30', '2026-07-14T22:30:00Z', '2026-07-14'],
    ['été, 0 h 30', '2026-07-14T23:30:00Z', '2026-07-15'],
  ])('%s : « Date prévue » est bornée à ce jour', async (_, instant, jour) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(instant))
    monter()
    expect(await screen.findByLabelText(/Date prévue/)).toHaveAttribute('min', jour)
  })
})
