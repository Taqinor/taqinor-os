// Nouveau fichier car : filet d'un découpage : relevé de tous les id et name ; SectionEnergieFieldErrors.test.jsx ne
// porte que les erreurs du serveur.
// L5F-203 — filet du découpage de `SectionEnergie.jsx` (énergie, équipements,
// pompage) : les `id` et `name` de TOUS les champs rendus, dans l'ordre de la
// page, pour un lead résidentiel, un professionnel et un agricole. Un
// rangement ne doit en changer aucun.
import { describe, it, expect, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import { initState } from '../draftCore'
import SectionEnergie, { SectionEquipements, SectionPompage } from './SectionEnergie'

afterEach(cleanup)

// Tout est déclaré pour que chaque champ conditionnel soit à l'écran.
const REMPLI = {
  id: 1, ete_differente: true, raccordement: 'triphase',
  equip_piscine: true, equip_voiture_electrique: true, equip_clim: true,
  equip_chauffe_eau_electrique: true,
}

function champs(Section, type) {
  const state = initState({ lead: { ...REMPLI, type_installation: type }, mode: 'edit' })
  const { container } = render(<Section state={state} setField={() => {}} errors={{}} />)
  const liste = [...container.querySelectorAll('input, select, textarea')]
    .map((e) => [e.id || `(${e.type})`, e.getAttribute('name')].filter(Boolean).join(' name='))
  cleanup()
  return liste
}

const releve = (type) => ({
  energie: champs(SectionEnergie, type),
  equipements: champs(SectionEquipements, type),
  pompage: champs(SectionPompage, type),
})

const ENERGIE = [
  'lf-facture-hiver', 'lf-facture-periode', '(checkbox)', 'lf-facture-ete',
  'lf-conso-mensuelle', 'lf-tranche-onee', 'lf-raccordement', 'lf-regularisation-8221',
  'lf-distributeur', 'lf-bill-kwh',
]
const EQUIPEMENTS = [
  'lf-occupation-jour', 'lf-equip-piscine', 'lf-equip-piscine-kw',
  'lf-equip-piscine-heures', 'lf-equip-piscine-creneau', 'lf-equip-ve', 'lf-equip-ve-km',
  'lf-equip-ve-chargeur-kw', 'lf-equip-ve-creneau', 'lf-equip-ve-statut',
  'lf-equip-clim', 'lf-equip-clim-pieces', 'lf-equip-clim-kw', 'lf-equip-clim-creneau',
  'lf-equip-chauffe-eau', 'lf-equip-chauffe-eau-kw', 'lf-equip-chauffe-eau-creneau',
]
const POMPAGE = [
  'lf-pompe-alim-actuelle', 'lf-butane-bouteilles-jour', 'lf-carburant-litres-mois',
  'lf-carburant-prix', 'lf-depense-carburant', 'lf-depense-electricite-pompe',
  'lf-depense-electricite-pompe-part-fixe', 'lf-source-eau', 'lf-niveau-statique',
  'lf-niveau-statique-source', 'lf-profondeur-forage', 'lf-debit-forage',
  'lf-debit-forage-source', 'lf-besoin-eau', 'lf-besoin-eau-source', 'lf-pompe-debit',
  'lf-pompe-hmt', 'lf-pompe-hmt-source', 'lf-culture', 'lf-surface-irriguee',
  'lf-irrigation-methode', 'lf-region-agricole', 'lf-mois-irrigation',
  'lf-mois-irrigation-2', 'lf-mois-irrigation-3', 'lf-mois-irrigation-4',
  'lf-mois-irrigation-5', 'lf-mois-irrigation-6', 'lf-mois-irrigation-7',
  'lf-mois-irrigation-8', 'lf-mois-irrigation-9', 'lf-mois-irrigation-10',
  'lf-mois-irrigation-11', 'lf-mois-irrigation-12', 'lf-jours-irrigation-semaine',
  'lf-pompe-actuelle-cv', 'lf-pompe-actuelle-type', 'lf-pompe-actuelle-debit',
  'lf-pompage-heures-jour', 'lf-mode-pompe', 'lf-pompe-actuelle-kw',
  'lf-pompe-actuelle-tension', 'lf-pompe-actuelle-phases', 'lf-distance-forage-champ',
  'lf-electricite-sur-place', 'lf-projet-pompage', 'lf-autorisation-prelevement',
  'lf-autorisation-numero', 'lf-autorisation-debit', 'lf-autorisation-volume',
  'lf-compteur-eau', 'lf-deja-beneficiaire-fda', 'lf-decideur',
]
// commercial : energie
const ENERGIE_COMMERCIAL = [
  'lf-facture-hiver', 'lf-facture-periode', '(checkbox)', 'lf-facture-ete',
  'lf-conso-mensuelle', 'lf-regularisation-8221', 'lf-distributeur', 'lf-bill-kwh',
]
const ATTENDU = {
  residentiel: {
    energie: ENERGIE, equipements: EQUIPEMENTS, pompage: POMPAGE,
  },
  commercial: {
    energie: ENERGIE_COMMERCIAL, equipements: EQUIPEMENTS, pompage: POMPAGE,
  },
  agricole: {
    energie: ENERGIE, equipements: EQUIPEMENTS, pompage: POMPAGE,
  },
}

describe('L5F-203 — ids et name des champs d’énergie, équipements et pompage', () => {
  for (const type of Object.keys(ATTENDU)) {
    it(`lead ${type}`, () => {
      expect(releve(type)).toEqual(ATTENDU[type])
    })
  }
})
