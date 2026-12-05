# Preuves R38 (pièces dans C:/dev/taqinor-pile-revue/tmp/preuves/R38/)

Sans montant ni nom de client. Non committé.
Code servi par la pile : `git log -1 --oneline` du dossier de code = `555d628df` (Merge PR #1612, 2026-12-05 12:55). Front http://127.0.0.1:5251, API http://127.0.0.1:8041/api/django/. Compte anon_admin.

## Choix des tâches
Retenues (5 premières lignes `[BLOCKED: code livré le …]` sans trace, jouables sans simulation de production, sans écriture des réglages société, sans envoi de devis, code antérieur à 555d628df) :
- ACAL979 (postes de pertes et leur source)
- ACAL698 (réglages utilisés, ligne des valeurs publiées)
- ACAL1171 (ligne « un seul chiffre de production »)
- ACAL807 (onglet Pompage : niveau d'eau, réservoir jour par jour, alertes)
- ACAL877 (« ? » de la famille pompage)

Écartées (une raison chacune) :
- ACAL384, 404, 499, 1194, 521, 701, 704, 716, 840 : déjà dans une trace existante, ou preuve exigeant une simulation de production, une écriture des réglages société ou un envoi de devis (non rejouées une par une ; liste établie sur tmp/ids38.txt et tmp/traced38.txt).
- ACAL815, 820, 821 : même onglet Pompage que 807 mais au-delà des cinq retenues (cinq maximum).
- Toute tâche livrée après 555d628df : écartée (code non servi).

## Objets créés (tous à moi)
- lead 1793 ; calepinage 519 ; devis brouillon 707 (DEV-202612-0036) ;
- lead « Preuve-R38 pompage » (agricole) ; calepinage 520 = copie de 500 faite par `dupliquer/` (variantes_copiées 0), pour l'onglet Pompage.
Rien d'autre écrit : pas de réglage société, pas de catalogue, pas de simulation, pas de devis envoyé.

## ACAL979 — PROUVÉE sauf un cas
- Clause postes de pertes : 979_pertes_518.json, 979_01_postes_de_pertes.png -> postes et source affichés.
- Clause valeur saisie : 979_pertes_519_saisi.json, 979_02_saisi.png -> la valeur saisie est reprise avec sa source.
- Non joué : cas « valeur ASHRAE » : exige d'écrire les réglages société (interdit). Geste pour finir : sur la pile dédiée, poser la clé société correspondante puis relire `pertes/`.

## ACAL698 — PROUVÉE sauf un cas
- Clause ligne présente : 698_01_ligne.png, 698.out, 698b.out.
- Clause détail des réglages utilisés : 698_02_reglages_utilises.png.
- Non joué : cas « ligne ABSENTE » (devis sans valeurs publiées) : pas de devis de ce type sans envoi/simulation.
- Observation : « 13 comptés contre 16 lignes marquées » (décompte qui ne colle pas) ; le tableau de détail montre du JSON brut et des clés brutes au lieu de mots simples. À corriger côté produit (DÉFAUT d'affichage, sévérité faible).

## ACAL1171 — PARTIELLE
- Clause « info, règles d'avant le 21/11 » : 1171_un_seul_chiffre_519.json, 1171_03_ligne_ecran.png, 1171c.out -> la ligne s'affiche avec ce libellé (un nouveau devis porte le niveau 14).
- Non joué : branches « à régler » et « ok » : exigent un devis de niveau 15 (règles de pose réelle) et une simulation de production, hors périmètre. Geste pour finir : devis niveau 15 simulé, puis ouvrir Documents > Panneaux.
- À vérifier : écart d'en-tête « 6 panneaux / 30 panneaux » sur 519, non reproduit deux fois.

## ACAL807 — PARTIELLE
- Clause (1) groupe « Le niveau d'eau » : 807_01_niveau_eau.png, 807.out -> champs niveau été/hiver, calage, tubage, débit d'exploitation, 12 pastilles de mois (12 comptées), tous les champs à 44 px de haut.
- Clause (2) sans calcul : 807_05_sans_reservoir.png -> « Bilan du réservoir non calculé : production non calculée » avec deux cartes « Pompage direct / Avec le réservoir » qui disent quel champ remplir. Motif lisible.
- Clause (2) carte chiffrée (jours de manque, jours pleins, besoin couvert, 12 barres) : NON JOUÉE. Cause : 807_api_sans_courbe.json et 807_reponse_ui.json montrent `pompe: null`, `volumes: null`, `bilan_reservoir.calcule: false` pour tous les HMT et débits essayés (cinq combinaisons) : le catalogue de la pile ne contient aucune pompe à courbe chiffrée. Geste pour finir : édition du catalogue (D-ACAL-182) avec sauvegarde avant et restauration prouvée après, ou pile avec pompe à courbe.
- Clause (3) alertes sous le champ fautif (`immersion_minimale`, `diametre_tubage`, `plafond_forage`) : NON JOUÉE, même cause (alertes vides avec calage 20 m et débit d'exploitation 2 m3/h : 807_03, 807_04). Même geste.
- Persistance n/a : la réponse porte `enregistre`/`motif_non_enregistre` ; non relu en détail.

## ACAL877 — PROUVÉE (une grandeur non vue)
- Clause « chaque grandeur porte un ? » : 877_01_grandeurs.png, 807.out (liste dt) -> « ? » sur HMT saisie, débit à cette HMT, pompe retenue, variateur assorti, autonomie du réservoir, source d'irradiation, volumes mensuels.
- Clause « débit à la HMT » : 877_02_debit_hmt_pourquoi.png -> « Débit lu sur la courbe de la pompe à la hauteur manométrique servie : valeur non publiée. » conforme.
- Clause « pompe sans courbe » : 807_05 / 877_01 -> « Courbe non publiée par la fiche de cette pompe : aucun tracé n'est dessiné » et « non calculé — pompe sans courbe », avec « ? ».
- Non vu : la couverture (`couverture_pct_mois`, tous null sans pompe à courbe).
- Observation : le script 877.out a lu la mauvaise zone live pour les textes des autres « ? » : seule la capture du débit à la HMT est lue.

## Observations transversales
- Console : deux réponses 403 (« Failed to load resource ») lors du chargement de l'onglet Pompage sur 520 ; ressource non identifiée, à vérifier.
- 1171, 807 : la pile ne permet pas les branches chiffrées sans simulation ou catalogue ; ces tâches restent PARTIELLES, pas défaut produit.
