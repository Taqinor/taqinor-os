// Nouveau fichier car : composant neuf
import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import PretAPoser from './PretAPoser'

/* ACHT1202 — la carte rend chaque point SERVI (coche, libellé, valeur) et le
   compteur servi ; aucun point ni nombre n'est écrit en dur ici : tout vient
   des variantes du contrat chantier_pret_a_poser.json. */
const exemple = reponseContrat('installations', 'chantier_pret_a_poser').data.pret_a_poser
const technicien = reponseContrat('installations', 'chantier_pret_a_poser', 'exemple_technicien_sans_ventes').data.pret_a_poser
const vide = reponseContrat('installations', 'chantier_pret_a_poser', 'exemple_vide').data.pret_a_poser

const lignes = () => screen.getAllByRole('listitem')
const compteur = (container) => container.querySelector('.ch-carte__compteur')?.textContent

describe('ACHT1202 — PretAPoser', () => {
  it('compteur = points vrais sur total servi, un point par ligne servie', () => {
    const { container } = render(<PretAPoser pretAPoser={exemple} />)
    expect(compteur(container)).toBe(`${exemple.nombre_ok} sur ${exemple.total}`)
    expect(lignes()).toHaveLength(exemple.points.length)
    exemple.points.forEach((p, i) => {
      const ligne = lignes()[i]
      expect(within(ligne).getByText(p.libelle)).toBeInTheDocument()
      expect(within(ligne).getByRole('img', { name: 'fait' })).toBeInTheDocument()
    })
    expect(screen.queryByText('Le client a confirmé')).toBeNull()
  })

  it('valeurs servies affichées ; montant décimal formaté en DH', () => {
    render(<PretAPoser pretAPoser={exemple} />)
    const acompte = lignes()[exemple.points.findIndex((p) => p.cle === 'acompte')]
    expect(acompte.textContent).toMatch(/18[\u00a0\u202f]600 DH/)
    exemple.points.filter((p) => !/^\d+(\.\d+)?$/.test(p.valeur)).forEach((p) => {
      expect(screen.getByText(p.valeur)).toBeInTheDocument()
    })
  })

  it('valeur nulle sur un point fait (technicien) : aucun montant affiché', () => {
    render(<PretAPoser pretAPoser={technicien} />)
    const acompte = lignes()[technicien.points.findIndex((p) => p.cle === 'acompte')]
    expect(acompte.textContent).toBe(technicien.points.find((p) => p.cle === 'acompte').libelle)
    expect(screen.queryByText(/DH/)).toBeNull()
  })

  it('points à faire sans valeur : rond « à faire » et le mot « en attente »', () => {
    const { container } = render(<PretAPoser pretAPoser={vide} />)
    expect(compteur(container)).toBe(`${vide.nombre_ok} sur ${vide.total}`)
    expect(screen.getAllByRole('img', { name: 'à faire' })).toHaveLength(vide.points.length)
    expect(screen.getAllByText('en attente')).toHaveLength(vide.points.length)
    expect(screen.queryByText('0')).toBeNull()
  })

  it('N points quelconques : un point faux servi avec sa valeur, compteur servi', () => {
    const servi = {
      ...exemple,
      ok: false,
      nombre_ok: exemple.nombre_ok - 1,
      points: exemple.points.map((p, i) => (i === 1 ? { ...p, ok: false, valeur: '12 / 14' } : p)),
    }
    const { container } = render(<PretAPoser pretAPoser={servi} />)
    expect(compteur(container)).toBe(`${servi.nombre_ok} sur ${servi.total}`)
    const faux = lignes()[1]
    expect(within(faux).getByRole('img', { name: 'à faire' })).toBeInTheDocument()
    expect(within(faux).getByText('12 / 14')).toBeInTheDocument()
    const reduit = { ...exemple, nombre_ok: undefined, total: undefined, points: exemple.points.slice(0, 2) }
    const second = render(<PretAPoser pretAPoser={reduit} />)
    expect(compteur(second.container)).toBe('2 sur 2')
  })

  // ACHT1401 écart 2 — pas des lignes : 27 px dans la maquette (coche de 18 px
  // + écart de 9 px). La ligne ne doit pas hériter de l'interligne 1.5 de la
  // page (21 px, d'où 30 px mesurés au lot 2) : interligne explicite de 18 px.
  it('pas de 27 px : interligne de 18 px sur la liste, écart de 9 px', () => {
    render(<PretAPoser pretAPoser={exemple} />)
    const liste = screen.getByRole('list')
    expect(liste.style.lineHeight).toBe('18px')
    expect(liste.style.gap).toBe('9px')
    expect(parseInt(liste.style.lineHeight, 10) + parseInt(liste.style.gap, 10)).toBe(27)
    expect(within(lignes()[0]).getByRole('img', { name: 'fait' }).getAttribute('height')).toBe('18')
  })
})

