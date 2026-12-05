# Lot 20 : critique finale avant fusion (lecture seule)

Dépôt relu : `C:/dev/taqinor-os/.claude/worktrees/lot20-integration`, branche `dev-lot20`.
Base : `git fetch origin main` (le second essai a réussi ; origin/main = 681761695), merge-base 5fa95dbf6.
Lot relu : `git diff origin/main...HEAD` (109 fichiers, +2548/-367). Aucun fichier n'est touché à la fois par main (depuis la merge-base) et par le lot (`comm -12` vide).
Aucun fichier produit n'a été modifié. Aucune suite de tests n'a été lancée. Seul `regles_calcul.py` a été exécuté hors Django (voir A1).

## BLOQUANT avant fusion

### A1. Un devis envoyé avant une coupure et signé électroniquement APRÈS le déploiement du lot revient à l'ancien rendu dès sa signature (D-ACAL-194 « signés électroniquement intouchés »)

- Où : `backend/django_core/apps/ventes/domain/regles_calcul.py::_ouvert_hors_signature_anterieure` et `::_signe_electroniquement`. Le défaut touche les 9 prédicats qui passent par elle : `phrases_profil_ouvertes`, `phrases_pdf_2511_ouvertes`, `visite_avant_signature_ouverte`, `chaines_inegales_ouvertes`, `protection_fiche_ouverte`, `hybrides_ht_ouverts`, `toit_plat_ouvert`, `classe_par_role_ouverte`, `phrases_pdf_2611_ouvertes`.
- Ce que fait le code : le prédicat est fermé quand le devis a été envoyé avant la date ET porte une `DevisSignature`, à quelque date qu'elle ait été posée. `signed_at` n'est pas lu. Les commentaires et les deux contrats (`contract_samples/proposal_data.json` côté serveur et côté apps/web, `devis_classe_par_role.json`) disent pourtant « seul un devis SIGNÉ électroniquement AVANT la coupure ».
- Scénario :
  1. Un devis résidentiel est envoyé le 20/11/2026 et n'est pas signé. Après le déploiement, sa page /proposition et son PDF prennent la règle neuve : `phrases_pdf_2611`, donc l'économie unique et l'exemple chiffré modifié, plus `visite_avant_signature` et `classe_par_role`.
  2. Le client signe électroniquement le 10/12 ce rendu neuf.
  3. Dès que la `DevisSignature` existe, les 9 prédicats se referment. La page en ligne est rendue à chaque lecture (`public_views.proposal_data` → `build_quote_data(devis, …)`) : elle montre alors l'ancien rendu (deux économies, l'ordre « signature d'abord », le classement par mots-clés), différent de ce que le client a signé.
  4. Le PDF repasse lui aussi par un nouveau rendu quand l'exemplaire figé manque : `_octets_pdf_signe` rend `None` si `signed_pdf_key` est vide ou si le stockage est illisible, et l'appelant rend de nouveau le PDF.
- Preuve exécutée (module chargé seul, sans Django) :
  ```
  envoye 20/11 non signe -> pdf2611 True {'phrases_pdf_2611': True}
  meme devis signe le 10/12 (apres retrait) -> pdf2611 False {}
  classe_par_role False toit_plat False
  ```
  Aucun test du lot ne couvre « envoyé avant, signé après le déploiement ». Les doublures de `test_regles_calcul_nouveaux_rendus.py` posent `signature=object()` sans `signed_at`.
- Ce qu'il faudrait : fermer seulement si `devis.signature.signed_at` précède le jour où la règle neuve a été servie à ce devis, c'est-à-dire le déploiement du lot 20. Un devis signé avant ce jour avait bien signé l'ancien rendu. Il faut aussi un test « envoyé avant la coupure, signé après le retrait → ouvert ».

## À CORRIGER au lot suivant

### A2. D-ACAL-194 n'est appliquée qu'en partie (`retirer_toutes_directement`)

