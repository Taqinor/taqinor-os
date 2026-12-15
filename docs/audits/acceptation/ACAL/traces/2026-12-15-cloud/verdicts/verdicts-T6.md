# Verdicts T6 (+ re-jugement T3bis) — vérificateur neuf, lecture seule

Base : branche cloud/preuves-demo, HEAD 4f5b2352, arbre propre. Calepinage démo 161 (lead 165), API 8002, faux PVGIS (Casablanca 2020) : aucun chiffre de production / économie / % n'est jugé.
Scripts relus : zzcloud-T6*.spec.js, zzcloud-ACAL1552qua, -ACAL1643bis, -ACAL1667bis. Recherche `request.post|patch|put|delete|innerHTML|.value=|dispatchEvent|localStorage|setAttribute|remove()` → 0 ligne : aucun résultat fabriqué par le script (lecture `innerText`, clics, molette, captures uniquement).
Aucun test exécuté (pas de pile, pas de suite).

| tâche | verdict | preuve (capture ouverte, valeur, code) | reste (clause manquante, geste, où) |
|---|---|---|---|
| ACAL1657 | non | Libellé vu seulement dans le cas « non calculée » (aucune composante servie). Code `LigneSurLaDuree.helpers.js::libelleAnneeBasse` : `noms.length <= 1` ⇒ « variabilité météo seule » ; `incertitude.py::_composantes` l.282-303 : σ modèle saisi seul + fenêtre 1 an ⇒ composantes = [modele_simulation] ⇒ libellé FAUX (« météo seule » alors que c'est le modèle seul). | Cas « météo seule servie » et « autres composantes nommées » non vus. Geste ICI : Réglages › saisir σ météo + source, simuler ; puis ajouter σ modèle, re-simuler ; lire la ligne « année basse ». Corriger le libellé du cas σ modèle seul. |
| ACAL1634 | non | Motif d'omission + lien « Voir la fiche du module » vus (T6_22deg_enregistre en Expert ; pied Guidé T6_c_guide_resultats_bas). Code `LigneSurLaDuree.jsx` / `PiedResultats.jsx` (`cibleDuMotifDuree`, « Dans N ans » si projection ≥ 2). | Branche « avec dégradation ⇒ Dans 25 ans » non vue. Geste ICI : catalogue › fiche module › renseigner la dégradation annuelle, re-simuler, Résultats. |
| ACAL1631 | non | Tuile « De la consommation » présente ; courbe bleue de consommation dans le graphique Guidé (conforme à la maquette Resultats.dc.html), le graphique remplit la carte (T6_c_guide_resultats_haut / _bas). Code `GraphiqueMensuel.jsx` l.144-148 « Consommation non tracée : <motif> ». | Cas « — + motif, pas de courbe » non vu. Geste ICI : calepinage SANS `layout.consumption`, lead C&I, simuler, Guidé › Résultats. |
| ACAL1939 | non | L'objet (`ResultatIncomplet.jsx` l.253-258, « Voir les étapes » du compte « N pertes » → scrollIntoView `[data-zone="avance"]`) n'a pas été rendu : résultat complet. « Voir les 26 étapes » de T6_d_voir_etapes est `CartePostesPertes.jsx` l.94/133, autre composant. | Geste ICI : produire un résultat INCOMPLET, cliquer « Voir les étapes » dans le compte des pertes, capture 1440×900 montrant la zone avancée en vue. |
| ACAL1655 | non | T6d_etapes.txt : 0 occurrence des 6 tournures (dérate, non modélisée en v1, PV*SOL, littéral de code, Le silence est explicite, fiche de le module). MAIS « VUE » (capitales) dans le motif Neige, l.121 du texte ; source `neige.py:56` « l'étape figure dans la cascade pour être VUE » (même tournure `qualite_module.py:135`). | Défaut ÉCRAN réel (texte fixe du code, pas le faux). Corriger neige.py:56 et qualite_module.py:135, rejouer ICI Expert › Pertes › étapes. |
| ACAL1633 | non | 2 colonnes (Mois / P50) vues (T6_e_prod_1/_2). Cause : script ouvre `?mode=expert` ; `PanneauProduction.jsx::TableauMensuel` appelle `useModeExpert()` SANS l'argument URL, alors que l'en-tête / `LigneSurLaDuree` passent par `useExpertParUrl` (ACAL750/762 « même écran par les deux chemins »). Préférence mémorisée = Guidé ⇒ tableau guidé sous un en-tête Expert. | Défaut ÉCRAN réel sur le chemin URL (jumeau `useExpertParUrl` non utilisé), pas un artefact du faux. Geste ICI : bascule « Expert » cliquée dans l'en-tête, Résultats › Production, capturer le tableau (attendu : 6 colonnes ou « — non servi par la simulation »). Et corriger le chemin `?mode=expert`. |
| ACAL1630 | non | Guidé : « Ce qui est supposé — allée 0,60 m — À renseigner » vu (T6_c_guide_resultats_bas), empilé sous « Ce que ce résultat suppose ». Expert › Production : section absente — `<Suppose>` monté seulement dans `EtapeResultats.jsx:8/598`, jamais dans `PanneauProduction.jsx`. En plus : `suppositions.py` l.98-107 ne lit que le réglage société (« rien n'est réglé ») alors que `PanneauAllees.jsx:338-357` écrit `alleeTechnique` dans le document et que `entreeMoteur.ts::largeurAlleeMoteur` l.154-159 prend le document d'abord ⇒ la supposition peut contredire la largeur réellement utilisée (code ; non vu à l'écran). | Défaut code réel (pas un artefact). Point de spec ouvert dans la tâche même (« À trancher lot 24 verdicts-R87 D3 » vs ACAL1304), aucune entrée decisions.yml ⇒ au FONDATEUR de trancher si Expert › Production doit porter la section. Puis geste ICI : Expert › Production, capture. |
| ACAL1914 | non | Seul le cas complet vu : carte Panneaux « Production la première année … » (T6_c_guide_panneaux) = chemin préexistant `panneaux/sources.js::productionPubliee`. Objet de la tâche = `simulationIncomplete` + texte `EtapePanneaux.jsx:625-628` (« résultat incomplet : borne haute ; N panneaux posés non raccordés ») : non rendu. | Geste ICI : résultat incomplet avec panneaux hors chaîne, puis Guidé › Panneaux ; et cas « pas de simulation ». |
| ACAL1608 | non | « Courbe de base : courbe saisie dans l'atelier » est VRAI pour l'état injecté : l'exemple du contrat `roof_layout_v2.schema.json` porte `consumption` (courbe24, été 1,2 / hiver 0,9) ; contrôle main : janv 16×31×0,9 = 446, juil 16×31×1,2 = 595. `courbe_charge.py::_SOURCES_DE_BASE` : layout > … > facture_lead. | Artefact de la PRÉPARATION (pas du faux, pas de l'écran). Scénario « rien saisi » non joué. Geste ICI : layout créé SANS `consumption`, lead résidentiel 900 MAD, simuler ⇒ attendu « Courbe de base : facture du lead » + autoconsommation ; puis lead C&I (motif conservé). |
| ACAL1652 | non | Libellé mppt « Plage de tension de l'onduleur » vu (T6d_etapes l.140 ; `nomsPertes.js:28`). Clause « coefficient cité une fois » non vue (résultat complet). | Geste ICI : fiche module SANS coefficient de température, simuler, « Pour un résultat complet ». Défaut voisin réel : ligne « Aucune norme électrique… » en double (voir Défauts). |
| ACAL1552 | non | 42 à 0,36 m vu sur la carte moteur (ACAL1552qua_carte_03), appliqué, enregistré, rechargé à 42 (ACAL1552qua_recharge_036, « Enregistré à 17:39 » ; la trace dit 17:38, inexactitude mineure). | « 42 à 0,30 m » = ARTEFACT de l'état injecté (document `alleeTechnique 0,8 saisie` issu de l'exemple du contrat ; JSON qua allee_m 0,8) : l'atelier envoie correctement l'allée du document, pas un défaut produit. Geste ICI : retirer `alleeTechnique` (ou 0,60), rejouer 0,30 ⇒ attendu 56 (D-ACAL-251, decisions.yml:7533). Non prouvé : « charger / enregistrer sans changement n'écrit rien » (aucun journal réseau ni horodatage avant/après) — geste ICI avec l'onglet Réseau. D8 retraits périmés : RÉEL (voir Défauts). |
| ACAL1667 | sans réserve | 40 ≥ 30 : aucun avertissement (ACAL1667bis_40_ge_veille). 20 < 30 : avertissement orange + « Déclaration enregistrée. » (ACAL1667bis_20_lt_veille). Après rechargement l'avertissement est servi (ACAL1667_4_relu). Code `hors_reseau_declaration.py:71-75` (demarrage < veille). Script : défilement seulement. | — |
| ACAL1643 | sans réserve | La tâche exige barres entières + chiffres clés sans chevauchement, PAS « tout en vue sans défiler ». 1440 : 12 barres entières, chiffres non chevauchés (ACAL1643_1440_barres). 375 : 12 barres + 4 chiffres, aucun chevauchement (ACAL1643bis_2_cles_en_vue). Code `consommationMois.ts::htmlBarres` l.86 (flex 1 1 0, min-width 0). | — (D6 hors clause, voir Défauts). |

## Points à trancher

(a) Écran ou artefact du faux PVGIS :
- 1633 tableau à deux colonnes : défaut ÉCRAN réel sur le chemin `?mode=expert` (`TableauMensuel` sans `useExpertParUrl`). Pas le faux.
- 1630 « Ce qui est supposé » absent d'Expert › Production : défaut CODE réel (`Suppose` non monté dans `PanneauProduction.jsx`), sous réserve de la décision du fondateur (D3 vs ACAL1304).
- 1655 « VUE » dans le motif Neige : défaut ÉCRAN réel, texte fixe `neige.py:56` (+ `qualite_module.py:135`).
- 1652 « Aucune norme électrique… » en double : défaut ÉCRAN réel ; aussi sur ACAL1552qua_recharge_036 (calepinage sans simulation) donc indépendant du faux. Cause : `cables.py:670-674` et `protections.py:372-378` ont chacun `_sans_norme()` → même `MOTIF_SANS_NORME`, codes différents ; `parcours_guide.py::regrouper_manque` l.80-119 déduplique par (code, onglet, champ), pas par message.
- 1608 « courbe saisie dans l'atelier » : ni écran ni faux — artefact de la PRÉPARATION (consumption de l'exemple du contrat injectée par `creerCal`) ; l'origine affichée est exacte pour cet état.

