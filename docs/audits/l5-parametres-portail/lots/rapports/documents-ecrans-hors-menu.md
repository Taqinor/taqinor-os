# Documents — écrans qui marchent mais ne sont pas au menu

Liste pour le fondateur ; rien n'a été changé. Le menu a quatre entrées : Documents, Numériser, Liens ouverts,
Corbeille. Les autres écrans ont été cachés par D-PP-13, données et code gardés.

Le 02/01/2027, chacun a été ouvert en Directeur à 1440 et à 390 : aucune erreur, rien ne déborde. Un vendeur n'ouvre
que « À classer » ; les neuf autres lui sont refusés. « Geste joué » : enregistré en direct sur la société d'essai.

| Adresse | À quoi sert l'écran | Un lien y mène ? | Geste joué | Avis |
|---|---|---|---|---|
| `/ged/a-classer` | documents sans fiche, à relier | oui, bouton de Documents | document relié à un client, il sort de la liste | garder tel quel |
| `/ged/approbation` | signatures, relectures, modèles, envoi en masse | **non** | relecture demandée ; PDF signé et preuve téléchargés | **remettre un lien** : le circuit de signature entier n'est que là |
| `/ged/checklist` | pièces exigées, demandes, lecture à valider, tampons | **non** | exigence, demande, tampon | **un lien utile** : la liste des pièces attendues d'un chantier s'y saisit |
| `/ged/retention` | durées de garde, archives légales, blocages | non | politique, archive, blocage | garder caché ; les durées informent seulement |
| `/ged/tags` | étiquettes et liens entre documents | non | étiquette, affectation, lien vers un client | garder caché |
| `/ged/coffres` | documents réservés à une personne | non | coffre | garder caché jusqu'à un besoin réel |
| `/ged/regles-dossier` | action automatique au dépôt | non | règle | garder caché ; une règle active agit sur chaque dépôt |
| `/ged/regles-acl` | accès selon une étiquette ou un type | non | règle | candidat au retrait : ouvre des accès hors de l'écran des rôles |
| `/ged/routages` | où l'ERP range factures et avoirs | non | routage | garder caché ; **les routages présents servent** |
| `/ged/planifications` | rappel à date sur un document | non | planification | candidat au retrait : double le module Tâches |

L'assistant cite déjà `/ged/approbation` et `/ged/coffres` dans son manuel : une personne peut donc y être envoyée.

## Questions au fondateur

1. Où ouvrir les signatures : une cinquième entrée « Signatures » au menu, ou un bouton dans Documents comme
   « À classer » ? Conseil : le bouton.
2. Retirer les deux candidats (`regles-acl`, `planifications`), ou les laisser cachés ? Conseil : les laisser cachés
   tant que personne n'a vérifié en production qu'ils sont vides.