`grep` sur `_ouvert_aux_nouveaux_rendus` hors tests : 4 coupures restent datées.
- `schema_electrique_ouvert` (#4)
- `schema_ats_srm_ouvert` (#7)
- `inclinaison_20_ouverte` (#11)
- `COUPURE_LIAISON_DC_TRACEE` (#13), qui ne passe pas par `_ouvert_aux_nouveaux_rendus` : elle est datée par le jour du calcul.

C'est documenté dans `docs/audits/l5-calepinage/lot20/inventaire-coupures.md` (#13 « à trancher »). Verdict : **partiel**, à reprendre. Aucun lecteur des 9 coupures retirées n'a été oublié : tous lisent le prédicat ou le drapeau servi, et `inclinaison_residentielle.py:122` ne concerne que #11.

### D1. « Accès solaire » : les numéros « Retirer nº… » ne désignent pas les modules retirés quand le pavage a des trous

- Où : `apps/web/src/scripts/roofPro11/shadingUi.ts`. La proposition passe par `proposal.indices.map(etiquetteModule)` après avoir été traduite en rangs de cellule (`rangsPoses[i]`).
- Le retrait attend bien des rangs de cellule (`removePanels` → `layoutState.occupied`).
- `etiquetteModule(i)` lit `registreAtelier.modules(panId)[i]`. Ce registre est `geometry.panels` dans l'ordre des modules posés : `numerotation.ts`, `derniers.set(panId, copie)`, et `attribuerNumeros` → `modules: poses.map(...)`. Il attend donc un rang parmi les posés, pas un rang de cellule.
- Scénario : les cellules 1 et 3 sont vides et le 3e module posé (cellule 4) est ombragé. La carte dit « nº5 » (le module de rang posé 4) alors que « Retirer » enlève le module nº3.
- Le défaut existait déjà avant le lot : les indices étaient des rangs de cellule sur tout le pavage. Le lot réécrit cette ligne et affirme à tort que « les numéros attendent des rangs de CELLULE ». Correction : étiqueter avec `proposalBrute.indices`, retirer avec les indices traduits.
- Aucun test ne couvre un pavage à trous (`shadingUi.test.ts`, `carteAvecDixModules` : toutes les cellules sont posées).

### D2. « Inclinaison fine » refusée sur un pan verrouillé : le curseur revient à une valeur périmée

- Où : `apps/web/src/scripts/roofPro11/panVerrouille.ts::memoireCurseur`, utilisé par `roof-tool-pro11.ts::onTilt`.
- `derniere` n'est mise à jour que dans `lire()`. Or `optimizer.ts::syncTiltControl` (l. 739) écrit `tiltRangeEl.value` hors geste.
- Scénario : l'utilisateur règle 25° sur un pan, puis le moteur ramène le curseur à 18. Sur un pan verrouillé, un glissement est refusé et `remettre()` remet le curseur sur 25 pendant que le libellé dit 18°. Le curseur garde le focus, donc `syncTiltControl` ne le corrige pas.
- Pas de chiffre client, pas de donnée écrite : le refus D-ACAL-196 tient (verdict ok). Seul l'affichage du curseur est faux.

## Verdicts par point demandé

- **A. Retrait des coupures** : A1 **régression** (BLOQUANT) ; A2 **partiel**.
  - Signature absente ou `None` : ouvert, c'est conforme. Une `RelatedObjectDoesNotExist` est une `AttributeError`, donc `getattr(devis, 'signature', None)` suffit.
  - Accepté sans signature électronique : ouvert, conforme à la décision.
  - V2 d'un devis signé : ce devis-là n'a pas de signature, donc ouvert. C'est conforme, il n'a rien signé.
  - Coût en requêtes : **ok**. `DevisViewSet.queryset` fait déjà `select_related('signature')` (`views/devis.py:256`). La note de performance de l'inventaire est donc fausse pour la liste.
  - Le sceau `content_hash` ne dépend d'aucun drapeau (`DevisSignature._lignes_pour_empreinte`). La preuve de signature reste intacte.
- **B. Plan de pose (`plan_pose_svg_pour_devis`, `_calepinage_lisible_pour_devis`)** : **ok**.
  - `_sans_cles_privees` ne retire que les clés racine préfixées `_` (`_pans_geometry`, `_designations`).
  - Aucune clé racine `_…` n'est lue par `planche.py`, `layout.py` ou `asbuilt.py`. `_pans_geometry` est une copie de `toiture['pans']` (`creation_calepinage.py:117`).
  - Une conception réellement différente garde son motif (test `test_vraie_modification_apres_le_rangement_rend_le_motif`).
  - Le filtre société est inchangé.
- **C. `fixation.py` / `degagements.py`** : **ok**.
  - La valeur `pieds` est inchangée dans tous les cas (`None` sans portée). Seul le motif apparaît quand une ligne compte les pieds.
  - `planche.py:1340` ne lit que la valeur.
  - Les messages de `degagements` ne sont que du texte.
- **D.**
  - `edges.ts::fusionnerAretesSaisies` : **ok**. Un retrait sans marque `retraitOrigine` est gardé tel quel, et aucun code d'apps/web n'écrit de retrait manuel avec la marque « société ».
  - Clé de mémo `shadingUi` : **ok**.
  - D1 : **déjà-présent**, À CORRIGER.
  - `onTilt` : verrou **ok** ; D2 : affichage À CORRIGER.
- **E.**
  - `partiesClient.jsx` : **ok**. `lienWhatsapp` → `ventesApi.whatsappPreviewDevis(devisId)`, aucun lien wa.me assemblé, un seul geste, `data-testid="client-plan-motif"` présent.
  - `delaiReseau.js::genererSansDoublon` : **ok**. Même clé `Idempotency-Key` au renvoi unique. Un 409 « en cours » remonte et garde la clé, et le geste suivant reçoit la réponse mémorisée : ni perte ni doublon. Un corps modifié donne une nouvelle clé, comme avant.
- **F.**
  - `EtapeElectrique.jsx::onRaccorde` : **ok**. « Raccorder » avec des retouches non enregistrées exige « Confirmer : perdre mes modifications » (`AffectationChaines.jsx:125`, `:209`). `{calques}` est le premier enfant du même `div` dans les deux branches, donc la barre garde son état.
  - `AffectationChaines.jsx` : **ok**. Même appel `evaluerElectrique(id, {})` que `VerdictElectrique.jsx:327`. C'est une lecture, sans statut.
- **G. Tests** : aucun test affaibli sans justification produit.
  - Les assertions retirées suivent un changement voulu : section dépliée, ligne câble avec motif, 409 qui remonte, ordre des chaînes ACAL597, rendus D-ACAL-194.
  - Golden `accepte_signe__*` : seuls `sha256` et 5 clés de `cles` changent. Ce sont des devis acceptés sans `DevisSignature`, donc conformes à la décision.

Comptes : 1 régression (BLOQUANT), 1 partiel, 1 déjà-présent à corriger, 1 défaut d'affichage à corriger, 11 ok.

## Non couvert

- Exécution des suites Django et vitest, et recapture du golden : rien n'a été lancé.
- La CSS du lot, `ToitureDesign.jsx`, `EtapePanneaux`/`EtapeResultats`, `PompagePanel.jsx`, `chargesAvenir.ts`, `zones`, `prefill.ts` (autre que l'appel de fusion) : survolés ou non relus.
- Les écrans ERP qui relisent `classe_par_role` pour un devis signé après le déploiement (même cause que A1).

## OPTIONNEL

- `inventaire-coupures.md` : la phrase « une requête par devis d'une liste sans `select_related('signature')` » est fausse pour `DevisViewSet` (le `select_related` existe). `classe_ligne.role_stocke` appelle le prédicat ligne par ligne, ce qui coûterait une requête par devis distinct si des lignes de plusieurs devis étaient lues sans `select_related('devis__signature')` (non observé).
- `shadingUi.ts` : en placement libre, la proposition est lisible mais n'est pas applicable. Ses étiquettes y suivent bien le rang posé, ce qui est cohérent.
- `raccordement.py::MOTIF_RESEAU_MONOPHASE` n'a plus de point final. Le statut `non_vérifiable` est inchangé par rapport à avant.

## Verdict

Non fusionnable tel quel : un seul blocage, A1 (fermer le prédicat sur la date de signature, pas sur la seule présence d'une `DevisSignature`, et ajouter le test « envoyé avant, signé après le retrait »).
