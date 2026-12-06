# Verdicts R91 — réglages société (vérificateur, 06/12/2026)

Trace jugée : `docs/audits/acceptation/ACAL/traces/2026-12-06/preuves-R91.md` (code servi `c1ac88ed8`). Pièces : `C:/dev/taqinor-pile-revue/tmp/preuves/R91/`.
Brief appliqué : `lot22/brief-verificateur.md`. Texte des tâches lu dans `docs/plans/PLAN_AUDIT_CALEPINAGE.md` (l.1356, 1570, 1700, 1751, 1889, 1575, 1216).

Contrôles communs :
- `git merge-base --is-ancestor 387bb3888 c1ac88ed8` : vrai (correction d'ACAL1504 citée par la mission, servie).
- `c1ac88ed8` est ancêtre de la tête `dev-lot22` ; `git diff --stat c1ac88ed8 HEAD` ne touche aucun fichier des sept tâches
  (13 fichiers : `poseSurfaces.ts`, `roofToolShared.ts`, `fixation.py`, `layout.py`, `tasks.py`… ; ni `zones.ts`, ni `EtapePanneaux.jsx`,
  ni `AffectationChaines.jsx`, ni `HeureLegale.jsx`, ni `58-telephone.css`, ni `norme.py`).
- Captures ouvertes : `962_sans_3_apres`, `962_ma_2_ferme`, `1504_a_2_pose`, `1540_3_modifier_chaine_plis`, `1540_6_affectation`,
  `1540b_1_chem_haut`, `1540b_4_controle`, `1985b_2_demarrage_actif`, `1985_4_documents_guide`, `1985_5_expert`, `1985_6_releve`,
  `719_1_fevrier`. Sorties lues : `w1985.out`, `w1985b.out`, `w719.out`, `r719.out`, `w1509.out` (verdict / publiable), `r1509c.out`,
  `plat_a.out`, `w1540b_txt.txt`, `vitest_1509_719.txt`.
- Verdicts antérieurs repris : R64 (ACAL962, ACAL1509 non jouées), R66p (ACAL1540, ACAL1662, ACAL1985 non cochables, gestes
  d'écriture), R68 (ACAL1504 D3), R72 (ACAL719 non cochable : « fuseau absent » jugé rejouable). R91 les rejoue toutes.

## ACAL962 — refus d'allée sans clé technique — **non cochable**

Clauses (fini quand + Then) :
1. Sans pays : « le pays du site n'est pas réglé » — VUE. `962_sans_3_apres.png` : « Allée non tracée : le pays du site n'est pas réglé.
   Réglez-le dans Réglages simulation › Site & imagerie. » (lien), ni « degagements. » ni « ? ».
2. Pays « ma » : plus de refus pour pays manquant, le refus nomme « ma » — VUE. `962_ma_2_ferme.png` : « Allée non tracée : aucune largeur
   d'allée n'est réglée pour le pays « ma ». Réglez-la dans Réglages › Allées. »
3. Then : « une largeur réglée reste préremplie et citée » — NON JOUÉE (trace l.19). Ce n'est pas une clause morte : à `c1ac88ed8`,
   `apps/web/src/scripts/roofPro11/zones.ts::largeurAlleeDepuisReglages` (l.1618-1641) ne cherche la largeur QUE par le pays
   (`if (!code) return { largeurM: null, … }`) : le préremplissage dépend directement du pays transmis par la correction.
   Test lu (non lancé) : `apps/web/src/scripts/roofPro11/obstaclesUi.test.ts::« un pays réglé prérremplit la largeur SAISIE et CITE sa source »`
   (`largeurM` = 1, motif contient la source). La clause est REJOUABLE par écriture permise (D-ACAL-182) : D-ACAL-183 ne s'applique pas.

Geste à rejouer : Réglages › Site & imagerie, pays « ma » ; Réglages › Allées, une largeur pour « ma » (ex. 1 m, source « Preuve ») ;
rouvrir 655, Expert › Toit, « Tracer une allée de circulation » : le champ « Largeur de l'allée (m) » porte 1 et la ligne cite
« Allée de circulation (ma) : 1 m (réglage de votre société — Preuve) » ; remettre `imagerie` et `degagements` à S0, relire.
Note : le texte dit « Réglez-le dans Réglages › Site », le servi « Réglages simulation › Site & imagerie » (plus précis, hors fini quand).

## ACAL1504 — pavage et retrait de chaque arête — **non cochable (DÉFAUT + persistance non rejouée)**

1. Fini quand : plat 3 × 1,5, rives 0,80 m ⇒ aucun panneau de 2,38 × 1,30 m — VUE. `1504_a_2_pose.png` : « Aucun panneau posé »,
   « 0,00 kWc », contour vide ; `plat_a.out` : brouillon `fermeSousTable: true`, arêtes `retraitM` 0,8 `societe` (D3 de R68 levé).
2. Then : la phrase « Aucun module : le retrait de rive de 0,80 m ne laisse que … » — **DÉFAUT**. Servi (même capture) : « Aucun panneau ne
   tient sur ce toit avec les réglages actuels. » Ce texte exact est `frontend/src/features/calepinage/atelier/coque/etapes/EtapePanneaux.jsx::CombienDePanneaux`
   (`motifMaxSansChiffre`, l.352) : il n'utilise jamais `causeDuToitVide(besoin?.note)`, qui n'est lu que pour `ligneTaille` (l.278-282),
   c'est-à-dire seulement quand une cible de facture existe. Lead sans facture ⇒ la cause mesurée (`motifPanVide.ts`, « le retrait de rive
   (… m de chaque côté) ne laisse que … ») n'atteint pas l'écran. Attendu : la cause ; servi : la phrase générique.
3. Persistance « relire / rouvrir ⇒ `retraitM` par arête au document » — NON JOUÉE (brouillon seul ; enregistrer lance une simulation).
4. Plat 10 × 7 : comparé à « sans table » (20 → 12), pas à « retrait uniforme 0,5 m » ; module 715 W au lieu de 710 W (écarts au texte, mineurs).

Reste : corriger `EtapePanneaux.jsx::CombienDePanneaux` (carte « Le plus de panneaux » sans cible : dire la cause de `besoin.note`), puis
rejouer le geste de la trace (table rive 0,80, plat 3 × 1,5, « Poser les panneaux ») ET enregistrer (simulation permise) puis rouvrir et
relire `retraitM` / `fermeSousTable` au document enregistré ; amender « retrait uniforme 0,5 m » (aucun réglage de ce nom, trace l.37).

## ACAL1540 — avertissement de norme une fois, sans clé — **non cochable : amendement du texte**

1. « Modifier une chaîne », sans norme société : un seul avertissement de norme — VU (`1540_3_modifier_chaine_plis.png` : pli « Choisissez
   la norme électrique dans les réglages. » ouvert sur « Aucune norme électrique n'est choisie : les câbles et les protections ne sont pas
   calculés. … » ; la liste des 6 avertissements n'en contient pas d'autre).
2. « Cheminement & câbles » et « Contrôle rapide » : aucune clé, aucune répétition — VU (`1540b_1_chem_haut.png`, `1540b_4_controle.png` ;
   `w1540b_txt.txt` : `norme_chem = []`, `norme_ctrl = []`).
3. Then : la phrase « Aucune norme électrique n'est choisie : sections et chutes de tension sont omises » — **ÉCART AU TEXTE**. Servi :
   « … : les câbles et les protections ne sont pas calculés. Choisissez une norme dans les réglages du calepinage de votre société pour les
   calculer. » (`backend/django_core/apps/calepinage/services/norme.py` l.37). Aucune décision ne le couvre : `decisions.yml` cherché
   (« omises », « protections ne sont pas », « aucune norme ») : 0 ; D-ACAL-228 porte sur les refus de saisie, pas sur cet avertissement ;
   aucune maquette ne fixe cette phrase (D-ACAL-233 sans objet).
Reste : amender le Then d'ACAL1540 sur la phrase servie (ou décision du fondateur) ; aucune autre clause ne manque. Remarque à trancher
dans le même amendement : « aucun point-virgule technique » ; un avertissement servi garde « … ne donne pas son NOCT ; le froid vient du
fichier météo du site » (`1540_3`), point-virgule de prose, sigle non expliqué.

## ACAL1662 — Affectation : norme dite une fois, grille visible — **sans réserve**

1. Phrase courte avec son lien en haut du panneau — VUE : `1540_6_affectation.png` (1440 × 900), pli « Choisissez la norme électrique dans
   les réglages. », lien « réglages », norme société vidée (fenêtre 13:01:40 → 13:03:17, `relu_diff = []`).
2. Détails techniques repliés — VU : second pli fermé « 6 avertissements à lire ».
3. Grille des modules visible sans défiler — VUE : les 20 modules (Zone 1, 4 lignes de 5) dans la capture.
4. Then « un avertissement, une fois » — VU : le pli ouvert (`1540_3`) n'a pas de second message de norme.

## ACAL1985 — un seul bouton doré, le v2 — **sans réserve (D-ACAL-233 pour le relevé)**

1. « Remplir… » ACTIF — VU : `1985b_2_demarrage_actif.png` ; `w1985b.out` `actif` : `cal-bouton-or cal-bouton-or-grand`, 52 px, rayon 14px,
   700, fond rgb(226,181,74), ombre `rgba(201,154,43,0.38) 0 8px 20px` ; réglage remis, `relu_diff = []`.
2. « Générer le devis » action de l'étape (Guidé, Documents) — VU : `1985_4_documents_guide.png` (seul aplat doré) ; `w1985.out` : 188 × 52,
   rayon 14px, 700, même ombre.
3. En Expert, bouton à filet — MESURÉ : `w1985.out::expert_devis[1]` : fond transparent, `border 1px solid` laiton, sans ombre (le bandeau est
   `cal-bouton-marine`, pas doré ; `1985_5_expert.png` ne montre que le bandeau, aucun aplat doré).
4. « Terminer le relevé » — `1985_6_releve.png`, `w1985.out::terminer` : 54 px, rayon 15px, 16px / 700, même fond et même ombre. Le texte dit
   52 / 14 ; la maquette `docs/audits/l5-calepinage/maquettes-v2/Telephone.dc.html` l.145 dit `height: 54px; border-radius: 15px; font: 700 16px`
   et la même ombre : le servi (`58-telephone.css::.cal-tel-pied-or` l.379-391) = la maquette. **D-ACAL-233** (« la maquette v2 fait foi
   PARTOUT … les textes sont corrigés », étend D-ACAL-179) couvre l'écart. Texte à corriger, sans effet sur la coche.

## ACAL1509 — « Les équiper » sans défaire les chaînes — **non cochable**

Vu (mécanisme) : 43 lignes gardées, chaînes inchangées, 5 modules marqués, `simule: false` (trace l.101 ; non recapturé par moi : `1509_*`
non ouvertes) ; `bloquants` identiques avant / après.
Manque :
1. Fini quand « le clic laisse `bloquants = []` » et Then « le dossier reste publiable » — NON JOUÉS : `w1509.out` porte quatre fois
   `"verdict": "bloquant"`, `"publiable": false` (copie de 478, 2 bloquants Isc avant toute écriture). REJOUABLE : D-ACAL-183 ne s'applique pas.
2. Seuil 0,7 sans effet sur ce toit (rejoué à 0,98) ; « dessiné à la main, trois orientations », « 20 lignes dont 6 » non joués tels quels.
Test : `AffectationChaines.test.jsx` vu vert par le relecteur (`vitest_1509_719.txt` : « Test Files 2 passed (2), Tests 84 passed (84) ») ;
le cas nommé par la tâche (« Les équiper garde toutes les lignes d'affectation ») n'existe pas sous ce nom (trace l.105).
Geste à rejouer : un calepinage dessiné à la main dont `POST evaluer-electrique` rend `bloquants: []` et `publiable: true` (vérifier avant
toute écriture ; 653, copie de 628, 1 chaîne, à essayer d'abord), seuil société choisi pour qu'au moins un module soit sous le seuil,
`evaluer-electrique` avant, clic « Les équiper », `evaluer-electrique` après : `bloquants: []`, `publiable: true`, `affectation_manuelle` =
toutes les lignes, seuls les modules sous seuil `optimiseur: true` ; capture 1440 × 900 carte + verdict ; remettre le seuil, relire.
Amender « 20 lignes dont 6 » (chiffres du calepinage 2008 du texte).

## ACAL719 — heure légale à côté de l'heure solaire — **avec test nommé**

1. « 12 h solaire = 13 h 45 heure légale » pour la date choisie — VU : `719_1_fevrier.png` : « 12 h solaire (13 h 45 heure légale) · L'atelier
   compte en heure solaire vraie · calculé pour le 11 février 2026 (année en cours). » ; `w719.out` : `ecart_legal_moins_solaire_min: 104.6`.
   Contrôle : 15/07/2027 → 12 h 36 (`r719.out` : décalage 0, Maroc à UTC+0 depuis le 20/09/2026, cf. `tri-corriger-dabord-a.md` : FAUX).
2. « Un site sans fuseau dit pourquoi l'heure légale manque » — NON REJOUABLE À L'ÉCRAN, ce qui lève la réserve de R72 :
   - `w719.out` : `PATCH parametres/update/ {fuseau_horaire: ""}` → 400 « Ce champ ne peut être vide. », `null` → 400 « Ce champ ne peut être nul. » ;
   - `apps/parametres/models_company.py` l.404 : `fuseau_horaire = CharField(default='Africa/Casablanca')` (non nul) ;
   - `apps/calepinage/services/site.py::fuseau_du_site` / `_fuseau_du_profil` : sans `imagerie.fuseau` (validé IANA à l'écriture), le profil
     sert toujours un fuseau ⇒ `soleil_legal.py::correspondance_du_jour` ne lève `site.fuseau` (409) que pour une société SANS profil :
     aucun geste du produit ne l'atteint.
   - Test nommé : `frontend/src/features/calepinage/HeureLegale.test.jsx::« 409 (fuseau non saisi) : le motif et le lien vers les réglages, aucune heure légale »`
     (l.66-77, lu) : réponse 409 = `exemple_sans_fuseau` du contrat `calepinage_soleil_legal` ; attend « heure légale non calculée : fuseau du site
     non renseigné », pas de « 13 h », lien `/calepinage/reglages#site`. La vue `views/soleil_legal.py::soleil_legal` sert bien 409 pour
     `site.fuseau` (le passage en 200 « absence » ne vise que `site.pin`). Vert d'après la sortie du relecteur (`vitest_1509_719.txt`, 84/84,
     lancé sur `code-c1ac88ed8/frontend`) ; non relancé par moi.
Reste hors fini quand : amendement A3 de R72 (« année courante ») ; date de Ramadan non jouée.

## Remarques hors verdict (vues sur les pièces)
- ACAL962 : le même refus affiché trois fois (deux lignes sous le champ, une bulle) — `962_ma_2_ferme.png` ; « Recherche limitée au pays : MA »
  à côté de « le pays du site n'est pas réglé » ; « MAImage : MapTiler » collés — à verser au tri, ne bloquent pas la tâche telle qu'écrite.

COCHABLES: ACAL1662=preuves-R91.md ACAL1985=preuves-R91.md ACAL719=preuves-R91.md
