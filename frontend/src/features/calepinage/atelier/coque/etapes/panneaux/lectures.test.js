/* Nouveau fichier car : lectures.js (lectures servies partagées des étapes Toit et Panneaux) n'avait pas de module de
   test voisin ; ses lectures sont jugées à travers EtapeToit.test.jsx, ici seulement la phrase d'échec (lot 70, 793). */
import { describe, expect, it } from 'vitest'
import { motifLectureFacture } from './lectures'
import { mentionDuPlus, partSimuleeALaTaille } from './partPubliee'

describe('motifLectureFacture — ce qui n’a pas pu être lu, et pourquoi (D-ACAL-228)', () => {
  it('nomme la lecture en échec et sa cause, sans code d’erreur', () => {
    const delai = Object.assign(new Error('timeout of 20000ms exceeded'), { code: 'ECONNABORTED' })
    expect(motifLectureFacture('cible', delai)).toBe("La taille d'après la facture met trop de temps à répondre")
    expect(motifLectureFacture('cible', { response: { status: 502 } }))
      .toBe("La taille d'après la facture n'a pas pu être lue : erreur du serveur")
    expect(motifLectureFacture('contexte', { response: { status: 404 } })).toBe("La fiche du lead n'a pas pu être lue")
    expect(motifLectureFacture('contexte', new Error('Network Error')))
      .toBe("La fiche du lead n'a pas pu être lue : vérifiez la connexion")
  })
})

describe('« Le plus de panneaux » : « dépasse la consommation » (L93, ACAL1835, Tablette.dc.html)', () => {
  const part = (energie) => partSimuleeALaTaille({ simule: true, simulation_perimee: false, pose: { total_modules: 36, kwc: 25.56 },
    autoconsommation: { taux_couverture: 0.524, energie } }, null, 25.56)
  it('la production simulée dépasse la consommation simulée : la phrase de la maquette, sinon la part', () => {
    expect(mentionDuPlus(part({ production_kwh: 52695, consommation_kwh: 40000 }))).toBe('dépasse la consommation')
    expect(mentionDuPlus(part({ production_kwh: 30000, consommation_kwh: 40000 }))).toBe('≈ 52 % de la consommation')
  })
  it('une énergie non servie, ou une part lue à une autre taille : jamais la phrase', () => {
    for (const energie of [undefined, {}, { production_kwh: 52695 }, { consommation_kwh: 40000 }, { production_kwh: 5, consommation_kwh: 0 }]) {
      expect(mentionDuPlus(part(energie))).toBe('≈ 52 % de la consommation')
    }
    expect(mentionDuPlus({ pct: 80, texte: '≈ 80 % de la consommation' })).toBe('≈ 80 % de la consommation')
    expect(mentionDuPlus(null)).toBeNull()
  })
})
