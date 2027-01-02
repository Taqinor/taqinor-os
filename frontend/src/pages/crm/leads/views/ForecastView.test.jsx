import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createElement, useState } from 'react'
import ForecastView, { RENDER_CAP } from './ForecastView'
import CarteView from './CarteView'
import EtatVideVueLeads from './EtatVideVueLeads'
import { NombresExacts, RechercheEnCours } from '../nombresExacts'
import {
  filterLeads, formatMAD, COLD_STAGE, NEW_STAGE, QUOTE_SENT_STAGE, SIGNED_STAGE,
} from '../../../../features/crm/stages'
// Contrat PARTAGÉ (AANA66) chargé tel quel depuis le dépôt.
import contrat from '../../../../../../backend/django_core/apps/reporting/contract_samples/probabilites_etape.json'

// AANA67 — la table est LUE de la réponse servie (contrat partagé AANA66).
vi.mock('../../../../api/reportingApi', () => ({
  default: { getProbabilitesEtape: vi.fn() },
}))
import reportingApi from '../../../../api/reportingApi'
import { resetProbabilitesEtape } from '../useProbabilitesEtape'

/* XSAL15 — Vue kanban « Prévision » : regroupement par mois de
   date_cloture_prevue + colonne Non daté + totaux brut/pondéré en tête.
   Le glisser-déposer lui-même (dnd-kit) n'est pas simulé ici (comme
   KanbanView.test.jsx) — on vérifie le rendu/groupement, pas le geste.
   LeadCard est mocké (présentation pure ailleurs testée en isolation via
   node:test structurel) pour garder ce test concentré sur le groupement. */

vi.mock('./LeadCard', () => ({
  // `champ` : un champ de saisie dans la carte, comme la fenêtre « Marquer perdu ».
  default: ({ lead }) => (
    <div data-testid={`lead-${lead.id}`}>
      {lead.nom}{lead.champ && <input aria-label="Motif" />}
    </div>
  ),
}))

const sonde = vi.hoisted(() => ({ active: false, appels: 0 }))
vi.mock('@dnd-kit/core', async (original) => {
  const reel = await original()
  const inerte = { attributes: {}, listeners: {}, setNodeRef: () => {}, isDragging: false }
  return {
    ...reel,
    useDraggable: (args) => {
      if (!sonde.active) return reel.useDraggable(args)
      sonde.appels += 1
      return inerte
    },
  }
})


beforeEach(() => { resetProbabilitesEtape() })
afterEach(() => { cleanup(); vi.clearAllMocks() })

const now = new Date()
const thisMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
const thisMonthDate = `${thisMonthKey}-15`

const leads = [
  {
    id: 1, nom: 'Ouvert daté', stage: QUOTE_SENT_STAGE, perdu: false,
    date_cloture_prevue: thisMonthDate,
    devis: [{ total_ttc: '100000', retenu: true }],
  },
  {
    id: 2, nom: 'Ouvert sans date', stage: NEW_STAGE, perdu: false,
    date_cloture_prevue: null,
    devis: [],
  },
  {
    id: 3, nom: 'Perdu', stage: COLD_STAGE, perdu: true,
    date_cloture_prevue: thisMonthDate,
    devis: [{ total_ttc: '50000', retenu: true }],
  },
  {
    id: 4, nom: 'Déjà signé', stage: SIGNED_STAGE, perdu: false,
    date_cloture_prevue: thisMonthDate,
    devis: [{ total_ttc: '80000', retenu: true }],
  },
]

