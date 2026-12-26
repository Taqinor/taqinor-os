# Passation du banc cloud à la session orchestratrice (26/12/2026)

Décision du fondateur (26/12) : la session orchestratrice de la campagne tient désormais TOUT. Le banc cloud finit les
agents déjà lancés, écrit leurs résultats ici, puis s'arrête. Il ne lance plus rien de neuf.

Le détail de chaque verdict (mesures, commandes, nombres de tests) est dans `BANC-CLOUD.md`, même dossier, même branche
(`lot69/cloud-banc74`). Ce fichier-ci est le résumé à lire en premier. Rien du banc n'est fusionné, aucune PR ouverte,
aucun déploiement, aucun accès à la production. Aucune tâche cochée dans `docs/plans/**`.

## 1. À savoir avant de faire entrer une branche cloud

- **Fichiers à ne pas faire entrer dans le dépôt public** (noms comptés, aucun contenu ouvert) : l'historique de
  `lot69/cloud8-preuves` en ajoute 111 (archives `.zip` de traces, `dump.rdb`, `env.sh`), `lot69/cloud5b-suite` 28,
  `lot69/cloud9-lenteurs` 1 (`dump.rdb` sous `backend/django_core/`, absent de l'arbre final). `cloud4b-suite` et
  `cloud6b-suite` : 0. Une fusion ordinaire fait entrer l'historique : reprendre par squash, ou purger d'abord.
- **Bloquant ouvert sur `main`** (présent depuis `7c806cd318`, encore là à `c53c5a64fc`) : un devis SANS lead déjà ENVOYÉ,
  avec une ville de site, change de chiffres à la relecture et au réenregistrement à l'identique (exemple : 8 447 →
  9 235 kWh/an ; économie 8 431 → 5 528 DH/an). Cause : `apps/crm/devis_selectors.py::_ville_sans_lead`. Population
  réelle sans doute étroite, non comptée en production. Correction : §2, `cloud-ville-figee-sur-main`.
- **Trois défauts hors calepinage dans le code de la campagne chantiers** (dans `main` depuis `3eab225eb4`) : (1) après
  changement du client d'un chantier, le lien de suivi ouvre le devis signé et le reçu de l'ancien client ; (2) un
  technicien obtient ce lien, qui ouvre le devis chiffré (contraire à D-ACAL-165) ; (3) un Administrateur peut changer le
  mot de passe d'un Directeur ou s'accorder l'accès d'urgence (correctif existant, non fusionné :
  `lane/l5ch5-detours-directeur` `d2046fbf31`).

## 2. Branches du banc (`origin/lot69/…`), état au moment de la passation

| Branche | Tête | Verdict du banc | Ce qu'il reste |
|---|---|---|---|
| `cloud-chiffres-lecture-seule` | `bdf2e44c7f` | PEUT ENTRER (jugée sur `3eab225eb4`, 0 conflit) | refusionner `main` |
| `cloud-telephone-carte-2` | `e52497a820` | PEUT ENTRER | à trancher : carte plus basse que `main` dans 33 états sur 43 à 360×640 |
| `cloud-onduleurs-annexe-2` | `3321549c2b` | reprenable, 0 conflit | — |
| `cloud-lien-suivi-client` | `a475c8d499` | PEUT ENTRER dans `c53c5a64fc` | conflit à prévoir avec `lane/l5ch4b-page-client` sur `_premier_acompte` : y garder la comparaison des clients |
| `cloud-lien-suivi-client-2` | `d46f1ba390` | NE PEUT PAS ENTRER : rouvre le reçu de l'ancien client après une révision acceptée | corrigée sur la -3 (voir §3) |
| `cloud-toit-en-l-sur-main` | `57b0cde1c7` | code BON, mais 3 conflits avec `main` (cran de rendu 13) | fusion en cours (voir §3) ; garder le cran 14 |
| `cloud-toit-en-l-complet` | `f2db473178` | PEUT ENTRER (code jugé) ; remplacée par le port ci-dessus | — |
| `cloud-pose-libre-azimut` | `1db9328988` | PEUT ENTRER | suite : `-2` (voir §3) |
| `cloud-comparer-poses-module` | `fe3bcc0bed` | ne fait jamais pire que `main` ; reste : kWh de la pose A servis sur la pose B | suite : `-2` (voir §3) |
| `cloud-ville-figee-sur-main` | `e4cf55c860` | rendue par la lane, lève le bloquant de `main` selon elle ; **retire un test de `main`** | contre-vérification en cours (voir §3) |
| `cloud-restes-91-ville` | `fa7f478662` | correction JUSTE mais 14 conflits : remplacée par `cloud-ville-figee-sur-main` | — |
| `cloud-restes-90-sur-main` | `987db4eb59` | NE PEUT PAS ENTRER : régression en édition (8 → 10 panneaux après « Auto-remplir »), 1 conflit | correction en cours (voir §3) |
| `cloud-taille-sur-main` | `e437dd9f74` | calcul BON (63 / 63 contre 12 / 63 sur `main`), 3 conflits, un gros fichier de test grossit | port en cours → `-2` (voir §3) |
| `cloud-lenteurs-sur-main` | `d1e198e463` | sur l'ANCIEN `main`, 4 conflits ; DOUBLON nettoyé de `cloud9-lenteurs` | port en cours → `-2` (voir §3) |

