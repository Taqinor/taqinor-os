import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initState } from './draftCore'
import TimelineTab from './TimelineTab'
import { resolveCss } from '../../../test/readCss.mjs'
import { matchesTimelineFilter, TIMELINE_FILTERS } from './timelineFiltres'

/* LW20 — `TimelineTab` : en-tête multi-touch (points-contact/, silencieux si
   vide), filtre par type persisté, notes épinglées en tête (📌) avec action
   épingler/désépingler, composer (note+fichier+CallLogPopover) dont l'état
   vient EXCLUSIVEMENT des props `composer`/`setComposer`/`resetComposer`
   (jamais un `useState` local pour la note — l'anti-fuite du moteur, D2). */

const { apiGet, apiPost } = vi.hoisted(() => ({
  apiGet: vi.fn(() => Promise.resolve({ data: [] })),
  apiPost: vi.fn(() => Promise.resolve({ data: { id: 99, kind: 'note', body: 'x' } })),
}))
vi.mock('../../../api/axios', () => ({ default: { get: apiGet, post: apiPost } }))

const {
  getLeadPointsContact, createPointContact, getLeadJalonsDevis, logInteraction, getCanaux,
} = vi.hoisted(() => ({
  getCanaux: vi.fn(() => Promise.resolve({ data: [] })),
  getLeadPointsContact: vi.fn(() => Promise.resolve({ data: { count: 0, timeline: [] } })),
  createPointContact: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
  // CRX37 — jalons devis fusionnés dans la timeline (enrichissement passif).
  getLeadJalonsDevis: vi.fn(() => Promise.resolve({ data: { results: [] } })),
  // VX87 — le journal d'appel monté par le composer écrit via cette méthode.
  logInteraction: vi.fn(() => Promise.resolve({ data: {} })),
}))
vi.mock('../../../api/crmApi', () => ({
  default: {
    getLeadPointsContact, createPointContact, getLeadJalonsDevis, logInteraction, getCanaux,
  },
}))

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }))
vi.mock('../../../lib/toast', () => ({
  toastError,
  toastSuccess: vi.fn(),
  errorMessageFrom: (err, fallback) => fallback,
}))

afterEach(() => { cleanup(); vi.clearAllMocks(); try { localStorage.clear() } catch { /* noop */ } })

const leadState = () => initState({ lead: { id: 7, nom: 'Karim' }, mode: 'edit' })
// La fiche lue avec un journal vide (`chatter_recent`) : le seul cas où « Aucune activité » est vrai (L5F-287).
const leadLu = () => initState({ lead: { id: 7, nom: 'Karim', chatter_recent: [] }, mode: 'edit' })

const composerBase = (overrides = {}) => ({ note: '', file: null, ...overrides })

function renderTab(props = {}) {
  const setComposer = vi.fn()
  const resetComposer = vi.fn()
  const refreshHistorique = vi.fn()
  const utils = render(
    <TimelineTab
      state={leadState()}
      historique={[]}
      refreshHistorique={refreshHistorique}
      composer={composerBase()}
      setComposer={setComposer}
      resetComposer={resetComposer}
      {...props}
    />,
  )
  return { ...utils, setComposer, resetComposer, refreshHistorique }
}

