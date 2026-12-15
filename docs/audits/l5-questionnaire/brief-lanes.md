# Brief commun des lanes — refonte du questionnaire client (L5)

Lire aussi, dans ce dossier : `conception.md` (§ 3 principes, § 4 parcours), `contrat.md` (K5-K14),
`inventaire-questionnaire.md` (§ 4 verrous de tests), `maquette.html` (direction B « Cinéma » = LA référence
visuelle ; l'ouvrir et regarder ses styles : variables `.theme-b`, cartes, barre d'étapes, bouton, saisie du montant).

## Décisions de Reda (08/12/2026) — ne pas rediscuter
1. Direction B « Cinéma » : fond `nuit`, cartes sombres, accent `brass-400`, jetons de `apps/web/src/styles/global.css`.
2. Facture : le montant d'abord + « cette facture couvre 1 mois / 2 mois » (2 mois → la page envoie le montant
   divisé par deux, `facture_hiver` reste mensuelle) ; photo de la facture en second, sous le montant.
3. Particulier : surface et âge du toit ne sont plus dessinés (colonnes `surface_toiture_m2`, `roof_age`).
4. Question batterie ajoutée (colonne `batterie_souhaitee`, section `energie`).

## Règles du produit
- Une question par écran ; choix par grandes cartes (≥ 56 px de haut, pictogramme au trait, coche) ; un choix
  unique avance seul après ~300 ms ; un choix multiple a « Continuer ».
- Toute question technique offre « Je ne sais pas ». Une phrase sous le titre dit à quoi sert la question.
- En-tête : flèche retour, barre d'étapes, « n sur N ». Pied : bouton principal pleine largeur, « Réponse enregistrée ».
- Aucun en-tête, pied de page ni bannière du site public autour du questionnaire (page privée, `noindex`).
- Accueil (« Bonjour <prénom> », durée, facture à portée de main, langues) ; récapitulatif modifiable ; merci.
- Aucun chiffre promis au client. Jamais `type="number"` : `inputmode="decimal"`, `step` absent, la page ne refuse
  ni ne corrige un nombre tapé (formulaire `novalidate`).
- FR / EN / AR (droite à gauche) : même patron `data-i18n data-en data-ar` que la page actuelle ; aucun texte
  français visible en EN ou AR.
- Le contrat serveur ne change pas de forme : la page ne dessine que les sections et les champs servis
  (`demande(section, champ)`), un POST par section via `envoyerSectionQuestionnaire`, `prefill_vu` conservé,
  aperçu interne (champs désactivés, aucun POST), lien expiré.
- Plusieurs écrans par section : chaque écran envoie SA section avec ses seuls champs (le serveur n'écrase jamais
  par du vide). La reprise ouvre le premier écran dont les champs sont encore vides dans le pré-remplissage, pas la
  première section « non répondue ».
- Colonnes neuves écrites par le serveur (lane serveur, même branche) : `equipements` += `equip_chauffe_eau_creneau`,
  `equip_ve_statut` ; `energie` += `batterie_souhaitee`. La page les dessine seulement si le serveur les sert.

## Contraintes du dépôt
- Ne toucher QUE `apps/web/**` (lane web) ou `backend/django_core/apps/crm/**` (lane serveur) et ce dossier de notes.
- `[token].astro` fait 2 039 lignes : aucune croissance nette. Le neuf va dans `src/components/questionnaire/*.astro`,
  `src/lib/questionnaire*.ts`, `src/scripts/questionnaire/*.ts`.
- Les tests qui gèlent la page (`apps/web/tests/questionnaire*.test.ts`, `visiteSourceLocksTWEB.test.ts`) se mettent à
  jour DANS LE MÊME commit que le changement qu'ils gèlent ; un test n'est jamais affaibli ni supprimé sans le dire
  dans le rapport, avec la raison. Garde des blocs dupliqués : `python scripts/check_duplicats_litteraux.py`.
- Vérifications avant chaque commit (dans `apps/web`) : `npm test`, `npm run check`, puis `npm run build` en fin de lane.
- Un commit par tâche, message en français, terminé par
  `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. Ne pas pousser, ne pas ouvrir de PR.

## Instrument (déjà en marche sur ce poste)
- Faux serveur : `node docs/audits/l5-questionnaire/mock-api.mjs` (port 8791 ; une copie tourne déjà depuis le
  scratchpad : la tuer et relancer celle du dépôt si vous la modifiez). Jetons : `res`, `res-prefill`, `pro`, `agri`,
  `interne`. Les POST reçus s'ajoutent à `posts.jsonl` à côté du script.
- Site : `http://127.0.0.1:4391/questionnaire/<jeton>` (astro dev lancé dans `apps/web` de CE worktree avec
  `PUBLIC_API_BASE=http://127.0.0.1:8791` ; le relancer s'il est tombé).
- Captures et mesures : `TAG=<nom> node docs/audits/l5-questionnaire/capture.mjs` (Playwright résolu depuis
  `C:/dev/taqinor-os/frontend/node_modules`). REGARDER chaque capture (outil Read) avant de dire qu'un écran est fait,
  à côté de la capture de la maquette (`captures/maquette-B-*.png`).

## Rapport (≤ 15 lignes)
Par tâche : commit (sha), ce qui a été vérifié et par quelle commande, ce qui ne l'a pas été. Before reporting
progress, audit each claim against a tool result from this session. Only report work you can point to evidence for;
if something is not yet verified, say so explicitly. If tests fail, say so with the output.
