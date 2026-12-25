# Brief commun des relecteurs — tour 5 (lot 3)

Tout ce que dit `BRIEF-RELECTEUR-TOUR4.md` (et, par lui, `BRIEF-RELECTEUR-TOUR2.md`) reste vrai : connexion par
`connexion.mjs` seulement, aucun secret lu ni imprimé (ni mot de passe, ni jeton de session, ni jeton de lien public au-delà
de 4 caractères), jamais la production, jamais signer un acte, envoyer un message externe ou supprimer un chantier.

Ce qui change au tour 5 :

1. **Lis d'abord ton verdict du tour 4** (`lot3/verdicts-4/<Écran>.md`) : chaque point y porte un numéro. Ton premier travail
   est de dire, point par point, RÉGLÉ / PARTIEL / NON FAIT / RÉGRESSION, vu À L'ÉCRAN sur la pile rebâtie (note le SHA servi).
2. **Tu juges aussi la tâche de fidélité de ton écran** : `lot3/critique/cochage-aveugle-E.md` dit, pour ACHT1342 et
   ACHT1400 à 1406, exactement ce qu'un relecteur doit regarder à l'écran. Regarde-le, capture-le, et conclus pour la tâche :
   TENUE À L'ÉCRAN / NON TENUE (la phrase du « fini quand » non atteinte).
3. **Verdict de l'écran** : FIDÈLE seulement s'il ne reste AUCUN point majeur ni moyen et que la forme tient à la taille de la
   maquette. Sinon PROCHE, avec la liste EXACTE de ce qui le sépare de FIDÈLE, chaque ligne classée « fermable par le code »
   ou « demande une décision de Reda » (et pourquoi).
4. **Sorties** : `lot3/verdicts-5/<Écran>.md`, captures dans `lot3/preuve-5/`. Dis ce que tu as changé dans la base de la pile.

Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.
