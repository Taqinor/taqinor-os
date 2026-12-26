import { readFileSync } from 'node:fs'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import useEstTelephone from '../../../hooks/useEstTelephone'
import KanbanView, { StatusMover, VueParEtape, refusDuDepot } from './KanbanView'
import { ListeChantiers } from './ListView'
import { INSTALLATION_STATUSES, refusDuGlisser } from '../../../features/installations/statuses'
import { documentContrat, exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import { Select, SelectContent, SelectTrigger, SelectValue } from '../../../ui/Select'
import { ItemsUtilisateurs, SelectReaffectation } from '../../../ui/kanbanAffectation'
import {
  buildKanbanAnnouncements,
} from '../../../features/kanban/kanbanA11y'

vi.mock('../../../hooks/useEstTelephone', () => ({ default: vi.fn(() => false) }))

/* VX192 — accessibilité clavier du kanban CHANTIERS : (1) un sélecteur d'étape
   accessible sous chaque carte (StatusMover) restreint aux statuts atteignables
   et déclenche onChangeStatus ; (2) la carte s'ouvre via un <button>
   focalisable (plus de <div onClick>) ; (3) plus aucun window.alert au refus de
   mouvement — remplacé par un bandeau role="status" ; (4) annonces FR pour le
   lecteur d'écran. */

// Rejeu 3 F — jsdom ne mesure rien : dnd-kit n'y résout jamais de colonne
// survolée. `glisse` force, pour un seul test, la carte saisie et la colonne
// survolée ; sinon `useDroppable` est le vrai, inchangé.
const glisse = vi.hoisted(() => ({ inst: null, sur: null, dnd: null }))
vi.mock('@dnd-kit/core', async (importOriginal) => {
  const vrai = await importOriginal()
  const { createElement } = await import('react')
  return {
    ...vrai,
    DndContext: (props) => { glisse.dnd = props; return createElement(vrai.DndContext, props) },
    useDroppable: (args) => {
      const r = vrai.useDroppable(args)
      if (!glisse.inst) return r
      return { ...r, isOver: args.id === glisse.sur, active: { id: glisse.inst.id, data: { current: { inst: glisse.inst } } } }
    },
  }
})

afterEach(() => { cleanup(); vi.clearAllMocks(); glisse.inst = null; glisse.sur = null })

const inst = { id: 3, reference: 'CH-0003', statut: 'en_cours', client_nom: 'X' }

describe('KanbanView chantiers · StatusMover (VX192 clavier)', () => {
  it('rend un sélecteur de statut accessible avec label', () => {
    render(<StatusMover inst={inst} onChangeStatus={vi.fn()} />)
    const select = screen.getByLabelText(/Changer le statut du chantier/)
    expect(select.tagName).toBe('SELECT')
    expect(select).toHaveValue('en_cours')
  })

  it('ne propose que les statuts atteignables (courant ±1)', () => {
    render(<StatusMover inst={inst} onChangeStatus={vi.fn()} />)
    const options = Array.from(
      screen.getByLabelText(/Changer le statut/).querySelectorAll('option'),
    ).map((o) => o.value)
    // en_cours (idx 3) → planifie, en_cours, installe.
    expect(options).toEqual(['planifie', 'en_cours', 'installe'])
  })

  it('appelle onChangeStatus avec le nouveau statut', () => {
    const onChangeStatus = vi.fn()
    render(<StatusMover inst={inst} onChangeStatus={onChangeStatus} />)
    fireEvent.change(screen.getByLabelText(/Changer le statut/), {
      target: { value: 'installe' },
    })
    expect(onChangeStatus).toHaveBeenCalledWith(inst, 'installe')
  })

  // Contrat `chantier_changer_statut` : le Directeur saute et recule ; annulé et Clôturé, fermés à tous.
  it.each([
    ['Directeur', { statut: 'en_cours' }, true, INSTALLATION_STATUSES],
    ['équipe', { statut: 'en_cours' }, false, ['planifie', 'en_cours', 'installe']],
    ['Directeur, chantier annulé', { statut: 'signe', annule: true }, true, ['signe', 'materiel_commande']],
    ['Directeur, Clôturé', { statut: 'cloture' }, true, ['receptionne', 'cloture']],
  ])('kanban, étapes offertes : %s', (_, chantier, directeur, attendues) => {
    render(<KanbanView items={[{ ...inst, ...chantier }]} sautDirecteur={directeur} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    expect([...screen.getByLabelText(/Changer le statut/).options].map((o) => o.value)).toEqual(attendues)
  })

  it('ne rend rien sans onChangeStatus (lecture seule)', () => {
    const { container } = render(<StatusMover inst={inst} onChangeStatus={undefined} />)
    expect(container.querySelector('select')).toBeNull()
  })
})

describe('KanbanView chantiers · rejeu C1 date de pose servie', () => {
  it('la carte dit LA date de pose servie (`date_pose`), pas `date_pose_prevue`', () => {
    render(<KanbanView items={[{ ...inst, date_pose_prevue: '2026-12-26', date_pose: '2026-12-19' }]}
      onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    expect(screen.getByText(/19\/12\/2026/)).toBeTruthy()
    expect(screen.queryByText(/26\/12\/2026/)).toBeNull()
  })
})

describe('KanbanView chantiers · carte ouvrable au clavier + pas de window.alert', () => {
  it('la carte est un <button> focalisable qui appelle onOpen', () => {
    const onOpen = vi.fn()
    const { container } = render(
      <KanbanView items={[inst]} onOpen={onOpen} onChangeStatus={vi.fn()} />,
    )
    const btn = container.querySelector('button.kb-card-open')
    expect(btn).not.toBeNull()
    fireEvent.click(btn)
    expect(onOpen).toHaveBeenCalledWith(inst)
  })

  it('un refus de mouvement n’appelle jamais window.alert', () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
    render(<KanbanView items={[inst]} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    // La source du code ne doit plus contenir d'appel window.alert : on garantit
    // au moins qu'aucun rendu initial ne le déclenche.
    expect(alertSpy).not.toHaveBeenCalled()
    alertSpy.mockRestore()
  })
})

/* ACHT1301 — vue « Tous les chantiers » par étape : les compteurs viennent de
   `chantiers/synthese/` (serveur, TOUS les chantiers) et le retard de la clé
   `retard` servie sur chaque carte — jamais un recalcul côté client. Charges
   utiles = exemples COMMITTÉS des contrats (aucun mock inventé). */
const carte = (id, statut, variante, client_nom) => ({
  id, statut, client_nom, reference: `CHT-ACHT1301-${id}`,
  ...reponseContrat('installations', 'chantiers_liste_carte', variante).data,
})

describe('Vue par étape (ACHT1301)', () => {
  const synthese = reponseContrat('installations', 'chantiers_synthese').data

  it('En retard compte retard.en_retard servi', () => {
    // Page chargée SANS carte en retard : seul le serveur en connaît un.
    const items = [carte(1, 'planifie', 'exemple', 'Villa Bennani'),
      carte(2, 'planifie', 'exemple_manque', 'Riad Fassi')]
    render(<VueParEtape items={items} synthese={synthese} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    const pilule = screen.getByRole('button', { name: /^En retard/ })
    expect(pilule).toHaveTextContent(new RegExp(`^En retard\\s*${synthese.filtres.en_retard}$`))
    expect(synthese.filtres.en_retard).toBeGreaterThan(0)
    // Colonne Clôturé : le compte servi (23) alors qu'aucune carte n'est chargée.
    expect(screen.getByRole('region', { name: /^Clôturé, 23 chantiers/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`${synthese.en_cours} chantiers en cours`)
  })

  it('carte en retard : le mot et les jours servis ; clic ⇒ fiche', () => {
    const onOpen = vi.fn()
    const enRetard = carte(4, 'en_cours', 'exemple_en_retard', 'Hôtel Al Kasbah')
    render(<VueParEtape items={[enRetard]} synthese={synthese} onOpen={onOpen} onChangeStatus={vi.fn()} />)
    const bouton = screen.getByRole('button', { name: /Hôtel Al Kasbah/ })
    expect(bouton).toHaveTextContent('En retard de 2 jours')
    expect(bouton).toHaveTextContent('Commerce · 37 kWc')
    fireEvent.click(bouton)
    expect(onOpen).toHaveBeenCalledWith(enRetard)
  })

  // ACHT1400 (N1) — filtre actif : titre et colonnes comptent les cartes affichées,
  // le montant servi (tous chantiers) dit alors qu'il porte sur l'étape (verdict 2, D4).
  it('les compteurs suivent le filtre En retard', () => {
    const items = [carte(1, 'planifie', 'exemple', 'Villa Bennani'),
      carte(4, 'en_cours', 'exemple_en_retard', 'Hôtel Al Kasbah')]
    render(<VueParEtape items={items} synthese={synthese} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /^En retard/ }))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`1 affiché sur ${synthese.en_cours}`)
    expect(screen.getByRole('region', { name: /^En cours, 1 chantier$/ })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: /^Planifié, 0 chantier$/ })).toBeInTheDocument()
    expect(screen.queryByText(/DH à encaisser/)).toBeNull()
    expect(screen.getAllByText(/DH dus sur l’étape/).length).toBe(synthese.par_etape.filter((l) => l.a_encaisser_ttc != null).length)
  })

  it('recherche ou « Mes chantiers » (restreint) : mêmes comptes affichés', () => {
    render(<VueParEtape items={[carte(1, 'planifie', 'exemple', 'Villa Bennani')]} synthese={synthese} restreint
      onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`1 affiché sur ${synthese.en_cours}`)
    expect(screen.getByRole('region', { name: /^Planifié, 1 chantier$/ })).toBeInTheDocument()
  })

  // lot 2 (G1) — « Tous » après « Mes chantiers » retire TOUT (via la page) et
  // n'est pressé que si rien ne restreint ; un résultat vide le dit.
  it('« Tous » retire « Mes chantiers » et la recherche ; zéro carte affichée : une phrase', () => {
    const onTous = vi.fn()
    const items = [carte(1, 'planifie', 'exemple', 'Villa Bennani')]
    const { rerender } = render(<VueParEtape items={[]} synthese={synthese} mine restreint onMine={vi.fn()} onTous={onTous}
      onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    const groupe = screen.getByRole('group', { name: 'Filtrer les chantiers' })
    expect(within(groupe).getByRole('button', { name: /^Tous/ })).toHaveAttribute('aria-pressed', 'false')
    expect(within(groupe).getByRole('button', { name: 'Mes chantiers' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Aucun chantier en cours ne correspond à ces filtres ou à cette recherche. « Tous » les retire.')).toHaveAttribute('role', 'status')
    fireEvent.click(within(groupe).getByRole('button', { name: /^Tous/ }))
    expect(onTous).toHaveBeenCalledTimes(1)
    rerender(<VueParEtape items={items} synthese={synthese} onMine={vi.fn()} onTous={onTous} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    expect(within(groupe).getByRole('button', { name: /^Tous/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(groupe).getByRole('button', { name: 'Mes chantiers' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByText(/ne correspond à ces filtres/)).toBeNull()
  })

  it('une recherche qui ne trouve qu’un chantier clôturé le montre et le dit, sans « Aucun chantier »', () => {
    render(<VueParEtape items={[carte(9, 'cloture', 'exemple', 'Ferme Alaoui')]} synthese={synthese} restreint
      onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('1 trouvé (clôturé)')
    expect(screen.queryByText(/ne correspond à ces filtres/)).toBeNull()
    expect(screen.getByText('Ferme Alaoui')).toBeInTheDocument()
  })

  // lot 2 — téléphone : le tableau défile de côté ; un raccourci nomme les colonnes
  // qui ont des cartes, et aucune colonne vide ne disparaît.
  it('« Aller à une étape » nomme les colonnes non vides ; les vides restent', () => {
    const items = [carte(4, 'en_cours', 'exemple_en_retard', 'Usine Atlas Plast')]
    render(<VueParEtape items={items} synthese={synthese} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    const saut = screen.getByRole('navigation', { name: 'Aller à une étape' })
    expect(within(saut).getAllByRole('button').map((b) => b.textContent)).toEqual(['En cours · 1'])
    const colonne = screen.getByRole('region', { name: /^En cours/ })
    colonne.scrollIntoView = vi.fn()
    fireEvent.click(within(saut).getByRole('button'))
    expect(colonne.scrollIntoView).toHaveBeenCalled()
    expect(screen.getByRole('region', { name: /^Planifié/ })).toHaveClass('cte-col--sans-carte')
    expect(colonne).not.toHaveClass('cte-col--sans-carte')
  })

  // ACHT1400 — sélecteur de la maquette ; « Carte » seulement si le contrat sert une position (ACHT1511).
  it.each([
    ['position servie', synthese, ['Par étape', 'Liste', 'Carte']],
    ['aucune position', { ...synthese, positions: synthese.positions.map((p) => ({ ...p, latitude: null, longitude: null })) }, ['Par étape', 'Liste']],
  ])('le sélecteur de vue suit la maquette, ni Kanban ni Calendrier — %s', (_, servie, vues) => {
    render(<VueParEtape items={[]} synthese={servie} onVue={vi.fn()} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    const groupe = screen.getByRole('group', { name: 'Choisir la vue' })
    expect(within(groupe).getAllByRole('button').map((b) => b.textContent)).toEqual(vues)
  })

  // ACHT1400 — « Prêts à poser » : la forme porte la clé servie `tout_va_bien`, que le CSS colore.
  it('point vert : la forme porte la clé `tout_va_bien` servie', () => {
    const { container } = render(<VueParEtape items={[]} synthese={synthese} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    expect(container.querySelector('.cte-pilule .cte-forme--tout_va_bien')).not.toBeNull()
  })

  it('kanban : lit `retard` servi, plus la date de pose dépassée', () => {
    const passee = { ...inst, date_pose_prevue: '2020-01-01', retard: { en_retard: false, jours: null } }
    const { unmount } = render(<KanbanView items={[passee]} onOpen={vi.fn()} />)
    expect(screen.queryByText(/retard/i)).toBeNull()
    unmount()
    render(<KanbanView items={[carte(4, 'en_cours', 'exemple_en_retard', 'Hôtel')]} onOpen={vi.fn()} />)
    expect(screen.getByText('En retard de 2 jours')).toBeInTheDocument()
  })
})

describe('kanbanA11y · annonces FR partagées (VX192)', () => {
  const ann = buildKanbanAnnouncements((id) =>
    (id === 'installe' ? 'Installé' : id === 3 ? 'CH-0003' : String(id)))

  it('annonce la saisie, le survol, le dépôt et l’annulation en français', () => {
    expect(ann.onDragStart({ active: { id: 3 } })).toBe('Carte CH-0003 saisie.')
    expect(ann.onDragOver({ active: { id: 3 }, over: { id: 'installe' } }))
      .toContain('déplacée sur la colonne Installé')
    expect(ann.onDragEnd({ active: { id: 3 }, over: { id: 'installe' } }))
      .toContain('déposée dans la colonne Installé')
    expect(ann.onDragCancel({ active: { id: 3 } }))
      .toContain('annulé')
  })

  it('rejeu 3 V2 — un saut d’étape refusé s’annonce comme refusé, jamais « déposée »', () => {
    const a = buildKanbanAnnouncements((id) => String(id), {
      refus: (active, over) => refusDuGlisser(active.data.current.inst, over.id),
    })
    const signe = { id: 9, reference: 'CH-0009', statut: 'signe' }
    const saut = a.onDragEnd({ active: { id: 9, data: { current: { inst: signe } } }, over: { id: 'en_cours' } })
    expect(saut).toContain('CH-0009 non déplacée')
    expect(saut).toContain('une étape à la fois')
    expect(saut).not.toContain('déposée')
    // Le cas du rejeu : Signé → Planifié (deux étapes) annonce le refus.
    expect(a.onDragEnd({ active: { id: 9, data: { current: { inst: signe } } }, over: { id: 'planifie' } }))
      .toMatch(/non déplacée.*reste dans la colonne Signé/)
    const pas = a.onDragEnd({ active: { id: 3, data: { current: { inst } } }, over: { id: 'installe' } })
    expect(pas).toContain('déposée dans la colonne installe')
  })
})

describe('KanbanView chantiers · ACHT1426 peut_modifier servi', () => {
  it('carte `peut_modifier: false` : ni sélecteur d’étape ni réaffectation ; `true` : les deux', () => {
    const items = [
      { ...inst, id: 1, reference: 'CH-A', peut_modifier: true },
      { ...inst, id: 2, reference: 'CH-B', peut_modifier: false },
    ]
    render(<KanbanView items={items} users={[]} onOpen={vi.fn()} onChangeStatus={vi.fn()} onReassign={vi.fn()} />)
    expect(screen.getByLabelText(/Changer le statut du chantier CH-A/)).toBeTruthy()
    expect(screen.queryByLabelText(/Changer le statut du chantier CH-B/)).toBeNull()
    expect(screen.getAllByLabelText('Installateur')).toHaveLength(1)
  })
})

describe('Vue par étape · feuille et légende (ACHT1440, ACHT1441)', () => {
  it('la légende de glisser est absente quand aucune carte ne peut être déplacée', () => {
    const synthese = reponseContrat('installations', 'chantiers_synthese').data
    const rendre = (peut) => render(<VueParEtape items={[{ ...inst, peut_modifier: peut }]} synthese={synthese}
      onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    const { unmount } = rendre(false)
    expect(screen.queryByText(/Glisser une carte/)).toBeNull()
    unmount()
    rendre(true)
    expect(screen.getByText(/Glisser une carte/)).toBeInTheDocument()
  })
})

describe('Vue par étape · rejeu 3 F : la colonne refusée ne s’allume pas', () => {
  const synthese = reponseContrat('installations', 'chantiers_synthese').data
  const signe = { ...inst, id: 79, reference: 'CH-0079', statut: 'signe' }
  const colonne = (cle) => document.getElementById(`cte-col-${cle}`)

  it('Signé glissée sur Installé : pas de style de cible, colonne marquée refusée', () => {
    glisse.inst = signe
    glisse.sur = 'installe'
    render(<VueParEtape items={[signe]} synthese={synthese} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    expect(colonne('installe')).not.toHaveClass('cte-col--survol')
    expect(colonne('installe')).toHaveAttribute('data-depot', 'refuse')
  })

  it('Signé glissée sur l’étape voisine : style de cible, aucune marque de refus', () => {
    glisse.inst = signe
    glisse.sur = 'materiel_commande'
    render(<VueParEtape items={[signe]} synthese={synthese} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    expect(colonne('materiel_commande')).toHaveClass('cte-col--survol')
    expect(colonne('materiel_commande')).not.toHaveAttribute('data-depot')
  })
})

describe('Vue par étape · ACHT1400 écart 3 : la puissance ne se coupe pas', () => {
  it('« 37 kWc » est un seul segment à espace insécable', () => {
    const { container } = render(<VueParEtape items={[{ ...inst, type_libelle: 'Commerce', puissance_kwc: 37 }]}
      synthese={null} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    expect(container.querySelector('.cte-puissance').textContent).toBe('37\u00a0kWc')
    expect(container.querySelector('.cte-type').textContent).toBe('Commerce · 37\u00a0kWc')
  })
})

describe('Vue par étape · ACHT1400 écart 5 : chaque colonne a son sous-titre', () => {
  const ligne = (cle, ttc = null) => ({ cle, nombre: 1, a_encaisser_ttc: ttc })
  const tete = (cle) => document.querySelector(`#cte-col-${cle} .cte-col-tete`)

  it.each([
    ['en_cours', 'Sur le toit cette semaine'],
    ['planifie', 'Pose à venir'],
    ['installe', 'Réception à faire'],
    ['receptionne', 'Solde, puis clôture'],
  ])('%s sans montant servi : « %s »', (cle, sousTitre) => {
    render(<VueParEtape items={[]} synthese={{ par_etape: [ligne(cle)] }} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    expect(within(tete(cle)).getByText(sousTitre)).toBeInTheDocument()
  })

  it.each(['planifie', 'installe', 'receptionne'])('%s : le montant servi garde la priorité', (cle) => {
    render(<VueParEtape items={[]} synthese={{ par_etape: [ligne(cle, '1500')] }} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    expect(tete(cle)).toHaveTextContent('DH à encaisser')
    expect(tete(cle)).not.toHaveTextContent(/Pose à venir|Réception à faire|puis clôture/)
  })
})

describe('Vue par étape · ACHT1500 : aucune colonne refusée pour le Directeur', () => {
  it('Signé glissée sur Installé avec `sautDirecteur` : cible acceptée', () => {
    glisse.inst = { ...inst, id: 80, statut: 'signe' }
    glisse.sur = 'installe'
    render(<VueParEtape items={[glisse.inst]} synthese={null} sautDirecteur onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    const colonne = document.getElementById('cte-col-installe')
    expect(colonne).toHaveClass('cte-col--survol')
    expect(colonne).not.toHaveAttribute('data-depot')
  })

  it.each([
    ['Directeur : la colonne accueille la carte', true],
    ['autre profil : colonne refusée', false],
  ])('recul de deux rangs, %s', (_, directeur) => {
    glisse.inst = { ...inst, id: 81, statut: 'en_cours' }
    glisse.sur = 'materiel_commande'
    render(<VueParEtape items={[glisse.inst]} synthese={null} sautDirecteur={directeur} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    const colonne = document.getElementById('cte-col-materiel_commande')
    expect(colonne.classList.contains('cte-col--survol')).toBe(directeur)
    expect(colonne.getAttribute('data-depot')).toBe(directeur ? null : 'refuse')
  })

  // Contrat `chantier_changer_statut` : saut et recul de plusieurs étapes sont « passables
  // outre » ; un chantier annulé et un Clôturé restent fermés à tous.
  it.each([
    ['saut en avant, Directeur', { statut: 'signe' }, 'installe', true, false],
    ['saut en avant, autre profil', { statut: 'signe' }, 'installe', false, true],
    ['recul de deux rangs, Directeur', { statut: 'en_cours' }, 'materiel_commande', true, false],
    ['recul de deux rangs, autre profil', { statut: 'en_cours' }, 'materiel_commande', false, true],
    ['Clôturé, recul de deux rangs, Directeur', { statut: 'cloture' }, 'installe', true, true],
    ['chantier annulé, Directeur', { statut: 'signe', annule: true }, 'installe', true, true],
    ['statut hérité, saut en avant', { statut: 'pose_en_cours' }, 'receptionne', true, false],
    ['un seul pas, autre profil', { statut: 'signe' }, 'materiel_commande', false, false],
  ])('%s', (_, chantier, vers, directeur, refuse) => {
    expect(Boolean(refusDuDepot({ id: 82, ...chantier }, vers, directeur))).toBe(refuse)
  })
})

describe('Vue par étape · ACHT1400 : pictogramme « Liste » de la maquette', () => {
  it('trois traits, sans les puces', () => {
    render(<VueParEtape items={[]} synthese={null} onVue={vi.fn()} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    const chemins = screen.getByRole('button', { name: 'Liste' }).querySelectorAll('svg path')
    expect(Array.from(chemins, (p) => p.getAttribute('d'))).toEqual(['M4 6h16M4 12h16M4 18h16'])
  })
})

// ACHT1904 (D-CHL5-5) — `sans_nouvelle_jours` servi par chantier ; l'écran ne
// calcule aucun nombre de jours.
describe('Carte et ligne · ACHT1904 : client sans nouvelle', () => {
  const chantier = { id: 107, statut: 'materiel_commande', client_nom: 'Ferme Aït Lahcen', reference: 'CHT-107' }
  const rendus = [
    ['carte', (inst) => <VueParEtape items={[inst]} synthese={null} onOpen={vi.fn()} onChangeStatus={vi.fn()} />],
    ['ligne', (inst) => <ListeChantiers items={[inst]} synthese={null} onOpen={vi.fn()} />],
  ]
  const phrase = /Client sans nouvelle depuis/

  describe.each(rendus)('%s', (vue, rendu) => {
    it.each([[9, 'Client sans nouvelle depuis 9 jours'], [1, 'Client sans nouvelle depuis 1 jour']])('%i : la phrase, au niveau « à surveiller »', (jours, texte) => {
      render(rendu({ ...chantier, sans_nouvelle_jours: jours }))
      const etat = screen.getByText(texte).closest('.cte-etat')
      expect(etat).toHaveClass('cte-etat--a_surveiller')
      expect(etat.textContent.replaceAll('\u00a0', ' ')).toBe(`à surveiller : ${texte}`)
    })

    // « Fini quand… signalé sur sa carte » : un « à régler » ne tait jamais le client sans nouvelle.
    it.each([
      ['retard servi', { retard: { en_retard: true, jours: 2 } }],
      ['état « à régler »', { etat_carte: { niveau: 'a_regler', libelle: 'Manque un onduleur' } }],
    ])('%s : les deux lignes quand le client est sans nouvelle, la ligne à régler seule sinon', (__, extra) => {
      const { container, unmount } = render(rendu({ ...chantier, ...extra, sans_nouvelle_jours: 9 }))
      const lignes = [...container.querySelectorAll('.cte-etat')]
      expect(lignes.map((e) => e.className)).toEqual(['cte-etat cte-etat--a_regler', 'cte-etat cte-etat--a_surveiller'])
      expect(lignes[1]).toHaveTextContent(vue === 'carte' ? /Sans nouvelle, 9 jours$/ : /Client sans nouvelle depuis 9 jours$/)
      if (vue === 'carte') expect(lignes[1].title.replace('\u00a0', ' ')).toBe('Client sans nouvelle depuis 9 jours')
      unmount()
      const { container: apres } = render(rendu({ ...chantier, ...extra, sans_nouvelle_jours: null }))
      expect(apres.querySelectorAll('.cte-etat')).toHaveLength(1)
      expect(apres.querySelector('.cte-etat')).toHaveClass('cte-etat--a_regler')
    })

    it('conflit d’équipe du jour : la phrase d’Aujourd’hui, entière, au niveau « à régler »', () => {
      const libelle = documentContrat('installations', 'chantiers_aujourdhui').exemple_ligne_conflit.detail.replace(/\.$/, '')
      const { container } = render(rendu({ ...chantier, statut: 'planifie', date_pose: '2026-12-23', etat_carte: { niveau: 'a_regler', libelle } }))
      const etats = [...container.querySelectorAll('.cte-etat')]
      expect(etats.map((e) => e.textContent)).toEqual([`à régler : ${libelle}`])
      expect(etats[0]).toHaveClass('cte-etat--a_regler')
    })

    it('contrat plié : `exemple_manque` (2 articles manquent, réserves, 8 jours) dit chaque fait servi', () => {
      const { container } = render(rendu({ ...chantier, ...reponseContrat('installations', 'chantiers_liste_carte', 'exemple_manque').data }))
      const textes = [...container.querySelectorAll('.cte-etat')].map((e) => e.textContent.replaceAll('\u00a0', ' '))
      expect(textes).toEqual([expect.stringMatching(/2 articles manquent/), expect.stringMatching(/^à surveiller : \d+ réserves? ouvertes?$/), expect.stringMatching(/sans nouvelle.* 8 jours$/i)])
    })

    it('la phrase utile « tout va bien » (ACHT1512) n’est pas effacée par la ligne sans nouvelle', () => {
      const { container } = render(rendu({ ...chantier, sans_nouvelle_jours: 9, etat_carte: { niveau: 'tout_va_bien', libelle: 'Pose prévue le 23 déc.' } }))
      // la carte dit « Pose le », la ligne la phrase servie (verdict 2)
      expect([...container.querySelectorAll('.cte-etat')].map((e) => e.textContent.replaceAll('\u00a0', ' ').replace('Pose prévue', 'Pose'))).toEqual(
        ['tout va bien : Pose le 23 déc.', 'à surveiller : Client sans nouvelle depuis 9 jours'])
    })

    it('autre fait « à surveiller » servi : les deux lignes restent', () => {
      const { container } = render(rendu({ ...chantier, sans_nouvelle_jours: 9, etat_carte: { niveau: 'a_surveiller', libelle: 'Matériel en route, livraison 22 déc.' } }))
      expect(container.querySelectorAll('.cte-etat--a_surveiller')).toHaveLength(2)
    })

    it('la phrase servie dit déjà « sans nouvelle » : pas de doublon', () => {
      render(rendu({ ...chantier, sans_nouvelle_jours: 9, etat_carte: { niveau: 'a_surveiller', libelle: 'Client sans nouvelle depuis 9 jours' } }))
      expect(screen.getAllByText(phrase)).toHaveLength(1)
    })

    it.each([['clé absente', undefined], ['sous le seuil servi', null]])('%s : rien d\'ajouté', (__, sans_nouvelle_jours) => {
      const { container } = render(rendu({ ...chantier, sans_nouvelle_jours, etat_carte: { niveau: 'tout_va_bien', libelle: 'Matériel complet' } }))
      expect(screen.queryByText(phrase)).toBeNull()
      expect(container.querySelectorAll('.cte-etat')).toHaveLength(1)
    })
  })
})

// Critique du tour 5 (S5) — pastille et filtre : la même règle servie, `materiel_manquant` (chantiers à venir),
// jamais le compte de lignes de la carte (`materiel_resume.manques`, chantiers en cours compris).
describe.each([['Par étape', VueParEtape], ['Liste', ListeChantiers]])('Filtres servis · %s', (...cas) => {
  const Vue = cas[1]
  const manque = (manques) => ({ etat: manques ? 'a_commander' : 'complet', manques, libelle: 'x' })
  const items = [
    { id: 1, reference: 'CH-1', client_nom: 'Pastille seule', statut: 'planifie', materiel_manquant: true, materiel_resume: manque(0) },
    { id: 2, reference: 'CH-2', client_nom: 'Compte seul', statut: 'en_cours', materiel_manquant: false, materiel_resume: manque(2) },
    { id: 3, reference: 'CH-3', client_nom: 'En retard servi', statut: 'en_cours', materiel_manquant: false,
      retard: { en_retard: true, jours: 2 }, etat_carte: { niveau: 'a_regler', libelle: 'En retard de 2 jours' } },
  ]
  const noms = (filtre) => {
    const { container } = render(<Vue items={items} synthese={{ en_cours: 3, filtres: { tous: 3, en_retard: 1, materiel_manquant: 1, prets_a_poser: 0 } }}
      filtre={filtre} onFiltre={vi.fn()} onOpen={vi.fn()} onChangeStatus={vi.fn()} onVue={vi.fn()} />)
    return [...container.querySelectorAll('.cte-nom')].map((e) => e.textContent)
  }

  it('« Matériel manquant » suit la pastille quand les deux clés diffèrent', () => {
    expect(noms('materiel_manquant')).toEqual(['Pastille seule'])
  })

  it('« En retard » garde le chantier dont le retard est servi, dit une seule fois et en rouge', () => {
    expect(noms('en_retard')).toEqual(['En retard servi'])
    expect(screen.getByText('En retard de 2 jours').closest('.cte-etat')).toHaveClass('cte-etat--a_regler')
  })

  // Tour 5 (C5-3, C5-4) — la réserve ouverte et la reprise se disent dès que le serveur les sert.
  it.each([
    ['En retard de 2 jours, reprise dim. 27 déc.', { en_retard: true, jours: 2 }], ['En retard de 2 jours, reprise dim. 27 déc.', null], ['1 réserve ouverte', null],
  ])('phrase servie « %s » : entière, une seule fois, en rouge', (libelle, retard) => {
    const { container } = render(<Vue items={[{ ...items[2], date_pose: '2026-12-27', retard, etat_carte: { niveau: 'a_regler', libelle } }]}
      synthese={null} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    const etats = [...container.querySelectorAll('.cte-etat')]
    expect(etats.map((e) => e.textContent.replaceAll('\u00a0', ' '))).toEqual([`à régler : ${libelle}`])
    expect(etats[0]).toHaveClass('cte-etat--a_regler')
  })

  it.each([
    [1, 'Solde à encaisser', ['à surveiller : Solde à encaisser', 'à surveiller : 1 réserve ouverte']],
    [2, 'Réception à faire', ['à surveiller : Réception à faire', 'à surveiller : 2 réserves ouvertes']],
    [2, '2 réserves ouvertes', ['à surveiller : 2 réserves ouvertes']],
    [0, 'Solde à encaisser', ['à surveiller : Solde à encaisser']], [null, 'Solde à encaisser', ['à surveiller : Solde à encaisser']],
  ])('%s réserve(s) ouverte(s), « %s » : seconde ligne, l’argent reste en tête (tour 6, C5-3)', (reserves_ouvertes, libelle, attendu) => {
    const { container } = render(<Vue items={[{ ...items[2], retard: null, sans_nouvelle_jours: null, reserves_ouvertes, etat_carte: { niveau: 'a_surveiller', libelle } }]}
      synthese={null} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    expect([...container.querySelectorAll('.cte-etat')].map((e) => e.textContent.replaceAll('\u00a0', ' '))).toEqual(attendu)
  })

  it.each([[['Client à confirmer'], '+ 1 autre'], [['Client à confirmer', 'Date de pose à fixer'], '+ 2 autres']])(
    'manques servis en plus %j : « %s », tous nommés (tour 6, C6-2)', (autres, compte) => {
      const { container } = render(<Vue items={[{ ...items[2], retard: null, sans_nouvelle_jours: null, etat_carte: { niveau: 'a_surveiller', libelle: 'Dossier réseau à renseigner', autres } }]}
        synthese={null} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
      const etat = container.querySelector('.cte-etat')
      expect(etat.querySelector('.cte-autres').textContent.replaceAll('\u00a0', ' ')).toBe(compte)
      expect(etat).toHaveAttribute('title', ['Dossier réseau à renseigner', ...autres].join(' ; '))
      for (const a of autres) expect(etat).toHaveTextContent(a)
    })

  it.each([
    ['planifie', null, 'Dossier réseau à renseigner', true], ['planifie', '2026-12-28', 'Dossier réseau à renseigner', false],
    ['planifie', undefined, 'Dossier réseau à renseigner', false], ['signe', null, 'Acompte attendu', false],
    ['planifie', null, 'Acompte reçu, date de pose à fixer', false],
  ])('%s, date servie %s, « %s » : « date à fixer » en seconde ligne = %s (tour 7, C6-2)', (statut, date_pose, libelle, dite) => {
    const { container } = render(<Vue items={[{ ...items[2], statut, date_pose, date_pose_prevue: null, retard: null, sans_nouvelle_jours: null, reserves_ouvertes: 0, etat_carte: { niveau: 'a_surveiller', libelle } }]}
      synthese={null} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    const lignes = [...container.querySelectorAll('.cte-etat')].map((e) => e.textContent)
    expect(lignes.slice(1)).toEqual(dite ? ['à surveiller : Date de pose à fixer'] : [])
  })

  it('une pose commencée se dit avec les mots du serveur, jamais « prévue » ajouté ici', () => {
    render(<Vue items={[{ ...items[2], retard: null, date_pose: '2026-12-21', etat_carte: { niveau: 'tout_va_bien', libelle: 'Pose commencée' } }]}
      synthese={null} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    expect(screen.getByText('Pose commencée')).toBeInTheDocument()
    expect(screen.queryByText(/prévue/)).toBeNull()
  })
})

// Verdict 1 du lot 3 (relecteur neuf) — un test par écart fermé à l'écran.
describe('Tous les chantiers · verdict 1', () => {
  const c = (id, statut, extra) => ({ id, reference: `CH-${id}`, client_nom: `Client ${id}`, statut, ...extra })
  const etape = (items, props) => render(<VueParEtape items={items} synthese={{ en_cours: 13 }} onOpen={vi.fn()} onChangeStatus={vi.fn()} onVue={vi.fn()} {...props} />)
  const liste = (items) => render(<ListeChantiers items={items} synthese={{ en_cours: 13 }} onOpen={vi.fn()} onVue={vi.fn()} />)

  it('G2 — Entrée ouvre la fiche sans saisir la carte ; Espace la saisit, et le mode d’emploi le dit', async () => {
    const onOpen = vi.fn()
    const { container } = etape([c(1, 'signe')], { onOpen })
    const carte = container.querySelector('.cte-ouvrir')
    expect(document.getElementById(carte.getAttribute('aria-describedby'))).toHaveTextContent(/^Entrée ouvre la fiche\..*Espace pour la saisir/)
    carte.focus()
    expect(fireEvent.keyDown(carte, { key: 'Enter', code: 'Enter' })).toBe(true) // non retenue : le bouton natif clique
    expect(container.querySelector('.cte-ouvrir--source')).toBeNull()
    fireEvent.click(carte)
    expect(onOpen).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(carte, { key: ' ', code: 'Space' })
    await vi.waitFor(() => expect(container.querySelector('.cte-ouvrir--source')).not.toBeNull())
  })

  it('G3 — le titre filtré réserve la largeur du titre plein ; le message vide est dans le corps', () => {
    etape([], { restreint: true })
    const titre = screen.getByRole('heading', { level: 1 })
    expect(titre).toHaveTextContent('0 affiché sur 13')
    expect(titre).toHaveAttribute('data-gabarit', '13 chantiers en cours')
    expect(screen.getByText(/Aucun chantier en cours ne correspond/).parentElement).toHaveClass('cte-corps')
  })

  it.each([
    ['signe', { etat: 'complet', manques: 0, libelle: '5 / 5' }, 'Matériel en stock'],
    ['signe', { etat: 'a_commander', manques: 2, libelle: '3 / 5' }, 'Matériel à commander'],
    ['planifie', { etat: 'complet', manques: 0, libelle: '6 / 6' }, 'Matériel complet'],
    ['planifie', { etat: 'complet', manques: 0, libelle: '14 / 14' }, 'Matériel 14 / 14', '2026-12-23'],
    ['en_cours', { etat: 'complet', manques: 0, libelle: '14 / 14' }, 'Matériel complet', '2026-12-23'],
    ['planifie', { etat: 'a_commander', manques: 2, libelle: '4 / 6' }, 'Manque 2'],
  ])('E7 — matériel d’un chantier %s (%o) : « %s »', (statut, materiel_resume, attendu, date_pose = null) => {
    const { container } = etape([c(1, statut, { materiel_resume, date_pose })])
    expect(container.querySelector('.cte-pied > span')).toHaveTextContent(new RegExp(`^${attendu}$`))
    expect(container.querySelector('.cte-pied > span strong')?.className ?? '').toBe({ complet: statut === 'signe' ? '' : 'cte-ok', a_commander: statut === 'signe' ? '' : 'cte-refus' }[materiel_resume.etat])
  })

  // Passe 3 — l'article demandé depuis le chantier passe devant « complet » ; posé, il se tait.
  it.each([
    ['en_cours', [{ designation: 'Crochet de toit', quantite: '3.00' }], 'Crochets 3 demandés'],
    ['en_cours', [{ designation: 'Batterie 5 kWh', quantite: 1 }], 'Batterie 1 demandée'],
    ['en_cours', [{ designation: 'Câble solaire (au mètre)', quantite: 20 }], 'Câble 20 m demandés'],
    ['en_cours', [{ designation: 'Crochet', quantite: 3 }, { designation: 'Rail', quantite: 2 }], '2 articles demandés'],
    ['en_cours', [], 'Matériel complet'],
    ['installe', [{ designation: 'Crochet de toit', quantite: 3 }], 'Matériel complet'],
  ])('demande du chantier, %s %o : « %s »', (statut, demande_terrain, attendu) => {
    for (const vue of [etape, liste]) {
      const { container, unmount } = vue([c(1, statut, { demande_terrain, materiel_resume: { etat: 'complet', manques: 0, libelle: '14 / 14' } })])
      expect(container.textContent.replaceAll('\u00a0', ' ')).toContain(attendu)
      unmount()
    }
  })

  it('« à commander » reste gris, jamais en gras (maquette)', () => {
    const { container } = etape([c(1, 'signe', { materiel_resume: { etat: 'a_commander', manques: 0, libelle: 'à commander' } })])
    expect(container.querySelector('.cte-pied > span').textContent).toBe('Matériel à commander')
    expect(container.querySelector('.cte-pied > span strong')).toBeNull()
  })

  it('« Matériel à commander » et la pastille tiennent sur une ligne dans une carte de 153 px', () => {
    const feuille = document.head.appendChild(document.createElement('style'))
    try {
      feuille.textContent = readFileSync('src/styles/chantiers/63-tous-les-chantiers.css', 'utf8')
      const { container } = etape([c(1, 'signe', { materiel_resume: { etat: 'a_commander', manques: 2, libelle: '3 / 5' } })])
      container.classList.add('chantiers-v2')
      // Mesuré au navigateur : 122 px de texte, 24 px de pastille ; il reste 7 px pour l'écart.
      const { gap } = getComputedStyle(container.querySelector('.cte-pied'))
      expect(gap.endsWith('px')).toBe(true)
      expect(parseFloat(gap)).toBeLessThanOrEqual(153 - 122 - 24)
    } finally { feuille.remove() }
  })

  it.each([['Industriel / Commercial', 'Industrie'], ['commercial', 'Commerce'], ['Agricole (pompage)', 'Pompage agricole'], ['Résidentiel', 'Résidentiel'], ['ombrière', 'Ombrière']])(
    '« %s » servi se lit « %s » (maquette) ; la puissance reste sur la ligne du type', (type, dit) => {
    const { container } = etape([c(1, 'signe', { type_installation_display: type, puissance_kwc: 16 })])
    expect(container.querySelector('.cte-type').textContent.replaceAll('\u00a0', ' ')).toBe(`${dit} · 16 kWc`)
  })

  it('« Prêt à poser, date à fixer » : les mots et l’anneau doré de la maquette', () => {
    const { container } = etape([c(1, 'planifie', { date_pose: null, etat_carte: { niveau: 'tout_va_bien', libelle: 'Acompte reçu, matériel complet : date de pose à fixer' } })])
    const [ligne, ...reste] = container.querySelectorAll('.cte-etat')
    expect(ligne).toHaveClass('cte-etat--a_surveiller')
    expect(ligne.querySelector('.cte-etat-texte').textContent).toBe('Prêt à poser, date à fixer')
    expect(reste).toHaveLength(0)
  })

  it.each([[7.5, 'Pompage agricole · 7,5 CV'], [null, 'Pompage agricole']])('ACHT1949 — pompage à %s CV : le CV de la pompe ou aucun chiffre, sur les deux vues et l’ancien Kanban', (cv, dit) => {
    const pompage = c(1, 'signe', { type_installation: 'agricole', type_installation_display: 'Agricole (pompage)', puissance_installee_kwc: '8.80', pompe_cv: cv })
    for (const vue of [etape, liste]) {
      const { container, unmount } = vue([pompage])
      expect(container.querySelector('.cte-type').textContent.replaceAll('\u00a0', ' ')).toBe(dit)
      expect(container.textContent).not.toContain('kWc')
      unmount()
    }
    const { container } = render(<KanbanView items={[pompage]} onOpen={vi.fn()} onChangeStatus={vi.fn()} />)
    expect(container.textContent).not.toContain('kWc')
    expect(container.textContent.includes('CV')).toBe(cv != null)
  })

  it.each([
    ['Centrale solaire au sol', 'Mohammedia · 120 kWc', 'Centrale solaire au sol'], ['Résidentiel', 'Mohammedia', 'Résidentiel · 120 kWc'],
  ])('C7-2 (tour 8) — « %s » : jamais coupé, jamais deux lignes ; la puissance d’un type long suit la ville', (type, ville, ligne) => {
    const { container } = etape([c(1, 'signe', { ville: 'Mohammedia', type_installation_display: type, puissance_kwc: 120 })])
    expect(['.cte-ville', '.cte-type'].map((q) => container.querySelector(q).textContent.replaceAll('\u00a0', ' '))).toEqual([ville, ligne])
  })

  it.each([['par étape', (i, p) => etape(i, p)], ['liste', (i, p) => render(<ListeChantiers items={i} onOpen={vi.fn()} onVue={vi.fn()} {...p} />)]])(
    '« Prêts à poser », %s : complet sans date compte, comme à l’accueil ; un chantier servi deux fois compte une fois', (_, vue) => {
      const servi = (...ids) => ({ nombre: ids.length, chantiers: ids.map((installation_id) => ({ installation_id })) })
      const items = [1, 2, 3].map((id) => c(id, 'planifie', { client_nom: `Client ${id}` }))
      const synthese = { en_cours: 3, filtres: { tous: 3, prets_a_poser: 0 }, prets_a_poser: servi(), prets_a_dater: servi(1, 2) }
      const { unmount } = vue(items, { synthese })
      const pilule = screen.getByRole('button', { name: /^Prêts à poser/ })
      expect(pilule).toHaveTextContent(/2$/)
      fireEvent.click(pilule)
      expect([1, 2, 3].filter((id) => screen.queryByText(`Client ${id}`))).toEqual([1, 2])
      unmount()
      vue(items, { synthese: { ...synthese, prets_a_poser: servi(1), prets_a_dater: servi(1, 2) } })
      expect(screen.getByRole('button', { name: /^Prêts à poser/ })).toHaveTextContent(/2$/)
    })

  it.each([
    ['Pose prévue le 28 déc., à confirmer avec le client, dossier réseau à renseigner', 'a_surveiller', ['Pose lun. 28 déc., client à confirmer', 'Dossier réseau à renseigner']],
    ['Acompte reçu, matériel complet : date de pose à fixer, dossier réseau à renseigner', 'a_surveiller', ['Matériel complet, date de pose à fixer', 'Dossier réseau à renseigner']],
    ['Pose prévue le 28 déc., dossier réseau non approuvé', 'a_surveiller', ['Pose lun. 28 déc.', 'Dossier réseau non approuvé']],
    ['Pose prévue le 28 déc., dossier réseau refusé', 'a_surveiller', ['Pose lun. 28 déc.', 'Dossier réseau refusé']],
    ['Dossier réseau à renseigner', 'a_surveiller', ['Dossier réseau à renseigner']],
  ])('C8-2 (tour 8) — « %s » : le dossier réseau a sa ligne, rien n’est coupé', (libelle, niveau, attendu) => {
    const { container } = etape([c(1, 'planifie', { date_pose: '2026-12-28', etat_carte: { niveau, libelle } })])
    expect([...container.querySelectorAll('.cte-etat-texte')].map((e) => e.textContent.replaceAll('\u00a0', ' '))).toEqual(attendu)
    expect(container.querySelector('.cte-etat')).toHaveAttribute('title', libelle)
  })

  it.each([['Maison Opposée', { sans_nouvelle_jours: null }, false], ['Maison Sans Nouvelle', { sans_nouvelle_jours: 9 }, true]])(
    'D-CHL5-5 — carte de « %s » : ni appel ni WhatsApp, ils vivent sur la fiche ; « sans nouvelle » reste dit', (client_nom, extra, relance) => {
      const { container } = etape([c(1, 'planifie', { client_nom, client_telephone: '+212600000000', etat_carte: { niveau: 'a_surveiller', libelle: 'Acompte reçu' }, ...extra })])
      expect(screen.getByText(client_nom)).toBeInTheDocument()
      expect(container.querySelectorAll('a[href^="tel:"], a[href*="wa.me"]')).toHaveLength(0)
      expect(screen.queryByRole('button', { name: /appeler|whatsapp/i })).toBeNull()
      expect(/sans nouvelle depuis/.test(container.textContent)).toBe(relance)
    })

  it('C5-4 — chantier en retard : le jour de reprise servi se lit entier, avec son jour de semaine', () => {
    const { container } = etape([c(1, 'en_cours', { date_pose: '2026-12-27', retard: { en_retard: true, jours: 2 }, etat_carte: { niveau: 'a_regler', libelle: 'En retard de 2 jours, reprise le 27 déc.' } })])
    expect([...container.querySelectorAll('.cte-etat-texte')].map((e) => e.textContent.replaceAll('\u00a0', ' '))).toEqual(['En retard de 2 jours, reprise dim. 27 déc.'])
  })

  it('E11 — « Équipe à choisir » avant la pose, « Équipe non renseignée » après', () => {
    etape([c(1, 'planifie'), c(2, 'receptionne')])
    expect(screen.getAllByRole('img').map((i) => i.getAttribute('aria-label'))).toEqual(['Équipe à choisir', 'Équipe non renseignée'])
    expect(screen.getByLabelText('Équipe non renseignée')).toHaveClass('cte-equipe--vide') // verdict 3 (A6)
  })

  it('E12 — la Liste a ses en-têtes et ne dit la date de pose qu’une fois', () => {
    const { container } = liste([
      c(1, 'planifie', { date_pose: '2027-03-12', etat_carte: { niveau: 'a_surveiller', libelle: 'Pose prévue le 12 mars, équipe à choisir' } }),
      c(2, 'planifie', { date_pose: '2027-03-13', etat_carte: { niveau: 'a_regler', libelle: '2 articles manquent pour la pose du 13 mars' } }),
      c(3, 'en_cours', { date_pose: '2027-03-14', etat_carte: { niveau: 'tout_va_bien', libelle: 'Pose en cours, prochaine journée le 15 mars' } }),
    ])
    expect([...container.querySelectorAll('.cte-ligne-tete > span')].map((s) => s.textContent))
      .toEqual(['Client', 'Type et puissance', 'Étape', 'État', 'Pose', 'Matériel', 'Équipe'])
    const lignes = [...container.querySelectorAll('.cte-ligne')].map((l) => l.textContent)
    expect(lignes[0]).toContain('Pose prévue, équipe à choisir')
    expect(lignes[0].split('12 mars')).toHaveLength(2)
    expect(lignes[1]).toContain('2 articles manquent pour la pose')
    expect(lignes[1].split('13 mars')).toHaveLength(2)
    expect(lignes[2]).toContain('prochaine journée le 15\u00a0mars')
  })
})

describe('Tous les chantiers · verdict 2', () => {
  const c = (id, statut, extra) => ({ id, reference: `CH-${id}`, statut, client_nom: `Client ${id}`, ...extra })
  const etat = (libelle, niveau = 'a_surveiller') => ({ etat_carte: { niveau, libelle } })
  const etape = (items, props) => render(<VueParEtape items={items} onOpen={vi.fn()} onChangeStatus={vi.fn()} {...props} />)
  const phrases = (container) => [...container.querySelectorAll('.cte-etat-texte')].map((e) => e.textContent.replaceAll('\u00a0', ' '))

  it.each([
    ['Pose prévue le 24 déc., acompte non reçu', { date_pose: '2026-12-24' }, 'Pose jeu. 24 déc., acompte non reçu'],
    ['Pose prévue le 24 déc., à confirmer avec le client', { date_pose: '2026-12-24' }, 'Pose jeu. 24 déc., client à confirmer'],
    ['2 articles manquent pour la pose du 26 déc.', { date_pose: '2026-12-26' }, '2 articles manquent pour sam. 26 déc.'],
    ['Matériel en route, livraison 27 déc.', { livraison_prevue: '2026-12-27' }, 'Matériel en route, livraison dim. 27 déc.'],
    ['Pose en cours, prochaine journée le 27 déc.', { date_pose: '2026-12-24' }, 'Pose en cours, suite le 27 déc.'],
    ['Installé depuis 8 jours, réception pas encore faite', {}, 'Réception à faire, posé il y a 8 jours'],
    ['Pose prévue le 26 déc., acompte non reçu, 2 articles manquent', { date_pose: '2026-12-26' }, '2 articles manquent, acompte non reçu, pose sam. 26 déc.'],
    ['Pose prévue le 26 déc., acompte non reçu, 1 article manque', {}, '1 article manque, acompte non reçu, pose le 26 déc.'],
    ['Pose en cours, prochaine journée le 27 déc., 2 articles manquent', { date_pose: '2026-12-27' }, '2 articles manquent pour dim. 27 déc.'],
    ['Pose jour 2 sur 4, matériel en route, livraison 27 déc.', {}, 'Pose jour 2 sur 4, matériel en route'],
    ['Acompte reçu, matériel en route, livraison 27 déc. : date de pose à fixer', {}, 'Matériel en route, date de pose à fixer'],
    ['Pose prévue le 24 déc., le client propose plutôt le 28 déc.', { date_pose: '2026-12-24' }, 'Le client propose plutôt le 28 déc.'],
    ['Une phrase que l’écran ne connaît pas', {}, 'Une phrase que l’écran ne connaît pas'],
  ])('carte : « %s » tient en deux lignes, entière au survol', (servie, dates, montree) => {
    const { container } = etape([c(1, 'planifie', { ...etat(servie), ...dates })])
    expect(phrases(container)).toEqual([montree])
    expect(container.querySelector('.cte-etat')).toHaveAttribute('title', servie)
    // une date ne se coupe pas : aucun espace sécable autour de son nombre
    expect(container.querySelector('.cte-etat-texte').textContent).not.toMatch(/\d (?:déc\.|mars)|\. \d/)
  })

  it('« Pose jour 2 sur 4 » nomme l’équipe servie, sans doubler le mot « Équipe »', () => {
    const pose = etat('Pose jour 2 sur 4', 'tout_va_bien')
    const { container } = etape([c(1, 'en_cours', { ...pose, equipe_nom: 'Équipe Hamza', equipe_initiale: 'H' }),
      c(2, 'en_cours', { ...pose, equipe_nom: 'Karim', equipe_initiale: 'K' }), c(3, 'en_cours', pose)])
    expect(phrases(container)).toEqual(['Pose jour 2 sur 4 · Équipe Hamza', 'Pose jour 2 sur 4 · Équipe Karim', 'Pose jour 2 sur 4'])
  })

  it('montant de colonne : milliers séparés par un espace visible ; gardé sous une recherche, avec sa portée', () => {
    const synthese = { en_cours: 1, par_etape: [{ cle: 'receptionne', nombre: 2, a_encaisser_ttc: '82320.00' }] }
    const sous = (container) => container.querySelector('#cte-col-receptionne .cte-col-sous')
    const plein = etape([], { synthese })
    expect(sous(plein.container).textContent).toBe('82\u00a0320 DH à encaisser')
    cleanup()
    const cherche = etape([], { synthese, restreint: true })
    expect(sous(cherche.container).textContent).toBe('82\u00a0320 DH dus sur l’étape')
    expect(sous(cherche.container)).toHaveAttribute('title', expect.stringContaining('toute l’étape'))
  })

  it('D3 — carte non modifiable : un bouton simple, jamais dit désactivé, qui ouvre la fiche', () => {
    const onOpen = vi.fn()
    const { container } = etape([c(1, 'signe', { peut_modifier: false })], { onOpen })
    const carte = container.querySelector('.cte-ouvrir')
    expect(carte).not.toHaveAttribute('aria-disabled')
    expect(carte).not.toHaveAttribute('aria-roledescription')
    fireEvent.click(carte)
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  // Un dépôt joué par les fonctions que l'écran confie à dnd-kit : ce que le lecteur d'écran entend.
  const deposer = (inst, vers) => {
    const e = { active: { id: inst.id, data: { current: { inst } } }, over: { id: vers } }
    const { onDragOver, onDragEnd } = glisse.dnd.accessibility.announcements
    const dit = [onDragOver(e), onDragEnd(e)]
    act(() => glisse.dnd.onDragEnd(e))
    return dit
  }
  it.each([
    ['refusé par le serveur', 'Client 1 reste à l’étape « Signé » : acompte non reçu', /reste à l’étape « Signé »/],
    ['annulé à la confirmation', undefined, /^Client 1 reste à « Signé »\.$/],
    ['enregistré', null, /^Client 1 est passé à « Matériel commandé »\.$/],
  ])('D2 — dépôt %s : aucun déplacement annoncé avant la réponse', async (_, reponse, issue) => {
    const chantier = c(1, 'signe')
    etape([chantier], { onChangeStatus: vi.fn(() => Promise.resolve(reponse)) })
    const dit = deposer(chantier, 'materiel_commande')
    expect(dit).toEqual(['Carte Client 1 au-dessus de la colonne Matériel commandé.',
      'Carte Client 1 : passage à « Matériel commandé » en cours d\'enregistrement.'])
    await vi.waitFor(() => expect(screen.getAllByRole('status').some((s) => issue.test(s.textContent))).toBe(true))
  })

  it('D2 — dépôt refusé d’avance : le survol le dit, le dépôt donne la raison, rien n’est envoyé', () => {
    const chantier = c(1, 'signe')
    const onChangeStatus = vi.fn()
    etape([chantier], { onChangeStatus })
    const dit = deposer(chantier, 'installe')
    expect(dit[0]).toBe('Carte Client 1 au-dessus de la colonne Installé, dépôt impossible.')
    expect(dit[1]).toBe("Client 1 reste à « Signé » : un chantier ne peut avancer ou reculer que d'une étape à la fois.")
    expect(onChangeStatus).not.toHaveBeenCalled()
  })

  it('A9 — la carte s’annonce en français, jamais « draggable »', () => {
    const { container } = etape([c(1, 'signe')])
    expect(container.querySelector('.cte-ouvrir')).toHaveAttribute('aria-roledescription', 'carte à déplacer')
  })
})

describe('VueParEtape au téléphone', () => {
  const POSE = { id: 1, reference: 'CH-1', client_nom: 'Usine Atlas', statut: 'en_cours' }
  const monter = (props) => render(<MemoryRouter><VueParEtape onOpen={vi.fn()} onChangeStatus={vi.fn()} {...props} /></MemoryRouter>)
  // Chaque colonne à 200 px de la précédente : jsdom ne met rien en page.
  const poser = () => vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
    const i = this.classList.contains('cte-col') ? [...this.parentElement.children].indexOf(this) : 0
    return { left: i * 200, right: 0, top: 0, bottom: 0, width: 0, height: 0 }
  })
  beforeEach(() => useEstTelephone.mockReturnValue(true))
  afterEach(() => { vi.restoreAllMocks(); useEstTelephone.mockReturnValue(false) })

  it('s’ouvre sur la première étape qui a un chantier ; au bureau, rien ne bouge', () => {
    poser()
    const { container } = monter({ items: [POSE] })
    const board = container.querySelector('.cte-board')
    const rang = [...board.children].indexOf(container.querySelector('#cte-col-en_cours'))
    expect(rang).toBeGreaterThan(0)
    expect(board.scrollLeft).toBe(rang * 200)
    cleanup()
    useEstTelephone.mockReturnValue(false)
    expect(monter({ items: [POSE] }).container.querySelector('.cte-board').scrollLeft).toBe(0)
  })

  it('rien de confié : la phrase, une seule fois', () => {
    const texte = 'Aucun chantier ne vous est confié pour le moment.'
    monter({ items: [], aucun: texte, restreint: true })
    expect(screen.getAllByRole('status').filter((e) => e.textContent.startsWith('Aucun chantier'))).toHaveLength(1)
    expect(screen.getByText(texte)).toBeInTheDocument()
  })
})

const choix = (users, value) => render(
  <Select value={value}>
    <SelectTrigger aria-label="Technicien"><SelectValue /></SelectTrigger>
    <SelectContent><ItemsUtilisateurs users={users} /></SelectContent>
  </Select>,
)

/* « rev_solo » — les listes de choix montrent la personne (`nom` servi par
   crm/assignable-users), jamais son identifiant de connexion. */
describe('ItemsUtilisateurs — nom de la personne, jamais l’identifiant', () => {
  it('le nom servi est affiché', () => {
    choix([{ id: 7, username: 'rev_solo', nom: 'Salma Idrissi' }], '7')
    expect(screen.getByRole('combobox')).toHaveTextContent('Salma Idrissi')
    expect(screen.getByRole('combobox')).not.toHaveTextContent('rev_solo')
  })

  it('sans nom servi : libellé neutre, toujours pas l’identifiant', () => {
    choix([{ id: 7, username: 'rev_solo' }], '7')
    expect(screen.getByRole('combobox')).toHaveTextContent('un membre de l\'équipe')
  })

  it('contrat : chaque ligne servie porte `nom`', () => {
    for (const u of [exempleContrat('crm', 'assignable_users')].flat()) expect(u.nom).toBeTruthy()
  })
})

describe('réaffectation d’un technicien : le nom, jamais l’identifiant de connexion (D-CHL5-25)', () => {
  const sami = reponseContrat('crm', 'assignable_users').data
  it.each([['nom servi', sami, sami.nom], ['aucun nom servi', { id: 7, username: 'compte.sept' }, 'un membre de l\'équipe']])('%s', (_, user, attendu) => {
    render(<SelectReaffectation valeur={user.id} users={[user]} label="Technicien" onChange={vi.fn()} />)
    expect(screen.getByRole('combobox', { name: 'Technicien' })).toHaveTextContent(attendu)
    expect(document.body).not.toHaveTextContent(user.username)
  })
})
