# Questions ouvertes au fondateur — calepinage, lot 20 (préparation, lecture seule, 2026-12-05)

Sources lues : `docs/audits/decisions.yml` (dépôt docs), `docs/plans/PLAN_AUDIT_CALEPINAGE.md`, rapports `lot11/verification-preuves-lot15-d`, `lot17-i`, `lot19-a/b/c/f`, `lot20/*.md`, traces `acceptation/ACAL/traces/2026-12-05/`, maquettes `maquettes/` (v1) et `maquettes-v2/`. Code lu : worktree `lot20-integration`. Aucun test lancé, aucun fichier produit modifié.
Chaque question : texte clair pour le fondateur, puis « Preuve » pour l'orchestrateur. Classées de la plus à la moins bloquante.

---

## Q1 — Titre : « Onduleur »

**État.** Quand on duplique un calepinage vers un autre client, la copie garde l'onduleur de l'original à l'écran (en-tête, étape Électrique, schéma, note de calcul), mais le devis qui en sortira choisit son propre onduleur d'après la pose, et aucun écran ne le dit avant « Générer le devis ». Pour un client, cela veut dire un devis dont l'onduleur peut différer de celui du plan de câblage remis à l'équipe ; la décision de 2026-11-26 disait de reprendre l'onduleur de l'original.

**Options.**
1. (RECOMMANDÉE) Le devis porte l'onduleur de la copie quand il est conforme ; sinon l'écran annonce l'écart par une phrase avant génération. Raison : respecte la décision déjà prise (reprendre), garde un seul onduleur partout, et ne laisse jamais deux onduleurs sans le dire.
2. Le devis choisit toujours son onduleur ; l'écran annonce l'écart (voie déjà construite à moitié : il manque la phrase dans l'aperçu). Raison : le devis reste techniquement le plus juste quand l'onduleur repris est hors spécification, mais on défait la décision du 26/11.
3. Aucun changement (silence actuel). Déconseillé : deux sources pour une valeur, sans le dire.

**Preuve.** `lot20/ecart-onduleur-pret-a-envoyer.md` (verdict DÉFAUT RÉEL, copie 497) ; `docs/audits/decisions.yml::D-ACAL-65` (réponse « reprendre ») ; code à corriger : `apps/calepinage/services/devis_apercu.py::_ecarts` (`entree.pop('onduleur_produit')`), `services/devis.py::_onduleur_designe` (renvoie `None` si repris) ; jumeaux qui nomment l'écart : `services/devis_retenu.py::bloc_devis_retenu`, `services/devis.py::_onduleur_juge` ; test qui fige le silence : `test_acal_regle_de_copie.py::OnduleurReprisLuParSesLecteursTest` ; tâche 2 du lot 8, commit `7c77c5479`. Non vérifié : production servie avec X ou Y (aucune simulation lancée).
Note : l'option 1 renverse la tâche 2 du lot 8 (la phrase du rapport appelle cette voie « lettre de D-ACAL-65 »). Si le fondateur préfère l'option 2, D-ACAL-65 devient à amender.

---

## Q2 — Titre : « Niveau 15 »

**État.** 63 devis envoyés ou acceptés, aucun signé électroniquement, sont aux niveaux de règles 1 à 13 ; ils prendraient d'un coup tous les changements de règles (retour sur investissement, répartition des options, économies, arrondis, phrases des PDF) en passant au niveau 15. La décision du 05/12 (D-ACAL-185) dit « oui, après une liste montrée et confirmée » : la liste est prête mais n'a pas été confirmée ni chiffrée, aucun devis n'a été rendu.

**Options.**
1. (RECOMMANDÉE) Confirmer la liste de 63 devis ET jouer d'abord la commande à blanc (niveau 15) sur la copie anonymisée, lire les écarts, puis décider. Raison : sans cette commande, tous les « effets » de la liste sont des plafonds, pas des chiffres.
2. Confirmer la liste telle quelle, sans commande à blanc. Risque : un chiffre visible d'un devis envoyé bouge sans avoir été vu.
3. Réduire le périmètre aux 20 devis du niveau 1 et 2 (plus anciens, plus exposés) et garder les autres tels quels.
4. Ne rien monter.

**Preuve.** `lot20/liste-niveaux-1-13.md` §2 (173 devis aux niveaux 1–13 dont 63 envoyés/acceptés, 0 signé) et §5 (limites de la commande : borne haute, force le statut brouillon dans une transaction annulée, sort des références de devis, ne pas coller dans un document partagé) ; `apps/ventes/management/commands/regles_calcul_ecarts_dryrun.py` (`--niveau 15`, ACAL1000) ; `decisions.yml::D-ACAL-185`, `D-ACAL-181`, `D-ACAL-186` ; la migration 0165 est sur la PR #1606 (non vue dans ce dépôt). Dérive possible : D-ACAL-194 (retrait des anciennes dates) rend de toute façon visibles aux devis envoyés non signés une partie des changements du §4.C.

---

## Q3 — Titre : « Liaison DC »

**État.** Depuis le 05/12, la longueur du câble entre panneaux et onduleur est lue sur le tracé réel du plan pour tout nouveau calcul ; les simulations rangées d'avant cette date gardent l'ancienne liaison, et l'écran n'affiche pour elles que ce que leur simulation a réellement compté. C'est la seule date de coupure non retirée (les autres l'ont été ou le seront selon D-ACAL-194), car elle dépend du jour du calcul et non d'un devis : on ne peut pas y laisser les devis signés intouchés.

