// Nouveau fichier car : composant neuf
import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { reponseContrat } from '../../../test/fixtures/contractSamples'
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
