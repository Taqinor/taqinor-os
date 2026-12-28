import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, fireEvent, render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import InterventionLecteurSon from './InterventionLecteurSon'
import CONTRAT from '../../../../backend/django_core/apps/installations/contract_samples/intervention_serials_attendus.json'

/* WIR210 — hors-ligne terrain : la consommation matériel (F11) et les n° de
   série (F9) partaient en direct et étaient PERDUS sans réseau, alors que les
   handlers serveur `intervention.consommation_ligne` / `intervention.serial`
   existaient depuis N91. Ce test vérifie le CÂBLAGE :
   (1) échec RÉSEAU → op enfilée avec le bon op_type et la bonne charge ;
   (2) erreur APPLICATIVE 4xx → jamais enfilée, elle reste visible ;
   (3) la photo de plaque part dans la file BINAIRE existante ;
   hors périmètre (inchangés) : `addExtra` et `validerConsommation`. */

const outbox = vi.hoisted(() => {
  const enqueue = vi.fn(() => Promise.resolve('op-1'))
  return {
    enqueue,
    pending: vi.fn(() => Promise.resolve([])),
    queuePhoto: vi.fn(() => Promise.resolve('photo-1')),
    FIELD_OPS: {
      SERIAL: 'intervention.serial',
      COCHER_SAFETY: 'intervention.cocher_safety',
      SIGNER_SAFETY: 'intervention.signer_safety',
      CONSOMMATION_LIGNE: 'intervention.consommation_ligne',
      RESERVE: 'intervention.reserve',
      SIGNER_CLIENT: 'intervention.signer_client',
    },
    // Reproduit fidèlement la règle du vrai helper : pas de `response` axios
    // = panne réseau (on enfile) ; sinon c'est une erreur applicative (on
    // relance, jamais d'enfilage).
    withOfflineFallback: async (onlineCall, opType, payload, meta) => {
      try {
        const data = await onlineCall()
        return { queued: false, data }
      } catch (err) {
        if (err?.response) throw err
        const clientOpId = await (meta === undefined ? enqueue(opType, payload) : enqueue(opType, payload, meta))
        return { queued: true, clientOpId }
      }
    },
  }
})

vi.mock('./offline/fieldOutbox', () => (
  import('./InterventionCapturePanels.testkit.js').then((m) => ({
    ...m.fieldOutboxMock(outbox), BINARY_OPS: {},
    fieldOutbox: { pending: outbox.pending }, binaryOutbox: { pending: () => Promise.resolve([]) },
  }))
))

const api = vi.hoisted(() => ({
  getSerials: vi.fn(),
  ajouterSerial: vi.fn(),
  supprimerSerial: vi.fn(),
  getConsommation: vi.fn(),
  modifierLigneConsommation: vi.fn(),
  ajouterLigneConsommation: vi.fn(),
  validerConsommation: vi.fn(),
  getFiche: vi.fn(),
  renseignerFiche: vi.fn(),
  getReserves: vi.fn(),
  ajouterReserve: vi.fn(),
  getMemos: vi.fn(), modifierMemo: vi.fn(), supprimerMemo: vi.fn(), getToolReturn: vi.fn(), getSerialsAttendus: vi.fn(),
  getSafety: vi.fn(), cocherSafety: vi.fn(), signerSafety: vi.fn(),
}))
vi.mock('../../api/installationsApi', () => ({ default: api }))

vi.mock('../../pages/preferences/prefs', () => (
  import('./InterventionCapturePanels.testkit.js').then((m) => m.prefsMock())
))

const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('../../ui', (importOriginal) => (
  import('./InterventionCapturePanels.testkit.js').then((m) => m.uiMock(importOriginal, toasts))
))

import { exempleContrat } from '../../test/fixtures/contractSamples'
import {
  SerialsPanel, ConsommationPanel, FichePanel, MemosPanel, ReservesPanel, SafetyPanel, ToolReturnPanel,
} from './InterventionCapturePanels'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import { notifyOfflineOutboxChange } from '../../lib/offlineOutbox'
import { readCache } from '../offlinesync/readCache'

beforeEach(() => readCache.vider())

const INTERVENTION = { id: 42 }

const CONSOMMATION = {
  valide: false,
  lignes: [
    {
      id: 5, designation: 'Panneau 450W', quantite_prevue: '10',
      quantite_utilisee: '10', variance: 0, justification: '',
      justification_requise: false, hors_nomenclature: false,
    },
  ],
}

// axios : une panne réseau n'a PAS de `response` ; un refus serveur en a une.
const erreurReseau = () => Object.assign(new Error('Network Error'), { response: undefined })
const erreur400 = () => ({ response: { status: 400, data: { detail: 'Quantité invalide.' } } })

