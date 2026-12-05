# Preuves R10 — 2026-12-05 (pile de revue, compte anon_admin)

Captures et sorties : `C:/dev/taqinor-pile-revue/tmp/preuves/R10/` (fichiers `.out` et `.png` cités).

| id | verdict | clauses vues (texte lu) | capture / sortie | reproduction si défaut |
|---|---|---|---|---|
| ACAL627 | PROUVEE sur API, partiel | Module+onduleur 1000 V, 22 modules, Tmin -5 : 200, verdict bloquant, Voc à froid non conforme, borne nommée « tension maximale absolue de l'onduleur (1 000 V) » ; avec onduleur 600 V la borne dit « (600 V) » ; temperature_min_c absent : 400 qui le nomme ; produit absent : 404 « Produit introuvable dans le catalogue de la société. » ; fiche incomplète : verdict « indetermine », contrôles vides, manquantes nommées. NON jouées : 404 produit d'une autre société (une seule société sur la pile), contrôle « rien écrit » séparé. Aucun écran ne porte cette route. | ACAL627_a.out | — |
| ACAL860 | PROUVEE sur API (réserve) | Scan de 420 calepinages : tous 200, contrôles triés bloquant/a_regler/info/ok, 25 codes tous produits (aucun réservé), forme = contrat ; cas rouges réels (420, 419…), orange, info, ok ; pret=true pour 6 ; ?etape=electrique 200, ?etape=bidon 400, id absent 404 ; lecture seule (modifie_le/statut identiques). Écran vu sur 250 (panneau électrique). Réserve : aucun calepinage solaire tout vert (terre_protections bloquant partout), 404 autre société non jouable. | ACAL860_scan.out, _all.out, _forme.out, ACAL860_06_250_pret_ecran.png | — |
| ACAL858 | PROUVEE | 391 : « materiel_designe » à régler « Non désigné », cause « module PV non désigné » ; 359/327/280 : « onduleur non désigné — désignez-le dans l'onglet Matériel électrique » ; 275/252/333 : « Fiche incomplète : tension DC maximale absolue de l'onduleur ». À l'écran (359) : ligne orange « Matériel électrique désigné / Non désigné » avec Régler dans « Prêt à envoyer ? 4 points à régler » ; verdict « À compléter » et non « Publiable ». Matériel choisi par le moteur : ok (conforme). Non vu : la cause dans l'infobulle « ? » (bouton non ouvert). | ACAL858_01_materiel_non_designe_ecran.png, _04_391_sans_materiel.png, _05_359_onduleur_non_designe.png, ACAL858_*.out | — |
| ACAL859 | NON JOUABLE (partiel) | Vu : l'écart PVGIS est « info » (« Non comparé » ou un pourcentage) sans tolérance saisie = « info sans tolérance ». Non jouées : passage à « à régler » avec tolérance (écrire tolerance_validation_pct = réglage société, interdit) ; dossier incomplet nommé (aucun gabarit, pays non renseigné : écriture interdite). | ACAL858_859_rows.out | — |
| ACAL687 | PROUVEE | Copies 421/422. Rien saisi : « Le nombre de phases du branchement n'est pas saisi… ». Phases=1 seul dans Saisies électriques : « le branchement est saisi à 1 phase(s), mais la fiche onduleur ne publie pas son régime… », source « saisie — phases (Saisies électriques) ». Phases=3 dans Raccordement : « saisi à 3 phase(s)… », source « saisie — phases (Raccordement, prioritaire sur Saisies électriques) » ; l'entrée stockée garde phases=1 (non réécrite). | ACAL687_03_verdict_phases1seule.png, ACAL687_03_verdict_raccord3.png, ACAL687_01_etape_electrique.png, ACAL687_*.out | — |
| ACAL964 | PARTIEL : clause 1 et lecture écran PROUVEES ; envoi PUT non joué | Registre : les 6 lignes enum ont un libellé par valeur. Écran Réglages (/calepinage/reglages) : modele_iam « Fresnel / ASHRAE / Martin et Ruiz — indisponible » (valeurs fresnel, ashrae, martin_ruiz) ; mode_meteo « Année type (TMY) / Plusieurs années réelles » ; transposition « Isotrope / Hay-Davies / Perez » ; décomposition « Erbs / DISC » ; dégradation « Linéaire / Exponentielle » ; règle qualité module : libellés longs. Valeurs techniques en `value` des options. Non joué : l'envoi du PUT (réglage société, écriture interdite). | ACAL964_a.out, ACAL964_b.out, ACAL964_01_modele_iam.png, ACAL964_02_regle_qualite.png | — |
| ACAL961 | NON COMMENCÉE à l'écran | Vu seulement via l'API : champs_preset = {cle, libelle, type, unite, valeurs} (unités m, °). Écran Bibliothèque non joué. | ACAL964_raw.out | — |
| ACAL675 | NON COMMENCÉE | — | — | — |

## Autres observations (sans verdict)
- Calepinage 20 (aucun pan dessiné, « Aucun pan dessiné ») : pret = true.
- Calepinage 250 (pompage) : pret = true avec 10 contrôles, 0 à régler ; le panneau « Prêt à envoyer ? » n'est pas affiché à l'écran pour ce type.
- Sur 421/422 le moteur désigne le matériel (provenance « moteur ») dès la fin du calcul du lead.
- Erreurs console 403 vues dans l'écran d'un calepinage, non investiguées.
- Écran Réglages : chaque liste « Valeur » contient une entrée « — aucune — » ; la liste de provenance en contient une aussi (deux « — aucune — » par ligne, dans deux selects distincts).
- Le détail GET d'un calepinage n'a pas de clé roof_layout ; une copie créée avec roof_layout source a un calepinage vide.

## Objets créés
- Lead 1694 avec calepinage 421 « Preuve-R10 copie 420 ».
- Second lead (voir objets.json) avec calepinage 422 « Preuve-R10 copie phases 1 seule ».
- Écritures uniquement sur ces copies (saisies phases, raccordement). Aucun réglage société, aucun catalogue, aucun devis.
