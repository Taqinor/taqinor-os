# Critique lot 22 — plis `reprise-r68` et `reprise-cible` (06/12/2026)

Lecture seule, branche `dev-lot22` (HEAD 394e4b1ff). Diffs lus par `git show <sha>` ; appelants lus par Grep et `sed -n`.
Tests lancés : `frontend` `npx vitest run src/features/calepinage/atelier/coque/etapes/EtapePanneaux.test.jsx` donne
« Test Files 1 passed (1), Tests 111 passed (111) » (couvre bdc0504b1 et c12726bcc).
Pas lancés : les tests `apps/web` (dans le worktree, `npx vitest run …` échoue avec `ERR_MODULE_NOT_FOUND`, car
`apps/web/node_modules` est absent) et le test Django (ni Docker ni base, selon la consigne).

| sha | verdict | motif |
|---|---|---|
| 20985a805 | ok (tests apps/web non lancés) | mémoire par pan correcte, constat 1 |
| c62ee427c | **partiel** | « refusée partout » faux : `prefill.ts::prefillLead` reste non borné, constat 2 |
| bdc0504b1 | ok | constat 3 |
| c12726bcc | ok | constat 4 |
| 2615fd863 | ok (test Django non lancé, lu) | constats 5 à 7 |

## Constats

1. **20985a805 — ok.**
   - `alignementRangees.ts::monterAlignementRangees` tient maintenant une `Map` par `d.ctx.activeAreaId`.
   - Ce getter existe : `roof-tool-pro11.ts:931-936`, `get activeAreaId() { return activeAreaId; }`.
   - Le `change` lit `etatDuPan()` au moment du geste. Un pan encore jamais vu prend `modeAlignementDe` de sa pose (`alignementRangees.ts:172-176`).
   - « Gauche » sans origine connue sur un pan aligné affiche `MOTIF_ORIGINE_INCONNUE`. Le texte est en clair, sans code.
   - `EVT_POSE_RELUE` met à jour la mémoire du pan actif.
   - Aucun autre appelant : le seul est `roof-tool-pro11.ts:3455`.
   - Dans le diff du test, une seule ligne `-`, et c'est l'import : aucune attente n'est retirée.
   - Non lancé (voir l'en-tête).

2. **c62ee427c — partiel : la décision n'est pas « partout ».**
   - `surfaceToitRefusee` est bien branchée dans trois lecteurs :
     - `roof.ts::roofAreaLabel` ;
     - `panStats.ts::computePanStats`, `computeSiteStats` et `celluleSurfaceDuPan` ;
     - `zones.ts:720`.
   - Lecteur oublié : `apps/web/src/scripts/roofPro11/prefill.ts::prefillLead` (l. 152-158).
     - Il écrit `area.value = String(Math.round(surface))` avec `surface = geodesicArea()` (`prefill.ts:104-107` → `geodesicAreaM2(ctx.vertices)`), sans aucun seuil.
     - Grep `surfaceToitRefusee|SURFACE_TOIT_MAX_M2` dans `apps/web/src` : `prefill.ts` n'apparaît pas.
     - Ce champ est le champ « surface toit » du formulaire de lead public : `lf-area` dans `apps/web/src/components/DiagnosticFormEnriched.astro`. Il est rempli par le bouton de la carte, `optimizer.ts:1194` (`cta.onclick = () => prefillLead(d)`).
   - Scénario lu, non joué : un tracé de plus de 10 ha.
     - L'étiquette « Surface : » dit « refusée — le tracé dépasse 10 hectares ».
     - Le formulaire du lead, lui, reçoit l'aire brute en m².
     - Le même chiffre est donc refusé sur un écran et envoyé au CRM sur l'autre : c'est la question 2 du brief.
   - Ce lecteur avait déjà été nommé par la critique précédente : `critique-r68-reprise-textes2.md:45`, « `prefill.ts:106` … n'est pas non plus borné ».
   - Commande : `grep -rn "geodesicAreaM2\|SURFACE_TOIT_MAX_M2\|surfaceToitRefusee\|roofAreaLabel" apps/web/src`, puis `sed -n 140,175p prefill.ts`.

3. **bdc0504b1 — ok.**
   - `EtapePanneaux.jsx::cibleDuModule` reçoit `servi.cible`, qui vaut `facture.cible` (`EtapePanneaux.jsx:111`).
   - Cette valeur vient de `lectures.js::useCibleFactures` → `sources.js::cibleFactures` (`cible_factures` seul).
   - Côté serveur, `cible_factures` n'est servi que pour `source == 'factures'` : `toiture_lead.py::_cible_des_factures`, l. 119.
   - « D’après les factures du lead » est donc toujours exact. Le mot vient de la table unique (`contexteAtelier.js::libelleApresSourceCible`).
   - Grep de l'ancien littéral « La conception du lead compte » dans `frontend/src`, `frontend/e2e`, `apps/web` et `backend/.../calepinage` : il ne reste que des commentaires et une attente `not.toHaveTextContent`. Pas de rouge CI.
   - Diff du test : les quatre attentes changent de texte, les mêmes nombres restent ; rien n'est affaibli.

4. **c12726bcc — ok.**
   - `causeDuToitVide` lit `/Aucun module : ([^.]+)/` dans `besoin.note`.
   - Les causes sont écrites par `motifPanVide.ts` avec `fr = v.toFixed(d).replace('.', ',')` (l. 22) : aucun point dans une cause, donc pas de troncature.
   - La note est composée par `optimizer.ts:662-664`, `` ` — ${motif.message}` `` en mode lead comme en mode devis.
   - Quand `placed` vaut 0, `tailleAuto.ts::noteTailleAuto` rend la note intacte (l. 54).
   - Cause « inconnue » (« Aucun module posé — … ») : aucune correspondance, et la phrase de repli n'accuse plus le contour.
   - Aucun autre lecteur de l'ancien texte (grep « ne tient sur le contour » : seuls `EtapePanneaux.jsx` et son test).
   - Vert : voir l'en-tête.

5. **2615fd863 — le correctif tient sur les lecteurs serveur.** Commande : `grep -rn "_cible_du_calepinage\|cible_de_la_conception\|taille_des_factures\|taille_non_dimensionnee(" apps core`.
   - `views/calepinages.py::_cible` (design-context) recopie `source`, `refus` et `option`. Il ne sert pas `motif_code`, et ses clés sont inchangées.
   - `toiture_lead.py::cible_factures_et_refus` : `source` nulle → ni `_cible_des_factures` ni la branche `'lead'`, et `refus` est servi tel quel.
   - `devis.py::_question_pose_sur_cible` exige `source == 'factures'` et des panneaux : il rend `None` sans planter.
   - `devis.py::taille_non_dimensionnee` lit `facture_absente`, donc la question ACAL922 revient. Le code `factures_non_dimensionnees` n'est pas dans la liste, donc aucune question.
   - `modules_stock.py::_tailles_selon_watt` : avec `kwc=None`, `taille.py::panneaux_pour_la_meme_puissance` rend `None` (l. 337), d'où `{}`.
   - `memoriser_option_dessinee` lit seulement `option`, qui est gardée.
   - Le chemin sans pose imposée garde son court-circuit (`not _pose_imposee(...)` en tête) : aucune lecture de lead en plus.
   - Côté front, la contrepartie est en place :
     - `contexteCalepinageVersPayload` donne `origineCible` à `null`, donc plus de « Posé d’après les factures du lead » pour une pose faite à la main.
     - Le refus est affiché par `libelleCibleEstimee` et par `EtapePanneaux.jsx:410-416` (`raison = servi.motifFacture`).

6. **2615fd863, question 5 — les codes ont-ils un lecteur à l'écran ?**
   - Aucun écran ne lit `motif_code`. Grep `motif_code|facture_absente|factures_non_dimensionnees` dans `frontend/src` et `apps/web/src` : seule apparaît `MOTIF_TAILLE_FACTURE_ABSENTE`, qui compare le motif du cadre 409, pas la cible.
   - Le design-context ne sert pas `motif_code` (`calepinages.py:1563-1572`).
   - L'écran montre donc la PHRASE (`refus`), jamais le code brut. `facture_absente` agit seulement côté serveur (`_garde_taille` → 409 `confirmation_taille` et sa phrase).
   - Lead sans facture : le refus nomme le champ, « Renseignez la facture d'électricité d'hiver (ou la taille souhaitée en kWc) sur la fiche du lead », et le lien « Renseigner la facture du lead » s'affiche (l. 413).

7. **2615fd863, question 4 : le test lu comme le lirait la CI.**
   - Imports réels :
     - `apps.calepinage.services.devis.taille_non_dimensionnee` (l. 503) ;
     - les trois constantes de `devis_retenu` (l. 192-199) ;
     - `modules_stock._tailles_selon_watt` (l. 280) ;
     - `apps.ventes.services.MOTIF_FACTURE_ABSENTE` (l. 318, exporté l. 605).
   - Fixtures :
     - `_lead` crée `Lead(company=self.company, …)`. Les e-mails sont distincts (défaut `cible194@`, puis `cible1900c@`).
     - `ranger_conception(..., pose=16)` sans `dimensionnement` range `blocs={}` et pose la source `impose` (`test_acal_cible_lead.py:169-179`).
   - Les quatre champs lus par `lead_sans_facture_ni_taille` existent sur `crm.Lead`, `null=True` (`crm/models.py:815, 824, 918, 1278`). `type_installation` est nul (l. 900), donc `''` → résidentiel.
   - Les attentes recoupent le code :
     - `calcul_en_cours=False`, car `attend_son_premier_calcul` exclut le lead sans facture ;
     - `taille_non_dimensionnee(avec_facture)` vaut `None`.
   - Aucun test existant ne porte l'ancien comportement (la pose servie sans bloc). Grep `pose=[0-9]` dans `apps/calepinage/tests` et `apps/ventes/tests` : seuls les deux tests d'ACAL1900, avec `dimensionnement=`.
   - Le test n'a jamais tourné : vert non vu.

## Rouge CI probable

Aucun trouvé. Grep des anciens littéraux, de `pose=` et de la forme des contrats : seules les clés sont vérifiées (`serializers.py::forme_du_contrat`), et elles sont inchangées.

## Non vérifié

- Les tests `apps/web` de 20985a805 et c62ee427c (`node_modules` absent) et le test Django de 2615fd863.
- Si le moteur range toujours `blocs.dimensionnement` pour un lead AVEC facture après une pose imposée. Si ce n'est pas le cas (étude au mieux, `moteur.py::_au_mieux` l. 702, état `a_jour` qui ne fusionne rien l. 658), ces leads perdent toute cible et voient `REFUS_FACTURES_NON_DIMENSIONNEES`.
- Le cas C&I avec une pose imposée, qui a peut-être le même effet que le point précédent.

## FACULTATIF

- 2615fd863 : `REFUS_FACTURES_NON_DIMENSIONNEES` dit ce qui manque, mais ni le champ ni le geste. Le commercial n'a aucune action proposée, et l'écran n'affiche pas de lien quand `factureSaisie` est vrai (`EtapePanneaux.jsx:413`). D-ACAL-228 vise les refus de SAISIE ; ici on n'en est pas un, d'où le classement facultatif.
- 20985a805 : après un changement de pan, la liste et la note gardent l'état du pan précédent tant qu'on ne touche pas le sélecteur (resynchronisation au `focus` / `pointerdown` seulement). Ce n'est pas introduit par le commit. Autre risque : si le pavage naturel d'un pan reste stable par « centre » seul, `modeAlignementDe` le lit « centre », et « Gauche » afficherait `MOTIF_ORIGINE_INCONNUE` (« il était déjà aligné ») à tort. Hypothèse non vérifiée sur le moteur de pavage.
- c62ee427c :
  - les surfaces de pose au sol et en ombrière ne passent pas par le seuil : `poseSurfaces.ts::rendreListe` l. 583 (`Math.round(s.areaM2) m²`) et la boucle `surfaces` de `computeSiteStats` (l. 323-347). Le seuil vise le « toit » (D-ACAL-232), d'où le classement facultatif ;
  - il manque une espace après la virgule (`etiquettePanExistant,hasMultipleBuildings`) dans `zones.ts:36`.
- bdc0504b1 : la première phrase, « n’est pas celui de la conception du lead : il en faut 11 au lieu de 8 », oppose 11 au compte des FACTURES (8). Juste après une pose de 16, le mot « conception » placé juste avant peut se lire comme « la conception en compte 8 ». La phrase suivante le corrige.

A REPRENDRE: c62ee427c
