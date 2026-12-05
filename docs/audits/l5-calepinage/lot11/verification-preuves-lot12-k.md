# Vérification adverse des preuves P5 (lot 12, relecture k) — 2026-12-05

Objet : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P5.md` et `C:/dev/taqinor-pile-revue/tmp/preuves/P5/`.
Code lu : `dev-lot12` à `7687d90f4`, puis revérifié à la tête `dev-lot13` = `44a2974f2` (la pile sert `2a28c75b2`, ancêtre des deux).
`git log 2a28c75b2..HEAD` sur CarteFluxEnergie.jsx, champs_lisibles.py, CoqueAtelier.jsx, PanneauEtape.jsx,
PiedResultats.jsx, EtapeResultats.jsx, pret_a_envoyer.py, validation.py, explications.py, explications.json,
CascadePertesLignes.jsx, Pourquoi.jsx, useExplications.js, parcoursGuide.js, devis.py, feuilles de la coque : **aucun commit**,
sauf `f9ffb54e3` sur EtapeResultats.jsx (carte « Posez des panneaux » quand 0 module posé ; ne touche pas le bouton du pied)
et `60a36ba90` (fond de la carte nuit, sans rapport). Aucun défaut ci-dessous n'est déjà corrigé.
Captures relues à l'œil : k7_1332, j4_reflet_deplie, j5_poussiere, j9_doublon_ouva, j12B_res, j12B_apres_clic,
k4_incomplet_btn, j1_1_pied. JSON relus : k1, k2, k3, k4.log, k5, k6, k7, j1, j4, j5, j12B, b2_184, ls.txt.

## A. Tâches dites PROUVÉES

### ACAL1332 — COCHABLE AVEC RÉSERVE
| clause | preuve | verdict |
|---|---|---|
| Décision D-ACAL-77 = renommer : le contrôle se lit « Facture ou taille souhaitée renseignée », pas de contrôle ajouté | k7_1332.png (ligne visible, coche verte, « Renseignée », sous « Autres contrôles » déplié) ; k7.json `ctx` ; k1.json `pret_186` et `pret_184` : code `taille_sans_facture`, libellé exact, `etat: ok` ; aucun code `taille_proche_cible` | prouvée |
| Le contrôle ne dit plus « Dimensionnée » | la ligne dit « Renseignée » (capture). MAIS la recherche « Dimensionnée » sur la page (k6.json `dim:false`, k3.json `dim:0`) a été faite « Autres contrôles » REPLIÉ (k6 `vis:false`) : `innerText` n'y lit pas le contenu replié. La preuve tient par la ligne elle-même, pas par la recherche citée par la trace | prouvée (par la ligne) |
| Given calepinage 5 (60 panneaux, facture) | rejoué sur le 186 (55 panneaux, copie) : substitution acceptable | prouvée |
| Preuve PA2.10 : « Prêt à envoyer ? » ne contredit plus l'étape Panneaux | étape Panneaux du 186 jamais capturée | non jouée |
Réserve : rouvrir l'étape Panneaux du 186 et capturer sa ligne de taille à côté de k7_1332.png.

### ACAL1948 — COCHABLE AVEC RÉSERVE (celle de la trace)
| clause | preuve | verdict |
|---|---|---|
| Ligne « Reflet sur la vitre » dépliée : « Entrée » dit le modèle et la table en phrase | j4_reflet_deplie.png : « Entrée — Modèle de reflet Fresnel ; indice du verre 1,526 ; revêtement antireflet : non ; table des facteurs par angle servie. » ; j4.json idem ; bon geste (clic sur la ligne, Expert › Pertes, cal 184 simulé) | prouvée |
| « une chaîne reste telle quelle » | non jouée à l'écran (la poussière, j5, n'a pas d'entrée). Le chemin existe : `CascadePertesLignes.jsx::entreeEnPhrase` (`if (typeof e === 'string') return e || '—'`) ; le test ACAL1948 de `DiagrammePertes.test.jsx` ne couvre que l'objet | réserve |

### ACAL1741 clause 2 — PAS COCHABLE
- La trace cite « la dégradation annuelle de la fiche du module ». Cette phrase n'apparaît dans **aucun** fichier de preuve
  (`grep -il gradation` : seuls b2_184.json et j7.json ; b2_184.json lit « Non renseigné(s) : « dégradation annuelle du module (%/an) »,
  « dégradation du module la première année (%) » »). Citation non traçable.
- Lieu : la phrase vue est le pied de l'étape Résultats (j1_1_pied.png), pas « sous « Pourquoi ce chiffre ? » » de l'onglet Production
  (aucun script ne clique « Pourquoi ce chiffre ? »).
- Partie prouvée : « FicheTechnique.degradation_annuelle_pct » ne s'affiche plus au pied (j1_1_pied.png, b2_184.json).
- Partie non prouvée : le Then « nomme « la dégradation annuelle de la fiche du module » » (le libellé affiché est « dégradation annuelle du module (%/an) »).
- Geste : cal 184, `?onglet=production&mode=expert`, détails statistiques, ouvrir le « ? » / « Pourquoi ce chiffre ? » qui porte la phrase
  de dégradation, capturer à 1440 × 900, et faire trancher si « dégradation annuelle du module (%/an) » vaut le libellé du Then.

## B. DÉFAUTS

### ACAL1654 — CONFIRMÉ (deux causes, aucune corrigée après 2a28c75b2)
1. Doublon de phrase dans « Où va l'énergie » (j9_doublon_ouva.png relue : la ligne « Ombres proches » répète « L'ombre sur chaque panneau
   n'est pas encore calculée… accès solaire de chaque module (ombrage) »).
   Cause : `frontend/src/features/calepinage/production/CarteFluxEnergie.jsx::fluxServis` joint les `motif_omission` de TOUTES les étapes
   du poste (`.map(e => e.motif_omission).filter(Boolean).join(' ')`) sans dédoublonner ; le poste `ombres_proches`
   (`services/regroupement_pertes.py`, POSTES) contient `acces_module` ET `mismatch_ombrage`, qui portent le même motif.
   `champs_lisibles.py::_phrases_uniques` ne dédoublonne qu'À L'INTÉRIEUR d'un motif : le jumeau écran n'a pas été mis à jour.
   Correctif : dédoublonner les motifs du poste avant le `join` (`[...new Set(...)]`) dans `fluxServis` ;
   test dans le module de test de CarteFluxEnergie (deux étapes, même motif ⇒ une seule phrase).
2. Nom de champ doublé « côté de table dans la pente (côté de table dans la pente) », visible dans Pertes (j4_reflet_deplie.png, ligne
   « Ombre entre les rangées ») et dans « Où va l'énergie ».
   Cause : `services/rapport/champs_lisibles.py::_intitule_champ` conserve la parenthèse finale après avoir traduit le chemin, alors que
   le motif source (`services/etapes/inter_rangees.py`, `'zones[].geometry.panelSlopeLenM (côté de table dans la pente)'`) y met déjà
   le libellé que `INTITULES_CHEMINS` rend.
   Correctif : dans `_intitule_champ`, ne pas recoller `suite` quand elle répète le libellé traduit ; cas dans `test_calx141_contrat_cascade.py`.
Clauses 1 (aucun CALX / core.*) et 2 (« Page publiée ») : vues (j4.json, j5.json `calx:null`, `core:null`).

### ACAL1727 — CONFIRMÉ contre la tâche telle qu'écrite ; demande une décision, pas un correctif à l'aveugle
- Le Then exige que Résultats « montre » « Étape 4 sur 5 — Les résultats » et Documents « Étape 5 sur 5 — Les documents ».
  `frontend/src/features/calepinage/atelier/coque/CoqueAtelier.jsx` (bloc `cal-plein-etape-tete`) les rend en `className="sr-only"` :
  rien de visible (j12B_res.png). Le texte de la tâche n'est donc pas tenu : contraire à la tâche, oui.
- Origine : commit `01c8716a7` (« demande croisée 1, lanes écrans ») : les maquettes v2 Resultats, ResultatsIncomplet et Documents n'ont
  aucune tête (`grep -c "Étape [0-9] sur 5"` = 0 sur les trois), seules Main, Panneaux, Electrique, Schema en ont. Aucun D-ACAL ne
  l'acte sur la ligne de la tâche.
- Correctif : soit la décision dit « le texte fait foi » ⇒ retirer `sr-only` de `cal-plein-etape-tete` ; soit elle dit « la maquette fait
  foi » ⇒ réécrire le Then d'ACAL1727 (position dite au lecteur d'écran + rail `aria-current`). Passer la tâche en `BLOCKED: décision`
  comme ACAL1943 (même conflit texte/maquette).
- Clause 3 (clic du bouton ⇒ étape suivante) : vue (j12B.json `apres` = `?onglet=documents`, j12B_apres_clic.png = Prêt à envoyer ?).

### ACAL1958 — taille : DÉCISION ; recouvrement : FAUX (artefact du protocole) ; état incomplet : NON JOUÉ
- Taille. La tâche dit « 340 × 52, maquette Resultats.dc.html » ; la maquette citée porte un bouton de 330 de large dans une rangée de
  104 de haut (Resultats.dc.html lignes 218 et 231) ; ResultatsIncomplet.dc.html n'a aucun bouton. Le code applique les deux
  (`frontend/src/styles/calepinage/54-etape-resultats.css` : 330 × 104 avec la phrase de durée, 340 × 52 seul). La tâche se contredit
  avec sa propre maquette : même cas qu'ACAL1943 (BLOCKED: décision). Ce n'est pas un défaut de code tant que rien n'est tranché.
- Recouvrement. Le 198 a été ouvert par l'URL directe `?onglet=production` (k4.mjs, k5.mjs). En mode guidé,
  `CoqueAtelier.jsx` (T4-X3-007) ouvre alors la feuille « Avancé » (`ongletDansLaFeuille('production')`, liste
  `ONGLETS_DE_LA_FEUILLE` de `atelier/parcoursGuide.js`) ; la règle `50-coque-atelier.css` ligne 755 met l'`aside` à largeur 0
  (k5.json `aside.width: 0`) et la feuille (fiche, calques, « Fermer ») passe par-dessus le pied : c'est elle qui intercepte
  (k4.log `cal-fiche-bloc` / `cal-fiche-actions`). Le clic forcé tombe sur elle aussi. Ouvert par le rail (j12B sur 185), le même
  bouton 340 × 52 est cliquable et mène à Documents. Défaut « bouton recouvert » : faux.
- État. Le 198 est « Production pas encore calculée / Lancer la simulation » (k4_incomplet_btn.png) : état AVANT SIMULATION, pas
  « incomplet ». L'état incomplet (`EtapeResultats.jsx` : `simule && estIncomplet(total)` ⇒ `ResultatIncomplet`) n'a été joué sur
  aucun calepinage. Bilan : complet (184, j1 : 330 × 104, clic ⇒ documents) et avant simulation (185, j12B : 340 × 52, clic ⇒
  documents) vus ; incomplet manquant. Verdict tâche : PAS COCHABLE.
- Geste : ouvrir le calepinage par le rail « Résultats » (jamais l'URL `?onglet=production`), sur un calepinage simulé dont
  `resume.production.complete=false` avec P50 servi (voir C pour le trouver), capture 1440 × 900, clic, URL `?onglet=documents`.

## C. NON JOUÉES

### ACAL1741 clause 1 (« ? » du P90 « non publiée » sans unité)
- Le P90 n'est masqué que si une étape du socle (`SOCLE_PHYSIQUE` de `services/chaine_pertes.py` : salissure, mismatch fabricant, LID,
  ohmique DC/AC, qualité module, indisponibilité) est omise. Les postes du calepinage ne peuvent qu'AJOUTER une valeur sourcée
  (`services/etapes/__init__.py`, boucle `postes_saisis`) : ils n'enlèvent pas le réglage société. Et `ResultatHeros.jsx` ne rend le
  « ? » du P90 qu'après simulation.
- Geste sans écriture : balayer en lecture `GET calepinages/<id>/resume/` sur les 182 calepinages de ls.txt et retenir un
  `simulation.etat=a_jour` avec `production.complete=false` (P90 nul) ; ouvrir `?onglet=production&mode=expert`, « ? » du P90,
  capture. S'il n'y en a aucun : impossible sans écriture aux réglages société.
- Je n'ai pas fait ce balayage. Risque à vérifier au rejeu : `commun/useExplications.js::remplirPhrase` rend un trou absent
  « valeur non publiée » et retire l'unité ; il n'écrit pas « Cette valeur n'est pas publiée : <raison> » (Then de la tâche), et
  `Pourquoi.jsx` n'ajoute pas de raison. Le « fini quand » (« non publiée » sans unité) passerait, le Then mot pour mot probablement pas.

### ACAL1742 (horizon dans la phrase de l'Économie)
- Le 409 « verdict électrique bloquant » est le comportement voulu : garde ACAL170 `services/devis.py::_garde_electrique` (Isc
  cumulé hors spécification de l'entrée MPPT = bloquant ; `derogation_possible: true` réservée à `calepinage_approuver`,
  `views/calepinages.py::_refus_derogation_sans_droit`). Ce n'est pas un défaut.
- Mais « aucun parcours Économie lié à un devis n'est atteignable » est faux : ls.txt montre des calepinages déjà liés à un devis
  sur la pile (132, 88, 80, 24, 22, 21, 13, 8, 7, 1 ; colonne `dev`), la plupart avec une production.
- Geste sans écriture : lire `GET calepinages/132/resultat/` (bloc `economie.horizon_ans` non nul), puis ouvrir
  `/calepinage/132?onglet=economie&mode=expert`, ligne « Horizon retenu : N ans », clic sur son « ? », capture ; vérifier que N
  est l'horizon du devis lié. Le code sert déjà la valeur (`data/explications.json`, `economie.horizon`, `valeurs.horizon = horizon_ans`).
  Si N ≠ 25 : réserve sur le chiffre du Then, pas sur le mécanisme.

## D. « Écart avec PVGIS : Aucune simulation lancée » sur un calepinage simulé — DÉFAUT RÉEL
- k1.json (`pret_186`, contrôle `ecart_pvgis`) : cause « Aucune simulation lancée : aucun écart n'a été mesuré contre PVcalc. »
  alors que k2.json donne `simulation.etat=a_jour` avec P50 et P90 publiés.
- Cause : `services/validation.py::ecart_vs_pvcalc` publie `MOTIF_SANS_ECART` (« Aucune simulation lancée… ») dès que
  `reponse_pvgis` est vide. Or `services/simulation.py` laisse `reponse_pvgis=None` alors que la simulation a tourné : pans
  d'orientations différentes, série déposée, et `validation.py::reponse_pvcalculation` rend `None` sur échéance atteinte, entrée
  manquante ou PVGIS muet. Sur le 186, je n'ai pas lu le bloc `validation` du résultat, donc je ne sais pas laquelle de ces branches a joué.
- Correctif : passer à `ecart_vs_pvcalc` le motif de la branche réelle (plusieurs orientations / série déposée / délai atteint /
  PVGIS sans réponse) et garder `MOTIF_SANS_ECART` pour « jamais simulé ».

## Non couvert
- Rien n'a été rejoué en direct par moi : verdicts tirés des fichiers de preuve, des captures et du code. Aucun test lancé.
- Le balayage `resume` (ACAL1741 cl.1, ACAL1958 incomplet) et la lecture du bloc `validation` du 186 ne sont pas faits.

## Optionnel
- `services/devis.py::_garde_electrique` lève `DevisRefuse(..., champ='electrique', statut=422)` (devis.py l.1026), alors que k1.json montre un 409 pour le même message : soit une autre branche (garde de taille ou devis existant, 409) passe avant, soit le statut est réécrit plus haut. Je ne l'ai pas creusé ; ça ne change pas le verdict « refus voulu ».
- La trace parle d'une « facture mensuelle renseignée » sur le 186 : le contrôle prouve « facture OU taille souhaitée », pas la facture seule (je n'ai pas vérifié lequel des deux est renseigné).