beforeEach(() => {
  api.getSerials.mockResolvedValue({ data: [] })
  api.ajouterSerial.mockResolvedValue({ data: { id: 1 } })
  api.getConsommation.mockResolvedValue({ data: CONSOMMATION })
  api.modifierLigneConsommation.mockResolvedValue({ data: {} })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('ConsommationPanel — WIR210 hors-ligne (F11)', () => {
  it('échec réseau → op enfilée en `intervention.consommation_ligne`', async () => {
    const user = userEvent.setup()
    api.modifierLigneConsommation.mockRejectedValue(erreurReseau())
    render(<ConsommationPanel intervention={INTERVENTION} />)

    const champ = await screen.findByDisplayValue('10')
    await user.clear(champ)
    await user.type(champ, '12')
    await user.tab()

    await waitFor(() => expect(outbox.enqueue).toHaveBeenCalledWith(
      'intervention.consommation_ligne',
      { intervention: 42, ligne: 5, quantite_utilisee: '12' },
      { baseUpdatedAt: undefined, refus: { cible: 'conso:42:5:quantite', libelle: expect.stringMatching(/^Quantité utilisée, /) } },
    ))
    expect(toasts.success).toHaveBeenCalledWith(
      'Hors ligne — enregistré, synchro au retour du réseau.')
  })

  it("échec réseau → l'op enfilée porte la version lue", async () => {
    const user = userEvent.setup()
    api.getConsommation.mockResolvedValue({ data: {
      ...CONSOMMATION,
      lignes: [{ ...CONSOMMATION.lignes[0], date_modification: '2026-09-30T16:00:00Z' }],
    } })
    api.modifierLigneConsommation.mockRejectedValue(erreurReseau())
    render(<ConsommationPanel intervention={INTERVENTION} />)

    const champ = await screen.findByDisplayValue('10')
    await user.clear(champ)
    await user.type(champ, '8')
    await user.tab()

    await waitFor(() => expect(outbox.enqueue).toHaveBeenCalledWith(
      'intervention.consommation_ligne',
      { intervention: 42, ligne: 5, quantite_utilisee: '8' },
      expect.objectContaining({ baseUpdatedAt: '2026-09-30T16:00:00Z' }),
    ))
  })

  it('refus rangé sous un champ : la phrase seule, jamais le nom du champ', async () => {
    api.modifierLigneConsommation.mockRejectedValue({ response: { status: 400, data: { quantite_utilisee: ['Quantité trop grande.'] } } })
    render(<ConsommationPanel intervention={INTERVENTION} />)
    const champ = await screen.findByDisplayValue('10')
    await userEvent.clear(champ)
    await userEvent.type(champ, '12')
    await userEvent.tab()
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith('Quantité trop grande.'))
  })

  it('erreur applicative 4xx → JAMAIS enfilée, elle reste visible', async () => {
    const user = userEvent.setup()
    api.modifierLigneConsommation.mockRejectedValue(erreur400())
    render(<ConsommationPanel intervention={INTERVENTION} />)

    const champ = await screen.findByDisplayValue('10')
    await user.clear(champ)
    await user.type(champ, '12')
    await user.tab()

    // L'appel est muet (`installationsApi`) : l'écran dit le refus une seule fois.
    await waitFor(() => expect(toasts.error).toHaveBeenCalledTimes(1))
    expect(outbox.enqueue).not.toHaveBeenCalled()
  })
})

describe('ConsommationPanel — panneaux comptés sur les numéros de série', () => {
  it('la ligne dit 96 et d’où il vient, sans champ à remplir ; les autres articles se saisissent', async () => {
    api.getConsommation.mockResolvedValue({ data: { ...CONSOMMATION, lignes: [
      { ...CONSOMMATION.lignes[0], quantite_prevue: '216.00', quantite_utilisee: '96.00', variance: -120, origine_quantite: 'series' },
      { ...CONSOMMATION.lignes[0], id: 6, designation: 'Câble solaire', origine_quantite: 'saisie' },
    ] } })
    render(<ConsommationPanel intervention={INTERVENTION} />)
    expect(await screen.findByText('Utilisé : 96, compté sur les numéros de série relevés')).toBeInTheDocument()
    expect(screen.queryByLabelText('Utilisé : Panneau 450W')).toBeNull()
    expect(screen.getByLabelText('Utilisé : Câble solaire')).toHaveValue(10)
  })
})

describe('ConsommationPanel — chaque quantité tapée est gardée', () => {
  const DEUX = { ...CONSOMMATION, lignes: [CONSOMMATION.lignes[0], { ...CONSOMMATION.lignes[0], id: 6, designation: 'Kit fixation toiture', quantite_prevue: 6, quantite_utilisee: 6 }] }
  const taper = (champ, valeur) => { fireEvent.focus(champ); fireEvent.change(champ, { target: { value: valeur } }); fireEvent.blur(champ) }

  // Le serveur garde ce qu'il a reçu ; sa réponse ne part que quand le test la libère.
  const serveurLent = () => {
    const lignes = new Map(DEUX.lignes.map((l) => [l.id, l]))
    const attente = []
    api.getConsommation.mockImplementation(() => Promise.resolve({ data: { ...DEUX, lignes: [...lignes.values()] } }))
    api.modifierLigneConsommation.mockImplementation((_, { ligne, ...patch }) => new Promise((rendre) => {
      attente.push(() => { lignes.set(ligne, { ...lignes.get(ligne), ...patch }); rendre({ data: lignes.get(ligne) }) })
    }))
    return attente
  }
  const envoyees = () => api.modifierLigneConsommation.mock.calls.map(([, p]) => [p.ligne, p.quantite_utilisee])

  it('deux lignes à 300 ms d’écart, réponse lente : les deux partent, dans l’ordre, et restent affichées', async () => {
    const attente = serveurLent()
    render(<ConsommationPanel intervention={INTERVENTION} />)
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const premier = await screen.findByDisplayValue('10')
      const second = screen.getByDisplayValue('6')
      taper(premier, '60')
      await act(() => vi.advanceTimersByTimeAsync(300))
      expect(second).toBeEnabled()
      fireEvent.focus(second)
      fireEvent.change(second, { target: { value: '5' } })
      await act(async () => { attente[0]() }) // la réponse de 60 arrive pendant la frappe du 5
      expect(second).toHaveValue(5)
      fireEvent.blur(second)
      await waitFor(() => expect(envoyees()).toEqual([[5, '60'], [6, '5']]))
      await act(async () => { attente[1]() })
      await waitFor(() => expect(screen.getByDisplayValue('60')).toBeInTheDocument())
      expect(screen.getByDisplayValue('5')).toBeInTheDocument()
    } finally { vi.useRealTimers() }
  })

  it('un échec se dit sur sa ligne, « Réessayer » le rejoue, et la validation attend', async () => {
    api.getConsommation.mockResolvedValue({ data: DEUX })
    api.modifierLigneConsommation.mockRejectedValueOnce(erreur400())
    render(<ConsommationPanel intervention={INTERVENTION} />)
    taper(await screen.findByDisplayValue('10'), '60')
    const dit = await screen.findByRole('alert')
    expect(dit).toHaveTextContent('Quantité invalide.')
    fireEvent.click(screen.getByRole('button', { name: /^Valider/ }))
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith(expect.stringMatching(/^Pas encore enregistré/)))
    expect(api.validerConsommation).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Réessayer/ }))
    await waitFor(() => expect(envoyees()).toEqual([[5, '60'], [5, '60']]))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  describe('tapée sans quitter le champ', () => {
    const cacher = () => {
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
      fireEvent(document, new Event('visibilitychange'))
    }
    const recharger = () => {
      const e = new Event('beforeunload', { cancelable: true })
      fireEvent(window, e)
      return e.defaultPrevented
    }
    const frapper = async (valeur) => {
      serveurLent()
      const vue = render(<ConsommationPanel intervention={INTERVENTION} />)
      const champ = await screen.findByDisplayValue('6')
      fireEvent.focus(champ)
      fireEvent.change(champ, { target: { value: valeur } })
      return { ...vue, champ }
    }
    afterEach(() => vi.restoreAllMocks())

    it('Entrée l’enregistre, et la quitter ensuite n’envoie rien de plus', async () => {
      const { champ } = await frapper('9')
      fireEvent.keyDown(champ, { key: 'Enter' })
      fireEvent.blur(champ)
      await waitFor(() => expect(envoyees()).toEqual([[6, '9']]))
      expect(recharger()).toBe(false)
    })

    it.each([
      ['fermer le panneau', ({ unmount }) => unmount()],
      ['passer à une autre application', cacher],
    ])('%s l’enregistre', async (_, geste) => {
      geste(await frapper('9'))
      await waitFor(() => expect(envoyees()).toEqual([[6, '9']]))
    })

    it('recharger la page l’envoie et prévient ; sans saisie, rien', async () => {
      await frapper('9')
      expect(recharger()).toBe(true)
      await waitFor(() => expect(envoyees()).toEqual([[6, '9']]))
      expect(recharger()).toBe(false)
    })

    it.each([['même quantité', '6.00'], ['champ vidé', '']])('%s : fermer n’envoie rien', async (_, valeur) => {
      const { unmount } = await frapper(valeur)
      unmount()
      await act(async () => {})
      expect(envoyees()).toEqual([])
    })
  })
})

describe('SerialsPanel — WIR210 hors-ligne (F9)', () => {
  it('échec réseau → op enfilée en `intervention.serial`', async () => {
    const user = userEvent.setup()
    api.ajouterSerial.mockRejectedValue(erreurReseau())
    render(<SerialsPanel intervention={INTERVENTION} />)

    await user.type(
      await screen.findByPlaceholderText('Composant (onduleur, panneau…)'), 'Onduleur')
    await user.type(screen.getByPlaceholderText('N° de série (optionnel)'), 'SN-1234')
    await user.click(screen.getByRole('button', { name: /Ajouter le relevé/ }))

    await waitFor(() => expect(outbox.enqueue).toHaveBeenCalledWith(
      'intervention.serial',
      // Revue chantier 26/10/2026 — la source de capture voyage aussi.
      { intervention: 42, designation: 'Onduleur', numero_serie: 'SN-1234',
        capture_source: 'saisie' },
      { refus: { cible: 'serie:42:SN-1234', libelle: 'Numéro de série SN-1234', saisie: true } },
    ))
    expect(toasts.success).toHaveBeenCalledWith(
      'Hors ligne — enregistré, synchro au retour du réseau.')
    // Aucune photo choisie : la file binaire n'est pas sollicitée.
    expect(outbox.queuePhoto).not.toHaveBeenCalled()
  })

  it('erreur applicative 4xx → JAMAIS enfilée, le détail serveur reste visible', async () => {
    const user = userEvent.setup()
    api.ajouterSerial.mockRejectedValue({
      response: { status: 400, data: { detail: 'N° déjà relevé.' } },
    })
    render(<SerialsPanel intervention={INTERVENTION} />)

    await user.type(
      await screen.findByPlaceholderText('Composant (onduleur, panneau…)'), 'Onduleur')
    await user.click(screen.getByRole('button', { name: /Ajouter le relevé/ }))

    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith('N° déjà relevé.'))
    expect(outbox.enqueue).not.toHaveBeenCalled()
  })
})

