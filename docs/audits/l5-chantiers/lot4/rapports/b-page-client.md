# Lot 4, lane B : la page du client (de PROCHE à FIDÈLE)

Branche `lane/l5ch4b-page-client`, tirée de `origin/dev-l5-chantiers-lot3` (137d610aa7). Aucune PR, aucun déploiement, ni docker ni base de test.

**Rien n'a été vu sur la pile de relecture.** Les mesures d'écran ci-dessous viennent d'un rendu local de l'écran construit, nourri par le contrat d'exemple. **Aucun test Django n'a tourné** : ils sont relus et chargés, la CI les jouera pour la première fois.

## Fusions

| Lane | SHA | Conflits |
|---|---|---|
| `l5ch4-ecrans-proches` | a7a9ebe093 | aucun |
| `l5ch4-docs-client` | d1a218ef34 | aucun |
| `l5ch4-reponses-2412` | 854de54c92 | 2 : `tests_montants_reserves.py` (tests et assistants des deux côtés gardés) et le texte `pourquoi` de `chantier_suivi_client.json` (les deux phrases gardées ; aucune autre clé ne différait côté lane) |
| `l5ch3-client` (PC5-05, absente du lot) | a5e0c80908 | aucun |

Dans ce texte, chacune des deux phrases disait être « la seule différence » entre l'aperçu et la page publique : il dit maintenant qu'il y en a deux, les documents à prix et l'adresse des photos.

## 1. Écarts des verdicts 10 et 12

