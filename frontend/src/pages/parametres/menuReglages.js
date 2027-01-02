// Le menu des Paramètres (familles → écrans), pour la page elle-même et pour les
// écrans à adresse propre (journal, sauvegardes, export…) : une seule liste.
import { useSelector } from 'react-redux'
import { ETAT_SYSTEME, ONGLET_ACCUEIL, TOUS_LES_ONGLETS, groupTabs } from './peConstants'
import { useOngletVisible } from './droitsOnglets'
import { usePagesConsultation, usePagesReglages } from './etatSysteme'

/** `{ onglets, groupes, horsMenu }` : ce que CETTE personne voit, familles vides
 *  retirées. `horsMenu` : les pages que seule la recherche propose ici. */
export function useMenuReglages() {
  // PEM50 — l'onglet « Démo » n'a de contenu que sur une société de démonstration.
  const estDemo = useSelector(s => Boolean(s.auth?.user?.company_est_demo))
  const visible = useOngletVisible()
  // TP-45 — mêmes droits que la lecture du journal côté serveur.
  const pages = usePagesConsultation()
  const horsMenu = usePagesReglages().map(p => ({ key: p.to, label: p.label }))
  const onglets = TOUS_LES_ONGLETS.filter(t => (estDemo || t.key !== 'demo_onboarding') && visible(t.key))
  const systeme = onglets.filter(t => ETAT_SYSTEME.sections.includes(t.key))
  return {
    horsMenu,
    onglets: [ONGLET_ACCUEIL, ...onglets],
    groupes: [
      { key: ONGLET_ACCUEIL.key, tabs: [ONGLET_ACCUEIL] },
      ...groupTabs(onglets.filter(t => !systeme.includes(t))),
      // TP-25 — « État du système », en bas : les pages qu'on ne fait que lire.
      { ...ETAT_SYSTEME, tabs: [...pages.map(p => ({ key: p.to, ...p })), ...systeme] },
    ],
  }
}
