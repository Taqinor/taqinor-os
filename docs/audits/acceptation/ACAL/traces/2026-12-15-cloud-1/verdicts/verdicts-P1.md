# Verdicts P1 (n = 1) — vérificateur neuf, 2026-12-15

Pile jugée : `/home/user/pile` @ `2909ce1b` (origin/dev-lot25), Chromium seul, faux PVGIS, fond de carte de repli.
Chaque capture citée a été ouverte (outil Read). Aucun chiffre de production jugé.

| ID | Verdict | En une phrase |
|---|---|---|
| ACAL384 | DÉFAUT | La spec livrée ne pose qu'1 base sur 8 sur dev-lot25 ; la base atelier écrite est un aplat magenta. |
| ACAL385 | NON COCHABLE | Le cliquet marche, mais la base committée (34/4/7/7) est périmée (38/6/8/7 mesurés) : spec rouge, base non relue par l'orchestrateur. |
| ACAL423 | NON COCHABLE | Mesures OK (écart 0, 0 cible < 44 dans `.rp9-host`), mais « toucher chaque puce sans erreur » : 12/16 touches non abouties. |
| ACAL432 | AVEC TEST NOMMÉ | Fiche et « Générer le devis » en clair et en sombre, refus « Approbation » nommé ; pureté des classes portée par `langageVisuel.test.mjs::ACAL479`. Défaut voisin noté sur la fiche (hors lettre). |
| ACAL792 | NON COCHABLE | 3 fenêtres max, recouvrement sous la fenêtre fautive, corps posté et champs de pointe montrés ; un enregistrement RÉUSSI n'est pas montré et PA2.5 n'a pas été joué. |
| ACAL521 | POSTE | La spec exige WebKit ; sous Chromium, les douze visées ne sont pas enregistrées (lecture du document en échec) et le message du refus n'est pas sur la capture. |
| ACAL970 | NON COCHABLE | État non simulé conforme (colonnes, « — », listes, case de l'ERP) ; état SIMULÉ et batterie déclarée non atteints (reprise prévue). |
| ACAL1028 | NON COCHABLE | Croquis jamais atteint (aucune fiche incomplète obtenue) ; seuls « vrai schéma » et « bloquants seuls » sont montrés. |

Totaux : SANS RÉSERVE 0 · AVEC TEST NOMMÉ 1 · NON COCHABLE 5 · DÉFAUT 1 · POSTE 1.

---

## ACAL384 — DÉFAUT
- Entrée : `npx playwright test calepinage-visuel --project=chromium --update-snapshots`, spec livrée sans changement, sur dev-lot25.
- Attendu (texte) : « fini quand chaque écran a sa capture de référence ».
- Vu :
  - Le dossier `/home/user/pile/frontend/e2e/calepinage-visuel.spec.js-snapshots/` contient UNE image, `calepinage-liste-clair-chromium-linux.png` (relevé `ls`, 18:10). 7 cas sur 8 n'ont pas de base.
  - Cause 1, atelier : `ECRANS[1].pret` attend `cal-rail-onglets`. Le mode Guidé (coque du 22/11) ne montre que `cal-rail-etapes`. La spec jumelle `calepinage-mesures-ecran.spec.js` l.322 a déjà été réalignée (« Coque (22/11) : le rail des étapes »), pas celle-ci.
  - Cause 2, production et documents : `cal-onglet-panneau` est posé sur `.cal-coque-ecran-hote` (`atelier/coque/CoqueAtelier.jsx` l.374), qui a `display: contents` (`styles/calepinage/50-coque-atelier.css:614`). Sa boîte vaut 0x0 sur tous les échantillons (`ACAL384-mesures.json` : `"0,0,0,0"`), donc `expect(panneau).toHaveScreenshot` ne peut jamais aboutir.
  - Cause 3 : la base atelier écrite par la copie corrigée est un aplat magenta (`captures/ACAL384-3-atelier-clair-base.png` ; Pillow : 1280x720, une seule couleur (255,0,255)). Le masque `#rp9-map` couvre tout l'écran, donc cette base ne compare rien.
- Ce qui va : la liste en clair (`ACAL384-1`) est propre. Les écrans production en clair (`ACAL384-4`) et documents en sombre (`ACAL384-5`) se rendent, mais hors de la spec.
- Nature : défaut de la spec livrée (code de test), pas de l'écran. Ce n'est pas lié à la saturation de la base : les causes sont lues dans le code.

## ACAL385 — NON COCHABLE
- Clause « écrit un JSON de base » : montrée selon le joueur (`CAL_MESURES_ECRIRE=1` écrit 38/6/8/7, deux fois de suite). Je n'ai pas de journal ; la base committée a été restaurée.
- Clause « échoue dès qu'une mesure dépasse » : montrée selon le joueur (« Expected <= 34, Received 38 »), sans journal conservé. La mesure indépendante `ACAL385-mesures.json` corrobore : `n: 38`, 8 cibles < 44.
- Clause qui manque : « base committée, relue par l'orchestrateur ». La base committée `frontend/e2e/calepinage-mesures-ecran.baseline.json` (34/4/7/7) est périmée face à dev-lot25 (38/6/8/7), donc la spec est ROUGE en release-verify. La hausse doit être décidée « à la main, diff lu », ou bien les +4 contrôles sont une régression d'autres tâches (ACAL478).
- Une passe d'écriture a donné 51/6/20/7, ce qui n'a pas été reproduit et coïncide avec la saturation de Postgres : stabilité de la mesure à rejouer.
- Capture `ACAL385-1-premier-ecran.png` vue : atelier en Guidé, étape Toit, fond de repli.

## ACAL423 — NON COCHABLE
- Clause « scrollWidth ≤ innerWidth » : montrée. `ACAL423-mesures.json` donne `devisDesign.ecart: 0` et `atelier.ecart: 0`, en émulation 390x844 tactile (`scripts/zze1-ACAL423.spec.js` l.3 : hasTouch, isMobile).
- Clause « chaque bouton et puce visible de `.rp9-host` ≥ 44 px » : montrée. `hotePetits: []` sur /devis-design (16 éléments) et sur l'atelier (25 éléments). Les hauteurs relevées (44, 48 et 56) sont dans `ACAL423-touches.json`.
- Le test nommé existe bien : `frontend/e2e/calepinage-atelier-telephone.spec.js::ACAL423 : atelier à 390 px — pas de défilement horizontal, cibles ≥ 44 px` (l.71).
- Clause qui manque (preuve en direct) : « toucher chaque puce sans erreur ». 4 touches sur 16 ont abouti. Les 12 autres ont expiré, et `ACAL423-etat.json` les montre toutes couvertes par `rp9-map`.
  - Cause probable : la 4e touche, « Plein écran », a mis la carte en plein écran. La capture `ACAL423-4-apres-touches.png` montre « Quitter le plein écran » et la carte couvre la page. C'est un artefact de l'ordre des gestes, pas un défaut prouvé.
  - À rejouer : toucher « Plein écran » en dernier, ou le quitter avant de continuer.
- Hors sujet : les toasts « Erreur serveur » sur `ACAL423-2` (saturation). WebKit est hors périmètre de la tâche (ACAL482).

## ACAL432 — AVEC TEST NOMMÉ
- Clause « fiche en clair et sombre » : montrée par `ACAL432-clair-1-fiche.png` et `ACAL432-sombre-1-fiche.png`, toutes deux vues.
- Clause « bouton Générer le devis en clair et sombre » : montrée par `ACAL432-clair-3-bouton-devis.png` et `ACAL432-sombre-3-bouton-devis.png`.
- Clause « refus 400 Approbation nommé » : montrée par `ACAL432-clair-2-devis-refus.png` et `ACAL432-sombre-2-devis-refus.png`. Le bloc « Approbation / Approbation à jour exigée… » est lisible dans les deux thèmes et `ACAL432-mesures.json` donne `clair-refus.n: 1` et `sombre-refus.n: 1`.
- Clause « aucune classe de L » : test nommé, vérifié dans le code, `frontend/src/features/calepinage/langageVisuel.test.mjs::ACAL479 : aucune classe héritée du site public, nulle part, sans exception` (l.33).
- Réalignement « Approbation » : `frontend/src/features/calepinage/BoutonDevis.test.jsx::refus 400 {approbation} : le bandeau dit « Approbation »` (l.1017-1025). Attention, la ligne du verdict des tests citait l.936-944.
- Remarque, défaut hors lettre (voir plus bas) : dans la fiche, la cellule RESPONSABLE déborde sur CRÉÉ PAR, avec trois « demo_admin » superposés. La liste LEAD affiche « E1.x » sous son icône. Agrandissement fait depuis `ACAL432-clair-1-fiche.png`, et c'est visible aussi en sombre.

## ACAL792 — NON COCHABLE
- Clause « Ajouter une fenêtre se désactive à 3 » : montrée par `ACAL792-mobile-2` et `ACAL792-bureau-2` (le bouton est grisé). Les JSON donnent `quatrieDesactive: true` et `nbLignes: 3`.
- Clause « recouvrement refusé sous la fenêtre fautive » : montrée. Le message est sous la 2e fenêtre, en 390 et en 1440. Le bandeau dit « Déclaration non enregistrée : à corriger — La 2e fenêtre de charge. »
- Clause « corps posté » : sa forme est montrée par `posts[0].body` des deux JSON (`fenetres.charge[{heures:[10..13], soc_cible_pct:80},…]`, `heures_charge: null`, `heures_decharge: null`). La décharge 18-22 n'a pas été saisie.
- Clause « champs de pointe et Vide = aucune borne » : montrée par `ACAL792-bureau-3-pointe` et `ACAL792-mobile-3-pointe`.
- Clause « texte ≥ 12 px et cibles ≥ 44 px dans le bloc des fenêtres » : montrée. Les mesures donnent des champs et boutons de 44 px de haut, un texte d'au moins 12 px et `scrollW == innerW`.
- Clauses qui manquent :
  - (a) « fini quand "charger de 10 h à 14 h jusqu'à 80 %" s'enregistre » : aucun enregistrement réussi n'est montré, seul le refus a été soumis. Le test frontal `PanneauBatterie.test.jsx::« charger de 10 h à 14 h jusqu'à 80 % » poste les fenêtres…` (l.776) simule l'API et ne prouve pas l'enregistrement.
  - (b) PA2.5 n'a pas été joué : « relancer, lire l'état de charge visé », avec une batterie du stock.
- Fidélité à la maquette : `Resultats.dc.html` ne contient aucun bloc batterie (grep `batterie|Stratégie|fenêtre` : 0 résultat ; `maq/Resultats-v2.png` vu). Il n'y a rien à comparer, la clause est vide.
- Remarque : « Enregistrer », « Enregistrer et relancer la simulation » et « Lancer la simulation » mesurent environ 32 px de haut en 1440 (`ACAL792-bureau-3`). Ils sont hors du bloc des fenêtres.

## ACAL521 — POSTE
- La tâche exige WebKit : « le premier cas affirme `browserName === 'webkit'` » et « la spec EST la preuve en direct sous WebKit ». WebKit est absent de la pile.
- Geste à faire au poste :
  1. Sur un vrai iPhone (Safari) ou sous Playwright WebKit, lancer `npx playwright test calepinage-horizon-telephone.spec.js`.
  2. À la main : calepinage, Expert, Horizon, « Relever au téléphone », « Démarrer les capteurs », AUTORISER l'orientation, précision 10, puis 12 fois « Enregistrer cette visée » et « Enregistrer le profil ».
  3. Recharger : 12 points, `source: saisie`, `releve {telephone, 10}`.
  4. Puis REFUSER l'orientation : « saisissez l'azimut et la hauteur à la main » doit s'afficher et « Ajouter le point » rester utilisable, sans défilement horizontal.
- Partie jouée en Chromium 390 : « Visée 12 sur 8 minimum » et précision 10 sont vus (`ACAL521-1-douze-visees`), mais « Enregistrer le profil » reste grisé avec « Conception illisible : rien n'est enregistré. »
  - Selon le code, ce message est `MESSAGE_ILLISIBLE` (`useDocumentCalepinage.js` l.31), état `erreur` = lecture du document en ÉCHEC, ce qui concorde avec le toast « Erreur serveur » (saturation). Ce n'est pas un défaut prouvé : à rejouer.
- Refus : `ACAL521-3-permission-refusee` montre « Ajouter le point » mais PAS le message « saisissez l'azimut… », qui est défilé hors de la capture. L'assertion du script est rapportée sans journal.

## ACAL970 — NON COCHABLE
- Clause « colonnes séparées » : montrée par `ACAL970-2-par-pan`. Pan Sud 120 | 85,20 et Pan Est 30 | 21,30 sont dans des colonnes distinctes : pas de « 12085,20 ».
- Clause « "—" avant simulation » : montrée, il y a des tirets partout (`parPan` dans `ACAL970-mesures.json`).
- Clause « listes Stratégie et Couplage au ton des champs » : montrée par `ACAL970-3`. Elles mesurent 44 px, sur fond blanc avec texte foncé. Leur bordure, rgb(210,217,234), diffère un peu de celle des champs, rgba(12,19,53,.14) : écart très faible, à l'œil pareil.
- Clause « case de l'ERP, libellé cliquable » : montrée par `ACAL970-4-hors-reseau` (case ERP cochée en jaune) et par `cbRole: 1` avec `avant false` puis `apres true` après le clic sur le LIBELLÉ.
- Clauses qui manquent :
  - (a) état SIMULÉ (« Given un calepinage non simulé puis simulé ») : la simulation est refusée faute de choix météo (`refus` dans le JSON).
  - (b) batterie déclarée.
  - (c) maquette : `Resultats.dc.html` n'a ni tableau « Par pan » ni onglet Batterie, donc il n'y a rien à comparer.
- Reprise prévue.

## ACAL1028 — NON COCHABLE
- Montré : le vrai schéma sans croquis (`ACAL1028-clair-1-schema`) et les bloquants seuls sans croquis (`ACAL1028-clair-2-sans-toit`, « Schéma pas encore disponible »). Le test nommé correspondant existe selon la ligne des tests.
- Clauses qui manquent :
  - Croquis grisé et légende « Croquis de principe, sans valeur : … » au-dessus de « Fiche technique incomplète ».
  - Cadre et tailles de `Schema.dc.html`, texte ≥ 12 px, contraste.
  - Remplacement par le vrai schéma.
- Pourquoi : l'état « fiche incomplète » n'a jamais été atteint. `ACAL1028c-mesures.json` donne `croquis: 0` et `manquantes: []`, en clair comme en sombre, après le PATCH de `ond_n_mppt`. Les captures `-3-fiche-incomplete` sont pixel pour pixel celles du vrai schéma : la différence avec `-1` ne vient que du contenu de la page.
- Ce n'est pas un POSTE : rien n'exige Safari, une photo ou la météo. C'est un état de données à fabriquer sur la pile, avec un onduleur du devis sans fiche technique ou un champ obligatoire du schéma vide. À rejouer.

---

## DÉFAUTS (entrée, attendu, vu)
1. ACAL384, `frontend/e2e/calepinage-visuel.spec.js::ECRANS`.
   - Entrée : `--update-snapshots` sur dev-lot25.
   - Attendu : « chaque écran a sa capture de référence ».
   - Vu : 1 base sur 8 ; `cal-rail-onglets` caché en Guidé ; `cal-onglet-panneau` en `display: contents`, donc une boîte 0x0 et une capture qui expire ; base atelier = aplat magenta, car le masque `#rp9-map` couvre tout l'écran.
2. Hors lettre, vu en jouant ACAL432, `frontend/src/features/calepinage/FicheCalepinage.jsx` l.638 (`dl … grid-cols-2 … sm:grid-cols-3`).
   - Entrée : fiche dans le panneau latéral de l'étape Documents, à 1280x720, en clair et sombre.
   - Attendu : une fiche lisible (preuve PA2.3).
   - Vu : le contenu de RESPONSABLE (pastille + nom) chevauche CRÉÉ PAR, avec trois « demo_admin » superposés ; « E1.x » se superpose à son icône.
   - Cause probable : `sm:grid-cols-3` suit la largeur de la fenêtre et non celle du panneau (environ 340 px). Non imputé à ACAL432, à router.

## À signaler à l'orchestrateur
- ACAL385 : release-verify sera rouge tant que la base de mesures n'est pas relevée à la main, diff lu, ou que les +4 contrôles, +2 tailles et +1 cible ne sont pas traités.