describe('ForecastView (XSAL15)', () => {
  it('groupe les leads OUVERTS par mois (exclut perdu + déjà signé)', () => {
    render(<ForecastView leads={filterLeads(leads, {})} users={[]} />)
    // Le lead ouvert daté ce mois-ci doit apparaître.
    expect(screen.getByText('Ouvert daté')).toBeInTheDocument()
    // Le lead perdu et le lead déjà signé ne doivent PAS apparaître.
    expect(screen.queryByText('Perdu')).not.toBeInTheDocument()
    expect(screen.queryByText('Déjà signé')).not.toBeInTheDocument()
  })

  it('affiche une colonne « Non daté » pour les leads sans date_cloture_prevue', () => {
    render(<ForecastView leads={leads} users={[]} />)
    expect(screen.getAllByText('Non daté').find((el) => el.classList.contains('kb-col-title'))).toBeInTheDocument()
    expect(screen.getByText('Ouvert sans date')).toBeInTheDocument()
  })

  it('affiche un total brut + prévisionnel pondéré en tête de colonne quand > 0', () => {
    render(<ForecastView leads={leads} users={[]} />)
    expect(screen.getAllByText(/Prév\./).length).toBeGreaterThan(0)
  })

  it('pondéré lu de la table servie', async () => {
    // Contrat chargé tel quel : QUOTE_SENT = 0.4 ⇒ 100 000 MAD → 40 000.
    reportingApi.getProbabilitesEtape.mockResolvedValue({ data: contrat.exemple })
    render(<ForecastView leads={[leads[0]]} users={[]} />)
    await waitFor(() => expect(screen.getByTitle(/Prévisionnel pondéré/).textContent)
      .toBe(`Prév. ${formatMAD(40000)}`))
  })

  it('LB28 — affiche un EmptyState (plus le board) quand la liste de leads est vide', () => {
    render(<ForecastView leads={[]} users={[]} />)
    expect(screen.getByText('Aucun lead')).toBeInTheDocument()
    expect(screen.queryByText('Non daté')).not.toBeInTheDocument()
  })

  it('LB28 — affiche un EmptyState quand tous les leads sont fermés (perdus/signés, 0 lead OUVERT)', () => {
    // « Tous filtrés/fermés » : leads.length > 0 mais aucun n'est ouvert —
    // avant LB28, ForecastView affichait quand même 7 colonnes vides.
    render(
      <ForecastView
        leads={filterLeads([
          { id: 10, nom: 'Perdu', stage: COLD_STAGE, perdu: true, date_cloture_prevue: null, devis: [] },
          { id: 11, nom: 'Signé', stage: SIGNED_STAGE, perdu: false, date_cloture_prevue: null, devis: [] },
        ], {})}
        users={[]}
      />,
    )
    expect(screen.getByText('Aucun lead')).toBeInTheDocument()
    expect(screen.queryByText('Non daté')).not.toBeInTheDocument()
  })

  it('LB28 — équivalent clavier du glisser : le <select> mois réutilise onInlineSave (même PATCH que le drag)', async () => {
    const onInlineSave = vi.fn(() => Promise.resolve({}))
    render(<ForecastView leads={leads} users={[]} onInlineSave={onInlineSave} />)
    const select = screen.getByLabelText('Replanifier Ouvert daté')
    // Le mois du mois PROCHAIN existe toujours parmi les options (colonnes des
    // 6 prochains mois, blueprint D2) — jamais le même mois que la valeur
    // courante, sinon le changement serait un no-op.
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1)
    const nextMonthKey = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}`
    fireEvent.change(select, { target: { value: nextMonthKey } })
    await waitFor(() => expect(onInlineSave).toHaveBeenCalledWith(
      // Le jour (le 15) suit le lead dans son nouveau mois.
      expect.objectContaining({ id: 1 }), 'date_cloture_prevue', `${nextMonthKey}-15`,
    ))
  })

  it('LB28 — « Non daté » n\'est jamais une option sélectionnable pour un lead déjà daté', () => {
    render(<ForecastView leads={leads} users={[]} onInlineSave={vi.fn()} />)
    const select = screen.getByLabelText('Replanifier Ouvert daté')
    const optionLabels = [...select.options].map((o) => o.textContent)
    expect(optionLabels).not.toContain('Non daté')
  })

  it('LB28 — un lead sans date affiche « Non daté » comme valeur courante du select (assignable, jamais une cible depuis un autre mois)', () => {
    render(<ForecastView leads={leads} users={[]} onInlineSave={vi.fn()} />)
    const select = screen.getByLabelText('Replanifier Ouvert sans date')
    expect(select.value).toBe('undated')
    expect([...select.options].map((o) => o.textContent)).toContain('Non daté')
  })

  it.each([
    ['le 17 mars devient le 17 avril', '2031-03-17', '2031-04', '2031-04-17'],
    ['le 31 mars devient le 30 avril', '2031-03-31', '2031-04', '2031-04-30'],
    ['un lead sans date prend le 1er du mois', null, '2031-04', '2031-04-01'],
  ])('changement de mois : %s', async (_cas, depart, mois, attendu) => {
    const onInlineSave = vi.fn(() => Promise.resolve({}))
    const deplace = { id: 20, nom: 'Déplacé', stage: 'NEW', date_cloture_prevue: depart }
    // Un second lead fait exister la colonne d'avril 2031.
    const repere = { id: 21, nom: 'Repère', stage: 'NEW', date_cloture_prevue: '2031-04-05' }
    render(<ForecastView leads={[deplace, repere]} users={[]} onInlineSave={onInlineSave} />)
    fireEvent.change(screen.getByLabelText('Replanifier Déplacé'), { target: { value: mois } })
    await waitFor(() => expect(onInlineSave).toHaveBeenCalledWith(
      expect.objectContaining({ id: 20 }), 'date_cloture_prevue', attendu,
    ))
  })
})

/* « Voir les perdus » : la vue reçoit la liste déjà filtrée par `filterLeads`. */
describe('ForecastView — voir les perdus', () => {
  const fiche = (id, nom, over = {}) => ({
    id, nom, stage: QUOTE_SENT_STAGE, date_cloture_prevue: thisMonthDate,
    devis: [{ total_ttc: '10000', retenu: true }], ...over,
  })
  const portefeuille = [
    fiche(31, 'Actif'),
    fiche(32, 'Parti', { perdu: true, devis: [{ total_ttc: '50000', retenu: true }] }),
    fiche(33, 'Muet', { ne_plus_contacter: true, devis: [{ total_ttc: '7000', retenu: true }] }),
    fiche(34, 'Parti sans date', { perdu: true, date_cloture_prevue: null }),
  ]
  const vue = (perdus) => render(
    <ForecastView leads={filterLeads(portefeuille, { perdus })} users={[]} />)
  const totaux = () => [...document.querySelectorAll('section.fv-col header')]
    .map((h) => h.textContent)
  const grise = (nom) => screen.getByText(nom, { selector: '[data-testid^="lead-"]' })
    .closest('.kb-drag-wrap').classList.contains('fv-ecarte')

  it('avec l’option, les perdus apparaissent grisés ; les actifs non', () => {
    vue('avec')
    expect([grise('Parti'), grise('Parti sans date'), grise('Muet')]).toEqual([true, true, true])
    expect(grise('Actif')).toBe(false)
  })

  it('sans l’option, aucun perdu', () => {
    vue('sans')
    expect(screen.queryByText('Parti')).toBeNull()
    expect(screen.queryByText('Parti sans date')).toBeNull()
    expect(screen.getByText('Actif')).toBeInTheDocument()
  })

  it('nombres, bruts et pondérés identiques avec et sans l’option', async () => {
    reportingApi.getProbabilitesEtape.mockResolvedValue({ data: contrat.exemple })
    vue('sans')
    await waitFor(() => expect(totaux()[0]).toContain(`Prév. ${formatMAD(4000)}`))
    const sans = totaux()
    cleanup()
    vue('avec')
    await waitFor(() => expect(totaux()[0]).toContain('Prév.'))
    expect(totaux()).toEqual(sans)
  })

  it('« seulement les perdus » les montre, sans aucun total', () => {
    vue('seuls')
    expect(screen.getByText('Parti')).toBeInTheDocument()
    expect([...document.querySelectorAll('.kb-col-count')].every((c) => c.textContent === '0')).toBe(true)
    expect(document.querySelector('.kb-col-money')).toBeNull()
  })
})

/* Gel de la vue : colonnes de mois, glisser (clavier et souris), verrou, pan. */
const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
const moisDans = (n) => {
  const d = new Date(now.getFullYear(), now.getMonth() + n, 1)
  return {
    cle: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
    libelle: `${MOIS[d.getMonth()]} ${d.getFullYear()}`,
  }
}
const NON_DATE = 6 // rang de la colonne « Non daté », après les six mois.
const colonnes = () => [...document.querySelectorAll('section.fv-col')]
const titres = () => colonnes().map((c) => c.querySelector('.kb-col-title').textContent)
const poignee = (nom) => screen.getByText(nom, { selector: '[data-testid^="lead-"]' }).closest('[data-lead-id]')
const rangDe = (nom) => colonnes().indexOf(poignee(nom).closest('section'))
const souffle = () => act(() => new Promise((r) => { setTimeout(r, 60) }))

// jsdom ne met rien en page : 300 px par colonne, la carte dans la sienne.
const rectOrigine = Element.prototype.getBoundingClientRect
function placer(depuisIndex) {
  Element.prototype.getBoundingClientRect = function rect() {
    const col = this.closest('section.fv-col')
    const i = col ? colonnes().indexOf(col) : -1
    const carte = this.closest('[data-lead-id]')
      || (!col && this.querySelector('[data-testid^="lead-"]'))
    const [x, y, width, height] = carte ? [(i < 0 ? depuisIndex : i) * 300 + 10, 10, 260, 100]
      : col ? [i * 300, 0, 290, 600] : [0, 0, 0, 0]
    return { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height, toJSON() {} }
  }
}
async function auClavier(nom, pas, touche = 'ArrowRight') {
  const carte = poignee(nom)
  act(() => { carte.focus() })
  fireEvent.keyDown(carte, { code: 'Space', key: ' ' })
  await souffle()
  for (let i = 0; i < pas * 12; i += 1) fireEvent.keyDown(document, { code: touche, key: touche })
  await souffle()
  fireEvent.keyDown(document, { code: 'Space', key: ' ' })
  await souffle()
}
async function aLaSouris(nom, de, vers) {
  const carte = poignee(nom)
  const base = { button: 0, isPrimary: true, pointerId: 1, clientY: 50 }
  fireEvent.pointerDown(carte, { ...base, clientX: de * 300 + 100 })
  fireEvent.pointerMove(document, { ...base, clientX: de * 300 + 110 })
  await souffle()
  fireEvent.pointerMove(document, { ...base, clientX: vers * 300 + 100 })
  await souffle()
  fireEvent.pointerUp(document, { ...base, clientX: vers * 300 + 100 })
  await souffle()
}

describe('ForecastView — colonnes de mois', () => {
  const fiches = [
    { id: 51, nom: 'Alpha', stage: QUOTE_SENT_STAGE, date_cloture_prevue: thisMonthDate, devis: [{ total_ttc: '100000', retenu: true }] },
    { id: 52, nom: 'Bravo', stage: QUOTE_SENT_STAGE, date_cloture_prevue: `${moisDans(1).cle}-20`, devis: [{ total_ttc: '30000', retenu: true }] },
    { id: 53, nom: 'Charlie', stage: NEW_STAGE, date_cloture_prevue: null, devis: [] },
  ]

  it('six mois à venir puis « Non daté », chaque carte dans la colonne de son mois', () => {
    render(<ForecastView leads={fiches} users={[]} />)
    expect(titres()).toEqual([...[0, 1, 2, 3, 4, 5].map((n) => moisDans(n).libelle), 'Non daté'])
    expect([rangDe('Alpha'), rangDe('Bravo'), rangDe('Charlie')]).toEqual([0, 1, NON_DATE])
    expect(colonnes().map((c) => c.querySelector('.kb-col-count').textContent))
      .toEqual(['1', '1', '0', '0', '0', '0', '1'])
  })

  it('chaque colonne porte son total brut et son pondéré, rien quand elle vaut zéro', async () => {
    reportingApi.getProbabilitesEtape.mockResolvedValue({ data: contrat.exemple })
    render(<ForecastView leads={fiches} users={[]} />)
    const tete = (i) => colonnes()[i].querySelector('header').textContent
    await waitFor(() => expect(tete(0)).toContain(`Prév. ${formatMAD(40000)}`))
    expect(tete(0)).toContain(formatMAD(100000))
    expect(tete(1)).toContain(formatMAD(30000))
    expect(tete(1)).toContain(`Prév. ${formatMAD(12000)}`)
    expect(tete(NON_DATE)).not.toContain('Prév.')
  })

  it('un mois vide invite à déposer ; « Non daté » vide dit seulement « Aucun lead »', () => {
    render(<ForecastView leads={[fiches[0]]} users={[]} />)
    expect(within(colonnes()[1]).getByText('Déposer un lead ici')).toBeInTheDocument()
    expect(within(colonnes()[NON_DATE]).getByText('Aucun lead')).toBeInTheDocument()
    expect(within(colonnes()[NON_DATE]).queryByText('Déposer un lead ici')).toBeNull()
  })

  // Le vrai `useDraggable` lit le contexte dnd-kit, qui ré-exécute chaque carte
  // à chaque rendu de la vue : la sonde le remplace (puis le rend) pour ne
  // mesurer que le `memo()` de l'enveloppe.
  it('à propriétés égales, l’enveloppe d’une carte n’est pas réexécutée', () => {
    sonde.active = true
    try {
      const rien = () => {}
      const personne = []
      const vue = () => <ForecastView leads={fiches} users={personne} onOpenLead={rien} />
      const { rerender } = render(vue())
      const avant = sonde.appels
      expect(avant).toBeGreaterThanOrEqual(fiches.length)
      rerender(vue())
      expect(sonde.appels).toBe(avant)
    } finally {
      sonde.active = false
    }
  })
})

describe('ForecastView — déplacer une carte', () => {
  afterEach(() => { Element.prototype.getBoundingClientRect = rectOrigine })

  const fiche = (over = {}) => ({
    id: 61, nom: 'Delta', stage: QUOTE_SENT_STAGE, devis: [],
    date_cloture_prevue: thisMonthDate, ...over,
  })

  // Le parent ne range la carte qu'à la réponse (`finir`), comme LeadsPage ;
  // `ranger` l'y met AVANT la réponse.
  const serveur = {}
  function Vivant({ depart, onInlineSave }) {
    const [fiches, setFiches] = useState([depart])
    return (
      <ForecastView leads={fiches} users={[]} onInlineSave={(l, champ, valeur) => {
        onInlineSave(l, champ, valeur)
        return new Promise((resoudre) => {
          serveur.ranger = () => setFiches([{ ...l, [champ]: valeur }])
          serveur.finir = resoudre
        })
      }} />
    )
  }

  it('au clavier : Espace, flèches, Espace enregistrent le même jour du mois visé (L5F-114), annonces en français', async () => {
    const onInlineSave = vi.fn()
    render(<Vivant depart={fiche()} onInlineSave={onInlineSave} />)
    placer(0)
    const carte = poignee('Delta')
    expect(document.getElementById(carte.getAttribute('aria-describedby')).textContent)
      .toContain('Pour déplacer une carte au clavier')
    await auClavier('Delta', 1)
    expect(onInlineSave).toHaveBeenCalledWith(
      expect.objectContaining({ id: 61 }), 'date_cloture_prevue', `${moisDans(1).cle}-15`)
    expect(document.body.textContent)
      .toContain(`Carte Delta déposée dans la colonne ${moisDans(1).libelle}.`)
  })

  it('à la souris : même enregistrement', async () => {
    const onInlineSave = vi.fn()
    render(<Vivant depart={fiche()} onInlineSave={onInlineSave} />)
    placer(0)
    await aLaSouris('Delta', 0, 2)
    expect(onInlineSave).toHaveBeenCalledWith(
      expect.objectContaining({ id: 61 }), 'date_cloture_prevue', `${moisDans(2).cle}-15`)
  })

  it('« Non daté » n’est jamais une cible, ni la colonne d’origine', async () => {
    const onInlineSave = vi.fn()
    render(<Vivant depart={fiche()} onInlineSave={onInlineSave} />)
    placer(0)
    await aLaSouris('Delta', 0, NON_DATE)
    await aLaSouris('Delta', 0, 0)
    expect(onInlineSave).not.toHaveBeenCalled()
  })

  it('le focus suit la carte, seulement une fois l’enregistrement répondu', async () => {
    render(<Vivant depart={fiche()} onInlineSave={vi.fn()} />)
    placer(0)
    await auClavier('Delta', 1)
    act(() => { serveur.ranger() })
    await souffle()
    expect(rangDe('Delta')).toBe(1)
    expect(document.activeElement).not.toBe(poignee('Delta'))
    await act(async () => { serveur.finir() })
    await waitFor(() => expect(document.activeElement).toBe(poignee('Delta')))
  })

  it('pendant l’enregistrement, ni le sélecteur ni un second glisser', async () => {
    const onInlineSave = vi.fn()
    render(<Vivant depart={fiche()} onInlineSave={onInlineSave} />)
    placer(0)
    await aLaSouris('Delta', 0, 1)
    const select = screen.getByLabelText('Replanifier Delta')
    expect(select).toBeDisabled()
    await aLaSouris('Delta', 0, 2)
    expect(onInlineSave).toHaveBeenCalledTimes(1)
    await act(async () => { serveur.finir() })
    await waitFor(() => expect(select).not.toBeDisabled())
  })

  it('le sélecteur dit « Enregistrement… » et le verrou du parent le ferme aussi', () => {
    render(<Vivant depart={fiche()} onInlineSave={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('Replanifier Delta'), { target: { value: moisDans(1).cle } })
    expect(screen.getByText(/Enregistrement/)).toBeInTheDocument()
    cleanup()
    render(<ForecastView leads={[fiche()]} users={[]} busyLeadId={61} onInlineSave={vi.fn()} />)
    expect(screen.getByLabelText('Replanifier Delta')).toBeDisabled()
  })

  it('le sélecteur vit hors de la poignée : y appuyer ne saisit pas la carte', async () => {
    render(<Vivant depart={fiche()} onInlineSave={vi.fn()} />)
    placer(0)
    const select = screen.getByLabelText('Replanifier Delta')
    expect(select.closest('[data-lead-id]')).toBeNull()
    fireEvent.keyDown(select, { code: 'Space', key: ' ' })
    await souffle()
    expect(document.body.textContent).not.toContain('Carte Delta saisie.')
  })

  it('tirer le fond du board le fait défiler ; il se focalise au clavier', () => {
    render(<ForecastView leads={[fiche()]} users={[]} />)
    const board = screen.getByLabelText('Board de prévision')
    expect(board).toHaveAttribute('tabindex', '0')
    let defile = 100
    Object.defineProperty(board, 'scrollLeft', { get: () => defile, set: (v) => { defile = v } })
    const base = { button: 0, pointerId: 7, pointerType: 'mouse', clientY: 10 }
    fireEvent.pointerDown(board, { ...base, clientX: 300 })
    fireEvent.pointerMove(board, { ...base, clientX: 240 })
    fireEvent.pointerUp(board, { ...base, clientX: 240 })
    expect(defile).toBe(160)
  })
})

describe('ForecastView — le glisser clavier ne part que de la carte elle-même', () => {
  const fiche = {
    id: 81, nom: 'Delta', stage: QUOTE_SENT_STAGE, devis: [], date_cloture_prevue: thisMonthDate,
  }

  it('Entrée sur la carte ouvre la fiche, sans saisir la carte', async () => {
    const onOpenLead = vi.fn()
    render(<ForecastView leads={[fiche]} users={[]} onOpenLead={onOpenLead} />)
    act(() => { poignee('Delta').focus() })
    await userEvent.keyboard('{Enter}')
    expect(onOpenLead).toHaveBeenCalledWith(fiche)
    expect(document.body.textContent).not.toContain('Carte Delta saisie.')
  })

  it('l’espace tapé dans un champ de la carte s’écrit', async () => {
    render(<ForecastView leads={[{ ...fiche, champ: true }]} users={[]} />)
    const champ = screen.getByLabelText('Motif')
    await userEvent.type(champ, 'Trop cher')
    expect(champ).toHaveValue('Trop cher')
    expect(document.body.textContent).not.toContain('Carte Delta saisie.')
  })
})

const lot = (n) => Array.from({ length: n }, (_, i) => ({
  id: 100 + i, nom: `Lead ${i + 1}`, stage: 'NEW', devis: [], tags: [], perdu: false,
}))

const PARTIE = /La liste n’est pas entièrement lue/
const partielle = (ui) => <NombresExacts.Provider value={false}>{ui}</NombresExacts.Provider>

describe('ForecastView — liste lue en partie', () => {
  it('ni compte ni total de colonne, « Charger plus » sans nombre', () => {
    render(partielle(<ForecastView leads={lot(RENDER_CAP + 3).map((l) => ({ ...l, devis: [{ total_ttc: '1000', retenu: true }] }))} />))
    expect(screen.getByText(PARTIE)).toBeInTheDocument()
    expect(document.querySelectorAll('.kb-col-count, .kb-col-money, .kb-col-forecast')).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Charger plus' })).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/Aucun lead/)
  })

  it('sans aucun résultat : jamais « Aucun lead »', () => {
    render(partielle(<ForecastView leads={[]} />))
    expect(screen.getByText('Rien parmi les leads déjà lus')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/Aucun lead|créez votre premier/i)
  })

  it('L5F-127 : un mois sans carte ne propose pas d\'y déposer un lead avant la fin de la lecture', () => {
    const { rerender } = render(partielle(<ForecastView leads={lot(1)} />))
    expect(document.body.textContent).not.toContain('Déposer un lead ici')
    expect(screen.getAllByText('Lecture en cours…').length).toBeGreaterThan(0)
    rerender(<ForecastView leads={lot(1)} />)
    expect(screen.getAllByText('Déposer un lead ici').length).toBeGreaterThan(0)
  })
})

// L5F-128 — « Aucun lead ne correspond » n'est écrit que si c'est vrai : toutes les vues passent par ce seul état vide.
const SANS_RESULTAT = 'Aucun lead ne correspond à ces filtres.'

describe('EtatVideVueLeads (L5F-128)', () => {
  it.each([
    ['état vide seul', EtatVideVueLeads], ['carte', CarteView], ['prévision', ForecastView],
  ])('%s, société sans aucun lead : « Aucun lead encore », pas « ne correspond »', (_nom, Vue) => {
    render(createElement(Vue, { leads: [], totalLeads: 0, onClearFilters: () => {} }))
    expect(screen.getByText('Aucun lead encore')).toBeInTheDocument()
    expect(screen.queryByText(SANS_RESULTAT)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Effacer les filtres' })).toBeNull()
  })

  it.each([['carte', CarteView], ['prévision', ForecastView]])(
    '%s filtrée à zéro : la phrase et « Effacer les filtres »', (_nom, Vue) => {
      render(createElement(Vue, { leads: [], totalLeads: 5, onClearFilters: () => {} }))
      expect(screen.getByText(SANS_RESULTAT)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Effacer les filtres' })).toBeInTheDocument()
    })

  it('une recherche pendant la lecture : « Recherche… », jamais « aucun »', () => {
    render(
      <NombresExacts.Provider value={false}>
        <RechercheEnCours.Provider value><EtatVideVueLeads totalLeads={0} /></RechercheEnCours.Provider>
      </NombresExacts.Provider>,
    )
    expect(screen.getByText('Recherche…')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/aucun/i)
  })
})
