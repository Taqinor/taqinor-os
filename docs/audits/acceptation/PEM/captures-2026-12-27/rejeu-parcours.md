parcours : 5/5 verts ×3 (copie corrigée ; spec telle quelle : (a) rouge 3/3 par la base de la pile, pas le produit) ; a11y : 18/18 ; (e) : vert

# Rejeu 10 (clôture), « Prise en main », tête ecd2c22e37, 27/12/2026 UTC 06:17 à 06:35

## Parcours × passe (Chromium, --trace off)
| Parcours | P1* | P2* | P3 | P4 | P5 | P6 | C1 | C2 | C3 |
|---|---|---|---|---|---|---|---|---|---|
| (a) Directeur | vert | vert | vert | ROUGE | ROUGE | ROUGE | vert | vert | vert |
| (b0) fiche d'exemple | vert | vert | vert | vert | vert | vert | vert | vert | vert |
| (b) trois gestes | vert | ROUGE | vert | vert | vert | vert | vert | vert | vert |
| (b1) file par son adresse | vert | ROUGE | vert | vert | vert | vert | vert | vert | vert |
| (c)+(d) technicien, référent | ROUGE | vert | vert | vert | vert | vert | vert | vert | vert |

P = spec de la tête telle quelle ; C = copie corrigée. * P1 et P2 : passes polluées (voir A).
(e), à la fin : vert (joué DEUX fois par erreur, le filtre a pris l'original et la copie ; `3 passed` avec le setup).
a11y : une passe, `18 passed`.

## Rouges
A. P1 (c)+(d), P2 (b) et (b1) : un AUTRE relecteur a éteint `prise_en_main` pour toute la société pendant ces passes
(`accept/p30a.js` 06:18:27, `accept/d1.js` 06:19:12, `accept/p30a2.js` 06:19:45 : ils appellent `desactiver/`).
- P1, 06:18:28, étape « sait déjà » de (d) : `signaler_reserve → 404 Non trouvé`.
- P2, 06:19:43, dernière étape de (b) : carte « Ma prise en main » absente après rechargement (capture : ni carte ni « ? Aide »).
- P2, 06:20:16, (b1) : `ouvrir_file_du_jour` reste `a_faire`, même capture.
Diagnostic : environnement (ni produit ni spec), établi par la concordance des heures. Aucun de ces trois rouges
sur les 7 passes suivantes ; état de la fonction surveillé à partir de 06:24 : allumée jusqu'au (e).

B. P4, P5, P6, (a), ligne 124 : `expect.poll(compteCree).toBeTruthy()` reçoit `undefined`.
La capture montre « Utilisateur créé. » : le produit a créé le compte. La spec lit `/users/?page_size=500`, que le serveur
plafonne à 200 ; la pile compte 223 utilisateurs (comptes de test désactivés accumulés), le nouveau est en page 2
(vérifié : `cnt.mjs`, page 1 = 200 lignes avec `next`). L'écran Utilisateurs, lui, lit toutes les pages (`fetchAllPages`).
Diagnostic : fragilité de la spec sur une base chargée ; aucun lien avec les changements de la nuit. Verte en CI sur base neuve (supposé, non vérifié).

## Correction proposée
Fichier `frontend/e2e/prise-en-main-parcours.spec.js`, lignes 122-123. Copie : `e2e/corrige-prise-en-main-parcours.spec.js`,
rejouée 3 fois verte (C1-C3). Diff exact : `correction.diff`.

## Journal Django (depuis la ligne 19, `django.pendant.log`)
`Traceback` / `Internal Server Error` / 500 : 0 (celery.log : 0 `Traceback`). 404 x85, 409 x60, 403 x10, 400 x3.

## Notes
- Django de la pile relancé à 06:16:07, avant mon rejeu (pas par moi) ; je n'ai ni arrêté ni relancé la pile.
- (e) a éteint la fonction de 06:34:27 à 06:34:37 et de 06:34:51 à 06:35:02 ; rallumée ensuite (`veille.log`, `actif=true`).
- Pendant le rejeu, le dépôt `/home/user/taqinor-os` était en cours de fusion par une autre session ; les specs copiées
  étaient identiques à ecd2c22e37 (comparées avant les passes). Aucun fichier du dépôt modifié par moi.
- Non couvert : WebKit, téléphone réel, migrations (limite de la pile).
- Les 3 réponses 400 (`referents/` x1, `accord/` x2) n'ont fait échouer aucun test ; leur origine (mon rejeu ou les autres relecteurs, journal commun) n'est pas établie.
