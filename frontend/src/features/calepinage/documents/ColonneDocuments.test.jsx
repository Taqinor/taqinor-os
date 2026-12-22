import { describe, it, expect } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { cartesGuide } from './cartesGuide'
import ColonneDocuments from './ColonneDocuments'

describe('Documents — la péremption de la simulation se dit sur chaque carte dépendante (ACAL2155)', () => {
  // ACAL2155 — après un changement d'onduleur : la note et le rapport (même règle servie « simulation périmée ») disent
  // leur état ; le schéma et le DXF portent « Provisoire » par la cause servie par `sorties/` ; le plan de pose reste prêt.
  it('ACAL2155 — simulation périmée et conception en recalcul : chaque carte dépendante le dit, le plan de pose reste prêt', () => {
    const motif = 'Note de calcul : simulation périmée : le matériel et les saisies électriques ont changé depuis le calcul du 22/12/2026.'
    const sortiesServies = [
      { code: 'plan_pose_pdf', disponible: true, format: 'pdf' },
      { code: 'note_calcul_pdf', disponible: false, motif_indisponible: motif, format: 'pdf' },
      { code: 'dxf', disponible: true, format: 'dxf' },
    ]
    const documents = [
      { code: 'plan_cablage', disponible: true },
      { code: 'rapport_etude', disponible: false, motif_indisponible: 'simulation périmée', manque: [{ libelle: 'Simulation à jour de la conception enregistrée' }] },
    ]
    // `resultat/` pas encore relu (enRecalcul faux) : seule la cause servie par `sorties/` dit le recalcul.
    const cartes = cartesGuide(documents, sortiesServies, { chainesDansLeDxf: false, enRecalcul: false, causeSansChaine: 'en_recalcul' })
    const par = Object.fromEntries(cartes.map((c) => [c.cle, c]))
    expect(par.schema.mention).toBe('Provisoire — conception en recalcul')
    expect(par.dxf.mention).toBe('Provisoire — conception en recalcul')
    expect(par.note_calcul.simulation).toBe('en_cours')
    expect(par.rapport_etude.simulation).toBe('en_cours')
    expect(par.plan_pose.mention).toBeUndefined()
    expect(par.plan_pose.simulation).toBeUndefined()
    const attente = cartesGuide(documents, sortiesServies, { chainesDansLeDxf: false, causeSansChaine: 'sans_affectation' })
    expect(attente.find((c) => c.cle === 'note_calcul').simulation).toBe('a_relancer')
  })

  it('ACAL2155 — l’écran dit « Simulation en cours » quand elle repart seule, et offre le lien vers Résultats sinon', () => {
    const base = { cle: 'note_calcul', titre: 'Note de calcul', description: 'd', disponible: false, motif: 'simulation périmée', entree: { format: 'pdf' } }
    const montrer = (simulation) => render(
      <MemoryRouter>
        <ColonneDocuments calepinageId={7} cartes={[{ ...base, simulation }]} enCoursDe={() => false} erreursDe={() => null}
          onTelecharger={() => {}} onApercu={() => {}} />
      </MemoryRouter>,
    )
    montrer('en_cours')
    expect(screen.getByTestId('cal-docs-pastille-note_calcul')).toHaveTextContent('Simulation en cours')
    expect(screen.queryByTestId('cal-docs-relancer-note_calcul')).toBeNull()
    cleanup()
    montrer('a_relancer')
    expect(screen.getByTestId('cal-docs-pastille-note_calcul')).toHaveTextContent('Simulation à relancer')
    expect(screen.getByTestId('cal-docs-relancer-note_calcul')).toHaveAttribute('href', expect.stringContaining('/7'))
  })
})
