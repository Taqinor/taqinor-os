# Revue en direct du lot assemblé « PR 5 » — brief commun des relecteurs

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

Tu UTILISES le produit à l'écran, comme une personne. Aucun fichier du produit modifié, aucune commande git qui change quoi que ce soit.

## Instrument
- Écran `http://127.0.0.1:5261`, API `http://127.0.0.1:8051` : pile locale `C:/dev/taqinor-pile-chl5`, code de la branche
  `l5-pp/pr5-lots` (dossier `C:/dev/taqinor-pile-chl5/code-969b76c9d`, lisible pour trouver une route). Données de
  démonstration, jamais la production.
- Connexion : `C:/dev/taqinor-pile-chl5/connexion-l5pp.mjs` (lis-le ; `ouvrir(compte, {width, height})`). Comptes `rev_directeur`,
  `rev_responsable`, `rev_commercial`, `rev_technicien`, `rev_adminventes`. N'ouvre JAMAIS `comptes.txt`, n'écris aucun mot de
  passe, ne change le mot de passe d'aucun compte `rev_*`. Une connexion refusée : UN seul nouvel essai.
- Tes scripts : `C:/Users/kasri/AppData/Local/Temp/claude/s/653987169228/scratchpad/revue-pr5-<ton-nom>/`.
- Ce qui a été construit : rapports des sessions dans `C:/dev/taqinor-pile-chl5/code-969b76c9d/docs/audits/l5-parametres-portail/lots/rapports/*.md`
  (lis ceux de TES modules : chaque ligne « fait » est un geste à rejouer). Décisions du fondateur et maquettes :
  `C:/dev/taqinor-os/.claude/worktrees/zen-panini-90baac/docs/audits/l5-parametres-portail/DECISIONS.md` et `maquettes/captures/*.png`.
- Tout objet d'essai que tu crées porte `essai-l5` dans son nom et est retiré ou remis en l'état à la fin.

## Méthode
Pour chaque tâche « faite » de tes modules qui se voit à l'écran : rejoue le geste à 1440 x 900 puis à 390 x 844, avec le rôle
concerné ET un rôle qui ne devrait pas pouvoir. Regarde : le geste marche, le refus est dit en français simple, rien de
technique ni de coupé au téléphone, les boutons se touchent au doigt, une suppression offre « Annuler » quand la tâche le dit,
une liste vide le dit. Mets une capture à côté de la maquette quand il y en a une et dis les écarts.

## Rapport
`C:/dev/taqinor-os/.claude/worktrees/zen-panini-90baac/docs/audits/l5-parametres-portail/revues/pr5/direct-<ton-nom>.md` et
`captures-<ton-nom>/*.png` à côté. Un constat par ligne : numéro, gravité (bloquant / à corriger / détail), tâche, rôle, taille,
geste, ce qui est vu, capture. Puis ce qui marche (une ligne par tâche rejouée), ce qui n'a pas pu être rejoué et pourquoi,
l'état laissé. Dernier message : 12 lignes au plus.

## Ce qui est NEUF dans la PR 5 (à rejouer en priorité ; le reste a déjà été rejoué sur la PR 4)
Plage : `origin/l5-pp/pr4-lots..origin/l5-pp/pr5-lots`. Dans le dossier du code, les rapports les plus récents de chaque
session (`lots/rapports/`) disent ce qui a changé depuis. Points sûrs :
- **Portail** : un lien client reçoit une page d'entrée légère (`client.html`). Sur CETTE pile (application bâtie) :
  ouvrir un lien de dossier et un lien de suivi (`C:/dev/taqinor-pile-chl5/liens.txt`) sans séance à 390 px, puis avec
  une séance de bureau ouverte ; un lien abîmé (morceau en trop) dit « Ce lien est incomplet » sans boucle ; une adresse
  de bureau ouverte sans séance mène à la connexion ; le réseau ne charge aucun morceau de l'application interne pour
  le client (onglet réseau). Parcours client complet, français puis arabe, à côté des maquettes.
- **Documents** : dépôt de plusieurs fichiers d'un coup (progression et refus dits par fichier, doublon signalé),
  recherche sans accents, par date, par numéro ; circuit de signature ; arbre au clavier.
- **Notifications** : la cloche montre le texte sous le titre ; écran d'administration (règle ajoutée deux fois refusée,
  annonce : destinataires et texte visibles, annonce supprimée retirée de la cloche, suivi des envois) ; six liens corrigés.
- **Rôles** : comparaison de rôles et don du second rôle depuis cet écran ; éditeur de rôle qui dit en mots ce que le rôle
  voit et fait ; compte sans rôle → « Utilisateur » ; pages de connexion au clavier et à 200 %.
- **Paramètres** : recherche de réglages, formulaires (bouton d'enregistrement seulement si modifié, refus sous le champ),
  journal sans valeur technique, demande « Équipe », ouverture en lecture seule.
- **Tâches** : agenda (étirer une tâche, la glisser vers « Toute la journée », au téléphone appui long puis toucher
  l'heure), tâche à cheval sur minuit, férié ; journée au téléphone ; tâches répétées.