| Écart | État | SHA | Preuve |
|---|---|---|---|
| PC12-01 pastille coupée | corrigé par `ecrans-proches`, vérifié | a7a9ebe093 | « Vous êtes ici » : 91 × 20 px à 390, 360 et 320, sans coupe ni débordement ; mise en service en cours, datée |
| PC4-05 devis signé et reçu | apporté par `docs-client` ; bouton « Télécharger » et flèche de la maquette pour les PDF, « Ouvrir » gardé pour un compte rendu (c'est une page) | 6f00a7437b | test rouge avant, vert après ; lignes mesurées à 390, 360 et 320 |
| PC5-05 titre ERP et page blanche avant chargement | le correctif n'était pas dans le lot : repris | a5e0c80908 | tests nginx verts. Visible seulement si la pile sert l'image nginx |
| PC3-04 compte rendu sans marque ni contact | la clé `societe {nom, telephone}` est servie, l'écran la lisait déjà | e546980363, 1a73eff690 | marque et contact rendus à 390, 360 et 320 (réponse simulée) ; test Django écrit, non joué |
| PC4-08 « Garanties et notices » | non construit, attend Reda (D-CHL5-48) | | |

Écarts restants avec la maquette, voulus : le montant de l'acompte n'est jamais écrit sur la page (décision : prix dans les PDF seulement) ; lignes de 48 px au lieu de 44 (cible tactile) ; « suit votre dossier » pour « votre conseillère ».

## 2. Relecture des deux routes de documents

Relecture neuve, par lecture du code : aucun défaut trouvé.

- Jeton d'un autre chantier : il ne donne que les documents de SON chantier. Lien inconnu, coupé ou expiré, chantier ou intervention annulés : 404 neutre.
- Devis non accepté, ou dont l'acceptation est défaite : ni ligne ni PDF.
- Devis : exemplaire figé à la signature, sinon moteur `/proposal`, aucun autre rendu. Reçu : ni prix d'achat ni marge dans le gabarit.
- Une lecture publique écrit deux choses : le numéro de reçu, une fois, au premier rendu ; un objet d'aperçu dans le stockage quand le devis est re-rendu.
- Tests ajoutés (3da75f3f13) : facture d'acompte annulée, chantier annulé, intervention annulée.

## 3. Acompte saisi comme avance puis réparti : pas de ligne « Reçu »

Rien n'est construit. Cause : la page cherche un paiement rattaché directement à la facture d'acompte. Une avance n'en a pas ; elle est reliée par une ou plusieurs répartitions.

Difficulté : le reçu d'une avance liste toutes les factures qu'elle règle. Si elle couvre deux ventes du même client, le lien d'un chantier montrerait la facture de l'autre.

Règle possible : proposer aussi le reçu d'une avance encaissée quand elle règle au moins une facture d'acompte de cette vente ET que toutes ses répartitions portent sur des factures de cette même vente. Sinon, aucune ligne, comme aujourd'hui.

**Question pour Reda (oui / non) : quand une avance du client a servi en entier à cette vente, son reçu doit-il apparaître sur la page du chantier ?**

## 4. Contrôles

Verts : vitest installations, pages et styles (1712) ; `node --test` (4763) ; eslint ; spec des tailles (21) ; import-linter (22 contrats) ; gardes liste-page1, ownership, déterminisme, erreurs frontend, plateforme, exceptions larges, tests sautés, permissions d'action, services appelés, dates, monnaie, choix déclarés, nginx. `check_api_shapes` était rouge avant 1a73eff690, qui en régénère le fichier.

Non établis ici : `check_forme_code` et `check_test_placement` (clone superficiel) ; `ci_guards.py stage-names` (délai dépassé).

**À faire au pli :** `docs/openapi-schema.yml` ne décrit pas les deux routes neuves, ni celle du fichier photo de l'aperçu (`reponses-2412`). `backend-openapi` sera rouge sans `python scripts/check_openapi_schema.py --write`. Fichier laissé intact : il était interdit aux lanes du lot 3 et plusieurs lanes y touchent.

Signalé, non traité : un lien de compte rendu peut encore être créé pour une visite non faite et mène à « Ce lien n'est plus valide » (relevé au verdict 10, non revérifié) ; `docs/CODEMAP.md` ne liste pas les deux routes ; le repli squelette de l'ERP dans `router/index.jsx`.

## 5. Passation (arrêt de la session cloud, reprise en local)

Travail de la lane terminé ; aucun point commencé et laissé en plan, aucun sous-agent en cours. Dernier commit de contenu : e893cae87d (contrat : les deux différences entre aperçu et page publique, et ce rapport).

**Reste à faire**
1. `python scripts/check_openapi_schema.py --write`, puis committer. Contrôle exécuté ici en lecture : exactement 4 opérations absentes, 0 disparue, 0 avertissement neuf : `…/intervention/{token}/devis-signe/`, `…/intervention/{token}/recu-acompte/`, et `…/chantiers/{id}/photos-client/{photo_id}/fichier/` sous `/api/django` et sous `/api/v1`.
2. Intégrer la branche au lot, puis faire rejouer la page du client sur la pile (390 et 360).

**N'a pas tourné** : tous les tests Django, dont `tests_suivi_client.py`, `tests_montants_reserves.py` (conflit résolu à la main) et `tests_zfsm2_lien_rapport.py` ; le rendu réel des deux PDF ; `check_forme_code`, `check_test_placement` ; `stage-names` au complet.

**Questions fermées pour Reda, sans réponse à ce jour**
1. Quand une avance du client a servi en entier à cette vente, son reçu doit-il apparaître sur la page du chantier ? (oui / non, point 3)
2. PC4-08, D-CHL5-48 : faut-il la ligne « Garanties et notices : remises le jour de la réception » ? (oui / non)

## 6. Réponse de Reda (25/12/2026) : « Montrer ce reçu »

La question 1 est close : oui. Construit au-dessus de `dev-l5-chantiers-lot4-final` (6e13a39126), sur cette même branche.

- Règle (`ventes/selectors_portail._premier_acompte`) : le reçu d'une avance encaissée est proposé si elle règle une facture d'acompte de la vente, si toutes ses répartitions portent sur des factures de cette vente et s'il n'en reste rien. Avance partagée avec une autre vente, entamée, rejetée, ou répartie sur une facture consolidée : aucune ligne, 404 neutre. Entre un paiement direct et une avance, le premier en date l'emporte.
- Défaut trouvé et corrigé (`templates/pdf/recu.html`) : le reçu d'une avance laissait vide la colonne « Facture réglée ».
- Tests dans `ventes/tests/test_xfac1_avances.py` (`tests_suivi_client.py` est à deux lignes du plafond de 2 000) : chargés, **non exécutés**, faute de base ici. La règle a seulement été jouée avec des requêtes simulées.

## 7. Réponse de Reda (25/12/2026) : « Ajouter la ligne » (D-CHL5-48, option b)

La page dit « Garanties et notices : remises le jour de la réception », mot pour mot comme la maquette, sous « Vos documents ». La ligne disparaît dès que le chantier est réceptionné : la promesse n'aurait plus de sens. Les durées de garantie saisies gardent leur propre ligne. Test rouge avant, vert après ; l'ancien test qui interdisait cette phrase suit la décision (la phrase « Nous vous écrivons à chaque étape » reste interdite, D-CHL5-24).

À faire par la session du lot : consigner la réponse dans ACHT1948 et `docs/audits/decisions.yml` (D-CHL5-48), non touchés ici.

Signalé, non corrigé, déjà là avant cette ligne : `e2e/installations-suivi-client-tailles.spec.js` a 9 échecs sur 21 dans `dev-l5-chantiers-lot4-final` (mêmes 9 rejoués sans ce changement), tous dans le cas « confirmée, formulaire ouvert, équipe en route », sur le bloc du haut `ch-suivi__une`. Il était vert à 21 au début du lot 4. Cause mesurée à 390 : seul le halo décoratif (`ch-suivi__lueur`, 140 px) dépasse la carte devenue plus courte (124 px), aucun texte n'est coupé. Le contrôle est à ajuster, ou le halo à borner. Le neuvième (`firstChild`) cherche la plage horaire dans la page « en route », qui ne l'écrit pas dans ce cas : non analysé plus loin.
