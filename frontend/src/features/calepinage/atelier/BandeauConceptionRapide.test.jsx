/* ACAL1007 — le bandeau « Conception rapide » lit le détail SERVI, affirmé sur l'échantillon
   COMMITTÉ `calepinage_detail.json` (ACAL1005) : `exemple_rapide` l'affiche avec son motif et
   « J'ai vérifié le toit » appelle l'enregistrement ; `exemple` (`complet`) n'affiche rien ; après
   l'enregistrement, le détail relu `complet` le fait disparaître. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { get: vi.fn(), releve: vi.fn(), layout: vi.fn() } },
}))

import calepinageApi from '../../../api/calepinageApi'
import { RAISON_LECTURE_SEULE } from '../conflitEcriture'
import BandeauConceptionRapide from './BandeauConceptionRapide'
import BandeauReleveToit from './BandeauReleveToit'
import BandeauxAtelier from './BandeauxAtelier'
import NoteCalepinageAuto from './NoteCalepinageAuto'
import BandeauDevisLie from './coque/BandeauDevisLie'
import { libellePasseOutreDevisFige, phraseDevisFige } from './coque/projet'
import { MemoryRouter, useLocation } from 'react-router-dom'

const COMPLET = exempleContrat('calepinage', 'calepinage_detail')
const RAPIDE = { ...COMPLET, ...exempleContrat('calepinage', 'calepinage_detail', 'exemple_rapide') }

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

describe('BandeauConceptionRapide', () => {
  it('calepinage rapide : bandeau, motif servi, et « J’ai vérifié le toit » enregistre', async () => {
    calepinageApi.calepinages.get.mockResolvedValue({ data: RAPIDE })
    const onVerifier = vi.fn().mockResolvedValue(true)
    render(<BandeauConceptionRapide calepinageId={7} onVerifier={onVerifier} rechargerLe={null} />)

    const bandeau = await screen.findByTestId('cal-conception-rapide')
    expect(bandeau).toHaveTextContent(`Conception rapide — ${RAPIDE.etat_conception_motif}`) // lot 66 : dit une fois
    expect(bandeau).toHaveClass('cal-alerte-entiere') // dans la bande d'alertes : le texte passe à la ligne
    fireEvent.click(screen.getByTestId('cal-conception-rapide-verifier'))
    await waitFor(() => expect(onVerifier).toHaveBeenCalledTimes(1))
    expect(calepinageApi.calepinages.get).toHaveBeenCalledWith(7)
  })

  it('calepinage complet : rien', async () => {
    calepinageApi.calepinages.get.mockResolvedValue({ data: COMPLET })
    render(<BandeauConceptionRapide calepinageId={7} onVerifier={vi.fn()} rechargerLe={null} />)
    await waitFor(() => expect(calepinageApi.calepinages.get).toHaveBeenCalled())
    expect(screen.queryByTestId('cal-conception-rapide')).toBeNull()
  })

  it('après l’enregistrement, le détail relu « complet » le fait disparaître', async () => {
    calepinageApi.calepinages.get.mockResolvedValueOnce({ data: RAPIDE })
    const { rerender } = render(
      <BandeauConceptionRapide calepinageId={7} onVerifier={vi.fn()} rechargerLe={null} />)
    await screen.findByTestId('cal-conception-rapide')

    calepinageApi.calepinages.get.mockResolvedValueOnce({ data: COMPLET })
    rerender(<BandeauConceptionRapide calepinageId={7} onVerifier={vi.fn()} rechargerLe="2026-11-22T10:00:00Z" />)
    await waitFor(() => expect(screen.queryByTestId('cal-conception-rapide')).toBeNull())
  })

  it('lecture seule (aucun enregistreur) : le bandeau sans bouton', async () => {
    calepinageApi.calepinages.get.mockResolvedValue({ data: RAPIDE })
    render(<BandeauConceptionRapide calepinageId={7} onVerifier={null} rechargerLe={null} />)
    await screen.findByTestId('cal-conception-rapide')
    expect(screen.queryByTestId('cal-conception-rapide-verifier')).toBeNull()
  })
})

/* P89-1 — le relevé 12,6 × 8,1 d'un toit dessiné 12 × 8 ne se voyait nulle part dans l'atelier. */
describe('P89-1 — le relevé qui diffère du toit dessiné se dit, avec « Voir le relevé »', () => {
  const M_LAT = 1 / 111320
  const M_LNG = M_LAT / Math.cos((33.5 * Math.PI) / 180)
  const toit = (l, w) => ({ data: { roof_layout: { zones: [{ id: 'z1',
    vertices: [[0, 0], [l, 0], [l, w], [0, w]].map(([x, y]) => [-7.6 + x * M_LNG, 33.5 + y * M_LAT]) }] } } })
  const chaine = (nom, valeur) => ({ nom, total_mesure: null, tolerance_m: null, cotes: [{ nom, valeur }] })
  const releve = (...chaines) => ({ data: { releves: [{ id: 9, releve_le: '2026-12-18', chaines }], releve_courant_id: 9 } })
  const Lieu = () => <output data-testid="lieu">{useLocation().search}</output>
  const rendre = () => render(
    <MemoryRouter initialEntries={['/?etape=toit']}><BandeauReleveToit calepinageId={7} rechargerLe="a" /><Lieu /></MemoryRouter>)

  it('cotes différentes : la phrase et le geste ; rien n’est appliqué au toit', async () => {
    calepinageApi.calepinages.releve.mockResolvedValue(releve(chaine('Longueur', 12.6), chaine('Largeur', 8.1)))
    calepinageApi.calepinages.layout.mockResolvedValue(toit(12, 8))
    rendre()
    expect(await screen.findByTestId('cal-releve-differe'))
      .toHaveTextContent('Relevé du 18/12 : 12,6 × 8,1 m — le toit dessiné fait 12,0 × 8,0 m (vu de dessus)')
    fireEvent.click(screen.getByRole('button', { name: 'Voir le relevé' }))
    expect(screen.getByTestId('lieu')).toHaveTextContent('?etape=toit&onglet=releve')
  })

  it('mêmes cotes, ou relevé sans cote de toit : aucun bandeau', async () => {
    calepinageApi.calepinages.releve.mockResolvedValue(releve(chaine('Longueur', 12), chaine('Largeur', 8)))
    calepinageApi.calepinages.layout.mockResolvedValue(toit(12, 8))
    const { unmount } = rendre()
    await waitFor(() => expect(calepinageApi.calepinages.layout).toHaveBeenCalledWith(7))
    await calepinageApi.calepinages.layout.mock.results[0].value
    expect(screen.queryByTestId('cal-releve-differe')).toBeNull()
    unmount()
    calepinageApi.calepinages.layout.mockClear()
    calepinageApi.calepinages.releve.mockResolvedValue(releve(chaine('Acrotère', 3)))
    rendre()
    await waitFor(() => expect(calepinageApi.calepinages.releve).toHaveBeenCalledTimes(2))
    expect(calepinageApi.calepinages.layout).not.toHaveBeenCalled()
  })
})

