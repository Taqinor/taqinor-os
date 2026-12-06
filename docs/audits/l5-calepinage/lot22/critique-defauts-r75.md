# Lot 22 — critique du pli `lot22/defauts-r75` (lecture seule, 06/12/2026)

Commits lus par `git show <sha>` : 7e0a7bfce, 07bd73d6e, 4801f383d, 97bac8c3c. Les fichiers cités n'ont pas changé
depuis ces commits (`git diff --stat 97bac8c3c HEAD` : seul `EtapePanneaux.jsx` a bougé, hors des lignes citées).

## Ce qui a tourné

- `python -I stub_tdf.py devis_retenu.py` : le vrai corps de `devis_retenu.py::taille_des_factures` (extrait par `ast`),
  avec un bouchon de `_source_de_la_taille` et la vraie règle `round(kwc*1000/watt)` :
  - rejeu (pose 16 imposée, recommandation 8 / 5,72, 710 W) → `(8, 5.68)` ; sans watt (chemin `_tailles_selon_watt`) → `(8, 5.72)`
  - sans pose → `(9, 6.39)` (la conception telle quelle) ; option « avec » → `(12, 8.52)` ; « avec » sans `recommandation_avec` → `(8, 5.68)`
  - **pose imposée, aucun bloc `dimensionnement` (lead sans facture)** → `(16, 11.36)` ; taille souhaitée → `(16, 11.36)`
