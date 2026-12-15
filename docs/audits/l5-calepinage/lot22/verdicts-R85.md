# Verdicts sur la trace R85 (Panneaux, avec simulation), 06/12/2026

Vérificateur en lecture seule, branche `dev-lot22`. Trace : `docs/audits/acceptation/ACAL/traces/2026-12-06/preuves-R85.md`, code servi `c1ac88ed8`. Mission : `missions-R84-suite.md` § R85. Règles : `brief-verificateur.md`, D-ACAL-183.
Ancêtres de `c1ac88ed8` (`git merge-base --is-ancestor`) : 3e573106d, 8b7cf1c86, 5ed1b6afe, 9c9fb8a8f, fdcea98e0, c4b66e768, accdacaa7, 73687fbb7. Tous sont des ancêtres.
Captures ouvertes : `j3_1448_5`, `j2_1728_0`, `j2c_1728_9`, `j2c_1728_q3_De_3_espace`, `j5f_925_3_page`, `j4_1330_2`, `j4b_1330_4`, `j6c_1526_3`, `j7_1501_5`, `j7b_1501_1`, `j9_552_3`, `j9_552_6`, plus `R51/p_869_ouvert.png`. JSON lus : `j3`, `j2c`, `j4a`, `j4b`, `j6c`, `j8`, `q5`, `j10`, `q3`, `j5c` (clés seulement).

## ACAL1448 : sans réserve
- Clauses. (1) Le constat T2-F2-TOIT-a-001 est cité. Il figure dans D-ACAL-75 et D-ACAL-76 de `decisions.yml`, l'endroit que donne l'Emplacement ; R51 l'avait déjà admis. (2) La décision dit si l'étape Panneaux est « faite » avant tout choix. La source de D-ACAL-76 répond : « la pose suit la cible, l'étape Panneaux est faite parce que des panneaux sont posés à la taille de la facture ». Le Then de la tâche associe lui-même « étape à faire » à l'autre option (« le plus de panneaux »). (3) Preuve en direct : le geste F2-TOIT-a, rejoué ENTIER (le reste dû selon R51).
- Preuve. Le geste est joué sur le lead facturé, calepinage neuf 638. `j3.json` : `a_rail` Panneaux `a_faire` avant l'enregistrement, puis `b_rail` et `d_rail` Panneaux `fait`. `d_choix` : « Couvrir la facture · 6 panneaux » `pressed=true` et « Le plus de panneaux » `pressed=false`. Les empreintes `m1` et `m2` sont identiques et `netPanneaux` est vide (aucune écriture). Capture `j3_1448_5` regardée : elle montre la même chose.
- Hors clause, défaut réel (O-6), à rattacher à ACAL1331 (`[x]`, D-ACAL-76). Le même geste, fait PENDANT « Calcul de la conception du lead en cours », pose 30 panneaux avec « Le plus de panneaux » enfoncé. Pourtant la carte « Couvrir la facture · 3 » est déjà affichée (`j2_1728_0_panneaux.png`, regardée). Ce n'est pas nouveau : `R51/p_869_ouvert.png` montrait déjà le même état. Geste à rejouer pour le classer : copie neuve, « Créer le toit » pendant ce bandeau, Enregistrer, recharger, ouvrir Panneaux.

## ACAL1728 : sans réserve (R85, avec un complément tiré de R51 sur un code identique)
- Clauses. (1) Un « ? » à côté de Panneaux, Puissance, Production et De la consommation, qui s'ouvre à Entrée comme à Espace et montre la phrase servie. (2) « Personnaliser la disposition » ouvre les rangées, Annuler et Rétablir.
- Preuve (1). `j2c.json` `jeux` : pour chacun des 4 « ? », `enter.exp=true`, `esc1.exp=false` et `space.exp=true`, avec la phrase. Capture `j2c_1728_q3_De_3_espace` regardée : la bulle de « De la consommation » est ouverte à Espace. C'était le reste de R51.
- Preuve (2). Les rangées se voient sur `j2c_1728_9_personnaliser.png`, regardée : Gauche, Centre, Droite, Justifié. Annuler et Rétablir sont coupés au bas de cette capture (`persTxt` vide), mais ils sont visibles sur `R51/p_869_ouvert.png`, que j'ai regardée. Le composant `EtapePanneaux.jsx::PersonnaliserDisposition` est inchangé depuis : `git log -L463,491` jusqu'à `c1ac88ed8` ne donne que b3535849c, un ancêtre de 702c2e3f5. Le test `EtapePanneaux.test.jsx` « ACAL1728 — « Personnaliser la disposition » … » (l. 933) contrôle aussi la présence des boutons Annuler et Rétablir. Je l'ai lu, je ne l'ai pas lancé.