(b) ACAL1552 : « 42 à 0,30 » s'explique par l'allée 0,8 m du document injecté → artefact, pas défaut. Les retraits périmés postés par la carte (D8) sont RÉELS : JSON ter posts[0] rives 0,5 pendant que les champs lisent 0,36 ; `AtelierPanneaux.jsx:339-347` compose `entree={builderApi?.entreeMoteur?.()}` au RENDU (le commentaire l'admet) et `RemplissageProuve.jsx::remplir` poste ce prop tel quel. Verdict : non.

(c) ACAL1643 : la tâche demande des barres qui tiennent et des chiffres clés non chevauchés, pas tout en vue sans défilement à 375 px. Les deux sont vus ⇒ sans réserve.

## Défauts

| # | geste | attendu | vu | réel ? (écran / artefact) | tâche |
|---|---|---|---|---|---|
| D1 | Expert › Pertes › étapes, motif Neige | texte client sans tournure de code | « …pour être VUE » | réel, écran (`neige.py:56`, `qualite_module.py:135`) | ACAL1655 |
| D2 | `?mode=expert` › Résultats › Production | tableau mensuel complet | Mois / P50 sous en-tête Expert | réel, écran (`PanneauProduction.jsx::TableauMensuel` sans URL) | ACAL1633 |
| D3 | Expert › Résultats › Production | section « Ce qui est supposé » | absente | réel, code (à trancher fondateur D3/ACAL1304) | ACAL1630 |
| D4 | Résultats, « Ce qui est supposé » | allée = largeur réellement utilisée | « 0,60 m, rien n'est réglé » quel que soit `alleeTechnique` du document | réel, code (`suppositions.py` l.98-107 vs `entreeMoteur.ts` l.154-159) ; non vu à l'écran | ACAL1630 |
| D5 | ligne année basse, σ modèle seul | libellé « modèle seul » | code donne « variabilité météo seule » | réel, code ; non vu à l'écran | ACAL1657 |
| D6 | consommation 12 mois à 1440 | champs de mois contenus | champs qui débordent (ACAL1643_1440_barres) | réel, écran, hors clause | ACAL1643 (à ouvrir à part) |
| D7 | liste « À compléter » | une ligne par message | « Aucune norme électrique… » ×2 | réel, écran (dédup par code) | à ouvrir (vu sur 1652/1552) |
| D8 | carte moteur après modif retraits | entrée postée = champs affichés | rives 0,5 postées, champs 0,36 | réel, écran (`AtelierPanneaux.jsx:347` composé au rendu) | ACAL1552 / D-ACAL-251, nouveau |
| D9 | « 1120 % » | — | capture non ouverte | non jugé | ACAL1552 |
| D10 | enregistrer son propre brouillon | pas d'alerte | bannière « BROUILLON D'UN AUTRE POSTE » (T6_22deg_enregistre) + 409 console inexpliqué | réel à l'écran, cause non établie | hors lot |
| D11 | « Voir les 26 étapes » (Du soleil au réseau) | — | ne défile pas | `CartePostesPertes`, hors objet ACAL1939 | hors lot |
| D12 | 42 à 0,30 m | 56 | 42 | ARTEFACT préparation (allée 0,8 du document) | ACAL1552 |
| D13 | Courbe de base | facture du lead | courbe saisie dans l'atelier | ARTEFACT préparation (consumption injectée), affichage exact | ACAL1608 |

## Captures OUVERTES (par moi)
T6_22deg_enregistre, T6_e_prod_1, T6_e_prod_2, T6_c_guide_resultats_haut, T6_c_guide_resultats_bas, T6_d_voir_etapes, T6_c_guide_panneaux, T6prep_10_apres_simuler, ACAL1552qua_carte_03, ACAL1552qua_recharge_036, ACAL1643bis_2_cles_en_vue, ACAL1643_1440_barres, ACAL1667bis_40_ge_veille, ACAL1667bis_20_lt_veille, ACAL1667_4_relu.
JSON lus et extraits : T6c (guide_res), T6d (étapes, prod expert), T6e (production, pertes, postes), ACAL1552ter/qua.

## Captures NON ouvertes
T6_d_expert_production, T6_e_prod_0, T6_e_prod_3, T6_e_pertes, T6_e_postes, T6prep_0..9, T6_22deg_refus, T6_c_guide_resultats_milieu, T6_1657_details, ACAL1552ter_* (5), ACAL1552qua_carte_036, ACAL1552qua_appliquer_036, ACAL1552qua_local_030, ACAL1643bis_1_barres_en_vue, ACAL1643bis_3_*, capture D9 « 1120 % ».

## Non couvert
Aucun test exécuté. Persistance de `alleeTechnique` sur 161 après l'enregistrement écran non vérifiée. Refus « lat illisible » non reproduit. Cause du 409 non établie.

## FACULTATIF
- Autres listes avec mots en capitales (« PAS », « ABSENT ») et anglais résiduel dans Postes de pertes (T6e_postes) : à passer au crible du même principe qu'ACAL1655.
- « Ce qui est supposé » en Guidé : non stylé, empilé sous « Ce que ce résultat suppose » (deux titres voisins quasi identiques).
- `CHAMP_ALLEE` dit « panneau Allées de l'atelier » mais `CIBLE_ALLEE` pointe {onglet: reglages, champ: allees} : lien incohérent avec le texte.
