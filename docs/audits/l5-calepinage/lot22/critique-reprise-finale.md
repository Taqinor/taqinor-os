# Critique — lane `reprise-finale` (lot 22)

Commits jugés, figés : `e8945a7e7`, `12e5b7ae7`, `6ef0c6caf`, `451573a9a`. Lecture par `git show <sha>` / `git show 451573a9a:<chemin>` ;
`git diff --stat 451573a9a HEAD -- <fichiers du périmètre>` vide (l'arbre = le commit figé). Aucun fichier produit modifié.

## Constats bloquants

### R1 — RÈGLE (test affaibli) : le seul verrou qui empêche le navigateur de bloquer l'envoi n'est plus gardé — `e8945a7e7`, `451573a9a`
- Ce qui rend l'envoi non bloquant aujourd'hui, c'est `novalidate` sur `<form id="lead-form">` (`DiagnosticFormEnriched.astro:62`) : le champ garde
  `max={SURFACE_TOIT_MAX_M2}` et `min="0"` (`:136`), que la validation native du navigateur appliquerait (envoi bloqué, la demande perdue).
- La garde existante `apps/web/tests/preview.test.ts:74` (`expect(enr).toContain('novalidate')`) lit tout le fichier. `e8945a7e7` a ajouté un
  commentaire HTML qui contient le mot (`DiagnosticFormEnriched.astro:138` : « `novalidate` annule `max=` ») : la garde passe désormais grâce au
  commentaire seul. `git show e8945a7e7^:…astro | grep -c novalidate` → `1` ; à `451573a9a` → lignes 62 et 138.
- Le nouveau test `contactPrefillW110.test.ts:252-258` (« n'empêche pas la demande de partir ») vérifie seulement, dans le TEXTE du gestionnaire
  `submit` coupé avant `chargeUtileCommune(fd)` : (1) la chaîne `verifierSurface();` est présente, (2) pas de `!verifierSurface()`, (3) pas de
  `return` APRÈS `verifierSurface();`. Il n'exécute rien, ne regarde pas `novalidate`, et le test voisin `:271` EXIGE `max=` sur le champ.
- Preuve (mutants sur une copie, `node C:/Users/kasri/AppData/Local/Temp/claude/s/966809459046/scratchpad/mut.mjs rf_form.astro`) :
  `MUTANT_sans_novalidate {"form_a_novalidate":false,"preview74_toContain_novalidate":true,"W110_max_present":true,…tous true}` ;
  `MUTANT_garde_avant` (`if (erreurSurfaceSaisie(...)) return;` placé AVANT `verifierSurface();`) → tous `true`.
  Réponse à 1(d) : OUI, le test resterait vert avec un envoi bloqué (retrait de `novalidate`, ou garde placée avant l'appel).
- À reprendre : retirer le mot du commentaire (ou rendre `preview.test.ts:74` sur `/<form[^>]*novalidate/`), et faire porter le test d'envoi sur la
  balise `<form` (`novalidate`) et sur toute la section du gestionnaire depuis la vérification du téléphone.

## Vérifié sans constat bloquant

1. Surface (`e8945a7e7` + `451573a9a`)
   - (a) Aucun chemin de blocage dans le code actuel : `submit` (`.astro:343-412`) ne fait `return` que sur téléphone invalide (`:354`) et sur
     réponse serveur en erreur (`:385`) ; `verifierSurface()` (`:358`) n'est plus une condition ; aucun `setCustomValidity`/`checkValidity`/
     `reportValidity`/`requestSubmit` (`git grep … apps/web/src/{scripts,lib,pages}` + le composant → vide) ; `erreurSurfaceSaisie` et
     `marquerChamp` (`diagnosticFormShared.ts:39-44`, sort si le champ manque) ne lèvent pas ; `validateStep` (`lib/diagnostic.ts`) ignore `roofArea`.
   - (b) Phrase vraie pour le CRM : le navigateur envoie la valeur brute (`enrichment.ts::champsEnrichis:104-111`) à `/api/preview-lead` ;
     `validateLead` (`lib/lead.ts:983`) ne lit pas `roofArea` (pas de 400) ; `preview-lead.ts:33` `cleanEnrichment` l'écarte
     (`enrichment.ts:91`, `area <= ROOF_AREA_MAX`) avant `transfererLead`/CAPI ; le corps brut n'est pas journalisé (`_leadEndpoint.ts`, seuls
     logs `:105,:112` sur `recordCrm` sans elle). Côté Django, `crm/webhooks.py:1252` `_clean_decimal(..., lo=0, hi=100000)` écarte sans refuser
     le lead (`_clean_decimal:212-229` ne lève jamais) ; `Lead.surface_toiture_m2` `max_digits=10, decimal_places=2` (`crm/models.py:1242`).
   - (c) Borne haute : une source `lib/surfaceToitMax.ts:11` importée par `roof.ts:78`, `enrichment.ts:14`, le composant `:19`. Règle arrondie :
     `roof.ts::surfaceToitRefusee` juge `Math.round` ; `ecrireSurfaceDuToit` écrit `Math.round` ; la saisie manuelle n'est pas arrondie et
     `erreurSurfaceSaisie` (`enrichment.ts:70-72`) lit comme le serveur (`lireSurface`, `> MAX`) : message ⇔ écartée, pour la borne haute.
   - Invite par cas (`roofToolShared.ts::ecrireSurfaceDuToit`) : tracé refusé → `INVITE_CHAMP_SURFACE_REFUSEE`, sinon
     `INVITE_CHAMP_SURFACE_INCLINEE_REFUSEE` ; l'événement `input` émis n'a pas d'écouteur qui réécrit le champ (`git grep ecrireSurfaceDuToit` :
     appelants `prefill.ts:169`, `roofToolShared.ts:221`, sur évènements carte) → pas de boucle.
2. ACAL1010 (`12e5b7ae7`)
   - (a) `selectors_calepinage.py::economie_imprimee_du_devis:844` = `build_quote_data(devis, {'pdf_mode':'full'})` (même rendu que
     `production_imprimee_du_devis:819`) lu par `quote_engine/figures.py::figures_depuis_proposition` (`eco_{s|a}_ann`, `:750`), identité
     `economie_annuelle@<option>` (`identite:171`) ; zéro/None écartés par `_Collecte.mettre:595-605` (docstring exacte). Aucune formule recopiée.
   - (b) Seul appelant : le test (`git grep economie_imprimee_du_devis` → `test_acal_verdict_unique.py:594,614`). Le plan
     (`PLAN_AUDIT_CALEPINAGE.md:1385`) dit « Appelants : n/a — garde » : oracle de test, pas un chemin de production manquant.
   - (c) Frontière respectée (test calepinage → `apps.ventes.selectors_calepinage`) ; instance déjà chargée, pas de queryset, pas de filtre société à poser.
   - (d) Pas de tautologie : `chiffrer_conception` lit la conception rangée (`ventes/domain/chiffrage_conception.py:60-74`, « ni rendu du devis »),
     le test compare au rendu du devis (`ecarts_chiffrage_devis:532-547`, tolérances 0 / 1 kWh / 0). NON VÉRIFIÉ : le test n'a jamais tourné
     (commit : « Rouge puis vert : non executes, Django absent ») ; Django absent ici aussi.
3. E2E_HOOKS (`6ef0c6caf`) — les trois repères existent avec ce rôle (`git grep` à `451573a9a`) : `cal-sur-non-raccordes`
   `production/ResultatIncomplet.jsx:127` dans `CeQuiEstSur:84`, compte `panneauxHorsChaine:77-81` (`0 < hors < len`, jumeau
   `chaines.py::bloc_electrique` `0 < non_raccordes < len(table)`), monté par `ResultatAvantSimulation.jsx:85` ; `cal-compte-reessayer`
   `commun/GroupesPretAEnvoyer.jsx:82` (`BoutonRelireCompte`), rendu par `RailGuide.jsx:68` sur `lecture === 'non_relu'` ; `cal-devis-etat`
   `BoutonDevis.jsx:908`, `CarteDevisCree.jsx:19`, repli `titreEtatElectrique:88-96` (`manquantes.length` sans `electrique.etat`),
   `electrique.points` servi (`calepinage/services/assistant.py:252`). `node --test frontend/src/features/calepinage/e2eHooks.test.mjs` → 3 pass, 0 fail.

## FACULTATIF
- F1 Borne basse non dite : `erreurSurfaceSaisie("-80")`/`("0")` → `null` mais `cleanEnrichment` l'écarte (`> 0`, `enrichment.ts:91`) ; le
  titre du test `:228` « message ⇔ valeur écartée » est faux hors borne haute (cas non testés). Pas de demande perdue.
- F2 Le message dit « avant l'envoi » mais s'affiche aussi À l'envoi ; en cas de succès le formulaire disparaît, en cas d'échec réseau
  « Votre demande sera envoyée sans elle » reste affiché alors que rien n'est parti.
- F3 Borne Django retapée (`webhooks.py:1252` `hi=100000`) et `questionnaire.ts:968` (`100_000`) : même valeur, autre source (antérieur à la lane).
- F4 `economie_imprimee_du_devis` est du code produit sans appelant produit (le plan ne liste que le fichier de test) ; deux rendus complets par test.

## Non couvert
- `npx vitest run` impossible : `apps/web/node_modules` présent mais incomplet (`Could not resolve 'vitest/config'`, pas de `.bin/vitest`) ;
  non installé. Test Django ACAL1010 non exécuté (Django absent). Comportement navigateur réel (DOM) non exécuté.

A REPRENDRE: e8945a7e7 451573a9a