describe('LW20 — logique pure du filtre (co-localisée, testable sans DOM)', () => {
  const note = (body, extra = {}) => ({ kind: 'note', body, user_nom: 'Commercial 1', ...extra })

  it('matchesTimelineFilter route chaque entrée vers le bon filtre', () => {
    expect(matchesTimelineFilter(note('x'), 'notes')).toBe(true)
    expect(matchesTimelineFilter({ kind: 'appel' }, 'notes')).toBe(false)
    expect(matchesTimelineFilter({ kind: 'appel' }, 'appels')).toBe(true)
    expect(matchesTimelineFilter({ kind: 'email' }, 'appels')).toBe(false)
    expect(matchesTimelineFilter({ kind: 'email' }, 'echanges')).toBe(true)
    expect(matchesTimelineFilter({ kind: 'devis_signed' }, 'echanges')).toBe(true)
    expect(matchesTimelineFilter({ kind: 'creation' }, 'echanges')).toBe(true)
    expect(matchesTimelineFilter({ kind: 'modification' }, 'echanges')).toBe(false)
    expect(matchesTimelineFilter({ kind: 'modification' }, 'tout')).toBe(true)
  })
  it('chaque action du client sur la page du devis (note système stockée) reste un échange', () => {
    const corps = [
      'Le client a ouvert le devis DEV-TEST-1',
      'Le client a rouvert le devis DEV-TEST-1 — 3ᵉ consultation',
      'Le client a commencé à lire la proposition DEV-TEST-1 en détail.',
      'Le client relit la section « Prix » de la proposition DEV-TEST-1 — un appel peut débloquer la décision.',
      'Le client demande à être contacté (DEV-TEST-1) — rappel',
      'Le client décline la proposition DEV-TEST-1 — motif : le prix. Aucun statut changé : à vous de relancer, réviser ou refuser.',
      'Ancienne version DEV-TEST-1 (remplacée par DEV-TEST-2) ouverte par le client — la relance porte sur la version en vigueur.',
      "Rappel demandé — opposition loi 09-08 active : la lever sur la fiche après l'appel",
      'Le client a recontacté (WhatsApp).',
    ]
    for (const body of corps) {
      const systeme = note(body, { user_nom: null })
      expect(matchesTimelineFilter(systeme, 'echanges')).toBe(true)
      expect(matchesTimelineFilter(systeme, 'tout')).toBe(true)
      expect(matchesTimelineFilter(systeme, 'appels')).toBe(false)
    }
  })
  it('une note du système sans geste du client est automatique : hors « Échanges » et « Notes »', () => {
    const systeme = note('Conception recalculée : 6 panneaux', { user_nom: null, field: 'conception_version' })
    expect(matchesTimelineFilter(systeme, 'echanges')).toBe(false)
    expect(matchesTimelineFilter(systeme, 'notes')).toBe(false)
    expect(matchesTimelineFilter(systeme, 'tout')).toBe(true)
  })
  it('TIMELINE_FILTERS liste les 4 filtres attendus', () => {
    expect(TIMELINE_FILTERS.map((f) => f.key)).toEqual(['echanges', 'notes', 'appels', 'tout'])
  })
})

describe('LW20 — en-tête multi-touch (points-contact/, silencieux)', () => {
  it('rend le résumé quand count > 0', async () => {
    getLeadPointsContact.mockResolvedValueOnce({
      data: {
        count: 3,
        timeline: [{ date_contact: '2026-01-01T10:00:00Z' }, { date_contact: '2026-01-10T10:00:00Z' }],
      },
    })
    renderTab()
    expect((await screen.findAllByText(/3 contacts/)).length).toBeGreaterThan(0)
  })

  it('silencieux (aucun bloc) quand count = 0 ou en erreur', async () => {
    getLeadPointsContact.mockResolvedValueOnce({ data: { count: 0, timeline: [] } })
    renderTab()
    await waitFor(() => expect(getLeadPointsContact).toHaveBeenCalled())
    expect(screen.queryByText(/touche/)).toBeNull()
  })
})