**Options.**
1. (RECOMMANDÉE) Garder la date pour les simulations déjà rangées seulement, sans rien recalculer ; chaque nouveau calcul prend le tracé. Raison : un client ne voit jamais deux chiffres différents pour le même câble, et aucune simulation rangée n'est recalculée sans qu'on l'ait demandé.
2. Recalculer toutes les simulations rangées avec le tracé réel, puis retirer la date. Ce qui change pour un client : la perte du câble et donc la production des simulations déjà montrées peuvent bouger ; devis signés impossibles à distinguer ici, donc à exclure par une autre règle (à définir).
3. Garder la date indéfiniment (statu quo documenté).

**Preuve.** `lot20-integration/docs/audits/l5-calepinage/lot20/inventaire-coupures.md` (ligne #13 et § « #13 NON SIMPLE ») ; `apps/ventes/domain/regles_calcul.py::COUPURE_LIAISON_DC_TRACEE` et `liaison_dc_tracee_ouverte` ; `apps/calepinage/services/cables.py::jour_du_calcul_servi` (rejoue la date de la simulation servie) ; tests `test_elec_cables_longueurs_plan.py::test_avant_la_coupure_le_trace_ne_sert_pas` (l.349), `::test_simulation_fraiche_d_avant_la_coupure_le_w1_reste_celui_qu_elle_a_compte` (l.510) ; commentaire de `cables.py` : « Le noyau (et donc le devis) n'est pas touché ». Non lu : si la production rangée d'une simulation d'avant le 05/12 s'imprime sur un document client.

---

## Q4 — Titre : « Tuile PVGIS »

**État.** À l'écran Résultats, si l'écart avec PVGIS n'est pas servi, la tuile reste à sa place avec « — » et la raison (décision D-ACAL-187, codée). Une autre décision, citée comme D-ACAL-202, ferait disparaître cette tuile ; je ne la trouve dans aucun fichier de décisions.

**Options.**
1. (RECOMMANDÉE) Confirmer D-ACAL-187 : la tuile reste, « — » et sa raison. Raison : c'est ce que le code fait, un client voit pourquoi rien n'est montré, et on ne remplace jamais un chiffre absent.
2. La tuile disparaît quand elle n'est pas servie (D-ACAL-202 telle que citée) ; il faudra alors refaire la rangée de quatre tuiles et amender ACAL1302.
3. Tuile masquée seulement quand la comparaison est définitivement impossible (pas pour un simple retard de calcul).

**Preuve.** `decisions.yml::D-ACAL-187` (réponse `tuile_en_place_tiret_et_raison`) ; `frontend/src/features/calepinage/production/TuilesResultat.jsx::EcartPvgis` (→ `TuileNonServie`, « Comparaison avec PVGIS non disponible. » par défaut) ; test `atelier/coque/etapes/EtapeResultats.test.jsx` (non lu). `grep D-ACAL-202` dans `docs/` des deux worktrees : 0 résultat ; la dernière entrée de la série est D-ACAL-200. Reste aussi D-ACAL-189 (arbitrages A2, A3, A5 de ACAL1302/1304/995) : réponse « ouverte, à trancher après captures ».

---

## Q5 — Titre : « Codes 409 »

**État.** Quand un réglage hors réseau est incohérent (veille sous l'arrêt, démarrage du groupe au-dessus de l'arrêt), le produit répond « conflit d'état » (409) en nommant le champ, alors que le texte des tâches ACAL790 et ACAL800 dit « erreur de saisie » (400). Pour un client rien ne change ; pour l'équipe, la tâche ne peut pas être cochée tant que son texte et le code se contredisent.

**Options.**
1. (RECOMMANDÉE) Le code fait foi : on amende le texte des deux tâches (409 pour l'ordre entre deux seuils, 400 pour une faute de forme) puis on les coche. Raison : c'est la convention du module, imposée par le contrôle d'API (api-fuzz #1573), tests à l'appui.
2. Le texte des tâches fait foi : repasser ces refus en 400 et ajouter l'exception au contrôle d'API (comme pour les décisions précédentes).
3. Laisser les tâches non cochées.

**Preuve.** `lot11/verification-preuves-lot15-d.md` § « 409 contre 400 » et corrections proposées 1–2 ; `services/hors_reseau_declaration.py::_valider_seuils`, `services/groupe_appoint.py::valider_groupe`, `views/electrique.py` (409 si `refus.etat`) ; tests `SeuilsHorsReseauTest::test_l_ordre_des_seuils_est_un_refus_d_etat`, `GroupeAppointTest::test_la_regle_entre_deux_champs_est_un_refus_d_etat`. Précédents CONTRAIRES à connaître : `decisions.yml::D-ENF11-CRENEAU-400` (« Yes, accept 400 ») et `D-ASOC71-PARRAINAGE-400` (réponse « a » : garder 400 + exception du fuzz) ; les décisions 3000–3030 en font un cas par cas. Aucune décision ne vise ACAL790/800 (grep taches : 0).

---

## Q6 — Titre : « Preuves »

**État.** Quatre tâches ne peuvent pas être cochées sans que vous acceptiez une preuve plus faible que celle du texte. ACAL497 (outil de mesure d'une hauteur par son ombre) : l'ombre est tracée sur fond neutre faute d'imagerie, pas sur une vraie image d'arbre. ACAL692 (nommer le plus gros poste de pertes) et ACAL883 (le comparatif dit « mêmes hypothèses » ou nomme la différence) : le cas difficile ne peut pas être joué à l'écran sans écrire dans le catalogue ou les réglages société.

**Options.**
1. (RECOMMANDÉE) Accepter pour les trois : le test automatique nommé couvre le cas difficile ; la partie vue à l'écran suffit. Raison : même règle que D-ACAL-183 (preuve vue + clause non rejouable couverte par un test nommé).
2. Accepter seulement ACAL692 et ACAL883 (test seul), exiger une vraie imagerie pour ACAL497 sur une pile qui en a une.
3. Exiger le montage complet (écritures catalogue et réglages sur la copie) pour les trois.

**Preuve.** ACAL497 : `lot11/verification-preuves-lot19-b.md` (ligne ACAL497, « Question 2 au fondateur » ; `shadingUi.test.ts` l.878, `ToitureDesignLayoutIds.test.mjs` l.161 ; « Aucune décision ne vise ACAL497 »). ACAL692 : `lot17-i.md` § ACAL692 (« Il faut une décision de Reda ») ; branche `chaine_pct > pvgis_pct` de `_poste_principal` inatteignable car `chaine_pct == pvgis_pct` partout (`services/validation.py` l.680-707, `_pertes_totales` l.512-531) ; trace `preuves-R9.md`. ACAL883 : `lot17-i.md` § ACAL883 (les réglages société entrent dans l'empreinte, une variante périmée est exclue des `hypotheses` : `services/comparaison.py::simulation_perimee_de_la_variante`) ; route réelle `calepinages/<pk>/comparer/`. Aucune décision ne les vise (grep taches : 0). Note : ACAL1606 reprend « ACAL692, reste ».

---

## Q7 — Titre : « Résultat »

**État.** Quand la salissure n'est pas renseignée, l'écran Résultats montre l'état « incomplet » (« au plus », « C'est un plafond », « 10 étapes sur 21 », lignes « Renseigner »), mais le chiffre de tête est nommé « Production simulée de la pose · au plus » alors que la maquette et la tâche ACAL700 disent « Production la première année · au plus ». Pour un client, c'est le titre de la grande tuile qui diffère.

**Options.**
1. (RECOMMANDÉE) Reprendre « Production la première année » comme sur la maquette et dans le plan, partout où c'est la même grandeur. Raison : maquette et tâche concordent ; D-ACAL-179 fait déjà foi à la maquette.
2. Garder « Production simulée de la pose » (l'écran fait foi) et amender ACAL700.
3. Deux noms selon l'état (incomplet / complet).

**Preuve.** `lot11/verification-preuves-lot19-a.md` ligne ACAL700 (« COCHABLE AVEC ÉCART, question fondateur (aucune décision) ») ; `frontend/src/features/calepinage/atelier/coque/etapes/EtapeResultats.jsx` l.122 et l.146 (`NOM_PRODUCTION_POSE`) contre `production/ResultatIncomplet.jsx` l.239 et `TuilesResultat.jsx` l.68 (« Production la première année » comme libellé par défaut) ; `PLAN_AUDIT_CALEPINAGE.md` l.970 (ACAL700) ; `decisions.yml::D-ACAL-179` (maquette v2 fait foi). Non vu : l'étape « après saisie et nouveau calcul » (hors « fini quand »).

---

## Q8 — Titre : « Alerte ombre »

**État.** À l'étape Panneaux, l'alerte dit « N panneaux à l'ombre … reçoivent moins de soleil que le seuil réglé par votre société » avec « Retirer ces N panneaux » ; la maquette ajoute « En hiver l'après-midi » et « Les retirer coûte peu de production ». L'écran ne le dit pas : le moment de l'ombre et le coût en production de ces retraits ne sont pas servis, et un « coûte peu » sans chiffre serait une affirmation que rien ne prouve.

**Options.**
1. (RECOMMANDÉE) Faire servir la perte de production réelle si on retire ces panneaux (et la saison/heure d'ombre), puis écrire la phrase avec ce chiffre ; d'ici là, garder le texte actuel sans « coûte peu ». Raison : un client ne voit jamais une promesse sans valeur servie.
2. Écrire la phrase de la maquette telle quelle. Déconseillé : affirmation non traçable.
3. Garder le texte actuel définitivement et amender la maquette/ACAL1298.

**Preuve.** `frontend/src/features/calepinage/atelier/coque/etapes/EtapePanneaux.jsx::AlerteOmbre` (texte l.515-517 ; seule la perte servie `ombre.perte` est dite dans le cas sans seuil) ; maquette `maquettes-v2/Panneaux.dc.html` (« En hiver l'après-midi, ils reçoivent moins de soleil que le seuil réglé par votre société. Les retirer coûte peu de production. », bouton « Retirer ces 2 panneaux ») ; `lot19-f.md` ligne ACAL1298 (« alerte d'ombre » non vue, PROCHE) ; plan l.1457. Non vérifié : si une donnée servie existe côté serveur pour « perte si retirés » (la tâche dit « faute de donnée servie »).

---

## Q9 — Titre : « Place Batt. »

**État.** À l'étape Électrique, le sélecteur Batterie (absent de la maquette) est placé sous la carte « Schéma électrique » et au-dessus des réglages avancés ; à l'étape Panneaux, « Retirer un panneau » est placé sous « Sens de pose » (la maquette n'a que « Retirer ces N panneaux » dans l'alerte d'ombre). L'existence de ces deux éléments est déjà décidée ; seule leur place diffère de la maquette.

**Options.**
1. (RECOMMANDÉE) Garder ces places (zone secondaire), la maquette restant la référence pour tout le reste. Raison : les deux fonctions sont conservées, le « Sens de pose » n'est plus sous la ligne de flottaison, et c'est l'état codé.
2. Remettre « Retirer un panneau » sous « Combien de panneaux ? » comme avant (le « Sens de pose » redescend sous le pli à 900 px).
3. Mettre le sélecteur Batterie dans les réglages avancés (plus aucun élément hors maquette sur la page).

**Preuve.** `electrique/EtapeElectrique.jsx` l.344-346 (commentaire « question posée au fondateur », `CarteBatterie` sous la carte Schéma) ; `atelier/coque/etapes/EtapePanneaux.jsx` l.692-695 (commentaire « Maquette v2 : pas de bouton « Retirer un panneau »… zone secondaire, SOUS « Sens de pose ») ; `lot19-f.md` défauts 5 et 7 (« Sens de pose » sous le pli, sélecteur Batterie ajouté, ordre inversé) ; décisions d'existence, réponses lues : `decisions.yml::D-ACAL-119` (`un_bouton`, 25/11) et `D-ACAL-157` (`ajouter`, 26/11).

---

## Q10 — Titre : « Pastilles »

**État.** Sur la carte de l'étape Raccordement, la légende des chaînes est une carte blanche avec un petit point de la couleur de la chaîne (la couleur servie, la même que la 3D et le plan de câblage). La trace de revue R20 l'a jugée « blanche au lieu de violette » en la comparant à l'ancienne maquette (v1), qui dessinait des pastilles pleines « C1 / C2 ».

**Options.**
1. (RECOMMANDÉE) Garder la carte blanche à point de couleur : c'est le dessin de la maquette v2 (carte blanche, point, « Chaîne 1 · entrée A ») ; l'écart relevé vient de la v1. Raison : D-ACAL-179 et D-ACAL-190 font foi à la v2.
2. Repasser à des pastilles pleines C1/C2 (v1).
3. Colorer aussi le texte de la pastille (variante).

**Preuve.** `frontend/src/features/calepinage/electrique/EtapeElectrique.jsx::CalquesCarte` (`cel-legende`, `cel-legende-puce` avec `style={{background: c.couleur}}`) ; maquette v2 `Electrique.dc.html` : carte `rgba(255,255,255,0.92)` avec point `#2f5ff0` / `#8b4cf0` suivi de « Chaîne » ; maquette v1 `maquettes/Electrique.dc.html` : `<rect fill="#2563eb"/> C1`, `C2` ; `acceptation/.../preuves-R20.md` ligne ACAL1300 (« maquette : C1 / C2 violette », capture `mq_Electrique_clair.png` : version de la maquette comparée non précisée) ; `lot19-f.md` défaut 7. Non vérifié à l'écran : la couleur réellement servie de chaque chaîne (non lue) ; si la chaîne 1 est bleue et la 2 violette comme sur la v2.

---

## Sujets déjà tranchés (à retirer des questions)

- **ACAL869 (bouton Lasso)** : `D-ACAL-192` = « dans le volet Avancé, on reste à 5 gestes de base » (05/12). `lot19-b` l.5 le relève.
- **Sélecteur Batterie** (existence) : `D-ACAL-157` (`ajouter`) ; **« Retirer un panneau »** (existence, mode Guidé) : `D-ACAL-119` (`un_bouton`) : voir Q9 pour la place seulement.
- **Maquette v2 fait foi** pour l'écran et la coque : `D-ACAL-179`, `D-ACAL-190`.
- **Tuile non servie** : `D-ACAL-187` tranchée (« — » et la raison) ; seule la confirmation face à « D-ACAL-202 » reste (Q4).
- **Retrait des anciennes dates** : `D-ACAL-194` (toutes, directement, signés électroniquement intouchés) ; reste #13 (Q3).
- **Niveau 15 pour les 14** : `D-ACAL-186` (migration 0165 telle quelle) ; reste le passage 1–13 → 15 (Q2).
- **ACAL593** : aucune question au fondateur dans `lot19-c.md` (§ D n'en liste que deux : ACAL628, tranchée par `D-ACAL-195`, et le cadenas, tranché par `D-ACAL-196`). Il reste un GESTE à rejouer : ancre posée, GPS du lead déplacé, « Recentrer sur le GPS du lead », relecture des coordonnées de `reperesChantier` ; donc pas une question.
- **ACAL628, 437, 858, 735, 643** : `D-ACAL-195`, `197`, `198`, `199`, `200`.

## Non instruit ou non vérifié

- **« D-ACAL-202 »** : introuvable (grep dans `docs/` des deux worktrees). Q4 la traite comme citée par l'orchestrateur, non vérifiée.
- **ACAL883 / ACAL692 / ACAL497 / ACAL700 / ACAL790 / ACAL800** : le statut lu est celui des rapports lot15-d, lot17-i, lot19-a/b ; je n'ai pas relu les cases à cocher plus récentes de `PLAN_AUDIT_CALEPINAGE.md` (les lignes lues sont `[BLOCKED]`). Aucun rapport `lot20-*` ne les mentionne (grep).
- **Aucun test lancé, aucune capture rejouée**, aucun devis rendu. Les chiffres de Q2 (63, 173, 0 signé) viennent de `liste-niveaux-1-13.md` (copie anonymisée, relevé du 05/12) : non recomptés.
- Résultats de simulation avec X ou Y (Q1), production d'une simulation d'avant le 05/12 sur un document client (Q3), existence d'une donnée serveur « perte si retirés » (Q8), couleurs servies des chaînes (Q10) : non vérifiés.
- `decisions.yml` du worktree docs lu ; celui de `lot20-integration` n'a pas non plus de D-ACAL-201 ou plus (grep).