// ACSV91 — panneau « Fiche d'intervention » (relevé du gabarit).
describe('FichePanel', () => {
  const RELEVE = {
    id: 1,
    valeurs: [
      { id: 11, champ_libelle: 'Disjoncteur testé', champ_type: 'case', champ_obligatoire: true, valeur: '' },
      { id: 12, champ_libelle: 'Tension DC', champ_type: 'mesure', champ_unite: 'V', champ_obligatoire: false, valeur: '' },
    ],
  }
  beforeEach(() => {
    api.getFiche.mockResolvedValue({ data: RELEVE })
    api.renseignerFiche.mockResolvedValue({ data: RELEVE })
  })

  it('cocher la case obligatoire envoie « true »', async () => {
    const user = userEvent.setup()
    render(<FichePanel intervention={INTERVENTION} />)
    await user.click(await screen.findByRole('checkbox'))
    await waitFor(() => expect(api.renseignerFiche).toHaveBeenCalledWith(42, 11, 'true'))
  })

  it('la mesure saisie part telle quelle à la sortie du champ, le refus serveur s\'affiche', async () => {
    const user = userEvent.setup()
    api.renseignerFiche.mockRejectedValue({ response: { status: 400, data: { valeur: ['« Tension DC » attend un nombre.'] } } })
    render(<FichePanel intervention={INTERVENTION} />)
    await user.type(await screen.findByLabelText(/Tension DC/), '235,4')
    await user.tab()
    await waitFor(() => expect(api.renseignerFiche).toHaveBeenCalledWith(42, 12, '235,4'))
    expect((await screen.findByRole('alert')).textContent).toBe('« Tension DC » attend un nombre.')
  })

  // Comportement voulu changé (tour 2) : l'onglet vide dit désormais pourquoi.
  it('aucun gabarit : la phrase le dit', async () => {
    api.getFiche.mockResolvedValue({ data: null })
    render(<FichePanel intervention={INTERVENTION} />)
    expect(await screen.findByText('Aucune fiche à remplir pour ce type d\'intervention.')).toBeInTheDocument()
  })
})

describe('FichePanel — saisie pendant un envoi', () => {
  it('une saisie faite pendant un envoi survit à la relecture', async () => {
    const user = userEvent.setup()
    const releve = {
      id: 1,
      valeurs: [
        { id: 21, champ_libelle: 'Tension', champ_type: 'mesure', champ_unite: 'V', champ_obligatoire: false, valeur: '' },
        { id: 22, champ_libelle: 'Courant', champ_type: 'mesure', champ_unite: 'A', champ_obligatoire: false, valeur: '' },
      ],
    }
    api.getFiche.mockResolvedValue({ data: releve })
    let fin
    api.renseignerFiche.mockImplementationOnce(() => new Promise((res) => { fin = () => res({ data: releve }) }))
    api.renseignerFiche.mockResolvedValue({ data: releve })
    render(<FichePanel intervention={INTERVENTION} />)
    await user.type(await screen.findByLabelText(/Tension/), '230')
    await user.tab()
    await waitFor(() => expect(api.renseignerFiche).toHaveBeenCalledWith(42, 21, '230'))
    const b = screen.getByLabelText(/Courant/)
    await user.type(b, '12')
    fin()
    await waitFor(() => expect(api.getFiche.mock.calls.length).toBeGreaterThan(1))
    expect(screen.getByLabelText(/Courant/).value).toBe('12')
    await user.tab()
    await waitFor(() => expect(api.renseignerFiche).toHaveBeenCalledWith(42, 22, '12'))
  })
})

// AERR77 — valider la consommation sort le stock pour de bon : boîte nommée d'abord.
describe('ConsommationPanel — AERR77 confirmation de validation', () => {
  it('Valider puis Annuler : aucun appel ; boîte nommée', async () => {
    const { ConfirmProvider } = await import('../../providers/ConfirmProvider')
    api.getConsommation.mockResolvedValue({ data: { valide: false, lignes: [
      { ...CONSOMMATION.lignes[0], id: 5, designation: 'Panneau 450W', quantite_utilisee: '12' },
      { ...CONSOMMATION.lignes[0], id: 6, designation: 'Onduleur 5 kW', quantite_utilisee: '1' },
    ] } })
    api.validerConsommation.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    render(<ConfirmProvider><ConsommationPanel intervention={{ id: 42, reference: 'INT-0042' }} /></ConfirmProvider>)
    await user.click(await screen.findByRole('button', { name: /Valider la consommation/ }))
    const boite = await screen.findByRole('alertdialog')
    expect(boite).toHaveTextContent('INT-0042')
    expect(boite).toHaveTextContent('12 × Panneau 450W')
    expect(boite).toHaveTextContent('1 × Onduleur 5 kW')
    expect(boite).toHaveTextContent('définitive')
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(api.validerConsommation).not.toHaveBeenCalled()

    // CAD177 — le verrou anti-double-clic du Button tombe après 400 ms sans
    // rendu du bouton (Annuler ne le re-rend pas).
    await new Promise((r) => setTimeout(r, 450))
    await user.click(screen.getByRole('button', { name: /Valider la consommation/ }))
    await screen.findByRole('alertdialog')
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    await waitFor(() => expect(api.validerConsommation).toHaveBeenCalledTimes(1))
    expect(api.validerConsommation).toHaveBeenCalledWith(42)
  })
})

// La confirmation n'annonce que ce qui sort vraiment du stock (`sorties_prevues`).
describe('ConsommationPanel — la confirmation dit les vraies sorties de stock', () => {
  it.each([
    [[{ ligne: 5, quantite: '4.00' }], 'Sortiront du stock : 4 × Panneau 450W.'],
    [[], 'Sortiront du stock : aucun article.'],
  ])('prestation et article déjà sorti tus : %j', async (sorties, phrase) => {
    const { ConfirmProvider } = await import('../../providers/ConfirmProvider')
    api.getConsommation.mockResolvedValue({ data: { valide: false, sorties_prevues: sorties, lignes: [
      { ...CONSOMMATION.lignes[0], id: 5, designation: 'Panneau 450W', quantite_utilisee: '12' },
      { ...CONSOMMATION.lignes[0], id: 6, designation: 'Transport', quantite_utilisee: '1' },
    ] } })
    const user = userEvent.setup()
    render(<ConfirmProvider><ConsommationPanel intervention={{ id: 42, reference: 'INT-0042' }} /></ConfirmProvider>)
    await user.click(await screen.findByRole('button', { name: /Valider la consommation/ }))
    const boite = await screen.findByRole('alertdialog')
    expect(boite).toHaveTextContent(phrase)
    expect(boite).not.toHaveTextContent('Transport')
  })
})

// AERR86 — un refus serveur n'ajoute pas de toast local générique au toast global.
describe('ReservesPanel — AERR86 pas de toast local en double', () => {
  it('ajout de réserve refusé : aucun toast local, la saisie reste', async () => {
    api.getReserves.mockResolvedValue({ data: [] })
    api.ajouterReserve.mockRejectedValue({ response: { status: 400, data: { detail: 'Réserve déjà levée.' } } })
    const user = userEvent.setup()
    render(<ReservesPanel intervention={INTERVENTION} />)
    const saisie = await screen.findByPlaceholderText(/Réserve à reprendre/)
    await user.type(saisie, 'Câble manquant')
    await user.click(screen.getByRole('button', { name: 'Ajouter la réserve' }))
    await waitFor(() => expect(api.ajouterReserve).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ajouter la réserve' })).not.toBeDisabled())
    expect(toasts.error).not.toHaveBeenCalled()
    expect(outbox.enqueue).not.toHaveBeenCalled()
    expect(saisie).toHaveValue('Câble manquant')
  })
})

// Z8-3 — sans réseau, la réserve se saisit, attend « à envoyer » et dit ce qui ne partira pas.
describe('ReservesPanel — C07 hors réseau', () => {
  it('liste illisible : la saisie reste, la réserve gardée se lit « à envoyer »', async () => {
    const ops = []
    outbox.pending.mockImplementation(() => Promise.resolve([...ops]))
    outbox.enqueue.mockImplementation((opType, payload) => {
      ops.push({ op_type: opType, payload })
      notifyOfflineOutboxChange()
      return Promise.resolve('op-1')
    })
    api.getReserves.mockRejectedValue(erreurReseau())
    api.ajouterReserve.mockRejectedValue(erreurReseau())
    const reseau = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const user = userEvent.setup()
    render(<ReservesPanel intervention={INTERVENTION} />)
    await user.type(await screen.findByPlaceholderText(/Réserve à reprendre/), 'Câble manquant')
    expect(screen.getByRole('checkbox', { name: /intervention de suivi/ })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: /ticket SAV/ })).toBeDisabled()
    expect(screen.getByText(/Le suivi et le ticket demandent du réseau/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ajouter la réserve' }))
    expect(await screen.findByText('Câble manquant', { selector: 'div' })).toBeInTheDocument()
    expect(screen.getByText('À envoyer')).toBeInTheDocument()
    expect(screen.queryByText('Aucune réserve.')).toBeNull()
    expect(outbox.enqueue).toHaveBeenCalledWith('intervention.reserve', { intervention: 42, description: 'Câble manquant' })
    reseau.mockRestore()
    outbox.pending.mockImplementation(() => Promise.resolve([]))
    outbox.enqueue.mockImplementation(() => Promise.resolve('op-1'))
  })
})

describe('ReservesPanel — ACHT1528 réserve retirée', () => {
  it('reste lisible « Retirée » (qui, quand, motif), sans « Résoudre » ; la réserve en vigueur garde le geste', async () => {
    const retiree = { ...exempleContrat('installations', 'chantier_reserve_retirer'), statut_display: 'Ouverte' }
    api.getReserves.mockResolvedValue({ data: [
      retiree, { id: 16, description: 'Câble manquant', statut: 'ouverte', statut_display: 'Ouverte', retrait: null },
    ] })
    const { unmount } = render(<ReservesPanel intervention={INTERVENTION} />)
    expect(await screen.findByText('Retirée le 23/12/2026 par Nadia Berrada · motif : Saisie en double')).toBeInTheDocument()
    expect(screen.getByText(retiree.description)).toBeInTheDocument()
    expect(screen.getAllByText('Ouverte')).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: 'Résoudre' })).toHaveLength(1)
    unmount()
    api.getReserves.mockResolvedValue({ data: [retiree] })
    render(<ReservesPanel intervention={INTERVENTION} />)
    expect(await screen.findByText('Aucune réserve.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Résoudre' })).toBeNull()
  })
})

