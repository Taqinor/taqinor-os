# Aujourd'hui, lot 4 tour 1 : FIDÈLE

Pile `chl5`, commit 42a4922390, horloge du navigateur figée au vendredi 25/12/2026 (10 h 30, UTC+1). Captures : `../preuve-1/`. Types : a FORME, b DONNÉE, c clé NON SERVIE, d GARDÉ. « Simulé » = réponse du serveur remplacée dans le navigateur, rien n'est écrit dans la base.

Profil rev_responsable, 1440 × 900. Captures : `Aujourdhui-reel.png`, `Aujourdhui-dessus-dessous.png`, `G4-auj-detail.png`, `G1-auj-kasbah-1.png`, `G1-auj-kasbah-2.png`.

Cadres identiques à la maquette (cartes y 88, hauteur 176 ; panneaux y 280, hauteur 604). Aucun écart de forme ; les différences viennent du nombre d'équipes et de lignes. Totaux cohérents : 15 = 10 + 4 + 1 ; étapes 4+2+3+2+2+2 = 15.

## Sort des écarts

| Id | Sort | Vu | Preuve |
|---|---|---|---|
| « jour 1 sur 1 » | réglé | n'apparaît plus | `Aujourdhui-reel.png` |
| Dialogue de Kasbah | réglé | « Reprise de la pose » dès l'ouverture, sans saut de taille | `G1-auj-kasbah-1.png` |
| T12-AU-1 chantier sans date | réglé | Villa Idrissi nommée, date à fixer | `Aujourdhui-reel.png` |
| T12-AU-3 équipe sans chantier | réglé | « Karim : sans chantier » | `Aujourdhui-reel.png` |
| T12-AU-4 liste coupée | partiel | 9 lignes, la 7e touche le pied | `Aujourdhui-reel.png` |
| Riad Fassi en double | réglé | une ligne, deux boutons | `Aujourdhui-reel.png` |
| Bandeau de pluie | réglé | « Pluie annoncée dimanche 27 à Fès (météo de la ville) : pose à revoir (Riad Fassi). » | `Aujourdhui-reel.png` |

## Reste, hors verdict

Vient des quantités semées : 5 équipes, donc 6 px entre les cartes ; 9 lignes à traiter.

Défaut à part, **L4-X-1** (moyen, plusieurs écrans) : au même instant et dans la même session, « Tout est à jour » dit **09:30** ici et au Planning, mais **10:30** sur la Fiche et « Tous les chantiers ». Gestes : ouvrir Aujourd'hui, puis une fiche, et comparer l'heure en haut à droite. Attendu : une seule heure. Preuve : `G1-plan-Mois.png` et `Aujourdhui-reel-geo.json` contre `Fiche-reel-73-geo.json`. Se corrige sans le fondateur. À vérifier sur un vrai appareil : laquelle est juste, le navigateur de l'essai pouvant porter d'anciennes règles d'heure du Maroc.

À ne pas casser : totaux cohérents ; « Voir le détail » ; « Confirmer la pose », qui mène à la bonne fiche.

À vérifier : T12-AU-2 sur la ligne « Villa Opposée » (non revue dans ce cas précis).

Non essayé : envoi d'une reprise de pose.

Laissé dans la base : rien.