## ACAL925 : sans réserve
- Clauses. La cible est gardée après « Effacer » et un nouveau tracé, et le devis généré la reprend. Le texte prend 4 en exemple ; ici la cible est 3, valeur du montage 547 que la mission fixe.
- Preuve. R51 l'avait vu en Expert : « Panneaux à poser » vaut 3 après Effacer et le nouveau tracé. R85 le montre en Guidé : enregistré n 3 (`q3.json`), puis devis brouillon généré sur le lead d'essai. Capture `j5f_925_3_page` regardée, c'est l'aperçu PDF : « 3 panneaux · 715 W » et ligne panneaux Qté 3. Le devis n'a jamais été envoyé.

## ACAL1330 : non cochable (défaut O-1)
- Clauses. (1) 60 panneaux enregistrés s'ouvrent à 60, et le kWc suit le module : 42,90 kWc pour 60 × 715 W, contre 43,20 kWc dans le texte pour 60 × 720 W. (2) Aucune écriture au chargement. (3) Un panneau retiré puis Enregistrer donnent 59. (4) « Un Enregistrer n'écrit jamais un nombre que l'écran n'a pas relu du document. » Persistance : le document n'est jamais contredit à la réouverture (D-ACAL-75).
- Vu. (1), (2) et (3) : `j4a.json` (`apres.modules=[]`, `moduleId` nul, `writesOuverture=[]`, `r1`/`r2` « 60 panneaux · 42,90 kWc ») et `j4b.json` (`m1.n=59`, `gardes` 59). Captures `j4_1330_2` et `j4b_1330_4` regardées. Sur 604, une pose re-pavée à la cible 60 tomberait aussi sur 60. La preuve qui tranche entre les deux vient du montage d'ACAL1552 : 42 enregistrés avec `need` 60 (`j8.json` `l1`/`l3`) sont relus 42, et non 60, sans écriture.
- Ce qui manque : O-1. Sur 646, le document enregistré a 0 panneau (Portrait, seuil 98). Rouvert, l'écran dessine 5 panneaux en paysage, dit « 5 panneaux · 3,58 kWc » et « ✓ Enregistré » (trace O-1, `j6.json`). Ce n'est ni « rejouer » ni l'annonce « Disposition recalculée à l'ouverture : … (0 enregistrés) » de l'option « re-poser ». Cause probable, lue mais non tracée de bout en bout : `apps/web/src/scripts/roofPro11/layoutEditor.ts::hydrateLayout`, l. 1688, `if (!centers.length || !ctx.layoutPlan) return false`. Une pose enregistrée vide n'est pas rejouée, et le re-pavage de l'ouverture reste à l'écran.
- Geste après correction. Rouvrir 646 (ou un document au pan vide enregistré sous seuil 98). Attendu : 0 panneau dessiné, ou la phrase « recalculée ». Puis Ctrl+S sans geste : GET doit toujours donner n 0.
- Pourquoi 1330 et 1552 n'ont pas le même verdict. Le défaut d'ACAL1552 vient du moteur « Remplir », qui pose 42 au lieu de 60, pas de la relecture. Une fois 42 appliqués, la relecture rend bien 42. Ce qui fait tomber 1330, c'est O-1, pas 1552.

## ACAL1526 : sans réserve
- Clauses. Sous seuil 98 avec une pose rognée (n > 0), la note dit « n posés / m cible — k emplacements écartés » et ne dit plus « il reste de la place ». Elle est identique après enregistrement et réouverture.
- Preuve. `j6c.json` : `a2_paysage` et `rbloc`/`r2bloc` portent mot pour mot « 5 posés / 8 cible (Factures du lead) · 3 de moins que la cible — 3 emplacements écartés par le seuil d'accès solaire. ». `lay` donne count 5 en paysage, et `m1`, `m2`, `m3` ont la même empreinte. Capture `j6c_1526_3_recharge_note` regardée. Le décompte vient de `optimizer.ts::poseSousSeuil` (`ecartes = f.ecartes.length`, emplacements réels, et non cible moins posés).
- O-1 n'invalide pas cette note : à la réouverture de 646, elle décrit la pose DESSINÉE. Le défaut est la pose rouverte elle-même, porté à ACAL1330.

## ACAL1523 : non cochable (écart texte / servi sans décision ; déjà jugé ainsi par R75)
- Clauses. (1) Avec 2 / 10 / 0,03 sur 60 panneaux : des paires de rangs à 0,03 m. (2) La note « N châssis de 2 × 10 posés ». (3) Les champs sont remplis à la réouverture. (4) Then : « le compte est un multiple de 20 par construction ».
- Vu, (1) à (3). `j10.json` `p60_lay` donne les écarts 1,289 / 2,499 / 1,288 / 2,499 / 1,289. Pour le module de 1 303 mm posé en paysage à 15° : 1,303 × cos 15° = 1,259, plus 0,03, soit 1,289 : le jeu est de 0,03 m. `r_note` dit « 3 châssis de 2 × 10 posés », champs 2 / 10 / 0,03 et source. La note à 8 est honnête désormais : « 8 modules posés : moins d'un châssis de 2 × 10 (20 modules) », ce qu'apporte 5ed1b6afe.
- Ce qui manque, (4). À 8, le servi pose 8 modules sur UN rang en portrait (`p8_lay` : `rangsCy` [4,468], `parRang` [8]). Ce n'est ni un multiple de 20 ni un rang jointif de châssis. La mission le note comme un reste, et aucune décision du fondateur ne l'amende (grep `ACAL1523` / « multiple de 20 » dans `decisions.yml` et `reponses-fondateur-0612*.md` : rien).
- Reste. Soit une décision qui amende le Then (« le compte suit le besoin ; la note dit châssis entiers et entamés »), soit une pose par châssis entiers. Sinon, rejouer à 8.