/* ACAL1733 — « En savoir plus » de la bande d'alertes de la coque : offert seulement s'il y a quelque chose à
   déplier (une seconde alerte repliée, un texte tronqué). Mutant : toujours rendre le bouton ⇒ échec. */
describe('ACAL1733 — BandeauAlertes : « En savoir plus » seulement avec quelque chose à déplier', () => {
  it('une seule alerte courte : pas de bouton ; deux alertes : le bouton déplie puis « Réduire »', async () => {
    const { BandeauAlertes } = await import('./coque/BandeauxCoque')
    const { rerender } = render(
      <BandeauAlertes><p className="sr-only">annonce</p><p>Conception rapide — à vérifier</p></BandeauAlertes>)
    expect(screen.queryByRole('button', { name: 'En savoir plus' })).toBeNull()
    rerender(<BandeauAlertes><p>Conception rapide — à vérifier</p><p>Le lead déclare : tuiles</p></BandeauAlertes>)
    const plus = screen.getByRole('button', { name: 'En savoir plus' })
    fireEvent.click(plus)
    expect(screen.getByRole('button', { name: 'Réduire' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('ACAL1733 : un seul ResizeObserver pour le contenu, quel que soit le nombre de rendus, et il est déconnecté au démontage', async () => {
    const { BandeauAlertes } = await import('./coque/BandeauxCoque')
    const crees = []
    const original = globalThis.ResizeObserver
    globalThis.ResizeObserver = class {
      constructor() { this.observe = vi.fn(); this.disconnect = vi.fn(); crees.push(this) }
    }
    try {
      const { rerender, unmount } = render(<BandeauAlertes><p>Une alerte</p></BandeauAlertes>)
      const apresMontage = crees.length
      rerender(<BandeauAlertes><p>Une alerte</p><p>Une autre</p></BandeauAlertes>)
      rerender(<BandeauAlertes><p>Une alerte</p><p>Une autre</p><p>Encore</p></BandeauAlertes>)
      expect(crees.length).toBe(apresMontage) // aucun observateur de plus à chaque rendu
      unmount()
      crees.forEach((o) => expect(o.disconnect).toHaveBeenCalled())
    } finally {
      globalThis.ResizeObserver = original
    }
  })

  it('« (non vendue) » ne s’affiche plus : la cible estimée se dit « estimation »', async () => {
    const { libelleCibleEstimee } = await import('./contexteAtelier')
    const texte = libelleCibleEstimee({ source: 'factures', panneaux: 4, refus: null })
    expect(texte).toBe('Estimation d’après les factures du lead : 4 panneaux')
    expect(texte).not.toMatch(/non vendue/)
  })
})

/* Lot 66 (ACAL1008, relecture P3A1) — à 900 et 1440 px, quand une autre alerte précède le bandeau dans la bande
   d'alertes repliée, « J'ai vérifié le toit » était masqué (display:none) jusqu'à « En savoir plus » ; et la phrase
   disait deux fois « à vérifier sur place » (le motif servi le contient déjà). La VRAIE feuille 50. */
describe('Lot 66 — conception rapide : jamais repliée derrière une autre alerte, dite une fois', () => {
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()) })
  it('bande repliée, une autre alerte avant : le bandeau et son bouton restent affichés', () => {
    const s = document.createElement('style')
    s.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/50-coque-atelier.css`, 'utf8')
    document.head.appendChild(s)
    document.body.innerHTML = `<div class="cal-coque"><div class="cal-coque-alertes" data-deplie="0">
      <div class="cal-coque-alertes-contenu"><div data-testid="autre" role="status"><p>Une autre alerte</p></div>
      <div class="cal-alerte-entiere" data-testid="cal-conception-rapide" role="status"><p>Conception rapide</p>
      <button data-testid="cal-conception-rapide-verifier">J’ai vérifié le toit</button></div>
      <div data-testid="troisieme" role="status"><p>Une troisième</p></div></div></div></div>`
    const vu = (t) => getComputedStyle(document.querySelector(`[data-testid="${t}"]`)).display
    expect(vu('cal-conception-rapide')).not.toBe('none')
    expect(vu('cal-conception-rapide-verifier')).not.toBe('none')
    expect(vu('troisieme')).toBe('none') // les autres alertes attendent toujours « En savoir plus »
    document.body.innerHTML = ''
  })

  it('« à vérifier sur place » une seule fois, motif servi compris', async () => {
    calepinageApi.calepinages.get.mockResolvedValue({ data: RAPIDE })
    render(<BandeauConceptionRapide calepinageId={7} onVerifier={vi.fn()} rechargerLe={null} />)
    const bandeau = await screen.findByTestId('cal-conception-rapide')
    expect(bandeau.textContent.split("à vérifier sur place").slice(1)).toHaveLength(1)
    expect(bandeau).toHaveTextContent(`Conception rapide — ${RAPIDE.etat_conception_motif}`)
  })

  it('sans motif servi : « Conception rapide — à vérifier sur place »', async () => {
    calepinageApi.calepinages.get.mockResolvedValue({ data: { ...RAPIDE, etat_conception_motif: null } })
    render(<BandeauConceptionRapide calepinageId={7} onVerifier={vi.fn()} rechargerLe={null} />)
    const bandeau = await screen.findByTestId('cal-conception-rapide')
    expect(bandeau).toHaveTextContent('Conception rapide — à vérifier sur place')
  })

  // « Outil non prêt — ajustez la conception puis réessayez » (relecture P3A2) : le bouton répondait avant que la conception
  // soit chargée. Tant qu'elle ne l'est pas, il attend et le dit ; aucun enregistrement n'est tenté.
  it('conception pas encore chargée : le bouton attend et le dit, aucun enregistrement tenté', async () => {
    calepinageApi.calepinages.get.mockResolvedValue({ data: RAPIDE })
    const onVerifier = vi.fn()
    render(<BandeauConceptionRapide calepinageId={7} onVerifier={onVerifier} rechargerLe={null} pret={false} />)
    const bouton = await screen.findByTestId('cal-conception-rapide-verifier')
    expect(bouton).toBeDisabled()
    expect(bouton).toHaveTextContent('Conception en cours de chargement…')
    fireEvent.click(bouton)
    expect(onVerifier).not.toHaveBeenCalled()
  })
})

describe('BandeauxAtelier — les bandeaux d’état sortis de ToitureDesign', () => {
  const rendre = (props) => render(<MemoryRouter><BandeauxAtelier status="Prêt" {...props} /></MemoryRouter>)

  it('FERMETURE — devis accepté sans pose : la fermeture et « Réviser » en tête, aucune invitation à placer le repère', () => {
    const { container } = rendre({ estCalepinage: true, lectureSeule: true, siteLocalise: null,
      contexte: { revision_possible: true, raison_lecture_seule: 'Devis accepté : sa conception est figée.' }, devisARevise: { id: 1, reference: 'D' } })
    const [, premiere] = container.children // le premier est le statut « sr-only »
    expect(premiere).toBe(screen.getByTestId('pv20-lecture-seule'))
    expect(premiere).toHaveClass('cal-alerte-entiere') // jamais repliée dans la bande
    expect(premiere).toContainElement(screen.getByTestId('acal-reviser-lecture-seule'))
    expect(screen.queryByText(/Placez le repère/)).toBeNull()
  })

  it('lecture seule sans droit : le motif, aucun bouton de révision', () => {
    rendre({ estCalepinage: true, lectureSeule: true, sansDroitModifier: true,
      contexte: { revision_possible: true }, devisARevise: { id: 1, reference: 'D' } })
    expect(screen.getByTestId('pv20-lecture-seule')).toHaveTextContent('Lecture seule')
    expect(screen.queryByTestId('acal-reviser-lecture-seule')).toBeNull()
  })

  // Un calepinage archivé s'ouvrait sans boutons d'enregistrement ni explication : le motif, second dans la bande
  // repliée (après « Position approximative »), attendait « En savoir plus ». La VRAIE feuille 50.
  it('bande repliée, une autre alerte avant : le motif servi se lit d’emblée, une seule fois', async () => {
    const { BandeauAlertes } = await import('./coque/BandeauxCoque')
    const feuille = document.createElement('style')
    feuille.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/50-coque-atelier.css`, 'utf8')
    document.head.appendChild(feuille)
    const motif = 'Calepinage archivé : restaurez-le avant toute modification.'
    render(
      <MemoryRouter><div className="cal-coque"><BandeauAlertes>
        <p role="status" data-testid="autre-alerte">Position approximative</p>
        <BandeauxAtelier status="Prêt" estCalepinage lectureSeule siteLocalise={null}
          contexte={{ raison_lecture_seule: motif }} />
      </BandeauAlertes></div></MemoryRouter>)
    const bandeau = screen.getByTestId('pv20-lecture-seule')
    const phrase = screen.getByText(motif) // `getByText` : jamais doublée
    // FERMETURE — atelier fermé, « Position approximative » ne sort plus de `BandeauxAtelier` : l'alerte d'avant est posée ici.
    expect(getComputedStyle(screen.getByTestId('autre-alerte')).display).not.toBe('none')
    expect(getComputedStyle(bandeau).display).not.toBe('none')
    expect(getComputedStyle(phrase).whiteSpace).toBe('normal') // pas coupée par « … »
    feuille.remove()
  })

  // Devis envoyé : le brouillon, second dans la bande repliée (après « Devis envoyé »), attendait « En savoir plus » —
  // l'utilisateur croyait son travail perdu. La VRAIE feuille 50.
  it('bande repliée, l’alerte du devis avant : le brouillon proposé et ses deux boutons se lisent d’emblée', async () => {
    const { BandeauAlertes } = await import('./coque/BandeauxCoque')
    const { default: BandeauDevisLie } = await import('./coque/BandeauDevisLie')
    const feuille = document.createElement('style')
    feuille.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/50-coque-atelier.css`, 'utf8')
    document.head.appendChild(feuille)
    const contexte = { calepinage: { devis_lie: { id: 9, reference: 'D-9', statut: 'envoye' } } }
    render(
      <MemoryRouter><div className="cal-coque"><BandeauAlertes>
        <BandeauDevisLie contexte={contexte} />
        <BandeauxAtelier status="Prêt" estCalepinage contexte={contexte}
          brouillonPropose={{ layout: {}, horodatage: '2026-10-05T09:00:00.000Z' }} />
      </BandeauAlertes></div></MemoryRouter>)
    const vu = (id) => getComputedStyle(screen.getByTestId(id))
    expect(vu('cal-devis-envoye').display).not.toBe('none')
    expect(vu('cal-brouillon-bandeau').display).not.toBe('none')
    for (const id of ['cal-brouillon-reprendre', 'cal-brouillon-ignorer']) expect(screen.getByTestId(id)).toBeVisible()
    expect(vu('cal-brouillon-detail').whiteSpace).toBe('normal') // pas coupé par « … »
    expect(screen.getAllByText(/Un brouillon non enregistré du/)).toHaveLength(1) // jamais doublé
    feuille.remove()
  })

  it('FERMETURE — sans droit, motif servi : le bandeau, seul à parler, dit aussi qui peut modifier', () => {
    rendre({ estCalepinage: true, lectureSeule: true,
      contexte: { raison_lecture_seule: 'Devis accepté.', permissions: { peut_modifier: false } } })
    expect(screen.getByTestId('pv20-lecture-seule')).toHaveTextContent('Demandez la modification à un compte commercial ou direction.')
  })

  it.each([
    ['porte de lecture (droit de voir seulement)', { lectureSeuleImposee: true }, 'Vous consultez ce calepinage'],
    ['compte sans droit', { sansDroitModifier: true, contexte: { permissions: { peut_modifier: false } } }, 'Vous consultez ce calepinage'],
    ['aucun motif connu', { contexte: {} }, 'Lecture seule : la conception ne peut pas être modifiée.'],
    ['variante', { contexte: { variante: { devis: 1 } } }, 'Vous êtes sur une variante du calepinage.'],
  ])('FERMETURE — repli « %s » : les mots de l’atelier', (_cas, props, phrase) => {
    rendre({ estCalepinage: true, lectureSeule: true, ...props })
    expect(within(screen.getByTestId('pv20-lecture-seule')).getByRole('status')).toHaveTextContent(phrase)
  })

  it('motif du serveur et révision offerte : le clic passe le devis lié', () => {
    const reviser = vi.fn()
    rendre({ estCalepinage: true, lectureSeule: true, reviser,
      contexte: { raison_lecture_seule: 'Devis accepté.', revision_possible: true }, devisARevise: { id: 9, reference: 'D-9' } })
    expect(screen.getByTestId('pv20-lecture-seule')).toHaveTextContent('Devis accepté.')
    fireEvent.click(screen.getByTestId('acal-reviser-lecture-seule'))
    expect(reviser).toHaveBeenCalledWith(9, 'D-9')
  })

  it('chargement raté : le message et « Réessayer », jamais « pas de position GPS »', () => {
    rendre({ estLead: true, lead: {}, loadError: 'Panne.' })
    expect(screen.getByTestId('cal-erreur-chargement')).toHaveTextContent('Panne.')
    expect(screen.queryByTestId('cal-reessayer-chargement')).toBeNull()
    expect(screen.queryByTestId('pv-sans-gps')).toBeNull()
  })

  it('lead sans repère : la carte au niveau Maroc est dite', () => {
    rendre({ estLead: true, lead: {} })
    expect(screen.getByTestId('pv-sans-gps')).toHaveTextContent('carte au niveau Maroc')
  })
})

describe('NoteCalepinageAuto — la note « calepinage automatique » sortie de ToitureDesign', () => {
  const CONTOUR = [[33.5, -7.6], [33.5, -7.5999], [33.5001, -7.5999], [33.5001, -7.6]]
  const contexte = (roof_layout) => ({ geometrie: { contour_client: CONTOUR, roof_layout } })

  it('semis estampillé « contour_client » : la note, et « Recommencer » rappelle l’outil', () => {
    const recommencerDepuisTraceClient = vi.fn()
    render(<NoteCalepinageAuto estCalepinage contexte={contexte({ _origine_calepinage: 'contour_client', zones: [{}] })}
      builderApi={{ current: { recommencerDepuisTraceClient } }} chipClass="rp9-chip" />)
    expect(screen.getByTestId('rp9-calepinage-auto-note')).toHaveTextContent('à vérifier')
    fireEvent.click(screen.getByTestId('rp9-recommencer-trace-client'))
    expect(recommencerDepuisTraceClient).toHaveBeenCalledTimes(1)
  })

  it('FERMETURE — atelier fermé : la note reste, « Recommencer » (un geste d’écriture) n’est plus proposé', () => {
    render(<NoteCalepinageAuto estCalepinage builderApi={{ current: null }}
      contexte={{ ...contexte({ _origine_calepinage: 'contour_client', zones: [{}] }), modifiable: false, raison_lecture_seule: 'Devis accepté.' }} />)
    expect(screen.getByTestId('rp9-calepinage-auto-note')).toHaveTextContent('à vérifier')
    expect(screen.queryByTestId('rp9-recommencer-trace-client')).toBeNull()
  })

  // Lot 85 : atelier fermé, le bouton disparaît (FERMETURE, ci-dessus). Fermé SANS motif servi, il reste lisible et dit pourquoi.
  it('lecture seule sans motif servi : « Recommencer » reste lisible mais désactivé, avec la raison', () => {
    const recommencerDepuisTraceClient = vi.fn()
    render(<NoteCalepinageAuto estCalepinage lectureSeule contexte={contexte({ _origine_calepinage: 'contour_client', zones: [{}] })}
      builderApi={{ current: { recommencerDepuisTraceClient } }} chipClass="rp9-chip" />)
    const bouton = screen.getByTestId('rp9-recommencer-trace-client')
    expect(bouton).toBeDisabled()
    expect(bouton).toHaveAttribute('title', RAISON_LECTURE_SEULE)
    expect(bouton).toHaveAccessibleDescription(RAISON_LECTURE_SEULE)
    expect(screen.getByText(RAISON_LECTURE_SEULE)).toBeInTheDocument()
    fireEvent.click(bouton)
    expect(recommencerDepuisTraceClient).not.toHaveBeenCalled()
  })

  it.each([
    ['devis envoyé', { raison_lecture_seule: 'Devis envoyé : révisez-le.' }],
    ['sans droit', { permissions: { peut_modifier: false } }],
  ])('lecture seule (%s) : la note reste, « Recommencer » n’est pas proposé', (_nom, servi) => {
    render(<NoteCalepinageAuto estCalepinage lectureSeule builderApi={{ current: null }}
      contexte={{ ...contexte({ _origine_calepinage: 'contour_client' }), ...servi }} />)
    expect(screen.getByTestId('rp9-calepinage-auto-note')).toBeInTheDocument()
    expect(screen.queryByTestId('rp9-recommencer-trace-client')).toBeNull()
  })

  it('une conception avec zones, sans estampille : rien', () => {
    render(<NoteCalepinageAuto estCalepinage contexte={contexte({ zones: [{}] })} builderApi={{ current: null }} />)
    expect(screen.queryByTestId('rp9-calepinage-auto-note')).toBeNull()
  })
})

describe('FERMETURE — Directeur, gel franchissable (atelier ouvert) : ce que disent le bandeau du devis et le projet', () => {
  const contexte = { modifiable: true, revision_possible: true, permissions: { peut_modifier: true },
    raison_lecture_seule: 'Devis accepté : révisez-le', calepinage: { devis_lie: { id: 7, reference: 'DEV-1', statut: 'accepte', conception_franchissable: true } } }

  it('« Réviser » et « Passer outre » : deux boutons à l’aspect de bouton, espacés, en tête comme la fermeture', () => {
    render(<BandeauDevisLie contexte={contexte} onReviser={vi.fn()} onPasserOutre={vi.fn()} />)
    const reviser = screen.getByTestId('acal-reviser-lecture-seule')
    for (const b of [reviser, screen.getByTestId('cal-passer-outre-bandeau')]) expect(b).toHaveClass('border', 'rounded-md', 'px-4')
    expect(reviser.parentElement).toHaveClass('flex', 'flex-wrap', 'gap-3')
    expect(screen.getByTestId('cal-devis-fige-directeur')).toHaveClass('cal-bandeau-fermeture')
  })

  it('BandeauDevisLie et projet.js', () => {
    render(<BandeauDevisLie contexte={contexte} />)
    expect(screen.getByTestId('cal-devis-fige-directeur').textContent)
      .toBe('Lecture seuleDevis accepté : révisez-le En tant que directeur, vous pouvez passer outre.')
    expect(phraseDevisFige(contexte)).toBe('Devis accepté : lecture seule')
    expect(libellePasseOutreDevisFige(contexte)).toBe('Passer outre : resynchroniser le devis accepté')
  })
})
