# Lot 11 — brief commun des lanes (04/12/2026)

Campagne L5 calepinage, lot 11 de corrections. Base : `origin/main` (e28b882c6 ou plus récent).

## Règles pour chaque lane
1. **Trier avant de corriger** : pour chaque défaut, lire le code nommé (`fichier::symbole`) et dire s'il est
   RÉEL, DÉJÀ CORRIGÉ ou FAUX. Un défaut faux ou déjà corrigé n'est pas « corrigé » : il est rapporté tel quel.
2. **Test rouge d'abord** : écrire le test, le lancer, coller la sortie rouge dans le message de commit, puis
   corriger. Le test va dans le module de test EXISTANT du fichier touché (jamais un `test_<id>_*.py` neuf).
3. **Cause racine + jumeaux** : chercher (grep) les autres endroits qui portent le même défaut ; les corriger ou
   les nommer dans le rapport.
4. **Un commit par correction**, sur la branche `lot11/<nom-de-lane>` ; pousser la branche sur origin à la fin
   (`git push -u origin lot11/<nom-de-lane>`). Jamais de push sur `main` ni sur `dev-lot11`. Jamais `--amend`,
   jamais de force-push.
5. **Rester dans ses fichiers** : seuls les fichiers nommés dans le brief de la lane (et leurs tests). Un besoin
   hors périmètre est rapporté, pas pris.
6. **Vérifications locales** : `flake8` + `python -m py_compile` sur le Python changé ; `eslint` sur le front changé ;
   le test vitest / le test Django du seul module touché si l'environnement le permet. **Jamais de Docker, jamais
   de base de test locale** : la CI est la porte.
7. **Devis déjà envoyés** : un devis envoyé garde ce que le client a reçu. Si une correction change un chiffre vu
   par le client dans un PDF, NE PAS la livrer nue : la poser derrière une coupure datée (modèle :
   `COUPURE_CLASSE_PAR_ROLE`), nouveaux rendus seulement, et le dire en tête du rapport avec la date.
   `Produit.prix_achat` n'apparaît jamais côté client. Les noms d'étapes viennent de `STAGES.py`.
8. **Confidentialité** : aucun montant, aucun nom de client dans un rapport, un test ou un commit.
9. Langue de l'écran : français clair, aucune clé brute, aucun code de décision à l'écran.

## Bloc d'ancrage (verbatim)
Before reporting progress, audit each claim against a tool result from this session. Only report work you can
point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.

## Rapport attendu (≤ 15 lignes)
Par défaut : verdict du tri, fichier(s) touché(s), test rouge puis vert (commande + résultat), SHA du commit,
jumeaux trouvés, chiffre client changé oui/non (et coupure), ce qui n'a PAS été vérifié.