describe('LW20 — filtre par type', () => {
  const entries = [
    { id: 1, kind: 'note', body: 'Une note', user_nom: 'Sami', created_at: new Date().toISOString() },
    { id: 2, kind: 'appel', outcome: 'joint', user_nom: 'Sami', created_at: new Date().toISOString() },
  ]

  // Essai 5 — l'historique déplié disait encore « Cadence … arrêtée (1 touche(s)) ».
  it('une phrase écrite par le serveur se lit avec les mots de l’écran ; la note d’une personne reste telle quelle', async () => {
    const user = userEvent.setup()
    const maintenant = new Date().toISOString()
    renderTab({ historique: [
      { id: 1, kind: 'note', body: 'Cadence toutes cadences arrêtée (1 touche(s)) : lead signé.', user_nom: null, created_at: maintenant },
      { id: 2, kind: 'note', body: 'Le client touche sa retraite en mars.', user_nom: 'Sami', created_at: maintenant },
    ] })
    await user.click(screen.getAllByRole('button', { name: /^Tout/ })[0])
    for (const bouton of screen.queryAllByRole('button', { name: /automatique/i })) await user.click(bouton)
    expect(document.body.textContent).toContain('Tout le suivi arrêté (1 étape) : lead signé.')
    expect(document.body.textContent).not.toContain('touche(s)')
    expect(document.body.textContent).not.toContain('Cadence')
    expect(document.body.textContent).toContain('Le client touche sa retraite en mars.')
  })

  it('filtre « Appels » ne montre que les entrées kind=appel (exclut les notes)', async () => {
    const user = userEvent.setup()
    renderTab({ historique: entries })
    expect(screen.getAllByText(/Une note/).length).toBeGreaterThan(0)
    await user.click(screen.getAllByRole('button', { name: /^Appels/ })[0])
    // La dernière note reste en haut (L5F-223) : c'est le FIL qui ne la montre plus sous « Appels ».
    expect(document.querySelector('.lw-fil__suite').textContent).not.toContain('Une note')
    expect(screen.getByRole('img', { name: 'Appel répondu' })).toBeInTheDocument()
    // Historique du lead : le choix n'est plus écrit en mémoire du navigateur (il cachait les notes du client).
    expect(localStorage.getItem('taqinor.lw.timelineFilter')).toBeNull()
  })

  it('un filtre retenu d’une session précédente est ignoré : on ouvre sur « Échanges »', () => {
    localStorage.setItem('taqinor.lw.timelineFilter', 'appels')
    renderTab({ historique: entries })
    expect(screen.getAllByText(/Une note/).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: /^Échanges/ })[0]).toHaveAttribute('aria-pressed', 'true')
  })

  it('choisir « Appels » sur le lead A, puis ouvrir le lead B : B commence sur « Échanges »', async () => {
    const user = userEvent.setup()
    const { rerender } = renderTab({ historique: entries })
    await user.click(screen.getAllByRole('button', { name: /^Appels/ })[0])
    // La dernière note reste en haut (L5F-223) : c'est le FIL qui ne la montre plus sous « Appels ».
    expect(document.querySelector('.lw-fil__suite').textContent).not.toContain('Une note')
    rerender(
      <TimelineTab state={initState({ lead: { id: 8, nom: 'Autre' }, mode: 'edit' })} historique={entries}
        refreshHistorique={vi.fn()} composer={composerBase()} setComposer={vi.fn()} resetComposer={vi.fn()} />,
    )
    expect(screen.getAllByText(/Une note/).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: /^Échanges/ })[0]).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('Historique du lead — jalons devis lus une seule fois à l’ouverture', () => {
  it('l’arrivée de la première lecture fraîche ne relit pas les jalons ; un historique qui CHANGE ensuite, si', async () => {
    const un = { id: 1, kind: 'note', body: 'Une', created_at: '2026-11-26T08:00:00Z' }
    const deux = { id: 2, kind: 'note', body: 'Deux', created_at: '2026-11-26T09:00:00Z' }
    const rendu = (historique) => (
      <TimelineTab state={leadState()} historique={historique} refreshHistorique={vi.fn()}
        composer={composerBase()} setComposer={vi.fn()} resetComposer={vi.fn()} />
    )
    const { rerender } = render(rendu([]))
    await waitFor(() => expect(getLeadJalonsDevis).toHaveBeenCalledTimes(1))
    rerender(rendu([un]))
    await new Promise((r) => { setTimeout(r, 30) })
    expect(getLeadJalonsDevis).toHaveBeenCalledTimes(1)
    rerender(rendu([deux, un]))
    await waitFor(() => expect(getLeadJalonsDevis).toHaveBeenCalledTimes(2))
  })
})

describe('Fondateur 9 — ligne « N éléments masqués par le filtre »', () => {
  const t = new Date().toISOString()
  const entries = [
    { id: 1, kind: 'note', body: 'Une note', user_nom: 'Sami', created_at: t },
    { id: 2, kind: 'appel', outcome: 'joint', user_nom: 'Sami', created_at: t },
    { id: 3, kind: 'email', user_nom: 'Sami', created_at: t },
    { id: 4, kind: 'note', body: 'Autre note', user_nom: 'Sami', created_at: t },
  ]

  it('rien à 0 masqué (filtre « Échanges »)', () => {
    renderTab({ historique: entries })
    expect(screen.queryByTestId('timeline-masques')).toBeNull()
  })

  it('singulier à 1 masqué, pluriel à 3 masqués', async () => {
    const user = userEvent.setup()
    renderTab({ historique: [entries[0], entries[1]] })
    await user.click(screen.getAllByRole('button', { name: /^Appels/ })[0])
    expect(screen.getByTestId('timeline-masques').textContent).toBe('1 élément masqué par le filtre')
    cleanup()
    renderTab({ historique: entries })
    await user.click(screen.getAllByRole('button', { name: /^Appels/ })[0])
    expect(screen.getByTestId('timeline-masques').textContent).toBe('3 éléments masqués par le filtre')
  })
})