- `flake8 --max-line-length 120` sur `devis_retenu.py`, `modules_stock.py`, `test_acal_cible_lead.py` : rc=0.
- vitest (config dans le bloc-notes, hors dépôt : celle d'`apps/web/vitest.scratch.config.ts`, DÉJÀ présente et créée par
  un autre agent à 08:20, ne charge pas : `Cannot find package 'vitest'` ; je ne l'ai ni modifiée ni supprimée) :
  - `chassisPavage.test.ts` : **6 passed (6)**.
  - `entreeMoteur.test.ts` : NON exécuté — `Cannot find package 'three'` ; `optimizer.test.ts` : NON exécuté —
    `Cannot find package 'jsdom'` (dépendances absentes de l'hôte).
- `node --experimental-strip-types probe.ts` sur une copie de `layoutResnap.ts` : 16 centres sur 8 cellules → 8 reposés ;
  16 centres très loin de la grille → 16 reposés (aucune borne de distance) ; phrases et `creerBandeauDuPlan` (voir plus bas).
- Tests serveur (`test_acal_cible_lead.py`) : lus, NON exécutés (Django absent).

## 7e0a7bfce (ACAL1900) — À REPRENDRE

Le cœur tient : avec une pose à la main imposée, la cible devient `blocs.dimensionnement.recommandation`
(ou `recommandation_avec`) comptée dans le module de la conception par `panneaux_pour_la_meme_puissance` (exécuté : 8 / 5,68).

1. **D-ACAL-97 tenue.** Aucun fichier de `apps/ventes` touché ; `taille_des_factures` lit la conception sans l'écrire ; la
   chaîne `layout.py::_emettre_pose_enregistree` → `receivers.py::executer_relance` → `relancer` est inchangée. Le devis,
   le PDF `/proposal` et la simulation lisent la conception et le devis, jamais `cible_de_la_conception` (grep : ses seuls
   lecteurs sont dans `apps/calepinage`) : ils ne changent pas.
2. **Lecteurs dont le nombre change (après une pose imposée seulement)** :
   - design-context `cible` (`views/calepinages.py::_cible`) et `GET cible-factures/` (`views/toiture_lead.py::cible_factures_et_refus`) :
     8 au lieu de 16. C'est le but.
   - `modules-disponibles/` `panneaux_selon_watt` / `kwc_selon_watt` (`modules_stock.py::_tailles_selon_watt`), lus par
     `cibleAuModule.js`, `EtapePanneaux.jsx::cibleDuModule`, `useAtelierBoot.js` et `affichageErp.ts::besoinDeLaFacture` :
     le besoin de la facture par puissance de module, cohérent avec le changement.
   - « Prêt à envoyer ? » / devis depuis le calepinage : `services/devis.py::_garde_taille` →
     `_question_pose_sur_cible` (R2-17) compare maintenant la pose aux 8 des factures au lieu des 16 posés. Une pose de plus
     du double déclenche donc la question 409 `confirmation_taille` qu'elle ne déclenchait plus. C'est le texte de R2-17 :
     changement juste. `taille_non_dimensionnee` ne lit que `motif_code` : inchangé.
   - assistant : aucun lecteur trouvé (grep `cible_de_la_conception|_cible_du_calepinage` hors `apps/calepinage` : vide).
3. **Constat de justesse (un appelant pas mis à jour)** : `frontend/src/features/calepinage/atelier/coque/etapes/EtapePanneaux.jsx:246`
   (`cibleDuModule`) écrit « La conception du lead compte {cible.panneaux} panneaux de {moduleWc} W, {cible.kwc} ».
   Cette phrase supposait cible = conception (ACAL2012), et ce n'est plus vrai après une pose imposée.
   Scénario : pose de 16 × 710 W enregistrée à la main (conception relancée à 16, imposée), puis à l'étape Panneaux on
   choisit un module de 500 W. Écran : « … il en faut 11 au lieu de 8. La conception du lead compte 8 panneaux de 710 W,
   5,68 kWc. » Or la conception rangée compte 16 × 710 W (11,36 kWc), et « 8 de 710 W » n'est même pas la ligne du moteur
   (8 × 715 W). Avant le commit, cette phrase était vraie. Correctif attendu : dire « la taille des factures » dans ce cas,
   ou servir à part le compte de la conception.
4. **Partiel (pas une régression, code lu, non exécuté)** : lead SANS facture ni taille souhaitée, pose à la main enregistrée.
   `decisions.py::_taille_residentielle` prend `_taille_imposee` sans facture, et la conception devient complète.
   `etudes_lignes.py::dimensionnement_des_lignes` ne range aucun bloc faute de conso. `devis_retenu.py:208` (`except` →
   `return panneaux, kwc`) rend alors la pose. `_source_de_la_taille` (l. 131) vaut `'factures'`. Résultat :
   `cible_factures` sert « 16 » comme taille des factures (exécuté sur le bouchon : `(16, 11.36)`), et la question ACAL922
   disparaît. Le titre du commit, « jamais la pose enregistrée », n'est donc pas tenu pour ce lead. Le défaut existait déjà
   avant le commit.
5. **D'où vient le 8** : c'est le bloc `dimensionnement` rangé dans la même version (`moteur.py::_etudes` →
   `etudes_lignes.dimensionnement_des_lignes` → `recommander_taille`). L'ERP le lit déjà de la même façon pour la taille
   des factures : ADEV142, `creation_auto_residentiel.py::dimensionneur_de_la_conception` (recommandation, et
   recommandation_avec pour l'option avec). Ce n'est pas un second moteur.
   NON VÉRIFIÉ : que ce bloc soit égal, au panneau près, à la taille que la conception retient sans pose
   (`taille._panneaux_dimensionnement_horaire`, calculée depuis le lead : `angle_deg`, panneau par défaut, phase du client).
   Le bloc, lui, est calculé sur les lignes du devis de la pose (`mppt_paires`, gamme). Les deux chiffres peuvent donc
   différer, et la carte « Couvrir la facture » sauterait alors d'un chiffre à l'autre à l'enregistrement. Rien n'a été
   joué pour le vérifier.
6. Les autres cas restent justes : C&I (aucune source `impose` hors résidentiel : `moteur.py::_calculer`, `pose_a_la_main`
   résidentiel seulement) ; pompage, où le refus agricole part avant (`cible_de_la_conception`, test ACAL1268 intact) ; devis
   à deux options (seule `option_retenue` compte) ; devis accepté (la cible ne lit pas le devis).
7. **Tests** : aucun test affaibli. Le diff de `test_acal_cible_lead.py` ajoute seulement `pose=None` et
   `dimensionnement=None` à la fabrique (par défaut `blocs={}` et `entrees_utilisees={}`, comme avant) et un nouveau test.
   L'exemple de contrat `calepinage_cible_factures.json` est inchangé (mêmes clés). Pas de rouge CI probable : aucun test
   existant ne lit la cible après une pose imposée (grep `a_la_main` croisé avec `cible|confirmation_taille|panneaux_selon_watt`).
8. **Frontière d'app** : aucun import de `apps.ventes.models` ajouté. Lectures par `conception_du_calepinage`,
   `.equipements` (façade `ventes.services`) et `crm.selectors`.

## 07bd73d6e (« Appliquer ce plan » dit N sur M) — TIENT

- `layoutResnap.ts::resnapEnMasse` donne à chaque centre la cellule libre la plus proche, sans borne de distance
  (sonde : 16 centres loin de la grille → 16 reposés). Donc `reposes = min(positions, cellules)`.
- En grille, `reposes < positions` entraîne `reposes == st.cells.length == emplacements`. La phrase « la disposition en
  cours de ce pan n'offre que N emplacements » est donc vraie chaque fois qu'elle s'affiche (sonde : « 8 modules reposés
  sur les 16 du plan : … n'offre que 8 emplacements »).
- Sinon, c'est « le plan rendu ne décrit que N positions », également vrai.
- Mode libre : `reposes = centres.length`, comme l'ancienne phrase, sans regarder ce que `hydrateLayout('free')` pose
  vraiment. Ce n'est pas une régression.

## 4801f383d (bandeau effacé dès que le compte change) — TIENT

- `creerBandeauDuPlan.suivre` sort tout de suite sans note. Avec une note, il fait une lecture de `textContent` et une
  comparaison : O(1) par rendu, aucun rendu ajouté (l'enveloppe appelle `scene3d.renderScene` une seule fois).
- Il n'efface que si le statut affiché est encore le texte retenu (sonde : un bandeau écrit depuis par un autre geste
  reste en place).
- L'optimiseur reçoit bien l'enveloppe (`roof-tool-pro11.ts` l. 1710), et l'éditeur aussi (l. 1361-1362).

## 97bac8c3c (ACAL1523) — TIENT (aucune régression, défaut d'écran non corrigé)

- Sans `poses`, `noteChassis` rend la même chaîne qu'avant (`${c.nombre} châssis de ${forme} posés`).
- Les appelants `optimizer.ts:709` et `optimizer.ts:864` ne passent pas encore le compte : l'écran est inchangé, et il
  affiche donc toujours la capacité comme « posés ». ACAL1523 reste ouverte à l'écran.
- Le test ACAL585 modifié (ajout de `pack.portrait.count` comme compte posé) attend la même chaîne. La phrase sans compte
  reste figée par `optimizer.test.ts` l. 579 (lu ; non exécuté, jsdom absent).

## OPTIONNEL (hors justesse)

- `taille_des_factures` : `recommandation_avec` présente mais à 0 panneau → rend la pose (sonde `(16, 11.36)`) au lieu de
  retomber sur `recommandation` comme le fait `_recommandation_avec_rendue`. Cas hypothétique.
- `taille_des_factures` recopie la lecture d'ADEV142 (`dimensionneur_de_la_conception`) au lieu de la partager par une
  façade `ventes.selectors` : deux copies de la même lecture.
- `_source_de_la_taille` est lu deux fois par `cible_de_la_conception` quand une pose est imposée (une requête de plus,
  seulement dans ce cas).
- 4801f383d : à l'étape Toit du Guidé (ACAL1945, `poseMasquee`), le rendu à 0 panneau efface le bandeau sans que la pose
  ait changé ; en mode libre, un rendu dont le compte diffère de `centres.length` l'efface aussi. Effacer est sans danger.
- 97bac8c3c : le pluriel n'est pas accordé à 1 (« 1 modules posés », « 1 modules sur 20 »). La découpe ⌊n/taille⌋ ne vaut
  que si les modules posés sont les n premiers de la grille, ce qui est vrai pour les deux appelants prévus et faux pour
  une pose personnalisée.

A REPRENDRE: 7e0a7bfce
