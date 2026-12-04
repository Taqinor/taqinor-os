# Preuves T3 — cible de la facture et « Générer le devis » (relecteur T3)

Pile de revue (front 5251, API 8041) : elle a cessé de répondre en cours de lot (connexion refusée sur 5251 et 8041 pendant plus de 3 minutes, plusieurs sondes). Conformément à la règle, je m'arrête : aucun devis n'a été généré ni cliqué, aucune écriture au catalogue ni aux réglages société.

| id | verdict | clauses vues / non vues | capture |
|---|---|---|---|
| ACAL1239 | NON-JOUEE | Devis jamais généré : il fallait un calepinage lié, dossier électrique réglé jusqu'à « Prêt à envoyer » puis « Générer le devis », et comparer l'économie atelier avant / PDF après. Pile arrêtée avant. | aucune |
| ACAL1331 | NON-JOUEE (indice non concluant) | Lead sans position, facture hiver/été renseignée, calepinage neuf (n° 114), « Créer le toit » plat 12,4 × 8,6 : l'en-tête dit « 30 panneaux · 21,45 kWc » et la carte « Couvrir la facture » dit « calcul en cours — La conception du lead est en cours de calcul : la taille s'affichera ici dans quelques secondes » ; l'étape Panneaux montre « Le plus de panneaux 30 panneaux » sélectionné. Je n'ai pas pu attendre la fin du calcul pour voir si la pose passe à la taille de la facture (la pile s'est arrêtée au rejeu suivant, avec relevé minuté prévu). À vérifier : si la cible arrive et que la pose reste à 30, la clause « pas 30 sur toit plat » est fausse ; non prouvé. | A_toit_cree.png, A_panneaux.png |
| ACAL1448 | NON-JOUEE | Le texte de `decisions.yml` D-ACAL-76 (lu dans le dépôt) cite bien « T2-F2-TOIT-a-001 » et la question « l'étape Panneaux se marque-t-elle faite avant tout choix ? » : clause « relire decisions.yml » vue. Le geste « 2 pans » + enregistrer + recharger n'a pas abouti (page blanche au rechargement, B_reload.png ; un lead n'a droit qu'à un calepinage, il faut un second lead). | B_reload.png |
| ACAL1946 | NON-JOUEE | Aucun clic « Générer le devis » (pile arrêtée). | aucune |
| ACAL1957 | NON-JOUEE | Idem : dépend de la génération. | aucune |
| ACAL1972 | NON-JOUEE | Idem : carte « Devis … créé — Voir le devis », absence de « Le serveur n'a pas répondu », second clic sans second devis : rien joué. | aucune |

## Autres observations
- Un lead ne peut avoir qu'un calepinage ouvert (409 « Ce lead a déjà un calepinage ouvert »), donc M3 et le cas 2 pans demandent deux leads.
- Au rechargement du calepinage juste après enregistrement, la page est restée blanche (B_reload.png) avant l'arrêt de la pile : peut être le début de l'arrêt, non reproduit.
- Des scripts anciens attendaient le texte « Tracé libre » : le premier chargement d'un calepinage neuf a dépassé 30 s une fois.

## Objets créés (tous des essais « Preuve-T3 … »)
Leads 1369, 1371, 1373 et deux autres issus de mes scripts (a1) ; calepinages 108, 110, 114 et un de plus. Aucun devis. Scripts et captures : C:/dev/taqinor-pile-revue/tmp/preuves/T3/.