describe('LW20 — notes épinglées (📌) + épingler/désépingler', () => {
  it('une note épinglée porte le signe de l\'épingle, écrit', () => {
    const entries = [
      { id: 1, kind: 'note', body: 'Note normale', user_nom: 'Sami', pinned: false, created_at: new Date().toISOString() },
      { id: 2, kind: 'note', body: 'Note importante', user_nom: 'Sami', pinned: true, created_at: new Date().toISOString() },
    ]
    renderTab({ historique: entries })
    expect(screen.getByRole('img', { name: 'Note épinglée' })).toBeInTheDocument()
    expect(document.querySelector('.lw-fil__epingle').textContent).toContain('Note importante')
  })

  it('cliquer sur épingler/désépingler appelle le bon endpoint puis refreshHistorique', async () => {
    const user = userEvent.setup()
    const entries = [
      { id: 5, kind: 'note', body: 'À épingler', user_nom: 'Sami', pinned: false, created_at: new Date().toISOString() },
    ]
    const { refreshHistorique } = renderTab({ historique: entries })
    await user.click(screen.getAllByRole('button', { name: 'Épingler cette note' })[0])
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/crm/leads/7/activites/5/epingler/'))
    await waitFor(() => expect(refreshHistorique).toHaveBeenCalled())
  })
})

