// Lot 11 — la garde « au moins un panneau / un onduleur » de l'enregistrement classe
// comme le résumé et le PDF : le rôle déclaré (`classeParRole`) gagne, sans rôle le nom
// décide (désignation + produit lié, `texteClassement`). Fonction pure (testable sans React).
import { classeParRole } from '../solar.js'
import {
  isHybridInverter, isReseauInverter, isOffgridInverter, isPanel, texteClassement,
} from '../calc/classification.js'

const ROLES_ONDULEUR = ['onduleur_reseau', 'onduleur_hybride', 'onduleur_offgrid']

export function equipementSolaireDesLignes(lignes, produits, { parRole = true } = {}) {
  const a = (roles, repli) => lignes.some(l => classeParRole(
    l, produits, roles, parRole, () => repli(texteClassement(l, produits))))
  return {
    hasPanel: a(['panneau'], isPanel),
    hasInverter: a(ROLES_ONDULEUR,
      d => isReseauInverter(d) || isHybridInverter(d) || isOffgridInverter(d)),
  }
}
