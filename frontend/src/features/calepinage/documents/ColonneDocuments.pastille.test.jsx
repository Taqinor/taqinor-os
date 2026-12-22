/* Nouveau fichier car : PanneauDocuments.test.jsx a atteint le seuil des 2000 lignes (fichier mur, budget de lignes nettes à zéro) et aucun module de test de ColonneDocuments n'existe ; ce module porte le test de la pastille de péremption de la simulation. */
import { describe, it, expect } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ColonneDocuments from './ColonneDocuments'

describe('ColonneDocuments — péremption de la simulation (ACAL2155)', () => {
  // la note et le rapport disent leur péremption ; schéma et DXF « Provisoire » par `sorties/` ; le plan reste prêt.
  it('la pastille de la carte dit la simulation en cours, à relancer (avec son lien) ou la conception en recalcul', () => {
    const jeu = (simulation) => render(<MemoryRouter><ColonneDocuments calepinageId={7} cartes={[{ cle: 'note_calcul', titre: 'N', description: 'd', disponible: false, motif: 'périmée', entree: { format: 'pdf' }, simulation }]} enCoursDe={() => false} erreursDe={() => null} onTelecharger={() => {}} onApercu={() => {}} /></MemoryRouter>)
    jeu('en_cours'); expect(screen.getByTestId('cal-docs-pastille-note_calcul')).toHaveTextContent('Simulation en cours'); expect(screen.queryByTestId('cal-docs-relancer-note_calcul')).toBeNull(); cleanup()
    jeu('a_relancer'); expect(screen.getByTestId('cal-docs-relancer-note_calcul')).toHaveAttribute('href', expect.stringContaining('/7')); cleanup()
    jeu('conception_en_recalcul'); expect(screen.getByTestId('cal-docs-pastille-note_calcul')).toHaveTextContent('Conception en recalcul'); expect(screen.queryByTestId('cal-docs-relancer-note_calcul')).toBeNull()
  })

  it('une note que le serveur sert « sans objet » (pompage) ne se dit pas « Pas encore prête »', () => {
    const carte = { cle: 'note_calcul', titre: 'N', description: 'd', disponible: false, motif: 'Un pompage n\'a pas de simulation de production.', entree: { format: 'pdf', sans_objet: true } }
    render(<MemoryRouter><ColonneDocuments calepinageId={7} cartes={[carte]} enCoursDe={() => false} erreursDe={() => null} onTelecharger={() => {}} onApercu={() => {}} /></MemoryRouter>)
    expect(screen.getByTestId('cal-docs-pastille-note_calcul')).toHaveTextContent('Sans objet pour un pompage')
    expect(screen.queryByTestId('cal-docs-regler-chaines')).toBeNull()
  })
})
