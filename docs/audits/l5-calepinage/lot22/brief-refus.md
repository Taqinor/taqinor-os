# Lot 22 — brief des lanes « refus en clair » (06/12/2026)

À lire APRÈS `docs/audits/l5-calepinage/lot11/brief-commun.md`, `docs/audits/l5-calepinage/lot22/brief-lot22.md` et
`docs/audits/l5-calepinage/lot22/brief-corriger-dabord.md` (test rouge d'abord, module de test EXISTANT, un commit par travail).

## La règle (fondateur, 06/12/2026)
Quand l'ERP refuse une saisie dans le calepinage, l'écran dit en clair ce qui ne va pas et dans quel champ. JAMAIS : un numéro
d'erreur (404, 500…), un nom technique (clé de champ `snake_case`, « None », « null », nom de permission, identifiant de
requête), ni « [object Object] ». Un refus n'est jamais silencieux.

## Les inventaires (éclaireurs en lecture seule, RIEN rejoué : relis chaque site dans le code avant de le croire)
- `docs/audits/l5-calepinage/lot22/refus-messages.md` (première part : déjà corrigée ou en cours par `lot22/refus-serveur`,
  pliée, et `lot22/refus-ecran`, en cours).
- `docs/audits/l5-calepinage/lot22/refus-messages-suite.md` (seconde part : c'est d'elle que vient ta liste ; §6 donne le
  découpage, à fichiers disjoints).

## Cause racine côté écran
`backend/django_core/core/exceptions.py` (vers l.471) ajoute à TOUT corps d'erreur une clé `error`
`{code, message, fields, request_id}`. L'aide du module `frontend/src/features/calepinage/commun/refusServeur.js`
(`refusServeur`, `messageRefus`) l'écarte ; les écrans qui lisent `response.data` brut la rendent (« error : … »,
« [object Object] », un uuid dans un bandeau). Le bon correctif est presque toujours : passer par `refusServeur` et une
table de libellés qui EXISTE déjà, pas un nouveau décodeur local. Ne touche pas à `core/exceptions.py`.

## Poids du module (front)
Le module calepinage pèse environ 201,7 Ko pour un plafond gelé à 202 Ko
(`frontend/src/features/calepinage/budget.test.mjs`, D-ACAL-209). Tu ne relèves JAMAIS ce plafond. Tes correctifs sont à
poids nul ou négatif : remplace un décodeur local par l'aide commune, réutilise les tables de libellés existantes
(`CHAMPS` de `electrique/Raccordement.helpers.js`, `libelleDuChemin` / `LIBELLES_SIMPLES` de
`atelier/PanneauBatterie.helpers.js`…), raccourcis plutôt qu'ajouter. Si le test de budget ne se lance pas sur l'hôte,
dis-le « non lancé ».

## Contrats à ne pas casser
- Les CLÉS d'un corps de refus (le chemin du champ) sont le contrat que l'écran lit pour poser la phrase sous le bon
  champ : seul le TEXTE change.
- Les crochets `data-testid` / `cal-*` sont un contrat e2e : n'en renomme ni n'en retire aucun.
- Pour chaque texte changé : les assertions qui portent l'ancien texte (`grep -rn` dans `backend/`, `frontend/src`,
  `frontend/e2e`, `contract_samples/`, goldens) sont mises à jour dans le même commit. Un texte épinglé par un GOLDEN ne
  se change pas ici : nomme-le dans le rapport.
- Pas de test qui lit le code source par expression régulière (`scripts/check_tests_source_regex.py` le refuse) : une
  garde provoque le refus par la vraie fonction, ou rend le vrai composant avec le vrai corps de refus du serveur.

## Vérifications de l'hôte
Front : `eslint` + `vitest` des fichiers touchés (jonction possible vers `C:/dev/taqinor-os/frontend/node_modules`,
jamais suivie par git). Serveur : `flake8 --max-line-length=120` + `python -m py_compile` ; Django est absent de l'hôte :
un test serveur non lancé est dit « non lancé » (la CI le jouera). Ni Docker, ni pile. Tu ne modifies pas le plan.

## Bloc d'ancrage (verbatim)
Before reporting progress, audit each claim against a tool result from this session. Only report work you can
point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.

## Rapport (message final, ≤ 15 lignes)
Par travail : phrase avant → après (sans donnée de client), `fichier`, test rouge puis vert, SHA, ce qui n'a PAS été vérifié,
et le GESTE exact qu'un relecteur rejouera sur la pile.