describe('Panneaux de saisie — droits, quantités et phrases dites', () => {
  const INTERVENTION = { id: 7 }
  const PHRASE_BUREAU = 'La validation, qui sort le matériel du stock, se fait au bureau.'
  const LIGNE = {
    variance: 0, justification: '', justification_requise: false, hors_nomenclature: false,
  }
  const CONSOMMATION = {
    valide: false,
    lignes: [
      { ...LIGNE, id: 1, designation: 'Panneau', quantite_prevue: '216.00', quantite_utilisee: '216.00' },
      { ...LIGNE, id: 2, designation: 'Rail', quantite_prevue: '2.50', quantite_utilisee: '2.50' },
    ],
  }
  const erreurReseau = () => Object.assign(new Error('Network Error'), { response: undefined })
  const refus = (status, detail) => ({ response: { status, data: { detail } } })

  beforeEach(() => {
    api.getConsommation.mockResolvedValue({ data: CONSOMMATION })
    api.modifierLigneConsommation.mockResolvedValue({ data: {} })
  })

  const bouton = () => screen.queryByRole('button', { name: /Valider la consommation/ })

  describe('ConsommationPanel — droit de valider (ACHT1529)', () => {
    it('peut_valider faux : pas de bouton, la phrase à la place, la saisie reste ouverte', async () => {
      render(<ConsommationPanel intervention={{ id: 7, peut_valider: false }} />)
      expect(await screen.findByText(PHRASE_BUREAU)).toBeInTheDocument()
      expect(bouton()).toBeNull()
      expect(screen.getByDisplayValue('216')).toBeEnabled()
      expect(screen.getByRole('button', { name: 'Ajouter la ligne' })).toBeEnabled()
    })

    it.each([[{ id: 7 }], [{ id: 7, peut_valider: true }]])('%o : bouton comme avant', async (intervention) => {
      render(<ConsommationPanel intervention={intervention} />)
      await screen.findByDisplayValue('216')
      expect(bouton()).toBeInTheDocument()
      expect(screen.queryByText(PHRASE_BUREAU)).toBeNull()
    })
  })

  describe('ConsommationPanel — quantités', () => {
    it('« Prévu », champ et confirmation sans zéros inutiles', async () => {
      const user = userEvent.setup()
      render(<ConfirmProvider><ConsommationPanel intervention={INTERVENTION} /></ConfirmProvider>)
      expect(await screen.findByText('Prévu : 216')).toBeInTheDocument()
      expect(screen.getByText('Prévu : 2,5')).toBeInTheDocument()
      expect(screen.getByDisplayValue('2.5')).toBeInTheDocument()
      await user.click(bouton())
      const boite = await screen.findByRole('alertdialog')
      expect(boite).toHaveTextContent('216 × Panneau, 2,5 × Rail')
    })

    it('quitter le champ sans changer la valeur n’envoie rien ; la changer envoie', async () => {
      const user = userEvent.setup()
      render(<ConsommationPanel intervention={INTERVENTION} />)
      const champ = await screen.findByDisplayValue('216')
      await user.click(champ)
      await user.tab()
      expect(api.modifierLigneConsommation).not.toHaveBeenCalled()
      await user.clear(champ)
      await user.type(champ, '210')
      await user.tab()
      await waitFor(() => expect(api.modifierLigneConsommation).toHaveBeenCalledWith(
        7, { ligne: 1, quantite_utilisee: '210' }))
    })

    it('hors ligne, revenir à la valeur d’origine est bien mis en file', async () => {
      const user = userEvent.setup()
      api.modifierLigneConsommation.mockRejectedValue(erreurReseau())
      render(<ConsommationPanel intervention={INTERVENTION} />)
      const champ = await screen.findByDisplayValue('216')
      for (const [saisie, envois] of [['210', 1], ['216', 2]]) {
        await user.clear(champ)
        await user.type(champ, saisie)
        await user.tab()
        await waitFor(() => expect(outbox.enqueue).toHaveBeenCalledTimes(envois))
      }
      expect(outbox.enqueue.mock.calls[1][1]).toEqual({ intervention: 7, ligne: 1, quantite_utilisee: '216' })
    })
  })

  describe('Phrases d’attente', () => {
    it.each([
      [SerialsPanel, 'getSerials', 'Chargement des numéros de série…'],
      [ConsommationPanel, 'getConsommation', 'Chargement du matériel consommé…'],
      [MemosPanel, 'getMemos', 'Chargement des mémos vocaux…'],
      [ReservesPanel, 'getReserves', 'Chargement des réserves…'],
      [ToolReturnPanel, 'getToolReturn', 'Chargement du retour d\'outillage…'],
      [SafetyPanel, 'getSafety', 'Chargement des consignes de sécurité…'],
      [FichePanel, 'getFiche', 'Chargement de la fiche…'],
    ])('%#. %s', (Panneau, lecture, phrase) => {
      api[lecture].mockReturnValue(new Promise(() => {}))
      const { container } = render(<Panneau intervention={INTERVENTION} />)
      expect(container.textContent.trim()).toBe(phrase)
    })
  })

  describe('Corbeilles et lien « plaque » — cibles tactiles', () => {
    const CIBLE = ['min-h-[44px]', 'min-w-[44px]', 'shrink-0']

    it('relevés : bouton de 44 px qui nomme le numéro, lien plaque en 13 px', async () => {
      api.getSerials.mockResolvedValue({ data: [
        { id: 1, numero_serie: 'XYZ-1', designation: 'Onduleur', plaque_url: '/p.jpg' },
        { id: 2, numero_serie: '', designation: 'Batterie' },
      ] })
      render(<SerialsPanel intervention={INTERVENTION} />)
      expect(await screen.findByRole('button', { name: 'Supprimer le numéro XYZ-1' })).toHaveClass(...CIBLE)
      expect(screen.getByRole('button', { name: 'Supprimer le relevé Batterie' })).toHaveClass(...CIBLE)
      expect(screen.getByRole('link', { name: 'plaque' })).toHaveClass('min-h-[44px]', 'text-[13px]')
    })

    it('mémos : même corbeille', async () => {
      api.getMemos.mockResolvedValue({ data: [{ id: 3, transcript: '', transcrit: false }] })
      render(<MemosPanel intervention={INTERVENTION} />)
      expect(await screen.findByRole('button', { name: 'Mettre le mémo 1 à la corbeille' })).toHaveClass(...CIBLE)
    })
  })

  describe('Gestes sans file hors ligne', () => {
    const signer = async () => {
      const user = userEvent.setup()
      api.getSafety.mockResolvedValue({ data: { signe: false, items: [{ cle: 'a', libelle: 'Harnais', coche: true }] } })
      render(<SafetyPanel intervention={INTERVENTION} />)
      await user.click(await screen.findByRole('button', { name: 'Signer les consignes' }))
      await waitFor(() => expect(api.signerSafety).toHaveBeenCalled())
    }

    it('B11 — signature sans réseau : gardée sur le téléphone, sans erreur', async () => {
      api.signerSafety.mockRejectedValue(erreurReseau())
      await signer()
      await waitFor(() => expect(toasts.success).toHaveBeenCalledWith('Hors ligne — enregistré, synchro au retour du réseau.'))
      expect(outbox.enqueue.mock.calls.map((c) => [c[0], c[1]]))
        .toEqual([['intervention.signer_safety', { intervention: 7 }]])
      expect(toasts.error).not.toHaveBeenCalled()
    })

    it('signature refusée : le toast global le dit seul, pas de doublon local', async () => {
      api.signerSafety.mockRejectedValue(refus(400, 'Déjà signées.'))
      await signer()
      await waitFor(() => expect(screen.getByRole('button', { name: 'Signer les consignes' })).toBeEnabled())
      expect(toasts.error).not.toHaveBeenCalled()
    })

    it.each([
      [erreurReseau(), 'Valeur non enregistrée : pas de réseau, ou serveur injoignable.'],
      [refus(400, 'Attend un nombre.'), 'Attend un nombre.'],
    ])('fiche, échec %#', async (erreur, phrase) => {
      const user = userEvent.setup()
      api.getFiche.mockResolvedValue({ data: { id: 1, valeurs: [
        { id: 11, champ_libelle: 'Tension', champ_type: 'mesure', valeur: '' },
      ] } })
      api.renseignerFiche.mockRejectedValue(erreur)
      render(<FichePanel intervention={INTERVENTION} />)
      await user.type(await screen.findByLabelText('Tension'), '230')
      await user.tab()
      expect((await screen.findByRole('alert')).textContent).toBe(phrase)
      expect(screen.getByLabelText('Tension')).toHaveValue('230')
    })

    it('suppression d’un relevé sans réseau : phrase complète', async () => {
      const user = userEvent.setup()
      api.getSerials.mockResolvedValue({ data: [{ id: 1, numero_serie: 'XYZ-1' }] })
      api.supprimerSerial.mockRejectedValue(erreurReseau())
      render(<SerialsPanel intervention={INTERVENTION} />)
      await user.click(await screen.findByTitle('Supprimer'))
      await user.click(screen.getByRole('button', { name: 'Supprimer' }))
      await waitFor(() => expect(toasts.error).toHaveBeenCalledWith(
        'Suppression non effectuée : pas de réseau, ou serveur injoignable.'))
    })
  })
})

