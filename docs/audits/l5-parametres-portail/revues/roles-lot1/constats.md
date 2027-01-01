# Revue en direct, lot Rôles 1 « Couper un accès »

Instrument `http://127.0.0.1:5261` (commit annoncé c26d6a921). Captures dans `captures/`.
Pages réelles : `/admin/users` (« Utilisateurs ») et `/admin/roles`.

## Constats
1. **à corriger** | Directeur | 1440 et 390 | Refus de suppression : sur `/admin/roles`, rôle plus large que le sien, ⋮ puis « Supprimer » puis confirmer (rôle vu : Responsable, puis Commercial responsable, pas le Directeur). Vu : toute la liste des rôles disparaît, remplacée par « Rôles indisponibles » + le message répété trois fois (bandeau, bloc central, bulle) ; il faut « Réessayer » (qui ramène la liste, rôle intact). On croit la page en panne. Attendu : la liste reste, un seul message. Rejoué 2 fois. Captures `rr-suppr-apres`, `rr2-suppr-rejeu`, `rr3-apres-reessayer`, `cr02-suppr`, `t-rr-suppr-apres`.
2. **à corriger** | Responsable, Commercial responsable | 1440 | Même rôle : ⋮ offre « Supprimer », « Modifier » ouvre un formulaire entièrement actif ; on décoche des droits, le compteur passe à 27 « Modifié », et le refus n'arrive qu'après « Mettre à jour ». Attendu : la raison dite d'entrée, gestes grisés (comme « Compte actif » sur sa propre fiche). Captures `rr-fiche`, `rr-menu`, `rr-apres-enregistrer`.
3. **à corriger** | Directeur | 1440 et 390 | La liste et la fiche ne montrent que l'identifiant (`demo_tech2`) ; la confirmation et le message de succès parlent de « Hamza Ouazzani », nom visible nulle part sur l'écran de départ. À plusieurs, la confirmation aligne « Responsable, Commercial, Adminventes, Admin ». On ne peut pas vérifier qu'on coupe la bonne personne. Attendu : le nom dans la liste, ou « Hamza Ouazzani (demo_tech2) » dans la confirmation. Captures `d05-confirmation`, `d15-tout-confirmation`.
4. **à corriger** | Directeur | 390 | Cocher deux comptes : la barre « Activer / Désactiver » est entièrement cachée sous la barre de navigation du bas (y=779, les trois boutons recouverts, même en fin de page). Désactiver plusieurs comptes est impossible au téléphone. Probablement un défaut commun aux listes (non vérifié ailleurs). Captures `t-d08-selection`, `t-d10-selection-bas`.
5. **à corriger** | Directeur | 1440 | « Tout sélectionner » : la barre dit « 21 sélectionnés », la confirmation « Désactiver 18 comptes ? », sans dire qui est écarté ni pourquoi (soi-même, propriétaire protégé, compte déjà inactif). Captures `d14-tout-selectionne`, `d15-tout-confirmation`.
6. **détail** | Directeur | 1440 | « Activer » ne dit rien (aucun message, pour un compte réactivé seul) ; juste après une désactivation, la bulle « … est désactivé » reste à l'écran alors que la ligne est redevenue « Actif ». Captures `d19-apres-activer`, `d14-tout-selectionne` (bulle restée).
7. **détail** | Directeur | 390 | Interrupteur « Compte actif » déformé (ovale vertical) et cases à cocher des cartes en hauts rectangles vides, qu'on ne reconnaît pas comme des cases. Captures `t-d04-fiche-soi`, `t-d01-equipe`. (Sans doute antérieur au lot.)

## Écarts avec la maquette (panneau de désactivation seul ; `m01-maquette-vs-reel`)
- Fenêtre centrée au lieu du panneau à droite ; pas d'avatar ni de rôle sous le nom.
- Titre « Désactiver le compte d'Hamza Ouazzani ? » au lieu de « Désactiver Karim ? ».
- Un paragraphe au lieu des trois points ; « Vous pouvez le réactiver… Rien ne se rouvre seul » manque, ainsi que le nombre d'appareils.
- Absents : « Il lui reste 5 dossiers en cours / Les confier à », « Motif, si vous voulez » (à confirmer : prévus à un lot ultérieur ?).
- Boutons « Désactiver » (rouge) / « Annuler » au lieu de « Désactiver Karim » (or) / « Garder son compte ».

## Ce qui marche
1. Sa propre ligne : ni « Désactiver » ni « Supprimer » (menu : « Modifier » seul) ; sa fiche : « Compte actif » grisé avec la raison en clair, aux deux tailles (`d02`, `d03`, `t-d04`).
2. Depuis la ligne : le premier clic n'écrit rien (aucune requête avant confirmation), la confirmation nomme et dit l'effet, « Annuler » a le focus et ne change rien, confirmer désactive avec un message (`d05`, `d07`) ; réactivation possible.
3. Depuis la fiche : même confirmation, « Annuler » n'écrit rien et laisse la fiche ouverte (`d11`). Depuis la sélection à l'ordinateur : confirmation puis « 2 comptes sont désactivés. » (`d17`, `d18`).
4. Séances : la fenêtre du technicien rechargée part à la connexion ; après réactivation elle ne se rouvre pas seule ; une connexion neuve marche (`s02`, `s03`, `s04`).
5. Rôle plus large : le serveur refuse modification et suppression (403) avec une phrase en français simple, pour Responsable et pour Commercial responsable ; le Directeur supprime le rôle. (Présentation : constats 1 et 2.)
6. Confirmation à 390 px : tient dans l'écran, sans débordement ni texte coupé, deux boutons empilés 316 x 44 px (`t-d05`).

## Pas rejoué / à vérifier
- Ce que voit un compte désactivé qui tente de se connecter (message de la page de connexion) : non essayé.
- Séance du technicien sans rechargement (application laissée ouverte) : non essayé, seul le rechargement l'est.
- La confirmation depuis la fiche et la sélection multiple n'ont pas été confirmées au téléphone (fiche : non essayée ; sélection : impossible, constat 4).
- Hors lot, à vérifier : le formulaire de rôle affiche sous « Autres » des codes techniques (`visites_voir`, `adsengine_view`…) : lus dans le texte de la page, pas regardés en capture.
- Aucun compte « Commercial responsable » n'existait : `rev_commercial` a reçu ce rôle le temps de l'essai, puis a été remis « Commercial ».

## État laissé
Comptes remis comme avant : **oui** (liste relue à la fin : tous actifs sauf `essai-l5-etape0`, inactif dès le départ ; rôles inchangés). Rôle d'essai `essai-l5-revue` supprimé : **oui**. Effet non réversible : les séances de `rev_technicien`, `demo_tech2`, `rev_karim3` ont été fermées par les désactivations.
