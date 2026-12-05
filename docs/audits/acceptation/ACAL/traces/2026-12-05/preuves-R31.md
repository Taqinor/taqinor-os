# Preuves R31 - écran Résultats à jour (A2, A3, A5) et ACAL711 / ACAL712

Pile de revue (5251 / 8041), anon_admin, 1440x900 clair. Dossier : `C:/dev/taqinor-pile-revue/tmp/preuves/R31/` (chemins relatifs). 4 simulations lancées (jobs 620, 623, 624, 625), une à la fois. Aucun devis envoyé, aucun réglage société écrit. Noms de projet rognés sur les fichiers A*.

## Pièces
| pièce | fichier |
|---|---|
| A2, même taille, sans devis ni désignation : « Production la première année » | A2_meme_taille_ecran.png, A2_meme_taille_cote_a_cote.png (copie 503) |
| A2, même taille, devis lié et onduleur désigné : « Production simulée de la pose » | A2_devis_lie_ecran.png, A2_devis_lie_cote_a_cote.png (copie 502) |
| A2, autre taille | NON JOUÉE (pas de simulation restante) ; état périmé de R29 : R29/A2_ecran.png |
| A3, écran entier à côté de la maquette | A3_ecran_entier.png, A3_cote_a_cote.png (503) ; A3_ecran_entier_502.png (502) |
| A5, devis lié et à jour | A5_devis_lie_cote_a_cote.png ; d1_haut.png ; d1_txt.txt ; d1_devis_gen.png |
| A5, autre taille | NON JOUÉE |
| Données brutes | res502.json, pret.json, u1..u3_*.png/txt, d1_*.png/txt |
| 712, Verdict électrique | v712_verdict.png, v712_txt.txt |
| Scripts | a.mjs à r.mjs, lib2.mjs, mk2.py |

## Textes relevés
- A2 même taille propre (503, conception 4,29 kWc / 6 panneaux = pose) : titre « Production la première année », « 7 428 kWh », « 1 731 kWh par kWc · année moyenne (P50) ». Pas de bandeau du haut.
- A2 même taille avec devis lié (502) : bandeau « Production de la conception : 6 744 kWh par an » + « Onduleur désigné à la main « Onduleur hybride Deye 5kW Monophasé » : il sert l'option avec batterie ; l'option sans batterie garde l'onduleur choisi par le moteur. » ; titre « Production simulée de la pose », « 7 428 kWh ». Même avant le devis (502, 1re simulation) : même titre, à cause de la désignation.
- A3 : trois tuiles (pas de 4e « Écart avec PVGIS » comme la maquette), « Mois par mois », « Du soleil au réseau », note grise « Ce qui est supposé : allée technique de 0,60 m (valeur du moteur : rien n'est réglé) À renseigner : panneau Allées de l'atelier », ligne « Année basse ... 6 996 kWh » et phrase « La fiche du module ne porte pas sa dégradation... », bouton or « Préparer les documents », « Détail des pertes et réglages ». Le bloc « Ce que ce résultat suppose » à puces (Poussière, Vieillissement initial, Écarts entre panneaux) de la maquette est ABSENT ; remplacé par la note du bas et le bloc « 13 réglages utilisent des valeurs publiées ».
- A5 (502, `conception.devis_lie` = brouillon, `a_jour` true) : AUCUNE ligne « Le devis annonce » (grep « annonce » : 0 occurrence), aucun nom de devis sur l'écran. `ecart_devis` null avec `ecart_devis_motif` « Écart au devis non calculé : ce devis imprime une production recalculée à son rendu (règles corrigées, ou chiffrage C&I ou agricole) ; l'atelier ne la lit pas sans rendre le devis. » : ce motif n'est pas affiché.

## Verdicts
- ACAL711 : PARTIELLE. Seule la clause « sans seuil de dérivation, étape omise » est vue (503 : étape mismatch_ombrage `entree` null, motif « Aucun seuil d'accès solaire de dérivation n'est saisi pour cette société... »). Clauses non jouées : `chaines[]` avec `bornes`, `ecart_bornes_pct`, `modules_ombres`, cascade de deux pans avec `entree.bornes` null et `bornes_motif`. Il faut un seuil société (réglage tenu par un autre relecteur) et un calepinage à deux pans avec accès solaire par module.
- ACAL712 : PARTIELLE. Vu : Verdict électrique (503, Expert, `?onglet=verdict-electrique`) sans chaîne touchée ne rend AUCUNE carte (« touchée par l'ombre », « Parades » : 0 occurrence, 0 élément `acal712-*`). Non joué : la carte positive, ses phrases, la liste de parades sans chiffre, « Modifier une chaîne » (même pré-requis que 711).

## Observations
- Dès l'ouverture, le calcul de la conception du lead (« en cours de calcul », quelques secondes) rend la simulation fraîche « périmée » (503 : u1 « Simulation à jour · 20:09 », puis u2 « Calcul à refaire » après l'arrivée de la conception, onduleur passé à « 1 onduleur 5 kW »). Une relance a corrigé (u3).
- « Générer le devis » à l'atelier ne génère rien tant que le verdict électrique bloque (terre) : 409 « Le verdict électrique est bloquant » ; l'en-tête bascule seulement sur l'étape Documents.
- Un devis lié et à jour n'est pas nommé à l'écran Résultats (A5).

## Objets créés / remis
Leads 1776 et 1777 ; calepinages 502 et 503 (copies de 488) ; devis 706 brouillon, non envoyé, lié à 502. Sur 502 et 503 : entrée électrique `inclure_prise_terre` = vrai ; sur 503 `onduleur_produit` = null (désignation retirée). Facture du lead 1777 passée à 2500 puis remise à 900 (relu). Rien n'a été supprimé : objets d'essai laissés sur la pile.