describe('Textes libres — rien ne part sans changement, un montant masqué ne se réécrit pas', () => {
  const PHRASE = 'Ce texte contient un montant réservé au bureau : demandez au bureau de le modifier.'
  const MASQUE = 'Remise [montant réservé au bureau] vue'
  const CHAMPS = [
    ['justification de consommation', ConsommationPanel, 'modifierLigneConsommation', () => screen.findByPlaceholderText("Justification de l'écart"),
      (texte) => api.getConsommation.mockResolvedValue({ data: { valide: false, lignes: [
        { id: 5, designation: 'Câble', quantite_prevue: '10', quantite_utilisee: '12', ecart: '2', hors_tolerance: true, justification: texte }] } })],
    ['transcription de mémo', MemosPanel, 'modifierMemo', () => screen.findByPlaceholderText('Transcription (éditable)'),
      (texte) => api.getMemos.mockResolvedValue({ data: [{ id: 3, transcript: texte }] })],
    ['texte de la fiche', FichePanel, 'renseignerFiche', () => screen.findByLabelText(/Observation/),
      (texte) => api.getFiche.mockResolvedValue({ data: { id: 1, valeurs: [{ id: 11, champ_libelle: 'Observation', champ_type: 'texte', valeur: texte }] } })],
  ]

  beforeEach(() => {
    for (const nom of ['modifierLigneConsommation', 'modifierMemo', 'renseignerFiche']) api[nom].mockResolvedValue({ data: {} })
  })

  describe.each(CHAMPS)('%s', (_nom, Panneau, envoi, champ, servir) => {
    it('quitté sans changement : aucun envoi ; modifié : un seul', async () => {
      servir('Rail coupé')
      render(<Panneau intervention={{ id: 42 }} />)
      const c = await champ()
      await userEvent.click(c)
      await userEvent.tab()
      expect(api[envoi]).not.toHaveBeenCalled()
      await userEvent.type(c, ' net')
      fireEvent.blur(c)
      await waitFor(() => expect(api[envoi]).toHaveBeenCalledTimes(1))
      expect(JSON.stringify(api[envoi].mock.calls[0])).toContain('Rail coupé net')
    })
    it('montant masqué : lecture seule, la phrase dite, aucun envoi', async () => {
      servir(MASQUE)
      render(<Panneau intervention={{ id: 42 }} />)
      const c = await champ()
      expect(c).toHaveAttribute('readonly')
      expect(c).toHaveValue(MASQUE)
      expect(screen.getByText(PHRASE)).toBeInTheDocument()
      await userEvent.type(c, ' x')
      fireEvent.blur(c)
      expect(api[envoi]).not.toHaveBeenCalled()
    })
  })
})

