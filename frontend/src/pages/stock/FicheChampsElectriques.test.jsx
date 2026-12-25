import { describe, it, expect, vi } from 'vitest'
import { useEffect, useState } from 'react'
import { render, screen, fireEvent } from '@testing-library/react'

/* ACAL663 — les champs électriques de fiche : une liste de SKU saisie part en
   tableau, un choix non renseigné part à null. Même harnais que
   ProduitForm.calx355FicheChamps.test.jsx (Select Radix remplacé par un
   <select> natif). */
vi.mock('../../ui', async (importActual) => (await import('./ProduitForm.testHelpers.jsx')).uiMock(await importActual()))

import FicheChampsElectriques from './FicheChampsElectriques.jsx'
import { champsFichePourType, champsFicheDepuisServeur, ficheFieldsVides } from './pvondFicheTechnique.js'

let dernier
function Hote({ ficheType }) {
  const [ficheFields, setFields] = useState(ficheFieldsVides())
  useEffect(() => { dernier = ficheFields })
  return (
    <FicheChampsElectriques ficheType={ficheType} ficheFields={ficheFields}
      setFicheField={(cle, v) => setFields((f) => ({ ...f, [cle]: v }))} />
  )
}

describe('FicheChampsElectriques (ACAL663)', () => {
  it('liste de SKU saisie ⇒ tableau envoyé ; vide ⇒ null', () => {
    render(<Hote ficheType="optimiseur" />)
    const champ = screen.getByLabelText('Onduleurs compatibles (SKU séparés par des virgules)')
    expect(champ.value).toBe('')
    fireEvent.change(champ, { target: { value: 'ONDU-1, ONDU-2' } })
    expect(champsFichePourType('optimiseur', dernier).opt_onduleurs_compatibles).toEqual(['ONDU-1', 'ONDU-2'])
    fireEvent.change(champ, { target: { value: '' } })
    expect(champsFichePourType('optimiseur', dernier).opt_onduleurs_compatibles).toBeNull()
  })

  it('choix MPPT non renseigné ⇒ null ; Oui ⇒ true ; champ numérique vide ⇒ null', () => {
    render(<Hote ficheType="onduleur_hybride" />)
    expect(champsFichePourType('onduleur_hybride', dernier).ond_mppt_independants).toBeNull()
    fireEvent.change(screen.getByLabelText('Entrées MPPT indépendantes'), { target: { value: 'oui' } })
    expect(champsFichePourType('onduleur_hybride', dernier).ond_mppt_independants).toBe(true)
    fireEvent.change(screen.getByLabelText('Entrées MPPT indépendantes'), { target: { value: '__none' } })
    expect(champsFichePourType('onduleur_hybride', dernier).ond_mppt_independants).toBeNull()
    expect(champsFichePourType('onduleur_hybride', dernier).ond_pnom_pente_pct_c).toBeNull()
  })

  it('module : 144 cellules en série partent en 144', () => {
    render(<Hote ficheType="panneau" />)
    fireEvent.change(screen.getByLabelText('Cellules en série'), { target: { value: '144' } })
    expect(champsFichePourType('panneau', dernier).cellules_serie).toBe(144)
  })

  it('HT24 — batterie : la grappe haute tension se saisit (vide ⇒ null, jamais 0)', () => {
    render(<Hote ficheType="batterie" />)
    fireEvent.change(screen.getByLabelText('Haute tension — modules en série par grappe (mini)'),
      { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText("Haute tension — tension d'un module (V)"),
      { target: { value: '51.2' } })
    const payload = champsFichePourType('batterie', dernier)
    expect(payload.bat_serie_min_modules).toBe(5)
    expect(payload.bat_v_module).toBe(51.2)
    expect(payload.bat_serie_max_modules).toBeNull()
  })

  it('ASTK265 — module : dégradation et garanties se saisissent et se relisent', () => {
    render(<Hote ficheType="panneau" />)
    fireEvent.change(screen.getByLabelText('Dégradation annuelle, dès la 2e année (%/an)'), { target: { value: '0.45' } })
    fireEvent.change(screen.getByLabelText('Garantie de production à 25 ans (% de la puissance nominale)'), { target: { value: '87.4' } })
    const payload = champsFichePourType('panneau', dernier)
    expect(payload.degradation_annuelle_pct).toBe(0.45)
    expect(payload.garantie_pct_a_25_ans).toBe(87.4)
    expect(payload.degradation_annee1_pct).toBeNull()
    const relu = champsFicheDepuisServeur({ degradation_annuelle_pct: '0.45', garantie_pct_a_10_ans: '92.0' })
    expect(relu.degradation_annuelle_pct).toBe('0.45')
    expect(relu.garantie_pct_a_10_ans).toBe('92.0')
    // Optimiseur : les cinq champs partent en nombres et se relisent.
    const opt = champsFichePourType('optimiseur', { ...ficheFieldsVides(), opt_rendement_pct: '99', opt_v_in_max: '80' })
    expect(opt.opt_rendement_pct).toBe(99)
    expect(opt.opt_v_in_max).toBe(80)
    expect(opt.opt_pmax_in_w).toBeNull()
    expect(champsFicheDepuisServeur({ opt_rendement_pct: '99.0' }).opt_rendement_pct).toBe('99.0')
  })

  it('ACAL700 — module : la technologie de cellule (texte libre du serveur) se saisit, part et se relit', () => {
    render(<Hote ficheType="panneau" />)
    fireEvent.change(screen.getByLabelText('Technologie de cellule'), { target: { value: ' N-type TOPCon ' } })
    expect(champsFichePourType('panneau', dernier).techno_cellule).toBe('N-type TOPCon')
    // CharField non nul côté serveur : vide = '', jamais `null`.
    fireEvent.change(screen.getByLabelText('Technologie de cellule'), { target: { value: '' } })
    expect(champsFichePourType('panneau', dernier).techno_cellule).toBe('')
    expect(champsFicheDepuisServeur({ techno_cellule: 'PERC' }).techno_cellule).toBe('PERC')
    expect(champsFichePourType('onduleur_hybride', dernier)).not.toHaveProperty('techno_cellule')
  })
})
