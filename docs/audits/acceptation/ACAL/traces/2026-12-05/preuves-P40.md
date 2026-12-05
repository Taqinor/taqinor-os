# Preuves P40 (calepinage L5, lot 11) - relecteur neuf

Pile : front 127.0.0.1:5251, API 127.0.0.1:8041, compte anon_admin. Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/P40/`.
Aucun montant, aucun nom de client. Aucune action de masse utilisee. Aucune ecriture catalogue ni reglages societe.
Les ids cites par les taches viennent d'une autre base : les cas ont ete remontes sur des objets "Preuve-P40" (voir "Objets crees").
Note de methode : plusieurs captures sont des panneaux HTML rendant la reponse reelle de l'API (en-tete du panneau = route, compte, code HTTP) ; les captures de la liste `/calepinage` sont de vrais ecrans.

| id | verdict | clauses vues | capture |
|---|---|---|---|
| ACAL1950 | NON-JOUEE | fonction interne, sans route ni ecran ; il faudrait un shell serveur (docker interdit) | - |
| ACAL1553 | PROUVEE | Casablanca froid 4.18 C ; Fes -2.82 C ; detail "minimum de l'annee type du lieu (regle D-ACAL-80)" ; decisions.yml D-ACAL-80 = tmy. Comparaison avant/apres non faisable | 1553_casa.png, 1553_fes.png |
| ACAL1333 | clause 1 PROUVEE, clause 2 NON-JOUEE | carte du calepinage 5 : "6 points a regler" (verdict stocke) ; copie 374 : "5 points a regler" apres lecture de pret-a-envoyer ; 376 jamais lu : pas de pastille ; deux lectures de liste identiques (valeur et date de lecture) donc la liste ne relance aucun controle. Nombre de requetes : non mesurable sans acces serveur | 1333_a, 1333_b, 1333_c, 1333_d_api_liste.png |
| ACAL1309 | PROUVEE pour les valeurs ; "pas de recalcul" non prouvable par API | production annuelle liste = resultat pour 212, 211, 208 ; null/null pour 377, 376, 374 | 1309_liste_6.png |
| ACAL934 | DEFAUT | voir ci-dessous | 934_a_379_a_completer.png, 934_x_379_bloquant_terre.png |
| ACAL594 | nommage PROUVEE ; "a re-poser" NON-JOUEE | variantes #5 et #6 nommees par module sur 374, a_repaver:false ; le stock n'a que 3 modules de memes cotes (2384x1303), donc aucune variante a re-poser sans ecrire au catalogue | 594.png |
| ACAL871 | clause 1 PROUVEE ; clause 2 NON-JOUEE | explications : 102 entrees, ordre famille/cle croissant, production.p50_kwh, electrique.voc_froid, batterie.capacite_utile presentes. Test serveur non joue | 871.png |
| ACAL730 | clause 1 PROUVEE ; clause 2 NON-JOUEE | soleil-legal : 60 le 2026-02-11, 0 le 2026-03-20. Le fuseau vient du profil societe (Africa/Casablanca), non modifiable ici | 730_2026-02-11.png, 730_2026-03-20.png |

## ACAL934 - DEFAUT
Reproduction : calepinage 379 (copie, 8 panneaux, sans module ni onduleur, justification de terre saisie), GET `pret-a-envoyer/`.
Affiche : etat a_completer ; `points` a la racine = 8 alors que `publication.points` = 2 (titre "A completer : 2 points"), nombre_a_regler = 2, nombre_bloquants = 0. Le meme dossier annonce donc 8 et 2 points. Releve anterieur (console seule, non cite) : 13 contre 4 sur une copie de 206.
Sans la justification de terre, ces copies passent en bloquant (TERRE_JUSTIFICATION_MANQUANTE) avec manquantes vide (934_x_379_bloquant_terre.png).
Limite : etat observe passe de a_completer a bloquant dans le temps sur 379 avant ma saisie de la terre ; cause non determinee.

## Autres observations
- Liste : #211 kwc null en liste mais 21.45 dans le resultat ; #208 kwc 21.45 en liste contre 20.02 dans le resultat (1309_liste_6.png). A verifier : ecart de definition ou incoherence ; non juge.
- Le lead 1649 (sans GPS) ne peut pas etre duplique : 409 "Le lead n'a pas de repere toit".
- Une date invalide sur soleil-legal renvoie 400 nommant `date` (lecture console, non capture).
- Captures 1553_casa, 730_x et 934_a produites mais non relues visuellement apres la compaction ; leurs valeurs viennent de la sortie console du script.

## Objets crees
Leads "Preuve-P40" et calepinages dupliques : 374 (copie de 5, variantes #5 et #6 ajoutees), 375 (copie Fes, sans plan), 376, 377, 378 (entree-electrique modifiee), 379 (entree-electrique : justification de terre). Liste exacte dans `objets.json` du dossier des captures. Rien supprime.
