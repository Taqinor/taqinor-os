/* Nouveau fichier car : lectures.js (lectures servies partagées des étapes Toit et Panneaux) n'avait pas de module de
   test voisin ; ses lectures sont jugées à travers EtapeToit.test.jsx, ici seulement la phrase d'échec (lot 70, 793). */
import { describe, expect, it } from 'vitest'
import { motifLectureFacture } from './lectures'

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