/* ACHT1902 — exemples de chantier_confirmation_date_pose.json. */
const A_CONFIRMER = exempleContrat('installations', 'chantier_confirmation_date_pose', 'exemple_a_confirmer')
const CONFIRMEE = exempleContrat('installations', 'chantier_confirmation_date_pose')

describe('ACHT1902 — « Le client a confirmé »', () => {
  const geste = () => screen.queryByRole('button', { name: /confirmé au téléphone/ })

  it('à confirmer : cinquième ligne « en attente », compteur 4 sur 5, geste offert à qui peut', async () => {
    const onConfirmer = vi.fn()
    const { container } = render(<PretAPoser pretAPoser={exemple} confirmation={A_CONFIRMER} onConfirmer={onConfirmer} />)
    expect(compteur(container)).toBe(`${exemple.nombre_ok} sur ${exemple.total + 1}`)
    const derniere = lignes().at(-1)
    expect(within(derniere).getByText('Le client a confirmé')).toBeInTheDocument()
    expect(within(derniere).getByText('en attente')).toBeInTheDocument()
    geste().click()
    expect(onConfirmer).toHaveBeenCalledTimes(1)
  })

  it('sans le droit (technicien) : la ligne, sans geste', () => {
    render(<PretAPoser pretAPoser={exemple} confirmation={{ ...A_CONFIRMER, peut_confirmer: false }} onConfirmer={() => {}} />)
    expect(screen.getByText('Le client a confirmé')).toBeInTheDocument()
    expect(geste()).toBeNull()
  })

  it('confirmée : ligne faite, dite « au téléphone · 19 déc. », plus de geste', () => {
    const { container } = render(<PretAPoser pretAPoser={exemple} confirmation={CONFIRMEE} onConfirmer={() => {}} />)
    expect(compteur(container)).toBe(`${exemple.nombre_ok + 1} sur ${exemple.total + 1}`)
    expect(within(lignes().at(-1)).getByRole('img', { name: 'fait' })).toBeInTheDocument()
    expect(screen.getByText('au téléphone · 19 déc.')).toBeInTheDocument()
    expect(geste()).toBeNull()
  })

  it('autre date proposée : la date du client est dite', () => {
    render(<PretAPoser pretAPoser={exemple} confirmation={exempleContrat('installations', 'chantier_confirmation_date_pose', 'exemple_autre_date')} />)
    expect(screen.getByText('propose le 28 déc.')).toBeInTheDocument()
  })

  it('sans objet, non lue, ou point déjà servi : rien d’ajouté ni de doublé', () => {
    const { container, rerender } = render(<PretAPoser pretAPoser={exemple} confirmation={exempleContrat('installations', 'chantier_confirmation_date_pose', 'exemple_sans_objet')} />)
    expect(lignes()).toHaveLength(exemple.points.length)
    rerender(<PretAPoser pretAPoser={exemple} confirmation={null} />)
    expect(lignes()).toHaveLength(exemple.points.length)
    const servi = { ...exemple, total: 5, points: [...exemple.points, { cle: 'x', ok: false, libelle: 'Le client a confirmé', valeur: null }] }
    rerender(<PretAPoser pretAPoser={servi} confirmation={A_CONFIRMER} />)
    expect(screen.getAllByText('Le client a confirmé')).toHaveLength(1)
    expect(compteur(container)).toBe(`${exemple.nombre_ok} sur 5`)
  })
})

