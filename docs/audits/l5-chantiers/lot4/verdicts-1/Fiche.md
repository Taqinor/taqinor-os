# Fiche du chantier, lot 4 tour 1 : FIDÈLE

Pile `chl5`, commit 42a4922390, horloge du navigateur figée au vendredi 25/12/2026 (10 h 30, UTC+1). Captures : `../preuve-1/`. Types : a FORME, b DONNÉE, c clé NON SERVIE, d GARDÉ. « Simulé » = réponse du serveur remplacée dans le navigateur, rien n'est écrit dans la base.

Profil rev_directeur, 1440 × 900, chantiers 73 et 69 (celui de la maquette) ; contrôles sur 72, 75, 78, 81, et 73 en technicien. Captures : `Fiche-reel-73.png`, `Fiche-reel-69.png`, `Fiche-dessus-dessous.png`, `G4-fiche75.png`, `G4-fiche78.png`, `G4-fiche81.png`, `G4-tech-fiche73.png`, `G5-menu72.png`.

Sur 69, cadres, textes et boutons sont à la place de la maquette : bandeau y 88 à 276, cartes de droite à y 292, 508 et 726. Aucun écart de forme, aucune clé manquante dans cet état.

## Sort des écarts

| Id | Sort | Vu | Preuve |
|---|---|---|---|
| T6-3 alertes de l'en-tête | réglé | 75 : « Réception à faire, posé il y a 8 jours » et « 2 réserves ouvertes » ; 69 : deux alertes | `G4-fiche75.png` |
| T10-2 matériel sans liste | réglé | 81 : « à renseigner », rond ambre, pas de coche verte | `G4-fiche81.png` |
| « Date de pose à fixer » dans le fil | réglé | 69 | `Fiche-reel-69.png` |
| Point 8, phrase sous l'action | partiel | présente sur 69 ; absente sur 75, 78 et 81 | `G4-fiche78.png` |
| Point 9, « Photos 0 » | réglé | chiffre affiché | `Fiche-reel-73.png` |
| Texte du 78 | réglé | « à déposer », une ligne | `G4-fiche78.png` |
| RC7-8 | réglé | pas de « (Recette) » | `G4-fiche75.png` |
| F12-1 | réglé | renvoi à l'onglet « Photos » | captures G1 |
| Ligne 82-21 cliquable | réglé | ouvre la bonne section | `G4-fiche73-8221.png` |

## Reste, hors verdict

Se corrige sans le fondateur : (a, mineur) phrase d'explication absente sous « Fixer la réception avec le client » (75) et « Demander l'acompte » (78, 81).

Vient des données semées : « Signé : à renseigner » sous une étape verte ; « suivi par » ; notes d'accès ; puissance de l'onduleur ; échéance de 60 % au lieu de 40 %.

Attend le fondateur : rien.

Défaut à part, **L4-FIC-1** (mineur) : ouvrir la fiche 81 (client ayant refusé le contact) provoque `409 GET /installations/chantiers/81/lien-whatsapp/` et une erreur de console. Rien de visible : Appeler et WhatsApp sont bien fermés avec leur raison.

Droits : le technicien ne voit sur 73 ni carte « L'argent » ni montant, et l'action est « À faire par le responsable du chantier. » sans bouton. Le coût prévu n'est montré qu'au directeur.

À ne pas casser : ces droits ; le refus de contact ; l'alignement avec la maquette.

À vérifier : fil du 75 « Date de pose réelle : vendredi 25 décembre » alors que la fiche dit posé le 17 (semis ou produit).

Non essayé : F-10 (« Replanifier la pose » est bien visible sur 72, le dialogue n'a pas été ouvert) ; T10-3, T7-6, T6-4, T6-6 non jugeables ici ; en-tête du 82 non regardé.

Laissé dans la base : rien.
