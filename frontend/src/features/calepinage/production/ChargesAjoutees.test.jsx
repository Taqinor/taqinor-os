import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import ChargesAjoutees from './ChargesAjoutees'

afterEach(() => { cleanup() })

describe('ChargesAjoutees (ACAL781)', () => {
  const conso = () => exempleContrat('calepinage', 'calepinage_simulation', 'exemple').consommation

  it('ACAL781 — une charge non prévue ni plafonnée ne porte aucune des deux mentions', () => {
    render(<ChargesAjoutees consommation={conso()} />)
    const detail = screen.getByTestId('calx-charge-vehicule')
    expect(detail).not.toHaveTextContent('prévue')
    expect(detail).not.toHaveTextContent('plafonnée')
  })

  it('ACAL781 — les deux mentions apparaissent quand les drapeaux servis sont vrais', () => {
    const c = conso()
    c.charges[0].planifie = true
    c.charges[0].plafonnee = true
    render(<ChargesAjoutees consommation={c} />)
    const detail = screen.getByTestId('calx-charge-vehicule')
    expect(detail).toHaveTextContent('prévue')
    expect(detail).toHaveTextContent('plafonnée par la borne')
  })

  it('ACAL1608 — rien saisi, courbe lue sur la conception du lead : « facture du lead, lue sur sa conception » ; une saisie garde son libellé', () => {
    const c = conso()
    c.charges = []
    c.courbe_origine = 'facture_lead'
    c.avertissements = ["Courbe de base : les 24 valeurs horaires lues sur la conception du lead (version 4), tirée de la facture du lead : rien n'a été saisi dans l'atelier, modulées mois par mois par la répartition de la consommation de la conception du lead."]
    render(<ChargesAjoutees consommation={c} />)
    const ligne = screen.getByTestId('calx-courbe-origine')
    expect(ligne).toHaveTextContent('Courbe de base : facture du lead, lue sur sa conception')
    expect(ligne).not.toHaveTextContent("saisie dans l'atelier")
    cleanup()
    render(<ChargesAjoutees consommation={{ ...c, courbe_origine: 'layout', avertissements: [] }} />)
    expect(screen.getByTestId('calx-courbe-origine')).toHaveTextContent("Courbe de base : courbe saisie dans l'atelier")
  })

  it('ACAL1608 (suite à la relecture) — courbe de la conception : la vraie source rangée, jamais « facture » d\'office', () => {
    // Les phrases exactes de `courbe_charge._provenance_dite` (kWh déclarés, puis source non dite).
    const c = conso()
    c.charges = []
    c.courbe_origine = 'facture_lead'
    c.avertissements = ["Courbe de base : les 24 valeurs horaires lues sur la conception du lead (version 2), tirée de la consommation déclarée sur la fiche du lead : rien n'a été saisi dans l'atelier, modulées mois par mois par la répartition de la consommation de la conception du lead."]
    render(<ChargesAjoutees consommation={c} />)
    let ligne = screen.getByTestId('calx-courbe-origine')
    expect(ligne).toHaveTextContent('Courbe de base : consommation déclarée sur la fiche du lead')
    expect(ligne).not.toHaveTextContent('facture')
    cleanup()
    c.avertissements = ["Courbe de base : les 24 valeurs horaires lues sur la conception du lead (version 2), la conception ne dit pas d'où vient sa consommation : rien n'a été saisi dans l'atelier, modulées mois par mois par la répartition de la consommation de la conception du lead."]
    render(<ChargesAjoutees consommation={c} />)
    ligne = screen.getByTestId('calx-courbe-origine')
    expect(ligne).toHaveTextContent('Courbe de base : consommation de la conception du lead')
    expect(ligne).not.toHaveTextContent('facture')
  })
})
