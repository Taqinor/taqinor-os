# Revue en direct — lot Rôles 2 « Connexion et mot de passe » (brief du relecteur)

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

Tu UTILISES le produit à l'écran, comme une personne. Aucun fichier du produit modifié, aucune commande git qui change quoi que ce soit.

## Instrument
- Écran `http://127.0.0.1:5261`, API `http://127.0.0.1:8051` : pile locale `C:/dev/taqinor-pile-chl5`, code de la PR 1831.
  Données de démonstration, jamais la production.
- Connexion : `C:/dev/taqinor-pile-chl5/connexion-l5pp.mjs` (lis-le ; `ouvrir(compte, {width, height})`). Comptes `rev_directeur`,
  `rev_responsable`, `rev_commercial`, `rev_technicien`, `rev_adminventes`. N'ouvre JAMAIS `comptes.txt`, n'écris aucun mot de
  passe nulle part. Une connexion refusée : UN seul nouvel essai. Tes scripts :
  `C:/Users/kasri/AppData/Local/Temp/claude/s/653987169228/scratchpad/revue-roles2/`.
- Les e-mails de la pile ne partent pas : le lien du mot de passe oublié se lit dans les journaux du conteneur
  (`docker logs chl5-django --since 2m`, ou `chl5-celery`). Ne JAMAIS changer le mot de passe d'un compte `rev_*` : pour
  aller au bout du parcours, crée comme Directeur un compte d'essai `essai-l5-mdp` (adresse inventée en `@exemple.test`),
  et désactive-le à la fin.
- Sorties : `docs/audits/l5-parametres-portail/revues/roles-lot2/constats.md` et `captures/*.png`, dans
  `C:/dev/taqinor-os/.claude/worktrees/zen-panini-90baac`.

## À rejouer (1440 x 900 puis 390 x 844)
1. Écran de connexion, sans compte : clavier seul (tabulation, Entrée), libellés reliés aux champs, mauvais mot de passe →
   l'erreur est sous le champ et dit quoi faire ; rien ne dit si le compte existe.
2. « Mot de passe oublié » : adresse connue (compte d'essai) et adresse inconnue → même écran, même message. Demandes
   répétées → l'écran dit la limite et quand réessayer. Ouvrir le lien : choisir un mot de passe (trop court refusé avec la
   règle dite), réussite → connexion avec le nouveau. Rouvrir le même lien → refusé, l'écran dit pourquoi et propose d'en
   renvoyer un sur place.
3. Changer son mot de passe depuis le menu du compte (compte d'essai seulement) : l'actuel est demandé, un mauvais est refusé.
4. `/register` (inscription fermée) et une adresse inconnue sans connexion → mènent à la connexion, sans page blanche.
5. Séance expirée au milieu d'une saisie (vider les jetons du navigateur dans une page ouverte, puis agir) : retour à la
   connexion, et après reconnexion la saisie est rendue.
6. Commercial et Admin Ventes : l'entrée de menu « Outillage » n'apparaît plus ; Technicien : elle reste et la page s'ouvre.
7. Textes : français simple, rien de technique, rien de coupé à 390 px, boutons touchables au doigt. Comparer la connexion et
   le mot de passe oublié aux maquettes `docs/audits/l5-parametres-portail/maquettes/captures/Roles-*.png` s'il y en a.

## Rapport (`constats.md`)
Un constat par ligne : numéro, gravité (bloquant / à corriger / détail), rôle, taille, geste, ce qui est vu, capture. Puis ce
qui marche (une ligne par point), ce qui n'a pas pu être rejoué et pourquoi, l'état laissé. Dernier message : 12 lignes au plus.