describe('LW20 — composer (état MOTEUR via props, jamais local)', () => {
  it('VX87 — monte le journal d’appel du lead : journaliser appelle logInteraction puis rafraîchit l’historique', async () => {
    const user = userEvent.setup()
    const { refreshHistorique } = renderTab()
    await user.click(screen.getByTitle('Journaliser un appel'))
    await user.click(await screen.findByText('Joint'))
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(logInteraction).toHaveBeenCalledWith(
      7, expect.objectContaining({ kind: 'appel', outcome: 'joint' }),
    ))
    await waitFor(() => expect(refreshHistorique).toHaveBeenCalled())
  })

  it('taper dans le champ appelle setComposer({note}) — jamais un state local', () => {
    const { setComposer } = renderTab()
    fireEvent.change(screen.getByPlaceholderText('Écrire une note… Ctrl + Entrée pour l’enregistrer'), {
      target: { value: 'Bonjour' },
    })
    expect(setComposer).toHaveBeenCalledWith({ note: 'Bonjour' })
  })

  /* ORDRE FONDATEUR 2026-08-01 — « la zone de NOTE est trop petite ».
     Le champ est passé d'une <input> d'UNE ligne à un <textarea> de trois qui
     grandit jusqu'à huit. Conséquence directe et non négociable : Entrée écrit
     une NOUVELLE LIGNE, sinon une note multiligne serait impossible à taper.
     L'envoi passe par Ctrl/⌘+Entrée (la convention de tous les composers) et
     par le bouton « Noter », qui n'a jamais bougé. */
  it('L5F-220 : le champ est un textarea d’une ligne qui grandit, jamais une simple entrée', () => {
    renderTab()
    const champ = screen.getByPlaceholderText('Écrire une note… Ctrl + Entrée pour l’enregistrer')
    expect(champ.tagName).toBe('TEXTAREA')
    expect(champ).toHaveAttribute('rows', '1')
    // Les bornes (min/max-height) vivent en CSS, en `em` — pas en JS.
    expect(champ).toHaveClass('chatter-note-input')
  })

  it("ordre fondateur 2026-08-01 : Entrée SEULE ne poste rien (elle écrit une nouvelle ligne)", () => {
    renderTab({ composer: composerBase({ note: 'Ligne 1' }) })
    fireEvent.keyDown(screen.getByPlaceholderText('Écrire une note… Ctrl + Entrée pour l’enregistrer'), { key: 'Enter' })
    expect(apiPost).not.toHaveBeenCalled()
  })

  it('⌘+Entrée poste aussi (macOS), pas seulement Ctrl+Entrée', async () => {
    renderTab({ composer: composerBase({ note: 'Depuis un Mac' }) })
    fireEvent.keyDown(screen.getByPlaceholderText('Écrire une note… Ctrl + Entrée pour l’enregistrer'), { key: 'Enter', metaKey: true })
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/crm/leads/7/noter/', { body: 'Depuis un Mac' }))
  })

  it('le bouton « Noter » poste toujours — le chemin sans raccourci reste entier', async () => {
    renderTab({ composer: composerBase({ note: 'Via le bouton' }) })
    fireEvent.click(screen.getAllByRole('button', { name: 'Noter' })[0])
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/crm/leads/7/noter/', { body: 'Via le bouton' }))
  })

  it('Ctrl+Entrée poste la note (composer.note fourni par le moteur) puis vide via resetComposer', async () => {
    const { resetComposer, refreshHistorique } = renderTab({ composer: composerBase({ note: 'Bonjour client' }) })
    fireEvent.keyDown(screen.getByPlaceholderText('Écrire une note… Ctrl + Entrée pour l’enregistrer'), { key: 'Enter', ctrlKey: true })
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/crm/leads/7/noter/', { body: 'Bonjour client' }))
    await waitFor(() => expect(resetComposer).toHaveBeenCalled())
    expect(refreshHistorique).toHaveBeenCalled()
  })

  it('note vide et sans fichier : Ctrl+Entrée ne poste rien', () => {
    renderTab({ composer: composerBase() })
    fireEvent.keyDown(screen.getByPlaceholderText('Écrire une note… Ctrl + Entrée pour l’enregistrer'), { key: 'Enter', ctrlKey: true })
    expect(apiPost).not.toHaveBeenCalled()
  })

  it('échec de la note : toast, jamais avalé', async () => {
    apiPost.mockRejectedValueOnce({ response: { data: {} } })
    const { resetComposer } = renderTab({ composer: composerBase({ note: 'Bonjour' }) })
    fireEvent.keyDown(screen.getByPlaceholderText('Écrire une note… Ctrl + Entrée pour l’enregistrer'), { key: 'Enter', ctrlKey: true })
    await waitFor(() => expect(toastError).toHaveBeenCalled())
    expect(resetComposer).not.toHaveBeenCalled()
  })

  it('une pièce jointe en cours (composer.file) affiche l\'aperçu nommé', () => {
    const file = new File(['x'], 'photo.jpg', { type: 'image/jpeg' })
    renderTab({ composer: composerBase({ file }) })
    expect(screen.getByTestId('chatter-note-file-preview')).toHaveTextContent('photo.jpg')
  })

  // VX111 (migré de LeadFormVX111NoteAttachment) — une note AVEC pièce jointe
  // part en multipart (FormData), jamais en JSON ; le chemin JSON sans fichier
  // est déjà couvert ci-dessus.
  it('note AVEC pièce jointe : POST multipart FormData (jamais du JSON)', async () => {
    const file = new File(['x'], 'photo.png', { type: 'image/png' })
    renderTab({ composer: composerBase({ note: 'photo toiture', file }) })
    fireEvent.click(screen.getAllByRole('button', { name: 'Noter' })[0])
    await waitFor(() => expect(apiPost).toHaveBeenCalled())
    const [url, body, config] = apiPost.mock.calls[0]
    expect(url).toBe('/crm/leads/7/noter/')
    expect(body).toBeInstanceOf(FormData)
    expect(body.get('body')).toBe('photo toiture')
    expect(body.get('file')).toBe(file)
    expect(config.headers['Content-Type']).toBe('multipart/form-data')
  })
})

