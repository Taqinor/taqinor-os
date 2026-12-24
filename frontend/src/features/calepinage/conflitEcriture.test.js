import { describe, it, expect } from 'vitest'
import { MOTIF_VERROU_PAR_DEFAUT, RAISON_LECTURE_SEULE, RAISON_SANS_DROIT_MODIFIER, RAISON_VARIANTE, SORTIES_FERMETURE, lireConflit, motifFermeture, raisonLectureSeule } from './conflitEcriture'
import { messageRefus, refusServeur } from './commun/refusServeur'

/* Lot 2 critique #32 — le jeton périmé (`document_modifie`, 428) n'est JAMAIS
   confondu avec le verrou (motif serveur). */
describe('lireConflit', () => {
  it('document_modifie et 428 : « changé ailleurs »', () => {
    expect(lireConflit({ response: { status: 409, data: { code: 'document_modifie' } } }))
      .toEqual({ documentModifie: true })
    expect(lireConflit({ response: { status: 428, data: {} } }))
      .toEqual({ documentModifie: true })
  })

  it('verrou : le motif du serveur (roof_layout[0], sinon detail, sinon 1er champ)', () => {
    expect(lireConflit({ response: { status: 409, data: { roof_layout: ['Devis accepté : révisez-le'] } } }))
      .toEqual({ documentModifie: false, motif: 'Devis accepté : révisez-le' })
    expect(lireConflit({ response: { status: 409, data: { detail: 'Calepinage archivé' } } }))
      .toEqual({ documentModifie: false, motif: 'Calepinage archivé' })
    expect(lireConflit({ response: { status: 409, data: { systeme_id: ['Verrouillé'] } } }))
      .toEqual({ documentModifie: false, motif: 'Verrouillé' })
    expect(lireConflit({ response: { status: 409, data: {} } }))
      .toEqual({ documentModifie: false, motif: MOTIF_VERROU_PAR_DEFAUT })
  })

  it('hors conflit : null', () => {
    expect(lireConflit({ response: { status: 400, data: {} } })).toBeNull()
    expect(lireConflit(new Error('réseau'))).toBeNull()
  })
})

/* ACAL279 — les formes RÉELLES de core/exceptions.taqinor_exception_handler. */
const enveloppe = (code, message, fields = {}) => ({ code, message, fields, request_id: 'r-1' })
const refus = (data, status = 400) => ({ response: { status, data } })

describe('refusServeur — formes du handler', () => {
  it('400 {approbation:[…], error:{…}} : le motif du champ, `error` jamais un champ', () => {
    const r = refusServeur(refus({
      approbation: ['Approbation exigée avant de retenir cette variante.'],
      error: enveloppe('validation_error', 'Requête invalide.', { approbation: ['…'] }),
    }))
    expect(r.message).toBe('Approbation exigée avant de retenir cette variante.')
    expect(r.champs).toEqual({ approbation: 'Approbation exigée avant de retenir cette variante.' })
    expect('error' in r.champs).toBe(false)
  })

  it('403/404 {detail, error} : detail, aucun champ', () => {
    const r = refusServeur(refus({ detail: 'Vous n’avez pas la permission.', error: enveloppe('permission_denied', 'x') }, 403))
    expect(r).toEqual({ message: 'Vous n’avez pas la permission.', champs: {} })
  })

  it('409 {roof_layout:[…]} et 400 {releve_le:"…"} : texte et chaîne simple', () => {
    expect(refusServeur(refus({ roof_layout: ['Ce calepinage est verrouillé.'] }, 409)).message)
      .toBe('Ce calepinage est verrouillé.')
    const r = refusServeur(refus({ releve_le: 'La date du relevé est obligatoire.' }))
    expect(r.champs.releve_le).toBe('La date du relevé est obligatoire.')
  })

  it('seule l’enveloppe : error.message ; rien du tout : message vide, repli de l’appelant', () => {
    expect(refusServeur(refus({ error: enveloppe('x', 'Erreur serveur.') })).message).toBe('Erreur serveur.')
    expect(refusServeur(new Error('réseau'))).toEqual({ message: '', champs: {} })
    expect(messageRefus(new Error('réseau'), 'Impossible.')).toBe('Impossible.')
  })
})

describe('raisonLectureSeule', () => {
  it('le motif du serveur (il dit quoi faire) ; sans droit d’enregistrer, qui peut le faire ; sinon la phrase par défaut', () => {
    const servi = 'Devis « Accepté » : utilisez « Réviser ».'
    expect(raisonLectureSeule({ raison_lecture_seule: servi, permissions: { peut_modifier: true } })).toBe(servi)
    // FERMETURE — sans droit avec un motif servi : le motif, puis qui peut modifier (`motifFermeture`).
    expect(raisonLectureSeule({ raison_lecture_seule: servi, permissions: { peut_modifier: false } }))
      .toBe(`${servi} ${SORTIES_FERMETURE.sans_droit}`)
    expect(raisonLectureSeule({ permissions: { peut_modifier: false } })).toContain(RAISON_SANS_DROIT_MODIFIER)
    expect(raisonLectureSeule(null)).toBe(RAISON_LECTURE_SEULE)
  })

  it('FERMETURE — les mots de l’atelier : la variante, même sous un gel que le Directeur franchit', () => {
    const phrase = `${RAISON_VARIANTE} Ouvrez le calepinage principal pour modifier.`
    expect(raisonLectureSeule({ variante: { devis: 1 } })).toBe(phrase)
    expect(raisonLectureSeule({ variante: { devis: 1 }, raison_lecture_seule: 'Devis accepté.',
      calepinage: { devis_lie: { conception_franchissable: true } } })).toBe(phrase)
  })
})

describe('FERMETURE — motif et geste', () => {
  it('une raison servie sans point final en reçoit un avant le geste', () => {
    expect(motifFermeture({ etat: 'revisable', raison: 'Remplacé par DEV-B' }))
      .toBe('Remplacé par DEV-B. « Réviser (nouvelle version) » rouvre l’écriture.')
  })
})