## ACAL552 : sans réserve
- Clauses. Un pan plat avec une cheminée affiche deux lignes cliquables chiffrées. Le plan, le total et la ligne marquée suivent le clic. Un pan sans obstruction n'affiche rien. Correction 8b7cf1c86 (passage du Guidé à l'Expert sans recharger) : ancêtre de `c1ac88ed8`.
- Preuve. `j9_552_3` regardée : « Portrait : 6 panneaux, accès solaire moyen 97 % » et « Paysage : 6 panneaux, accès solaire moyen 97 % » en or, puce Paysage enfoncée, pose paysage autour de la cheminée. Le document est sans châssis (champs vides). `j9_552_6` regardée : aucune ligne sur le pan de 645, sans obstacle. Aucune écriture du document (trace, empreinte cf7b…).
- O-2 (la tuile Production garde « 7 348 kWh/an · simulation » pour la pose paysage, jamais simulée) est un vrai défaut, mais il ne touche pas une clause de 552 : les lignes ne portent aucune production.

## ACAL1501 : non cochable (défaut O-7)
- Clauses. (1) La pastille lit le même kWh/an avant et après rechargement, et ne bouge pas à t + 15 s. (2) L'obstacle garde son ombre au rechargement. (3) Deux estimations de nature différente ne portent pas la même étiquette.
- Vu. (2) : « ≈ 4 % » avant, après, au rechargement et à t + 15 s. (3) : l'autre chiffre de production est libellé « calculées pour la conception du lead ».
- (1) échoue. Après l'enregistrement, au rechargement et à t + 15 s, aucun kWh n'est affiché. À la place : « Simulation à refaire : le toit ou un réglage de votre société a changé … Relancez-la » (capture `j7_1501_5_recharge` regardée), alors qu'aucun réglage n'a changé et qu'une simulation est en file. Le chiffre ne revient qu'environ 2 min plus tard, et il vaut 7 349 et non 7 348 (`j7b_1501_1` regardée) : deux simulations de la même pose. Aucune décision ne couvre ni le trou, ni l'écart de 1 kWh.
- Défaut. Pendant la simulation automatique en file, `GET resultat/` sert `simulation_perimee` vrai avec `simulation_automatique.en_cours` faux et `job_id` nul (trace, `j7_1501_.json`). Le front affiche donc `frontend/src/features/calepinage/production/BandeauProvenanceProduction.helpers.js::phraseSimulationARefaire`. Attendu : l'état « simulation en cours », ou le kWh gardé. Le symbole serveur n'est pas localisé.
- Le test nommé (`shadingUi.test.ts`, ACAL1501) ne rattrape pas une clause jouée qui échoue (R74 l'avait déjà dit).

## ACAL1552 : non cochable
« Remplir automatiquement » applique 42 et non 60 : la clause « 60 relus » échoue. Le moteur « Optimum prouvé (42) » retire la rangée `cy` 2,03 d'un toit libre (`q5.json`). Le défaut est du côté du moteur `dp_exact_1cm` (selon la trace ; le chemin serveur n'est pas vérifié). Le montage est correct.

## ACAL1515 : non cochable
Les 6 panneaux ont une seule teinte, presque blanche en Hiver, pour un accès solaire de 72,5 % à 80,3 %. Le blanc n'est pas sur la rampe (défaut décrit par la trace, captures j11c non rouvertes ici). Le montage est correct : GPU présent, obstacle haut obtenu en agrandissant la cheminée.

## Optionnel (hors clause)
- O-3 : « Panneaux à poser » 6 et « / 8 cible » dans le même cadre (660).
- O-4 : la bulle de « De la consommation » recouvre le chiffre ≈ 90 %.
- O-9 : l'état du Toit passe de « fait » à « 1 à régler » au rechargement (`j3.json` `b_rail` puis `d_rail`, vu).
- 1523 : `modifie_le` se déplace sans écriture entre l'enregistrement et le rechargement (13:33:03 puis 13:33:53, même empreinte, aucune écriture au rechargement dans `net`).

COCHABLES: ACAL1448=preuves-R85.md ACAL1728=preuves-R85.md ACAL925=preuves-R85.md ACAL1526=preuves-R85.md ACAL552=preuves-R85.md