describe('LW20 — source des entrées (chatter_recent en 1er rendu, historique ensuite)', () => {
  it('utilise state.server.chatter_recent quand historique est vide', () => {
    const state = initState({
      lead: { id: 7, nom: 'Karim', chatter_recent: [{ id: 1, kind: 'note', body: 'Depuis chatter_recent', user_nom: 'Sami', created_at: new Date().toISOString() }] },
      mode: 'edit',
    })
    renderTab({ state, historique: [] })
    expect(screen.getAllByText(/Depuis chatter_recent/).length).toBeGreaterThan(0)
  })

  it('préfère historique dès qu\'il a des entrées', () => {
    const state = initState({
      lead: { id: 7, nom: 'Karim', chatter_recent: [{ id: 1, kind: 'note', body: 'Ancien', user_nom: 'Sami', created_at: new Date().toISOString() }] },
      mode: 'edit',
    })
    renderTab({
      state,
      historique: [{ id: 2, kind: 'note', body: 'À jour', user_nom: 'Sami', created_at: new Date().toISOString() }],
    })
    expect(screen.getAllByText(/À jour/).length).toBeGreaterThan(0)
    expect(screen.queryByText(/Ancien/)).toBeNull()
  })
})

describe('PACT104 — ajout manuel d’un point de contact (collection racine, aucun appelant avant)', () => {
  it('le formulaire est replié par défaut', () => {
    renderTab()
    expect(screen.queryByLabelText('Canal du point de contact')).toBeNull()
  })

  it('crée un point de contact puis recharge le résumé déjà affiché (jamais un second calcul client)', async () => {
    const user = userEvent.setup()
    getLeadPointsContact
      .mockResolvedValueOnce({ data: { count: 0, timeline: [] } })
      .mockResolvedValueOnce({
        data: { count: 1, timeline: [{ date_contact: '2026-02-01T09:00:00Z' }] },
      })
    renderTab()

    await user.click(screen.getAllByRole('button', { name: 'Ajouter un point de contact' })[0])
    await user.selectOptions(screen.getByLabelText('Canal du point de contact'), 'whatsapp_ctwa')
    await user.type(screen.getByLabelText('Source du point de contact'), 'Campagne WA')
    await user.click(screen.getAllByRole('button', { name: 'Enregistrer' })[0])

    await waitFor(() => expect(createPointContact).toHaveBeenCalledWith(expect.objectContaining({
      lead: 7, canal: 'whatsapp_ctwa', source: 'Campagne WA',
    })))
    await waitFor(() => expect(getLeadPointsContact).toHaveBeenCalledTimes(2))
    expect((await screen.findAllByText(/1 contact/)).length).toBeGreaterThan(0)
  })

  it('échec de la création : toast, formulaire reste exploitable', async () => {
    const user = userEvent.setup()
    createPointContact.mockRejectedValueOnce({ response: { data: {} } })
    renderTab()

    await user.click(screen.getAllByRole('button', { name: 'Ajouter un point de contact' })[0])
    await user.click(screen.getAllByRole('button', { name: 'Enregistrer' })[0])

    await waitFor(() => expect(toastError).toHaveBeenCalled())
  })
})