describe('PretAPoser — point final d’une valeur texte', () => {
  const rendre = (valeur) => {
    render(<PretAPoser pretAPoser={{ ...exemple, points: [{ ...exemple.points[1], valeur }] }} />)
    return lignes()[0].textContent.slice(exemple.points[1].libelle.length)
  }

  it('un seul point final est retiré', () => {
    expect(rendre('Non concerné.')).toBe('Non concerné')
  })

  it.each([['28 déc. · Équipe Hamza', '28 déc. · Hamza'], ['28 déc. · Équipe 2', '28 déc. · Équipe 2'],
    ['28 déc. · équipe à choisir', '28 déc. · équipe à choisir']])('date et équipe : « %s » se lit « %s »', (servi, lu) => {
    expect(rendre(servi)).toBe(lu)
  })

  it.each(['janv.', 'févr.', 'avr.', 'juil.', 'sept.', 'oct.', 'nov.', 'déc.'])(
    'l’abréviation « %s » en fin de valeur garde son point', (mois) => {
      expect(rendre(`23 ${mois}`)).toBe(`23 ${mois}`)
    })

  // T10-1 — le point servi est lu tel quel, jamais rejugé ; le compteur est celui du serveur.
  it.each([
    ['dossier dit « Non concerné »', 'dossier_82_21', { ok: true, valeur: 'Non concerné' }, 'fait', 'Non concerné'],
    ['dossier resté par défaut', 'dossier_82_21', { ok: false, valeur: 'à renseigner' }, 'à faire', 'à renseigner'],
    ['liste vide', 'materiel', { ok: false, libelle: 'Liste du matériel', valeur: 'à renseigner' }, 'à faire', 'Liste du matériel'],
  ])('%s', (_cas, cle, servi, etat, texte) => {
    const points = exemple.points.map((p) => ({ ...p, ok: true, ...(p.cle === cle ? servi : null) }))
    const nombre_ok = points.filter((p) => p.ok).length
    const { container } = render(<PretAPoser pretAPoser={{ ...exemple, points, nombre_ok }} />)
    const ligne = container.querySelector(`[data-cle="${cle}"]`)
    expect(within(ligne).getByRole('img', { name: etat })).toBeInTheDocument()
    expect(ligne).toHaveTextContent(texte)
    expect(compteur(container)).toBe(`${nombre_ok} sur ${exemple.total}`)
    expect(within(container).queryAllByRole('img', { name: 'à faire' })).toHaveLength(etat === 'fait' ? 0 : 1)
  })

  it('PLA6-M2 · le dossier réseau pas en règle s’ouvre de sa ligne ; en règle ou sans le droit, simple texte', async () => {
    const avec = (ok, valeur) => ({ ...exemple, points: exemple.points.map((p) => (p.cle === 'dossier_82_21' ? { ...p, ok, valeur } : p)) })
    const libelle = exemple.points.find((p) => p.cle === 'dossier_82_21').libelle
    const ouvrir = vi.fn()
    const { rerender } = render(<PretAPoser pretAPoser={avec(false, 'déposé, pas encore approuvé')} onDossier={ouvrir} />)
    expect(screen.getByText('déposé, pas encore approuvé')).toBeInTheDocument()
    screen.getByRole('button', { name: libelle }).click()
    expect(ouvrir).toHaveBeenCalledTimes(1)
    rerender(<PretAPoser pretAPoser={avec(true, 'Approuvé')} onDossier={ouvrir} />)
    expect(screen.queryByRole('button', { name: libelle })).toBeNull()
    rerender(<PretAPoser pretAPoser={avec(false, 'à renseigner')} />)
    expect(screen.queryByRole('button', { name: libelle })).toBeNull()
    expect(screen.getByText(libelle)).toBeInTheDocument()
  })
})

describe('ACHT1908 — raison de rester « Signé »', () => {
  it('se lit sur la carte quand la fiche la sert, rien sinon', () => {
    const raison = 'Le chantier reste à l’étape « Signé » : bon au brouillon.'
    const { rerender } = render(<PretAPoser pretAPoser={{ ...exemple, statut_raison: raison }} />)
    expect(screen.getByText(raison)).toBeInTheDocument()
    rerender(<PretAPoser pretAPoser={exemple} />)
    expect(screen.queryByText(raison)).toBeNull()
  })
})
