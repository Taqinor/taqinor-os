# Lot 4 — rapport du lot `ecran-directeur` (24/12/2026)

Branche `lane/l5ch4-ecran-directeur`, partie de `dev-l5-chantiers-lot4` (df898270e). Aucune PR, aucune fusion, aucun
déploiement, aucune case cochée. Contrôles lancés dans `frontend/` après `npm ci`.

## APOD17 — FAIT (60486e976e)
- Les bancs `AUTH_DIRECTEUR` (`InstallationDetail.acht57.test.jsx`) et `DIRECTEUR` (`contrats/ContratsChantier.test.jsx`,
  fichier du lot `contrats-onglet` : seule la constante du Directeur et son commentaire sont touchés) portent
  `passe_outre_directeur`.
- ÉCART AU TEXTE, voulu : le code est AJOUTÉ à `journal_activite_voir`, pas mis « à la place ». APOD1 et APOD2 ne sont pas
  sur la branche (`useEstDirecteur` et `core/passe_outre.py` lisent encore `journal_activite_voir`) : « à la place »
  rougirait les deux cas aujourd'hui. Un vrai Directeur portera les deux codes.
- Preuves : `npx vitest run <les deux fichiers>` → 44 passed avec le hook actuel ; 44 passed avec le hook d'APOD2 simulé
  localement (non commité) ; mutant (bancs remis à `journal_activite_voir` seul, hook d'APOD2) → 2 failed, les deux cas
  nommés par la tâche. `AUTH_EQUIPE` inchangé (non Directeur). `npx eslint` : rien.
- `useHasPermission.js` n'est PAS modifié : APOD2 est hors périmètre de la tâche et casserait le Directeur tant qu'APOD1
  (serveur) n'existe pas.

## APOD11 — FAIT (46b8da99f1)
- Nouveau `ChampClientChantier.jsx` (49 lignes) : sélecteur `SelectClient` si `useEstDirecteur()` ET `cloture_verrouillee`,
  clients lus par toutes les pages ; « Enregistrer le client » n'apparaît que si le choix diffère ; l'envoi est
  `dispatch(updateInstallation({id, data: {client}}))`, puis la fiche est relue (`refreshInstallation`). Sinon : champ
  en lecture, comme avant. `InstallationDetail.jsx` ne prend que l'appel : 2 189 → 2 188 lignes.
- Tests (rendent la fiche) : « Directeur : client changé envoyé… avec `{client}` seul » (corps reçu = `[{client: 13}]`,
  fiche relue sur B) ; « équipe, chantier clôturé » et « Directeur, chantier non clôturé » : lecture, aucun sélecteur.
  Rouge d'abord : le cas Directeur échoue contre la fiche d'avant (1 failed | 10 passed). Mutant « sélecteur pour tous »
  → 2 failed. Vert : 11 passed. `npx eslint` des trois fichiers : rien.
- Lecteurs du client de la fiche : seul le champ « Client » de l'aperçu lisait `client_nom` dans ces fichiers.
- NON VÉRIFIÉ : le 409 marqué, le dialogue commun « Passer outre » et le rejeu (l'API est simulée dans le test) ; la
  « preuve en direct » sur la pile ; la géométrie du sélecteur et du bouton dans la grille — à juger à l'écran.
  Dans le test, `SelectClient` est remplacé par un `<select>` natif (Radix ne s'ouvre pas sous jsdom).

## APOD13, part écran — FAIT (voir le dernier commit « APOD13 (écran) » de la branche)
- Contrat lu sur `origin/lane/l5ch4-srv-directeur` (3c2bcf25af) : `etapes_sans_gel` = signe, materiel_commande, planifie.
- `SupprimerChantierDirecteur.jsx` exporte `ETAPES_SANS_GEL` (1 ligne de code + commentaire ; comportement inchangé).
- Tests : « liste écran = contrat » ; pour chaque étape du contrat, la fiche rendue confirme localement avant toute
  requête ; à « en_cours », la requête part sans question. 16 passed ; mutant (`planifie` retiré de l'écran) → 1 failed
  (« liste écran = contrat »).
- FICHIER D'UN AUTRE LOT : `contract_samples/chantier_suppression_etapes.json` est porté ici en COPIE IDENTIQUE de celle
  du lot serveur (`git checkout origin/lane/l5ch4-srv-directeur -- <fichier>`), sans quoi le test ne peut pas tourner sur
  cette branche. Si le lot serveur le modifie ensuite, sa version fait foi au pli.
- Le test backend de parité est au lot `srv-directeur` : non lancé ici.

## Contrôles d'ensemble
- `npx vitest run src/pages/installations` → 39 fichiers, 516 passed.
- `python scripts/check_api_shapes.py` → OK ; `python scripts/check_ownership.py` → OK (nouveau fichier couvert par le
  glob `frontend/src/pages/installations/**`).
- `python scripts/check_forme_code.py --base origin/main` → INOPÉRANT ici (« clone superficiel ») : à relancer par
  l'orchestrateur.
- Sous-agents : aucun. Les trois tâches écrivent le même fichier de test (`InstallationDetail.acht57.test.jsx`) ; elles
  ont été faites en série par la session.