describe('L5F-220 — la zone de note tient en UNE ligne, à place fixe', () => {
  const PLACEHOLDER = 'Écrire une note… Ctrl + Entrée pour l’enregistrer'

  it('une rangée : champ d’une ligne qui grandit jusqu’à huit, puis défile ; les gestes à sa droite', () => {
    const style = document.createElement('style')
    style.textContent = resolveCss(`${globalThis.process.cwd()}/src/index.css`)
    document.head.appendChild(style)
    try {
      renderTab()
      const champ = screen.getByPlaceholderText(PLACEHOLDER)
      expect(champ).toHaveAttribute('rows', '1')
      const saisie = getComputedStyle(champ)
      expect(saisie.minHeight).toBe('40px')
      expect(saisie.maxHeight).toMatch(/8 \* 1\.45em|11\.6em/)
      expect(saisie.overflowY).toBe('auto')
      expect(saisie.resize).toBe('none')
      const boite = getComputedStyle(champ.closest('.chatter-note-box'))
      expect(boite.flexDirection).toBe('row')
    } finally {
      style.remove()
    }
  })

  it('dans l’ordre : le champ, la pièce jointe, « Journal d’appel », « Noter »', () => {
    renderTab()
    const boite = screen.getByPlaceholderText(PLACEHOLDER).closest('.chatter-note-box')
    const gestes = [...boite.querySelectorAll('textarea, button')]
      .map((el) => el.getAttribute('aria-label') || el.textContent.trim() || el.tagName)
    const rang = (nom) => gestes.indexOf(nom)
    expect(rang('Écrire une note')).toBe(0)
    expect(rang('Attacher une pièce jointe à la note')).toBeGreaterThan(0)
    expect(rang('Journal d’appel')).toBeGreaterThan(rang('Attacher une pièce jointe à la note'))
    expect(rang('Noter')).toBeGreaterThan(rang('Journal d’appel'))
    expect(screen.getByTitle('Journaliser un appel')).toHaveTextContent('Journal d’appel')
  })

  it('« Ajouter un point de contact » est à la fin du fil, jamais entre la note et le fil', () => {
    renderTab()
    const ajout = screen.getByRole('button', { name: 'Ajouter un point de contact' })
    expect(ajout.closest('.lw-fil__suite')).not.toBeNull()
  })

  it('la hauteur suit le contenu, mesurée champ remis à « auto », sans borne en JS', () => {
    let contenu = 5000
    const mesures = []
    const espion = vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get')
      .mockImplementation(function mesurer() { mesures.push(this.style.height); return contenu })
    try {
      const props = { state: leadState(), historique: [], refreshHistorique: vi.fn(), setComposer: vi.fn(), resetComposer: vi.fn() }
      const { rerender } = render(<TimelineTab {...props} composer={composerBase({ note: 'long' })} />)
      const champ = screen.getByPlaceholderText(PLACEHOLDER)
      expect(champ.style.height).toBe('5000px')
      contenu = 40
      rerender(<TimelineTab {...props} composer={composerBase({ note: 'court' })} />)
      expect(champ.style.height).toBe('40px')
      // Une mesure par rendu, une de plus quand le champ passe en pleine largeur.
      expect(mesures).toEqual(['auto', 'auto', 'auto'])
    } finally {
      espion.mockRestore()
    }
  })
})

describe('TimelineTab — une lecture ratée ne ressemble pas à du vide', () => {
  const panne = () => Promise.reject({ response: { status: 500 } })

  it('journal non lu : « Non chargé » et « Réessayer », jamais « Aucune activité »', () => {
    const { refreshHistorique } = renderTab({ historiqueNonLu: true })
    expect(screen.getByRole('status')).toHaveTextContent('Non chargé : journal')
    expect(screen.queryByText(/Aucune activité/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(refreshHistorique).toHaveBeenCalledTimes(1)
  })

  it('jalons et points de contact non lus : les deux sont nommés, « Réessayer » les relit', async () => {
    getLeadJalonsDevis.mockImplementationOnce(panne)
    getLeadPointsContact.mockImplementationOnce(panne)
    renderTab({ state: leadLu() })
    await waitFor(() => expect(screen.getByRole('status'))
      .toHaveTextContent('Non chargé : jalons des devis, points de contact'))
    expect(screen.queryByText(/Aucune activité/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
    expect(getLeadJalonsDevis).toHaveBeenCalledTimes(2)
    expect(getLeadPointsContact).toHaveBeenCalledTimes(2)
    expect(await screen.findByText('Aucune activité pour le moment.')).toBeInTheDocument()
  })

  it('un vrai vide garde son texte, sans « Non chargé »', async () => {
    renderTab({ state: leadLu() })
    await waitFor(() => expect(getLeadJalonsDevis).toHaveBeenCalled())
    expect(await screen.findByText('Aucune activité pour le moment.')).toBeInTheDocument()
    expect(screen.queryByText(/Non chargé/)).not.toBeInTheDocument()
  })
})

describe('TimelineTab — rien ne s’insère au-dessus de la note', () => {
  it('les points de contact arrivent tard : mêmes éléments avant la note, le résumé vient après', async () => {
    let repondre
    getLeadPointsContact.mockImplementationOnce(() => new Promise((resolve) => { repondre = resolve }))
    const { container } = renderTab()
    const note = container.querySelector('.chatter-note-box')
    const avantLaNote = () => [...container.querySelectorAll('*')].filter((el) => !el.contains(note)
      && (note.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING))
    const avant = avantLaNote()

    await act(async () => repondre({
      data: { count: 2, timeline: [{ date_contact: '2026-01-01T10:00:00Z' }, { date_contact: '2026-01-10T10:00:00Z' }] },
    }))

    const resume = screen.getByText(/2 contacts/)
    expect(avantLaNote()).toEqual(avant)
    expect(note.compareDocumentPosition(resume) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