Périmées, à ne pas reprendre : `cloud-assemblage-sur-main`, `cloud-sur-main-2`, `cloud-pose-en-l-sur-main`,
`cloud-pose-en-l-cotes`, `cloud-chiffres-sur-main`, `cloud-telephone-sur-main`, `cloud-telephone-carte`,
`cloud-comparer-poses-sur-main`, `cloud-restes-90-corrige`, `cloud-restes-91-sur-main`, `cloud-restes-91-corrige`.

## 3. Agents encore en cours : PLUS AUCUN (26/12)

Tous les agents du banc ont rendu ; chaque résultat est en §5. Le banc ne lance plus rien et s'arrête ici.
Les têtes de §2 datent du moment de la passation : les têtes à jour sont dans les titres de §5.

## 4. À trancher par le fondateur (cumul du banc)

1. Lien de suivi : le renouveler à chaque changement de client ? (l'ancien client garde son lien et verra le devis du
   nouveau) ; l'acompte de l'ancien client est-il acquis au nouveau (« reste dû ») ? ; technicien et prix (cinq options
   dans `BANC-CLOUD.md`) ; compte rendu NON signé du temps de l'ancien client encore ouvert au nouveau ; lien envoyé au
   contact sur site ; bouton pour couper un lien, trace des ouvertures ; D-CHL5-47 à consigner ; fusion des détours du
   Directeur.
2. Devis sans lead déjà envoyé : un vendeur qui choisit une ville le rechiffre (8 447 → 9 454) sans message au client.
3. Écran du devis : en édition, hiver tapé puis effacé → 10 panneaux pour un conseil de 6 ; changement de client sans
   lead : la taille de l'ancien client reste ; prix négocié perdu au changement de lead.
4. Calepinage : après un obstacle, tenir l'azimut ou proposer l'autre ; calcul 1,6 fois plus long sur les grands toits
   en L et 1 module de moins sur 2 toits ; « Recommandé » = la ligne au plus de kWh réels ?
5. Brouillon « batterie seule » : 87 000 au lieu de 72 000 sans message ; prix « sans batterie » disparu.
6. Hauteur de la carte au téléphone.
7. Anciens points toujours ouverts : règle 1 000 V DC, `287bdededa`, gel de l'étude à 1 078,8 V, D-ACAL-341 / 361 / 365 /
   366, purge d'historique et rotation des clés.

## 5. Résultats arrivés après la passation


### `lot69/cloud-comparer-poses-module-2` @ `a34d75e73f` : RENDUE PAR LA LANE, NON JUGÉE (aucune contre-vérification Opus)

