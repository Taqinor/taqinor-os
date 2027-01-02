# Revue en direct — lot Rôles 1 « Couper un accès » (brief du relecteur)

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

Tu UTILISES le produit à l'écran, comme une personne. Tu ne modifies aucun fichier du produit, tu ne lances aucune
commande git qui change quoi que ce soit.

## Instrument
- Écran : `http://127.0.0.1:5261` ; API `http://127.0.0.1:8051`. Pile locale `C:/dev/taqinor-pile-chl5`, reconstruite sur
  la branche du lot (`origin/l5-pp/roles-lot1`). Données de démonstration, jamais la production.
- Connexion : `C:/dev/taqinor-pile-chl5/connexion.mjs` (`ouvrir('rev_directeur', {width, height})`) ; Playwright dans
  `C:/dev/taqinor-pile-chl5/nm2/node_modules`. Comptes : `rev_directeur`, `rev_responsable`, `rev_commercial`,
  `rev_technicien`, `rev_adminventes`. N'ouvre JAMAIS `comptes.txt`, n'écris aucun mot de passe nulle part.
  Une connexion refusée : UN seul nouvel essai, jamais une rafale.
- Sorties : `docs/audits/l5-parametres-portail/revues/roles-lot1/constats.md` et `captures/*.png` (dans CE dépôt,
  `C:/dev/taqinor-os/.claude/worktrees/zen-panini-90baac`).

## Ce qu'il faut rejouer (ordinateur 1440 x 900, puis téléphone 390 x 844)
1. Directeur, page de l'équipe (`/parametres/equipe` ou l'entrée « Utilisateurs » du menu) : sa propre ligne n'offre ni
   « Désactiver » ni « Supprimer » ; sa propre fiche : « Compte actif » est grisé et dit pourquoi.
2. Directeur : désactiver un autre compte de démonstration depuis la ligne → un premier clic n'écrit rien, la
   confirmation nomme la personne et dit l'effet ; « Annuler » ne change rien ; confirmer désactive et un message le dit.
   Puis RÉACTIVER ce compte (remettre l'état d'origine).
3. Même geste depuis la fiche (« Compte actif » éteint puis « Enregistrer »), et depuis la sélection de plusieurs lignes.
4. Séances : ouvrir une seconde fenêtre connectée en `rev_technicien` ; depuis le Directeur, désactiver ce compte ; dans
   la fenêtre du technicien, recharger : il doit être renvoyé à la connexion. Réactiver le compte : l'ancienne fenêtre
   ne doit PAS se rouvrir seule ; une connexion neuve marche. (Remettre le compte actif à la fin.)
5. Commercial responsable : page des rôles, un rôle personnalisé plus large que le sien (en créer un comme Directeur
   si aucun n'existe, nommé `essai-l5-revue`, sans personne) : il ne peut ni le réduire ni le supprimer, et l'écran dit
   la raison en français simple. Supprimer le rôle d'essai à la fin, comme Directeur.
6. Textes : tout en français simple, aucun mot technique, aucun texte coupé au téléphone, la confirmation tient à
   390 px et ses deux boutons se touchent au doigt.
7. Maquette : mettre la capture de la confirmation à côté de `docs/audits/l5-parametres-portail/maquettes/captures/Roles-Equipe.png`
   et dire les écarts (le reste de cet écran est un lot ultérieur : ne juger que le panneau de désactivation).

## Rapport (`constats.md`)
Un constat par ligne : numéro, gravité (bloquant / à corriger / détail), rôle, taille d'écran, ce que tu as fait, ce que
tu as vu, la capture. Puis ce qui marche (une ligne par point ci-dessus), puis ce que tu n'as pas pu rejouer et pourquoi.
Puis l'état laissé (comptes et rôle d'essai remis comme avant : oui / non). Dernier message : 12 lignes au plus.
