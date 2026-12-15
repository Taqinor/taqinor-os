# ACAL385 — mesures de l'atelier ≤ base committée (pile 1, Chromium, 1280x720 = viewport du projet)
Avis du joueur : NON TENU sur la pile (la spec « ≤ base » est ROUGE sur dev-lot25 : l'atelier a grossi depuis la base). Le mécanisme (écrire / comparer) fonctionne.

## Gestes joués
1. `npx playwright test calepinage-mesures-ecran -g ACAL385 --project=chromium` (sans variable), base committée = controles 34 / tailles 4 / cibles<44 7 / gestes 7.
   - Attendu : « échoue dès qu'une mesure dépasse cette base » — et verte sur une base à jour.
   - Vu : `Expected: <= 34, Received: 38` (controles_visibles). Spec rouge.
2. `CAL_MESURES_ECRIRE=1 npx playwright test … -g ACAL385` rejoué 3 fois : base réécrite à **38 / 6 / 8 / 7** deux fois de suite (identique) ; UNE fois (2e passe) 51 / 6 / 20 / 7 — mesure instable à vérifier (la pile avait des soucis de connexions Postgres à ce moment, voir ci-dessous) ; non reproduite. Base committée RESTAURÉE après chaque essai (`git status` : fichier inchangé).
3. Mesure indépendante (`scripts/zze1-ACAL385.spec.js`, `ACAL385-mesures.json`, premier écran Guidé d'un calepinage neuf, 1280x720) : 38 contrôles visibles ; cibles < 44 px = 8 : Guidé 62x32, Expert 67x32, « Générer le devis » 140x40, Plan 53x38, 3D 44x38, deux boutons 123x24 sans nom (petits boutons du panneau), « + Ajouter » 74x32. Capture : captures/ACAL385-1-premier-ecran.png (lue : atelier chargé, étape 1 Toit, fond de repli neutre).
4. Gestes lead→production : 7 (6 pour créer depuis /calepinage/nouveau + 1 clic « Résultats »), égal à la base.

## Ce qui va
- La production est bien lue en un geste depuis le rail (étape Résultats), compte stable 7.
- Le cliquet fonctionne (écart nommé « controles_visibles : 38 dépasse la base 34 »).

## Non joué
- Mutant « un bouton visible en plus » : raisonné seulement. Largeur 1440x900 non rejouée (le spec n'en dépend pas).

## DÉFAUTS (entrée, attendu, vu)
- D1 : entrée = spec ACAL385 sans variable sur dev-lot25 ; attendu = verte contre la base committée (tâche livrée « fini quand… échoue dès qu'une mesure dépasse ») ; vu = rouge, 38>34 contrôles, 6>4 tailles de texte, 8>7 cibles <44. La base n'a pas suivi la refonte du 22/11 et suivantes : la base committée est périmée (remontée « à la main, diff lu » non faite).
- Environnement (hors produit ?) : à trois reprises le login a échoué (« too many clients already » Postgres, 100 connexions saturées par pile 1 (~64 inactives) + pile 2). À signaler à l'orchestrateur pour la fiabilité de la pile.
