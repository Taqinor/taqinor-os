// Nouveau fichier car : groupesFiche.js est un module neuf : la liste « champ → groupe » se vérifie sans rendu.
// L5F-263 / L5F-226 — la liste « champ → groupe » : 0 champ perdu, 0 champ en double.
import { describe, it, expect } from 'vitest'
import fieldLabels from './fieldLabels'
import { ALIAS, BLOC_ENERGIE, HORS_COMPTE, groupesDuType, groupeDuChamp, compterGroupe } from './groupesFiche'

const TYPES = ['residentiel', 'commercial', 'industriel', 'agricole']
const PRO = ['commercial', 'industriel']
// Un champ d'une section propre à un autre type n'est pas un champ de cette fiche.
const appartient = (cle, type) => {
  const { section } = fieldLabels[cle]
  if (cle === 'ice') return true
  if (section === 'pro') return PRO.includes(type)
  if (section === 'pompage') return type === 'agricole'
  if (section === 'equipements') return !PRO.includes(type) || BLOC_ENERGIE.includes(cle)
  return true
}
const places = (type) => [...BLOC_ENERGIE, ...groupesDuType(type).flatMap((g) => g.champs)]

describe('groupesFiche — la liste', () => {
  it('le bloc Énergie a ses dix champs', () => {
    expect([...BLOC_ENERGIE].sort()).toEqual([
      'batterie_souhaitee', 'equip_chauffe_eau_electrique', 'equip_clim', 'equip_piscine', 'equip_voiture_electrique',
      'facture_ete', 'facture_hiver', 'occupation_jour', 'raccordement', 'surface_toiture_m2',
    ])
  })

  it.each(TYPES)('%s : chaque champ de la fiche est à une seule place', (type) => {
    const liste = places(type)
    expect(liste.filter((c, i) => liste.indexOf(c) !== i)).toEqual([])
    const attendus = Object.keys(fieldLabels).filter((c) => !ALIAS[c] && appartient(c, type))
    expect(attendus.filter((c) => !liste.includes(c))).toEqual([])
    expect(liste.filter((c) => !attendus.includes(c))).toEqual([])
  })

  it('aucun champ de fieldLabels n’est oublié sur l’ensemble des types', () => {
    const tout = new Set(TYPES.flatMap(places))
    expect(Object.keys(fieldLabels).filter((c) => !tout.has(ALIAS[c] ?? c))).toEqual([])
  })

  it('les groupes et leur ordre ; seul le dernier change avec le type', () => {
    expect(groupesDuType('residentiel').map((g) => g.nom)).toEqual([
      'Contact et adresse', 'Toit et site', 'Origine et suivi', 'Documents', 'Devis et conception', 'Visite',
      'Détails résidentiels',
    ])
    const tete = (t) => groupesDuType(t).slice(0, -1)
    for (const t of TYPES) expect(tete(t)).toEqual(tete('residentiel'))
    expect(TYPES.map((t) => groupesDuType(t).at(-1).nom)).toEqual([
      'Détails résidentiels', 'Détails professionnels', 'Détails professionnels', 'Détails agricoles',
    ])
    expect(groupesDuType(null).at(-1).nom).toBe('Détails résidentiels')
  })

  it('un champ retrouve son groupe (pour l’ouvrir sur erreur)', () => {
    expect(groupeDuChamp('ville', 'residentiel')).toBe('contact')
    expect(groupeDuChamp('pompe_cv', 'agricole')).toBe('type')
    expect(groupeDuChamp('facture_periodicite', 'residentiel')).toBe('energie')
    expect(groupeDuChamp('inconnu', 'residentiel')).toBeNull()
  })
})

describe('groupesFiche — le compte « N / M »', () => {
  const total = (cle, type) => compterGroupe(cle, {}, type).total

  it('compte les champs réels, sans ceux que les sections ne montrent pas', () => {
    const g = groupesDuType('residentiel').find((x) => x.cle === 'toit')
    expect(total('toit', 'residentiel')).toBe(g.champs.filter((c) => !HORS_COMPTE.includes(c)).length)
    expect(compterGroupe('documents', {}, 'residentiel')).toEqual({ remplis: 0, total: 0 })
  })

  it('vide, liste vide et case non cochée ne comptent pas ; « non » répondu et 0 comptent', () => {
    const remplis = (cle, valeurs, type = 'residentiel') => compterGroupe(cle, valeurs, type).remplis
    expect(remplis('contact', { nom: 'Exemple', prenom: '', ville: null, email: '  ' })).toBe(1)
    expect(remplis('visite', { visite_effectuee: false, visite_notes: '' })).toBe(0)
    expect(remplis('visite', { visite_effectuee: true })).toBe(1)
    expect(remplis('origine', { tags: [], custom_data: {} })).toBe(0)
    expect(remplis('type', { tva_recuperable: false, groupe_kva: 0 }, 'commercial')).toBe(2)
    expect(remplis('toit', { structure_pref: 'x' })).toBe(1)
  })
})
