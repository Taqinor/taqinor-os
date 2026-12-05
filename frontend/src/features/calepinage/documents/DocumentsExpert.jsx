import PretAEnvoyer from '../commun/PretAEnvoyer'
import PanneauDocuments from './PanneauDocuments'

/* Niveau EXPERT de l'onglet Documents : le panneau d'origine, précédé du même « Prêt à envoyer ? » que
   l'écran guidé (les contrôles ne dépendent pas du niveau). Sans « Générer le devis » : le bouton du rail
   n'est relayé qu'à l'écran guidé. Fichier à part (avec son test voisin) : le registre `atelier/onglets.js`
   le monte via `P_PanneauDocuments` de `panneauxAtelier.js`, et la garde des onglets testés
   (`scripts/check_onglets_calepinage_testes.py`) exige un `*.test.jsx` à côté du composant résolu. */
export default function DocumentsExpert({ calepinageId, builderApi, onRecharger, enregistreLe = null }) {
  return (
    <div data-testid="cal-documents-expert" className="space-y-4">
      <PretAEnvoyer calepinageId={calepinageId} testIdCompte="cal-documents-synthese" groupes />
      <PanneauDocuments
        calepinageId={calepinageId}
        builderApi={builderApi}
        onRecharger={onRecharger}
        enregistreLe={enregistreLe}
      />
    </div>
  )
}
