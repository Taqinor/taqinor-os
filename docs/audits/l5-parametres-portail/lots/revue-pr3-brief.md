# Revue en direct du lot assemblé « PR 3 » — brief commun des relecteurs

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

Tu UTILISES le produit à l'écran, comme une personne. Aucun fichier du produit modifié, aucune commande git qui change quoi que ce soit.

## Instrument
- Écran `http://127.0.0.1:5261`, API `http://127.0.0.1:8051` : pile locale `C:/dev/taqinor-pile-chl5`, code de la branche
  `l5-pp/pr3-lots` (dossier `C:/dev/taqinor-pile-chl5/code-2bfd14ea8`, lisible pour trouver une route). Données de
  démonstration, jamais la production.
- Connexion : `C:/dev/taqinor-pile-chl5/connexion-l5pp.mjs` (lis-le ; `ouvrir(compte, {width, height})`). Comptes `rev_directeur`,
  `rev_responsable`, `rev_commercial`, `rev_technicien`, `rev_adminventes`. N'ouvre JAMAIS `comptes.txt`, n'écris aucun mot de
  passe, ne change le mot de passe d'aucun compte `rev_*`. Une connexion refusée : UN seul nouvel essai.
- Tes scripts : `C:/Users/kasri/AppData/Local/Temp/claude/s/653987169228/scratchpad/revue-pr3-<ton-nom>/`.
- Ce qui a été construit : rapports des sessions dans `C:/dev/taqinor-pile-chl5/code-2bfd14ea8/docs/audits/l5-parametres-portail/lots/rapports/*.md`
  (lis ceux de TES modules : chaque ligne « fait » est un geste à rejouer). Décisions du fondateur et maquettes :
  `C:/dev/taqinor-os/.claude/worktrees/zen-panini-90baac/docs/audits/l5-parametres-portail/DECISIONS.md` et `maquettes/captures/*.png`.
- Tout objet d'essai que tu crées porte `essai-l5` dans son nom et est retiré ou remis en l'état à la fin.

## Méthode
Pour chaque tâche « faite » de tes modules qui se voit à l'écran : rejoue le geste à 1440 x 900 puis à 390 x 844, avec le rôle
concerné ET un rôle qui ne devrait pas pouvoir. Regarde : le geste marche, le refus est dit en français simple, rien de
technique ni de coupé au téléphone, les boutons se touchent au doigt, une suppression offre « Annuler » quand la tâche le dit,
une liste vide le dit. Mets une capture à côté de la maquette quand il y en a une et dis les écarts.

## Rapport
`C:/dev/taqinor-os/.claude/worktrees/zen-panini-90baac/docs/audits/l5-parametres-portail/revues/pr3/direct-<ton-nom>.md` et
`captures-<ton-nom>/*.png` à côté. Un constat par ligne : numéro, gravité (bloquant / à corriger / détail), tâche, rôle, taille,
geste, ce qui est vu, capture. Puis ce qui marche (une ligne par tâche rejouée), ce qui n'a pas pu être rejoué et pourquoi,
l'état laissé. Dernier message : 12 lignes au plus.