Annonce de la lane (rien n'est revérifié par le banc) :

- **Chiffre client corrigé** : pose Est-Ouest 10° à 550 W : le document portait 6 825 kWh au lieu de 5 612 (kWh de la
  pose A servis sur la pose B). Après correction : 0 document faux sur 351 séquences « pose A puis clic sur B ».
- Contient `cloud-comparer-poses-module` (`fe3bcc0bed`) et fusionne `main` `c53c5a64fc` (conflits d'imports dans
  `affichageErp.ts`, `optimizer.ts`, `zones.ts` : les deux côtés gardés). `main` est depuis à `8b8099a442` (un document
  seul en plus).
- Commits : `15c54187b2` (kWh liés à leur pose : l'hôte envoie la pose avec le bloc, l'outil refuse un bloc d'une autre
  pose), `e769241cff` (tableau périmé quand le besoin change), `a34d75e73f` (**délai de son propre test porté à 420 s**).
- Rouge puis vert sur les deux défauts. Tests : 356 / 356, 139 / 139, `userJourneyPro11` 57 / 57 ; suite du tableau
  49 / 51 : ses 2 cas neufs dépassaient 180 s sous charge (délai, pas assertion), d'où le commit de délai ; la suite
  entière n'a PAS été relancée après. `npm run check` : 0 dépassement ; 225 clics, 0 écart ; pose automatique 30 / 30
  identique à `fe3bcc0bed`.
- Lignes `main` → tête : `optimizer.ts` 2 034 = 2 034 ; `roof-tool-pro11.ts` 4 409 = 4 409 ; `zones.ts` 1 950 → 1 951 ;
  `affichageErp.ts` 499 → 567 ; `ToitureDesign.jsx` 1 562 = 1 562.

À faire juger avant de la prendre : le test à 420 s (lent sur la vraie CI ? à mesurer) ; le vitest complet de
`features/calepinage` (arrêté après 31 minutes) ; le serveur réel ; le clic sur une carte de variante, qui change aussi
le besoin sans recalculer le tableau (lu dans `optimizer.ts::applyVariant`, non testé). Non touché : « Recommandé »
(`matrix.ts::isMatrixWinner`), à trancher.

### `lot69/cloud-toit-en-l-sur-main` @ `f31f79fdaa` : fusion de `main` faite ; le CODE était déjà jugé bon, la FUSION n'est pas contre-vérifiée

Le vérificateur Opus avait jugé le port `57b0cde1c7` sans défaut de code et avait essayé cette fusion à blanc (même
empreinte que celle obtenue ici). La lane l'a faite pour de bon ; ses mesures retrouvent celles du vérificateur. Il manque
seulement une relecture indépendante de la fusion elle-même.

- Fusionne `main` `c53c5a64fc` ; `main` est depuis à `8b8099a442` (un document seul : `git merge-tree` sans conflit).
- `9c5b4c7ee7` : 3 conflits résolus : entrées de cran de `main` identiques, seule l'entrée 14 s'ajoute,
  `VERSION_RENDU = 14` ; tests de planche des deux côtés (46) ; `garde_rendu.py::FICHIERS` = ceux de `main` +
  `planche_mentions.py` ; `planche_pan.py` identique à `main`.
- `f31f79fdaa` : délai de 120 s (constante commune, celle du cas voisin de `main`) pour les 6 cas « L puis Auto ».
- **Cran 14, empreinte `634f6960bb7c90aa1603f12e88c9c93e562991d90eedb26d06e19c509a0efa2e`**, produite par
  `garde_rendu.py`. Si une autre branche prend le cran 14 avant elle, il faudra renuméroter et refiger.
- Tests annoncés, aucun rouge : Django planche 146, mentions et DXF 65, empreinte et garde 40, golden 28, pv78 74,
  conception_lead 219 ; front : proposition 1 341, prefill + freeLayout 127, layoutEditor 112, setbacks 44,
  packMixed 26 ; `npm run check` 0 dépassement ; flake8, lint-imports 22 / 0, migrations, forme, placement, codemap,
  stages : OK ; mutation « largeur doublée » : rouge.
- Mesures face à `main` : pose automatique, 426 cas : 21 425 → 21 848 panneaux, 2 toits à −1 ; toit en L, 24 cas :
  0 paire qui se chevauche ; cotes fausses de plus de 1 cm : 0 / 416 (`main` : 133) ; 332 documents sans module
  tourné : identiques à `main`.
- Aucun gros fichier ne grossit (`proposition.ts` 5 352 → 5 351, `electrical_service.py` 2 001 → 1 999).
- Effet à dire au fondateur : après l'entrée, tous les documents de calepinage déjà remis s'affichent « périmés » (comme
  à chaque cran) ; un PDF déjà envoyé ne change jamais.

Non vérifié : la CI ; `layoutHistoryCAL100` en entier (10 cas joués sur 27) ; la fusion avec `lot69/cloud-pose-libre-azimut-2`
(`freeMode.ts` : voir le verdict de cette branche quand il arrive).

### `lot69/cloud-taille-sur-main-2` @ `6d6409c53f` : RENDUE PAR LA LANE, NON JUGÉE, et EN RETARD SUR `main`

**Elle est bâtie sur `main` `3eab225eb4`, pas sur le `main` du jour** : contre `8b8099a442`, `git merge-tree` donne 2
conflits : `apps/web/src/scripts/roofPro11/optimizer.ts` et `frontend/src/features/crm/workspace/CarteConception.jsx`.
Une nouvelle fusion et une remesure sont nécessaires avant tout jugement.

Annonce de la lane (rien n'est revérifié par le banc) :

- Commits : `10a4a882df` (fusion ; conflits `chiffresVariante.ts`, `optimizer.ts`, `zones.ts` : les deux côtés gardés),
  `6d6409c53f` (tests).
- Le défaut de forme de la branche d'origine est levé : `BarreProjet.test.jsx` revient à la version de `main` (1 971) ;
  les 3 blocs de tests de la branche sont déplacés dans `BandeauxCoque.test.jsx` (1 604 → 1 687) ; 213 tests et 736
  attentes avant comme après.
- Mesure : les cartes de taille égalent « Appliquer » dans 63 cas sur 63 (`main` seul : 12 sur 63).
- 84 devis créés par le code de `main` : lignes et totaux sans écart ; le seul écart listé est un état d'affichage de la
  signature tenu en cache.
- Ni prix d'achat ni marge dans le JSON des cartes.
- Tests annoncés verts : Django 231, 344, 331, 200, 52, 71 ; front 2 744 ; `node --test` 4 771 passés, 0 échec ; eslint,
  build, `npm run check`, flake8, lint-imports 22 / 0, forme, placement, stages : OK.
- **`ci.yml` modifié d'une ligne** (le filtre `frontend` couvre `calepinage/data/explications.json`), nécessaire selon la
  lane. Conséquence : `codemap_fingerprint.py --check` est ROUGE sur la branche ; **à l'atterrissage, l'orchestrateur doit
  lancer `codemap_fingerprint.py --write`** (le banc n'a pas le droit de toucher `docs/CODEMAP.md`).
- Gros fichiers : `optimizer.ts` 2 034 → 2 025 ; `offres_tailles.py` 2 204 → 2 094 ; `test_pret_a_envoyer.py`
  2 116 → 2 112 ; `ci.yml` et `roof-tool-pro11.ts` inchangés.

Recouvrement possible avec le petit lot prévu par la session orchestratrice sur la carte « Couvrir la facture »
(ACAL1829) : même zone d'écran, non mesuré.

### `lot69/cloud-lien-suivi-client-3` @ `3d0493248b` : RENDUE PAR LA LANE, NON JUGÉE (aucune contre-vérification Opus)

**Rappel : la seule tête de cette famille jugée PEUT ENTRER est `a475c8d499` (`cloud-lien-suivi-client`).** La -2
(`d46f1ba390`) rouvrait une fuite ; la -3 dit la refermer, mais personne ne l'a contre-vérifiée.

Annonce de la lane (rien n'est revérifié par le banc) :

- **Défaut bloquant de la -2, corrigé** (`a2230007db`, `ventes/selectors_portail.py::_facturee_a_la_vente` +
  `_reprise_d_un_autre_client`) : le reçu de l'acompte payé par un organisme pour l'ancien client A ne sort plus sur le
  lien de B, même après que B a accepté la V2. Règle : la facture d'un tiers est refusée si la version porte la note
  « Factures reprises de la version remplacée » ET qu'une version remplacée de la chaîne était à un autre client.
  Pas de migration, `revision.py` intact. Rouge puis vert ; mutation « facture à n'importe quel nom » : rouge.
- **Second défaut, corrigé** (`3d0493248b`, `installations/partage_rapport.py::_signe_par_un_autre_client`) : une ancienne
  valeur vide du journal ne compte plus comme un autre client. Rouge puis vert ; mutation « filtre société retiré » :
  rouge.
- Tests annoncés verts : 178 sur les 5 modules ; reçu / tiers payeur / révision 120 ; comptes rendus 143 ; `apps.audit`
  126 ; `apps.portail` 538 ; 30 chantiers sur 30 sans changement de client (dont 5 avec organisme, 3 avec V1 → V2 du même
  client) ; flake8, lint-imports 22 / 0, migrations, cloisonnement, codemap, placement, forme : OK.
- Fusion avec `main` `8b8099a442` : `git merge-tree` sans conflit.

**Points fragiles à faire juger**

1. **La règle reconnaît la reprise des factures par le TEXTE d'une note** écrite par `revision.py`. Si ce texte change, la
   protection tombe (un test rougirait, dit la lane). Une donnée structurée serait plus sûre.
2. Refus prudents, donc des clients légitimes sans reçu : après A → B, si la V2 a repris des factures de A, un NOUVEL
   acompte payé pour B par un organisme ne donne pas de reçu ; après A → B → A, A perd aussi le reçu payé par
   l'organisme.
3. Non rejoué : une reprise de factures déclenchée par « confirmer l'avoir » ou par le prix négocié (même fonction).
4. Les sorties du vérificateur précédent avaient été supprimées : la lane a refait les scénarios elle-même.

### `lot69/cloud-pose-libre-azimut-2` @ `e04412101f` : JUGÉE par un vérificateur Opus : NE PEUT PAS ENTRER en l'état

**Un seul défaut bloque, apporté par la branche : les versants faux chez le client.** `lot69/cloud-pose-libre-azimut`
(`1db9328988`) reste jugée PEUT ENTRER ; c'est la suite -2 qui est refusée.

- **Ce que voit un poseur** : en placement libre sur toit plat, cliquer une puce Famille ou Azimut ne fait plus se
  chevaucher les modules (géométrie juste). Mais après sud → est-ouest, le plan de pose PDF et le devis répartissent mal
  les modules entre versants : toit 9 × 7, 12 modules posés, le PDF imprime « Est : 2 panneaux, 2,88 kWc ; Ouest :
  4 panneaux, 5,76 kWc ».
- **Cause** : `panExistant.ts::tenirPoseLibre` garde tels quels les modules qui tiennent encore, donc sans `face` ; seuls
  les modules déplacés reçoivent E ou O ; `freeMode.ts::repaverSiAzimutChange` y fait maintenant passer chaque puce.
- **Étendue** : 28 clics « sud ou aligné → est-ouest » sur 28 enregistrent un compte par face différent de la pose. Lu par
  les vrais lecteurs du serveur (`planche_mentions.py::_versants_est_ouest`, `geometrie.py::extract_roof_config`) :
  20 modules comptés 3 et 6 ; 36 comptés 4 et 4 ; la part Est / Ouest sert aussi à la simulation. Le total (nombre, kWc)
  reste juste. Sur `main`, le même clic ne pose aucune face (le serveur prend moitié-moitié et n'imprime aucun chiffre
  par versant), mais la géométrie y est fausse.
- **Piste, non testée** : au changement de famille, donner à chaque module gardé la face de sa rangée, ou effacer toutes
  les faces ; ajouter au test des puces « somme des faces = modules posés ».

| Point | Résultat |
|---|---|
| Périmètre | 4 commits, 3 fichiers ; aucun interdit, aucun test neuf, aucune assertion retirée ; `freeMode.ts` 247 → 318, `optimizer.ts` 2 034 → 2 032, `layoutEditor.ts` 3 030 inchangé |
| Puces, 10 toits, 180 cas | géométrie : cas en chevauchement 134 → 0, paires 2 096 → 0, modules hors toit 690 → 0, carte différente de la pose 68 → 0 ; 550 modules retirés, tous annoncés |
| Travail du poseur | confirmation 180 / 180 ; un refus laisse tout intact ; azimut inchangé : pose identique 70 / 70 ; annuler / rétablir : 0 échec sur 180 |
| Autres gestes | hérités de `main`, mêmes comptes (puce de sens, « Appliquer l'optimum », puce 10°, curseur) : à traiter ailleurs |
| Défaut d'origine | levé : 9 × 7 rouvert à 180°, 12 modules, 0 paire ; `main` bascule en est-ouest avec 10 paires |
| Mutations | un test rougit à chaque fois |
| Tests | optimizer 151, layoutEditor 109, géométrie 141, userJourney 57, allerRetourDocument par lots : tous verts ; `npm run check` 0 dépassement |
| `main` | 0 conflit avec `c53c5a64fc` et `8b8099a442` |

**Assemblage avec le toit en L (`cloud-toit-en-l-sur-main`) : 2 fichiers en conflit, `freeMode.ts` et `layoutEditor.ts`.**
La résolution essayée par le vérificateur est copiée dans le dépôt :
`docs/audits/l5-calepinage/passation-banc/freeMode.resolution.patch` et `layoutEditor.resolution.patch` (deux diffs à
appliquer au fichier EN CONFLIT ; faits contre `57b0cde1c7`, à revoir contre `f31f79fdaa`). **Ne pas garder
`relacherSensFige` du toit en L telle quelle** : une puce de sens sur un dossier rouvert le ferait passer de sud en
est-ouest dans 6 clics sur 12. La bonne résolution :
`if (pin?.sens) { const { sens: _sens, ...reste } = pin; ctx.poseLibreFigee = reste; }`
Avec elle : 0 bascule sur 12 toits, 0 paire sur 60 clics ; le défaut des faces y reste.

**Correction non bloquante** : dans 46 des 76 cas avec retrait, l'atelier dit « plus de place sur le toit » alors que le
plan affiché tient au moins le nombre de départ (exemple : 60 → 36 modules, le plan en tient 72).

**À trancher par le fondateur** : après une puce Famille ou Azimut, garder les modules en place et en perdre
(aujourd'hui), ou refaire toute la pose sur le nouveau plan ? La seconde réglerait sans doute les faces et ces retraits,
mais effacerait les déplacements faits à la main.

Non vérifié : le PDF réellement imprimé, un navigateur réel.

### `lot69/cloud-candidat-sur-main` @ `05f9e472c6` : assemblage de trois branches déjà jugées ; l'assemblage n'est pas contre-vérifié, et il est en retard sur `main`

- Contient, sans aucun conflit : `cloud-chiffres-lecture-seule` (`bdf2e44c7f`), `cloud-telephone-carte-2`
  (`e52497a820`), `cloud-onduleurs-annexe-2` (`3321549c2b`), et `main` jusqu'à `3eab225eb4`.
- **En retard** : `main` est à `8b8099a442`, non fusionné ni testé ; `git merge-tree` ne signale aucun conflit (un fichier
  touché des deux côtés : `calepinage/tests/test_acal_ecart_devis.py`).
- Contrôles annoncés sur `05f9e472c6` : forme, placement, stages, lint-imports 22 / 0, flake8, `makemigrations --check` :
  OK ; Django, 218 modules : 6 258 joués, 6 256 passés, **2 rouges** ; eslint, build, budgets : OK ; vitest calepinage
  4 486 passés, 0 échec ; `node --test` 4 773 passés, 0 échec, 1 sauté.
- **Les 2 rouges** : `test_render_html_for_identique_au_golden` (cas `etude_production_unique`) et
  `test_full_format_three_pages` (`residentiel_full_p3.png`, écart 18,40 % pour 2 % permis). Mêmes échecs rejoués sur
  `3eab225eb4` seul : pas apportés par le candidat. Non départagé : vrai rouge de `main` ou propre à la machine du banc
  (rendu d'image) : à lire dans la CI de `main`.
- Gros fichiers, `main` → tête : `electrical_service.py` 2 001 → 1 996 ; `56-coque-responsive.css` 2 224 → 2 223 ;
  `etude_ci.py` 2 052 inchangé ; cinq goldens de conception gagnent 1 ou 2 lignes (5 067 → 5 068, 6 395 → 6 396,
  5 324 → 5 325, 5 154 → 5 156, 5 055 → 5 056) : à regarder par rapport à la règle « un fichier de 2 000 lignes ne
  grossit pas » (ce sont des données de référence, pas du code).

À faire avant de le prendre : fusionner `main` du jour, rejouer, et lever le doute sur les 2 rouges.

### `lot69/cloud-restes-90-sur-main` @ `5a24b87b1d` : les deux corrections demandées par le vérificateur sont faites ; la nouvelle tête n'est pas contre-vérifiée

Le vérificateur Opus avait refusé `987db4eb59` pour deux raisons, et avait lui-même essayé les deux corrections. La lane
les a appliquées telles quelles ; il manque une relecture indépendante de la tête finale.

- **Régression en édition levée** (`1d3f549600`, `generator/gestesTailleFactures.js::rouvrirTaille` : `!editId &&`) :
  devis existant de 8 panneaux, facture réelle ou 12 mois tapés puis effacés, « Auto-remplir » : 8 / 50 800 comme
  `main` (l'ancienne tête enregistrait 10 / 54 300). Test rouge (10 et 6 reçus au lieu de 8) puis vert ; mutation : rouge.
- `dfbd022d64` : test ajouté pour `perimee` (édition, étude hors délai, « Auto-remplir ») ; rougit si `perimee = false`.
- `5a24b87b1d` : fusion de `main` `c53c5a64fc` ; seul conflit : le bloc `roi` de `useApercuEtude.js` (bloc de la branche
  + `surPoseDuLead` de `main`). Contre `8b8099a442` : `git merge-tree` sans conflit.

| Geste (panneaux / TTC après « Auto-remplir ») | Attendu | `main` | Tête |
|---|---|---|---|
| Création : 12 mois, hiver 2 000 | 6 | 10 / 73 500 | 6 / 66 500 |
| Création : idem, hiver 4 000 | 8 | 10 / 73 500 | 8 / 70 000 |
| Création : hiver effacé | 6 | 10 / 73 500 | 6 / 66 500 |
| Édition : facture réelle, 12 mois ou 1 chiffre, effacés | 8 | 8 / 50 800 | 8 / 50 800 |
| Édition, devis déjà envoyé (5 cas) | 8 | 8 / 50 800 | 8 / 50 800 |

- Tests annoncés : générateur 606 passés ; `DevisGeneratorPaybackMoteur` 24 / 24 ; `node --test` 4 773 passés, 0 échec ;
  eslint, build, placement, forme : OK ; `DevisGenerator.jsx` 2 264 → 2 250.
- Un changement à connaître : « le client change, le moteur ne répond pas » : `main` crée un devis à 10 / 73 500, la tête
  refuse de composer (message « Pas à jour… Réessayer »).

**Hérité de `main`, non corrigé, identique des deux côtés (à trancher, voir §4)** : en édition, hiver tapé puis effacé :
10 / 54 300 pour un conseil de 6 ; hiver « remis » ou « vidé » : 6 / 47 300 au lieu de 8 ; « 12 mois remis » : 8
enregistrés mais conseil affiché 3 ; changement de client sans lead : 10 pour un conseil de 3.

Non vérifié : la CI, le serveur Django, un navigateur réel, le vrai moteur de calcul (tailles simulées) ; les deux
mutations ont été jouées avant la fusion de `main`.

### `lot69/cloud-lenteurs-sur-main-2` @ `5776db7782` : RENDUE PAR LA LANE, NON JUGÉE (aucune contre-vérification Opus)

**DOUBLON nettoyé de `lot69/cloud9-lenteurs`** (30 fichiers communs sur 35) : n'en prendre qu'UNE. Celle-ci est une
reprise par squash, sans le `dump.rdb` que l'historique de `cloud9-lenteurs` contient, et elle est déjà fusionnée avec
`main` `c53c5a64fc` (contre `8b8099a442` : `git merge-tree` sans conflit).

Annonce de la lane (rien n'est revérifié par le banc) :

- **Le gain, en requêtes SQL, `main` → tête** (dossier « conception » / « saisi ») : résultat 94 → 52 / 37 → 33 ;
  entrée électrique 96 → 61 / 45 → 40 ; configurations d'onduleur 157 → 58 / 96 → 34 ; raccordement 117 → 53 /
  54 → 32 ; tronçons 87 → 48 / 26 → 24 ; aperçu du devis 69 → 41 / 9 → 9 ; prêt à envoyer 102 → 55 / 76 → 52 ;
  évaluer l'électrique 165 → 55 / 148 → 55. Sur 186 aperçus de lead : 26 226 → 11 375 requêtes. Aucune lecture n'en
  fait plus qu'avant. Temps : environ −30 % (bruités).
- **Aucun chiffre ne change** : 111 devis sur 111 identiques (HTML des PDF et page client ; résidentiel, commercial,
  industriel, agricole) ; 794 lectures d'API : 791 identiques, les 3 écarts portent sur le drapeau « (provisoire) », que
  `main` seul fait aussi basculer à entrée égale sur ce banc.
- Aucun cran de rendu pris : `empreinte_livrable.py` identique à `main` (cran 13). Aucun budget de requêtes relevé.
- L'optimisation de `planche.py` / `planche_mentions.py` est ABANDONNÉE (fichiers identiques à `main`) : elle touchait le
  rendu gardé sans économiser de requête.
- **Ajout par rapport à la branche d'origine** (`5776db7782`) : une relecture des lignes apportée par `main` (ADEV163)
  faisait dépasser 4 budgets de 2 requêtes ; les lignes sont maintenant lues une fois, dans
  `ventes/domain/dimensionnement_devis.lignes_produit_de_l_equipement`. **Code de vente neuf, écrit par la lane : à relire.**
- 6 fichiers de référence régénérés avec le code de `main` (`lot69_electrique_reference.json`, 5
  `golden/lot69_apercu/*.json`) : à relire (une référence régénérée peut cacher un changement).
- Les tests que la branche ajoutait à `test_pv78_conception_lead.py` sont déplacés dans `test_chiffrage_conception.py`
  (31 → 42 tests, aucun perdu) ; le premier est identique à `main`.
- Tests annoncés : pv78 74 ; `cal224_perf` 7 / 7 quatre fois ; lots 2 839 + 329 + 118 + 786 verts ; flake8, lint-imports
  22, migrations, OpenAPI strict, stages, codemap, placement, forme : verts. Rouges restants : 2 erreurs d'import
  propres à la machine du banc (les deux modules passent seuls).

**Le point à faire juger en premier : les caches.** Un devis ne doit jamais lire la valeur d'un autre. Liste rendue par
la lane (fonction → clé) :

- carnet des ventes, ouvert seulement dans `calculer_conception` et `apercu_conception` : `_reglage_gammes`,
  `_produits_a_choisir`, `catalogue_de_la_societe`, `panneau_auto` → société ; `reglages_de_composition` → société +
  gamme ; `composer_sonde` → société, réglages, nombre, avec batterie, cible et module en kWh, et tous les champs du
  contexte (panneau, gamme, structure, phase, MPPT, TVA, hors réseau, ville, règles, froid, pose câblée) ;
  `dimensionnement_balayage` → tous les arguments, dont la pose figée du devis ;
- mémoire d'une lecture du calepinage : `_empreinte_de_lecture` → calepinage, pose, résultat, devis, société, décision,
  document, entrée ; `get_produit_scoped`, `_produit_actif`, `specs_for_produit` → société + produit ;
  `tensions_organes_dc` → société.

À vérifier par un relecteur : qu'aucun cache ne survit à la requête, et qu'une fiche produit modifiée pendant la requête
n'est pas servie périmée là où un chiffre client en dépend.

### `lot69/cloud-ville-figee-sur-main` `e4cf55c860` : contre-vérifiée, PEUT ENTRER (26/12)

Contre-vérification Opus indépendante. Aucune correction demandée, aucun test rouge apporté.

- **Chiffre client.** Devis sans lead déjà envoyés par l'ancien main (`f0d34ca399`), réenregistrés à l'identique : main en change 8 / 32 (8 447 → 9 235 kWh/an ; économie 8 431 → 5 528 DH/an), la branche 0 / 32. À la simple lecture, sur 48 devis : main change 15 pages client, la branche 0.
- **Périmètre.** Diff avec `c53c5a64fc` : 4 fichiers, +215/−27. Aucun fichier `frontend/`, aucune migration, aucun force-push.
- **Le test retiré** (`test_sans_lead_la_ville_de_l_adresse_reste_apres_l_envoi`, né le 25/12 dans `ec548bf95c`) : retrait jugé LÉGITIME. Il figeait une valeur interne (`site_location_for_devis()['site_ville']`) qui était justement le défaut. Par l'API (brouillon, envoi, acceptation, chantier ; 10 cas) : main et la branche affichent la même ville sur le PDF et la page client, 10/10. Aucun libellé vu par un client ne disparaît. Ce retrait reste une décision de l'orchestrateur (règle « aucun test retiré »).
- **Tests.** 233 modules, 4 357 tests, 1 seul rouge : `test_full_format_three_pages` (« diff visuel de 18.40% »), rouge aussi sur `c53c5a64fc` seul. Mutations : remettre le code de main fait rougir 2 puis 3 tests de `test_pdf_ville_figee`. flake8 0, lint-imports 22 tenus, `check_forme_code`, `check_test_placement`, `check_stages` OK.
- **main a bougé** (`b6e625bf1d`) : `git merge-tree` sans conflit ; tests non rejoués sur la fusion.

Restes, antérieurs à la branche :
- 6 devis AVEC lead (4 commerciaux ou industriels, 2 agricoles) changent encore une fois au réenregistrement, sur main comme sur la branche (une économie apparaît ; 143,5 → 77,5 et 169,2 → 127,0 m³/jour).
- 1 brouillon sur 48 passe de 9 455 à 8 447 kWh à l'envoi : propre au banc (clé de mise en service `ville_ancree` absente) ; avec la clé, 5/5 stables.

À trancher par le fondateur :
1. Choisir une ville sur un devis déjà envoyé change les chiffres du client (8 447 → 9 454 kWh/an, TTC inchangé) sans avertir ni vendeur ni client : le garder ?
2. Lancer l'étude horaire quand des factures arrivent après l'envoi ? (la branche garde 8 631 kWh ; main passait à 9 235)
3. Ouvrir une correction à part pour les 6 devis avec lead ?

Non vérifié : la production (clé `ville_ancree`), la suite complète, les autres modules de `apps/ventes/tests` et d'`installations`, le nombre de pages physiques du PDF agricole.

### `main` jugé par un vérificateur Opus, tête `a581e98d5e` (26/12) : PAS ENCORE PRÊTE À DÉPLOYER, pour un défaut HÉRITÉ

Rien de ce qui est entré depuis `3eab225eb4` ne bloque. L'argent a été mesuré sur `c53c5a64fc` ; entre cette tête et `a581e98d5e`, aucun fichier de ventes, crm, calepinage, core ni `apps/web` n'a changé (documentation, puis habillage du Stock : #1749, #1750, #1751).

- **Bloquant hérité, toujours là :** `backend/django_core/apps/crm/devis_selectors.py::_ville_sans_lead`. Devis résidentiel envoyé, sans lead, client sans adresse, site à Agadir, réenregistré à l'identique : 8 447 → 9 235 kWh, économies 8 431 → 5 528 MAD/an, retour 3,6 → 5,5 ans, total inchangé. 8 cas sur 32, dans les 4 marchés. `test_pdf_ville_figee.py` : 4 tests rouges sur 29, identiques sur `3eab225eb4`. Correctif : `lot69/cloud-ville-figee-sur-main` (section précédente), fusion sans conflit, résultat fusionné non exécuté.
- **Relecture :** 0 devis changé sur 138.
- **Réenregistrement identique, ancienne tête contre nouvelle :** 5 / 138, tous des brouillons (3, 12, 15, 118, 127 du jeu du banc) ; 0 envoyé, 0 accepté, 0 ligne ni total. « RECOMMANDÉ » passe de l'option avec batterie à l'option sans (`recommandation.py::recommander_l_option_livrable`, D-ACAL-366) ; économies d'exemple 16 122 → 10 443 MAD/an.
- **Contenu :** 390 fichiers depuis `3eab225eb4`, dont 192 dans `docs/audits` ; 0 migration (`makemigrations --check` : « No changes detected ») ; cran de rendu 12 → 13 (les documents de calepinage déjà remis s'afficheront « périmé », fichiers conservés : lu dans le code).
- **Tests sur `c53c5a64fc` :** calepinage 9 719, 0 rouge ; core 27, 0 rouge ; ventes 12 539, 3 rouges, tous rouges aussi sur `3eab225eb4` (`test_render_html_for_identique_au_golden`, `test_full_format_three_pages`, `test_empreintes_html_identiques`). Sur `a581e98d5e` : nouveau test Stock 42/42 ; build et budget de taille verts ; 4 773 tests node et 653 tests Stock verts.
- **Tests retirés ou changés :** aucun trouvé sans remplacement. Un remplacement non lu : `BandeauProvenanceProduction.acal.test.jsx` ligne 56 (ACAL2015).
- **Vu par un client :** (a) un devis neuf ou réenregistré dont la batterie n'est pas livrable à cette taille recommande l'option sans batterie ; (b) sur 240 toits, le plan de pose avait 67 cotes sans valeur, il n'en a plus aucune.
- **Branches du banc contre `a581e98d5e` :** 8 / 11 sans conflit. Versions « -2 » : `comparer-poses-module-2` 0 conflit, `taille-sur-main-2` 2, `lenteurs-sur-main-2` 0.

À corriger, non bloquant (interne) :
- `RechercheStock.jsx::RechercheStock` : le champ promet « numéro de série », la recherche serveur ne porte que sur nom, référence, description et catégorie.
- `PlusStock.jsx::CHERCHEZ` : envoie vers une vue « Inventaire » pas encore ouverte ; « Fiches à compléter » ouvre la liste sans filtre.

À confirmer par le fondateur : D-ACAL-365 et D-ACAL-366 (prises par l'orchestrateur) ; D2, menu du Stock en cinq vues, encore « en attente » dans `contrat-de-sortie.md` alors que le menu est livré.

Non vérifié : parcours Playwright, rendu à l'écran du nouveau Stock, autres suites Django (reste de Stock, Installations), production. Au réenregistrement, le PDF de 19 des 46 devis envoyés change sur les DEUX têtes, en partie à cause de la saisie réduite du juge : part réelle non mesurée.