describe('Mémos — corbeille selon le droit servi, jamais sans confirmation (P48-01)', () => {
  const MEMO = {
    id: 3, transcript: 'Rail coupé au repère B', transcrit: true, peut_supprimer: true,
    created_by_nom: 'Yassine Amrani', date_creation: '2026-12-22T09:00:00Z',
  }
  const ouvrir = (memos) => {
    api.getMemos.mockResolvedValue({ data: memos })
    api.supprimerMemo.mockResolvedValue({ data: null })
    render(<ConfirmProvider><MemosPanel intervention={INTERVENTION} /></ConfirmProvider>)
    return userEvent.setup()
  }

  it('mémo réservé au bureau : aucune corbeille ; les autres gardent la leur', async () => {
    ouvrir([{ ...MEMO, transcript: 'Retenue de [montant réservé au bureau]', peut_supprimer: false }, { ...MEMO, id: 4 }])
    expect(await screen.findByRole('button', { name: 'Mettre le mémo 2 à la corbeille' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mettre le mémo 1 à la corbeille' })).toBeNull()
  })

  it('son réservé au bureau : la phrase à la place du lecteur ; les autres s\'écoutent', async () => {
    ouvrir([{ ...MEMO, audio_url: null, audio_reserve: true }, { ...MEMO, id: 4, audio_url: '/memos/4/fichier/', audio_reserve: false }])
    expect(await screen.findAllByText('Enregistrement réservé au bureau')).toHaveLength(1)
    const lecteurs = document.querySelectorAll('audio')
    expect(lecteurs).toHaveLength(1)
    expect(lecteurs[0]).toHaveAttribute('src', '/memos/4/fichier/')
  })

  it('la question cite le mémo ; annuler ne supprime rien, confirmer supprime', async () => {
    const user = ouvrir([MEMO])
    const corbeille = await screen.findByRole('button', { name: 'Mettre le mémo 1 à la corbeille' })
    await user.click(corbeille)
    const boite = await screen.findByRole('alertdialog')
    expect(boite).toHaveTextContent('« Rail coupé au repère B »')
    expect(boite).toHaveTextContent('Yassine Amrani')
    expect(boite).toHaveTextContent('il peut être restauré pendant 30 jours')
    expect(boite).not.toHaveTextContent('définitivement')
    expect(api.supprimerMemo).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(api.supprimerMemo).not.toHaveBeenCalled()

    await user.click(corbeille)
    await screen.findByRole('alertdialog')
    await user.click(screen.getByRole('button', { name: 'Mettre à la corbeille' }))
    await waitFor(() => expect(api.supprimerMemo).toHaveBeenCalledWith(42, 3, ''))
  })

  it('mémo sans transcription : la question le dit', async () => {
    const user = ouvrir([{ ...MEMO, transcript: '' }])
    await user.click(await screen.findByRole('button', { name: 'Mettre le mémo 1 à la corbeille' }))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('enregistrement sans transcription')
  })
})

describe('Gestes des panneaux — absents quand le serveur les refusera', () => {
  // `false` : absent ; `true` ou clé non servie : comme avant.
  const OUVERTS = (cle) => [[{ [cle]: true }], [{}], [undefined]]
  const bouton = (name) => screen.queryByRole('button', { name })

  describe('MemosPanel', () => {
    const monter = async (ecritures) => {
      api.getMemos.mockResolvedValue({ data: [{ id: 3, transcript: 'Rail coupé', transcrit: true, audio_url: '/memos/3/', peut_supprimer: true }] })
      render(<MemosPanel intervention={{ id: 42, ecritures }} />)
      await screen.findByText('Rail coupé')
    }

    it('tout refusé : ni micro, ni champ, ni corbeille ; le son et le texte restent', async () => {
      await monter({ ajouter_memo: false, modifier_memo: false, supprimer_memo: false })
      expect(screen.queryAllByRole('button')).toHaveLength(0)
      expect(screen.queryByRole('textbox')).toBeNull()
      expect(document.querySelector('audio')).toHaveAttribute('src', '/memos/3/')
    })

    it('chaque geste suit sa propre clé', async () => {
      await monter({ ajouter_memo: false, modifier_memo: true, supprimer_memo: true })
      expect(bouton('Enregistrer un mémo')).toBeNull()
      expect(bouton('Mettre le mémo 1 à la corbeille')).toBeInTheDocument()
      expect(screen.getByRole('textbox')).toHaveValue('Rail coupé')
    })

    it.each(OUVERTS('ajouter_memo'))('%o : comme avant', async (ecritures) => {
      await monter(ecritures)
      expect(bouton('Enregistrer un mémo')).toBeInTheDocument()
      expect(bouton('Mettre le mémo 1 à la corbeille')).toBeInTheDocument()
      expect(screen.getByRole('textbox')).toBeInTheDocument()
    })
  })

  describe('ConsommationPanel', () => {
    const LIGNE = {
      id: 5, produit: 34, designation: 'Panneau', quantite_prevue: '10', quantite_utilisee: '7.50',
      variance: '-2.50', justification: 'Deux cassés', hors_nomenclature: false,
    }
    const monter = async (intervention) => {
      api.getConsommation.mockResolvedValue({ data: { valide: false, lignes: [LIGNE] } })
      api.getSerialsAttendus.mockResolvedValue({ data: CONTRAT.exemple })
      render(<ConsommationPanel intervention={{ id: 12, ...intervention }} />)
      await screen.findByText('2 numéros relevés')
    }

    it('quantité refusée : lue en texte avec sa justification, sans champ ni « Reprendre »', async () => {
      await monter({ ecritures: { modifier_ligne_consommation: false, ajouter_ligne_consommation: false } })
      expect(screen.getByText('Utilisé : 7,5')).toBeInTheDocument()
      expect(screen.getByText('Deux cassés')).toBeInTheDocument()
      expect(document.querySelector('input, textarea')).toBeNull()
      expect(bouton(/Reprendre/)).toBeNull()
      expect(screen.queryByRole('note')).toBeNull()
      expect(bouton('Ajouter la ligne')).toBeNull()
      expect(bouton(/Valider la consommation/)).toBeInTheDocument()
    })

    it.each([
      ['la route refuse, peut_valider vrai', { peut_valider: true, ecritures: { valider_consommation: false } }],
      ['peut_valider faux, la route accepte', { peut_valider: false, ecritures: { valider_consommation: true } }],
    ])('valider, %s : absent', async (_cas, intervention) => {
      await monter(intervention)
      expect(bouton(/Valider la consommation/)).toBeNull()
      expect(screen.getByText(/se fait au bureau/)).toBeInTheDocument()
      expect(screen.getByLabelText('Utilisé : Panneau')).toHaveValue(7.5)
    })

    it.each([
      [{ modifier_ligne_consommation: true, ajouter_ligne_consommation: true, valider_consommation: true }], [{}], [undefined],
    ])('%o : comme avant', async (ecritures) => {
      await monter({ ecritures })
      expect(screen.getByLabelText('Utilisé : Panneau')).toHaveValue(7.5)
      expect(bouton('Reprendre 2 pour Panneau')).toBeInTheDocument()
      expect(bouton('Ajouter la ligne')).toBeInTheDocument()
      expect(bouton(/Valider la consommation/)).toBeInTheDocument()
    })
  })

  describe('ReservesPanel', () => {
    const monter = async (ecritures) => {
      api.getReserves.mockResolvedValue({ data: [
        { id: 9, description: 'Câble manquant', statut: 'ouverte', statut_display: 'Ouverte', retrait: null },
      ] })
      render(<ReservesPanel intervention={{ id: 12, ecritures }} />)
      await screen.findByText('Câble manquant')
    }

    it('ajout refusé : ni champ, ni cases, ni bouton ; la réserve se résout encore', async () => {
      await monter({ ajouter_reserve: false, resoudre_reserve: true })
      expect(bouton('Ajouter la réserve')).toBeNull()
      expect(screen.queryByPlaceholderText(/Réserve à reprendre/)).toBeNull()
      expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
      expect(bouton('Résoudre')).toBeInTheDocument()
    })

    it('résolution refusée : bouton absent, la réserve et son état restent lus', async () => {
      await monter({ ajouter_reserve: true, resoudre_reserve: false })
      expect(bouton('Résoudre')).toBeNull()
      expect(screen.getByText('Ouverte')).toBeInTheDocument()
      expect(bouton('Ajouter la réserve')).toBeInTheDocument()
    })

    it.each([[{ ajouter_reserve: true, resoudre_reserve: true }], [{}], [undefined]])('%o : comme avant', async (ecritures) => {
      await monter(ecritures)
      expect(bouton('Ajouter la réserve')).toBeInTheDocument()
      expect(bouton('Résoudre')).toBeInTheDocument()
    })
  })

  describe('ToolReturnPanel', () => {
    const monter = async (ecritures) => {
      api.getToolReturn.mockResolvedValue({ data: [
        { id: 3, outil_nom: 'Perceuse', rendu: true }, { id: 4, outil_nom: 'Échelle', rendu: false },
      ] })
      render(<ToolReturnPanel intervention={{ id: 12, ecritures }} />)
      await screen.findByText('Perceuse')
    }

    it('case refusée : aucune case, l’état de chaque outil se lit', async () => {
      await monter({ cocher_tool_return: false, confirmer_tool_return: true })
      expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
      expect(screen.getByText('Rendu')).toBeInTheDocument()
      expect(screen.getByText('Non rendu')).toBeInTheDocument()
      expect(bouton('Confirmer le retour')).toBeInTheDocument()
    })

    it('confirmation refusée : bouton absent, les cases restent', async () => {
      await monter({ cocher_tool_return: true, confirmer_tool_return: false })
      expect(bouton('Confirmer le retour')).toBeNull()
      expect(screen.getAllByRole('checkbox')).toHaveLength(2)
    })

    it.each([[{ cocher_tool_return: true, confirmer_tool_return: true }], [{}], [undefined]])('%o : comme avant', async (ecritures) => {
      await monter(ecritures)
      expect(screen.getAllByRole('checkbox')).toHaveLength(2)
      expect(screen.queryByText('Rendu')).toBeNull()
      expect(bouton('Confirmer le retour')).toBeInTheDocument()
    })
  })

  describe('SafetyPanel', () => {
    const monter = async (ecritures) => {
      api.getSafety.mockResolvedValue({ data: { signe: false, items: [
        { cle: 'casque', libelle: 'Casque porté', coche: true }, { cle: 'harnais', libelle: 'Harnais attaché', coche: false },
      ] } })
      render(<SafetyPanel intervention={{ id: 12, ecritures }} />)
      await screen.findByText('Casque porté')
    }

    it('cocher refusé : aucune case, l’état de chaque consigne se lit', async () => {
      await monter({ cocher_safety: false, signer_safety: true })
      expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
      expect(screen.getByText('Coché')).toBeInTheDocument()
      expect(screen.getByText('Non coché')).toBeInTheDocument()
      expect(bouton('Signer les consignes')).toBeInTheDocument()
    })

    it('signature refusée : bouton absent, « non signées » dit, les cases restent', async () => {
      await monter({ cocher_safety: true, signer_safety: false })
      expect(bouton('Signer les consignes')).toBeNull()
      expect(screen.getByText('Consignes non signées')).toBeInTheDocument()
      expect(screen.getAllByRole('checkbox')).toHaveLength(2)
    })

    it.each([[{ cocher_safety: true, signer_safety: true }], [{}], [undefined]])('%o : comme avant', async (ecritures) => {
      await monter(ecritures)
      expect(screen.getAllByRole('checkbox')).toHaveLength(2)
      expect(bouton('Signer les consignes')).toBeInTheDocument()
      expect(screen.queryByText(/^(Coché|Non coché|Consignes non signées)$/)).toBeNull()
    })
  })

  describe('FichePanel', () => {
    const monter = async (ecritures) => {
      api.getFiche.mockResolvedValue({ data: { id: 1, valeurs: [
        { id: 7, champ_libelle: 'Terre faite', champ_type: 'case', valeur: 'true' },
        { id: 8, champ_libelle: 'Tension', champ_type: 'nombre', champ_unite: 'V', valeur: '231' },
        { id: 9, champ_libelle: 'Observation', champ_type: 'texte', valeur: '' },
        { id: 10, champ_libelle: 'Photo faite', champ_type: 'case', valeur: '' },
      ] } })
      render(<FichePanel intervention={{ id: 12, ecritures }} />)
      await screen.findByText('Tension (V)')
    }

    it('saisie refusée : les valeurs se lisent, sans champ ni case', async () => {
      await monter({ renseigner_fiche: false })
      expect(document.querySelector('input, textarea, [role="checkbox"]')).toBeNull()
      expect(screen.getByText('Oui')).toBeInTheDocument()
      expect(screen.getByText('231')).toBeInTheDocument()
      // Une case jamais renseignée n'est pas un « Non ».
      expect(screen.queryByText('Non')).toBeNull()
      expect(screen.getAllByText('—')).toHaveLength(2)
    })

    it.each(OUVERTS('renseigner_fiche'))('%o : comme avant', async (ecritures) => {
      await monter(ecritures)
      expect(screen.getAllByRole('checkbox')).toHaveLength(2)
      expect(screen.getByLabelText('Tension (V)')).toHaveValue('231')
      expect(screen.getByLabelText('Observation')).toBeInTheDocument()
    })
  })
})

// Dernier bloc du fichier : il fait tomber le réseau pour TOUTES les doublures.
describe('Panneaux de saisie — file qui se remplit et se vide, réseau tombé', () => {
  // Ce que le téléphone garde : rempli par une saisie, vidé au retour du réseau.
  const file = { ops: [] }
  const INTERVENTION = { id: 12 }
  const reseau = () => Promise.reject(new Error('Network Error'))
  const refus = (status) => Promise.reject(Object.assign(new Error('refus'), { response: { status, data: {} } }))
  const viderLaFile = () => act(async () => { file.ops = []; notifyOfflineOutboxChange() })
  const saisirNumero = async (numero) => {
    const user = userEvent.setup()
    await user.type(await screen.findByPlaceholderText('Composant (onduleur, panneau…)'), 'Onduleur')
    await user.type(screen.getByLabelText('N° de série'), numero)
    return user
  }

  beforeEach(() => {
    file.ops = []
    outbox.pending.mockImplementation(() => Promise.resolve([...file.ops]))
    outbox.enqueue.mockImplementation((opType, payload) => {
      file.ops.push({ op_type: opType, payload })
      notifyOfflineOutboxChange()
      return Promise.resolve('op-1')
    })
    for (const f of Object.values(api)) f.mockImplementation(reseau)
  })

  describe('FichePanel — jamais un onglet vide', () => {
    const PHRASE = 'Aucune fiche à remplir pour ce type d\'intervention.'

    it.each([['aucun gabarit', null], ['gabarit sans champ', { id: 1, valeurs: [] }]])('%s', async (_, data) => {
      api.getFiche.mockResolvedValue({ data })
      render(<FichePanel intervention={INTERVENTION} />)
      expect(await screen.findByText(PHRASE)).toBeInTheDocument()
    })

    it('lecture ratée : le dit, avec Réessayer', async () => {
      render(<FichePanel intervention={INTERVENTION} />)
      expect(await screen.findByText('Fiche non chargée.')).toBeInTheDocument()
      expect(screen.queryByText(PHRASE)).toBeNull()
      api.getFiche.mockResolvedValue({ data: null })
      await userEvent.setup().click(screen.getByRole('button', { name: 'Réessayer' }))
      expect(await screen.findByText(PHRASE)).toBeInTheDocument()
    })
  })

  describe('SerialsPanel — sans réseau', () => {
    // Une première ouverture avec réseau garde la copie, comme sur le téléphone ; puis le réseau tombe.
    const garderPuisCouper = async (lignes, attendus) => {
      api.getSerials.mockResolvedValue({ data: lignes })
      api.getSerialsAttendus.mockResolvedValue({ data: attendus })
      const { unmount } = render(<SerialsPanel intervention={INTERVENTION} />)
      await screen.findByText(lignes[0].numero_serie)
      await waitFor(async () => expect((await readCache.get('series', 12))?.data?.attendus).toEqual(attendus))
      unmount()
      api.getSerials.mockImplementation(reseau)
      api.getSerialsAttendus.mockImplementation(reseau)
    }

    it('sans copie : le formulaire reste, la saisie est « à envoyer » puis devient un relevé', async () => {
      render(<SerialsPanel intervention={INTERVENTION} />)
      const user = await saisirNumero('SN-9')
      expect(screen.getByText('Numéros de série non chargés.')).toBeInTheDocument()
      expect(screen.queryByText('Aucun relevé.')).toBeNull()
      await user.click(screen.getByRole('button', { name: /Ajouter le relevé/ }))
      expect(await screen.findByTestId('serie-a-envoyer')).toHaveTextContent('SN-9')
      expect(screen.getByTestId('serie-a-envoyer')).toHaveTextContent('à envoyer')

      await user.type(screen.getByLabelText('N° de série'), 'sn-9')
      expect(screen.getByText(/existe déjà sur ce chantier/)).toBeInTheDocument()

      api.getSerials.mockResolvedValue({ data: [{ id: 1, numero_serie: 'SN-9', designation: 'Onduleur' }] })
      await viderLaFile()
      expect(await screen.findByRole('button', { name: 'Supprimer le numéro SN-9' })).toBeInTheDocument()
      expect(screen.queryByTestId('serie-a-envoyer')).toBeNull()
      expect(screen.queryByText('Numéros de série non chargés.')).toBeNull()
    })

    it('avec copie : la liste gardée et la liste des composants servent', async () => {
      await garderPuisCouper([{ id: 3, numero_serie: 'GARDE-1', designation: 'Onduleur' }], CONTRAT.exemple)
      render(<SerialsPanel intervention={INTERVENTION} />)
      expect(await screen.findByText('GARDE-1')).toBeInTheDocument()
      expect(screen.getByRole('combobox', { name: 'Composant' })).toBeInTheDocument()
      expect(screen.getByText(/liste gardée sur le téléphone le/)).toBeInTheDocument()
    })

    it.each([403, 404])('refus %i : pas de formulaire, même avec une copie', async (status) => {
      await garderPuisCouper([{ id: 3, numero_serie: 'GARDE-1' }], CONTRAT.exemple)
      api.getSerials.mockImplementation(() => refus(status))
      render(<SerialsPanel intervention={INTERVENTION} />)
      expect(await screen.findByText('Numéros de série non chargés.')).toBeInTheDocument()
      expect(screen.queryByLabelText('N° de série')).toBeNull()
      expect(screen.queryByText('GARDE-1')).toBeNull()
    })
  })

  describe('SafetyPanel — sans réseau', () => {
    const CONSIGNES = { signe: false, items: [{ cle: 'a', libelle: 'Harnais', coche: false }] }

    it('la copie s’affiche, la coche gardée reste visible, la signature attend la case', async () => {
      await readCache.put('securite', 12, CONSIGNES)
      render(<SafetyPanel intervention={INTERVENTION} />)
      const user = userEvent.setup()
      await user.click(await screen.findByRole('checkbox'))
      await waitFor(() => expect(screen.getByRole('checkbox')).toBeChecked())
      expect(screen.getByRole('status')).toHaveTextContent('les cases cochées et la signature sont gardées sur le téléphone')
      await waitFor(() => expect(screen.getByRole('button', { name: 'Signer les consignes' })).toBeEnabled())

      api.getSafety.mockResolvedValue({ data: { ...CONSIGNES, items: [{ ...CONSIGNES.items[0], coche: true }] } })
      await viderLaFile()
      await waitFor(() => expect(screen.getByRole('button', { name: 'Signer les consignes' })).toBeEnabled())
      expect(screen.queryByRole('status')).toBeNull()
    })

    it('refus 403 : la copie ne le couvre pas', async () => {
      await readCache.put('securite', 12, CONSIGNES)
      api.getSafety.mockImplementation(() => refus(403))
      render(<SafetyPanel intervention={INTERVENTION} />)
      expect(await screen.findByText('Consignes indisponibles.')).toBeInTheDocument()
      expect(screen.queryByRole('checkbox')).toBeNull()
    })
  })

  describe('ConsommationPanel — quantités pré-remplies', () => {
    const ligne = (extra) => ({
      id: 5, produit: 34, designation: 'Panneau', quantite_prevue: '10', quantite_utilisee: '10',
      variance: 0, justification: '', justification_requise: false, hors_nomenclature: false, ...extra,
    })
    // Le contrat : 2 numéros du produit 34 relevés sur l'intervention 12.
    const monter = (valide = false, references_sorties = null) => {
      api.getConsommation.mockResolvedValue({ data: { valide, references_sorties, lignes: [ligne()] } })
      api.getSerialsAttendus.mockResolvedValue({ data: CONTRAT.exemple })
      api.modifierLigneConsommation.mockResolvedValue({ data: {} })
      render(<ConsommationPanel intervention={INTERVENTION} />)
    }

    it('le dit, propose le nombre relevé, et n’envoie rien sans le geste', async () => {
      monter()
      const aide = await screen.findByRole('note')
      expect(aide).toHaveTextContent('Comptez les panneaux et les onduleurs réellement posés')
      expect(aide).toHaveTextContent('Les autres articles sont pré-remplis avec le prévu')
      expect(await screen.findByText('2 numéros relevés')).toBeInTheDocument()
      expect(api.modifierLigneConsommation).not.toHaveBeenCalled()
      await userEvent.setup().click(screen.getByRole('button', { name: 'Reprendre 2 pour Panneau' }))
      await waitFor(() => expect(api.modifierLigneConsommation).toHaveBeenCalledWith(
        12, { ligne: 5, quantite_utilisee: '2' }))
      expect(screen.getByLabelText('Utilisé : Panneau')).toHaveValue(2)
      expect(screen.queryByText('2 numéros relevés')).toBeNull()
    })

    it('panneau servi à zéro : l’écran montre zéro, jamais le prévu du chantier', async () => {
      api.getConsommation.mockResolvedValue({ data: { valide: false, lignes: [ligne({ quantite_utilisee: '0', variance: -10 })] } })
      api.getSerialsAttendus.mockResolvedValue({ data: { produits: [] } })
      render(<ConsommationPanel intervention={INTERVENTION} />)
      expect(await screen.findByLabelText('Utilisé : Panneau')).toHaveValue(0)
      expect(screen.getByText('Prévu : 10')).toBeInTheDocument()
      expect(api.modifierLigneConsommation).not.toHaveBeenCalled()
    })

    it('consommation validée : ni avertissement ni proposition', async () => {
      monter(true, 2)
      expect(await screen.findByText('Validée — stock mis à jour')).toBeInTheDocument()
      expect(screen.queryByRole('note')).toBeNull()
      expect(screen.queryByText(/relevés/)).toBeNull()
    })

    it('rejeu final — le message suit ce qui est vraiment sorti : zéro article, le stock n’a pas bougé', async () => {
      monter(true, 0)
      expect(await screen.findByText('Validée — aucune sortie de stock')).toBeInTheDocument()
      expect(screen.queryByText(/stock mis à jour/)).toBeNull()
    })
  })
})

describe('Signature du client — droit servi par le serveur', () => {
  const monter = async (extra) => {
    const { SignatureClientPanel } = await import('./SignatureClientPanel')
    render(<SignatureClientPanel intervention={{ id: 12, signe_le: null, ...extra }} />)
  }
  const signee = { signe_le: '2026-12-20T10:00:00Z', signataire_nom: 'M. Alami' }

  it('refusé, pas encore signé : ni cadre ni bouton, l’état est dit', async () => {
    await monter({ ecritures: { signer_client: false } })
    expect(screen.getByText('Le client n’a pas encore signé.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Enregistrer la signature/ })).toBeNull()
  })

  it('refusé, déjà signé : la signature reste lisible, sans « Re-signer »', async () => {
    await monter({ ...signee, ecritures: { signer_client: false } })
    expect(screen.getByText('M. Alami')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Re-signer/ })).toBeNull()
  })

  // Z8-4 — sans réseau, le client a signé : l'écran le dit, même rouvert.
  it('signature gardée, pas encore partie : dite « à envoyer », pas de cadre vide à resigner', async () => {
    outbox.pending.mockImplementation(() => Promise.resolve([{
      client_op_id: 's1', op_type: 'intervention.signer_client',
      payload: { intervention: 12, signataire_nom: 'M. Alami', signature_client: 'data:image/png;base64,AAAA' },
    }]))
    await monter({ ecritures: { signer_client: true } })
    expect(await screen.findByText('Signature de M. Alami gardée sur le téléphone, à envoyer au retour du réseau.'))
      .toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Signature du client' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Enregistrer la signature/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Re-signer/ })).toBeInTheDocument()
    outbox.pending.mockImplementation(() => Promise.resolve([]))
  })

  it('permis ou clé absente : les boutons sont là', async () => {
    await monter({ ecritures: { signer_client: true } })
    expect(screen.getByRole('button', { name: /Enregistrer la signature/ })).toBeInTheDocument()
    cleanup()
    await monter(signee)
    expect(screen.getByRole('button', { name: /Re-signer/ })).toBeInTheDocument()
  })
})

describe('P410-01 — jamais de lecteur muet', () => {
  it('le son refusé est remplacé par une phrase ; un autre son redonne un lecteur', () => {
    const { container, rerender } = render(<InterventionLecteurSon src="/a.webm" />)
    fireEvent.error(container.querySelector('audio'))
    expect(screen.getByText('Enregistrement impossible à lire ici.')).toBeInTheDocument()
    expect(container.querySelector('audio')).toBeNull()
    rerender(<InterventionLecteurSon src="/b.webm" />)
    expect(container.querySelector('audio')).not.toBeNull()
  })
})

// K5c — sans file d'attente, l'écran dit AVANT le geste qu'il demande du réseau.
describe('Gestes sans file d’attente, réseau coupé', () => {
  let reseau
  beforeEach(() => { reseau = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false) })
  afterEach(() => { reseau.mockRestore() })

  it('réserve : « Résoudre » est grisé et expliqué ; en signaler une reste possible', async () => {
    api.getReserves.mockResolvedValue({ data: [{ id: 16, description: 'Câble manquant', statut: 'ouverte', statut_display: 'Ouverte', retrait: null }] })
    render(<ReservesPanel intervention={{ id: 7 }} />)
    expect(await screen.findByRole('button', { name: 'Résoudre' })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('Résoudre une réserve demande du réseau.')
    expect(screen.getByRole('button', { name: 'Ajouter la réserve' })).toBeEnabled()
  })

  it('retour d’outillage : cases et confirmation grisées et expliquées', async () => {
    api.getToolReturn.mockResolvedValue({ data: [{ id: 4, outil_nom: 'Échelle', rendu: false }] })
    render(<ToolReturnPanel intervention={{ id: 12 }} />)
    expect(await screen.findByRole('checkbox')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Confirmer le retour' })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('Noter le retour des outils demande du réseau.')
  })

  it('fiche : la phrase est là avant la saisie', async () => {
    api.getFiche.mockResolvedValue({ data: { id: 1, valeurs: [{ id: 8, champ_libelle: 'Tension', champ_type: 'nombre', valeur: '' }] } })
    render(<FichePanel intervention={{ id: 12 }} />)
    expect(await screen.findByText('Enregistrer la fiche demande du réseau.')).toBeInTheDocument()
  })
})
