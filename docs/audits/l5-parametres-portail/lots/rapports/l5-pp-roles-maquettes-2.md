# Rôles et connexion : éditeur, comparaison, refus, urgence, historique, et pages sans session
**Pour Notifications : `authentication.selectors.peut_se_connecter(compte)` (une personne), `peuvent_se_connecter(comptes)` (une liste).**

**Quatre questions au fondateur (rien n'est construit)**
1. Qui change le rôle « Directeur » et ses copies ? Un Administrateur peut aujourd'hui le réduire de 148 droits à 1, et un Directeur ne peut pas le rétablir. **Conseil : un Directeur seulement.**
2. Un bouton « Terminer maintenant » sur l'accès d'urgence ? **Conseil : oui.**
3. « Mot de passe oublié » accepte-t-il l'adresse e-mail ? **Conseil : oui, si elle est celle d'un seul compte.**
4. Le compte portail d'un client anonymisé garde son nom et reste ouvert. **Conseil : le fermer et l'effacer.**

Branche `l5-pp/roles-lot2`, `l5-pp/pr4-lots` fusionnée, aucune pull request, aucune migration, aucun droit élargi. Captures à 1440 (maquette à gauche) et 390 px : `captures-maquettes-roles-2/`, prises avant le 12. Aucun débordement. Éditeur, Mes droits et urgence n'ont pas de maquette propre : comparés à la maquette Rôle.
## 1. Écarts avec les maquettes
| N° | Écran | Écart | Suite |
|---|---|---|---|
| 1, 2 | Comparer | pas de case « Seulement les différences » ; rien sur ce qu'aucun des deux ne peut | corrigé : cochée au départ ; phrase calculée des droits |
| 3 | Comparer | « Donner ce rôle » absent | corrigé : gains et pertes lus avant, bouton au nom de la personne. Joué en vrai : rôle changé, journal écrit, notification reçue. Un refus du serveur reste à l'écran |
| 4 | Comparer | ce panneau est à droite dans la maquette | justifié : dessous, le tableau garde sa largeur et l'ordre du téléphone |
| 5 | Refus | une colonne, noms sans pastille, applications absentes | corrigé ; les 8 tuiles du technicien ouvertes une à une, sans refus |
| 6 | Refus | « Demander l'accès » ; « Les factures ne sont pas ouvertes » | pas fait : décision 11 ; titre commun à toutes les pages, le droit manquant est nommé dessous |
| 7 | Éditeur | rien ne disait en mots ce que donnent les cases | corrigé : « Voit, Fait, Ne fait jamais » suit chaque case |
| 8 | Éditeur | porteurs non nommés, « Lecture seule » effaçait les cases sans le dire, applications en capitales | corrigé |
| 9 | Mes droits | parlait de la personne à la troisième personne | corrigé : « Vous voyez », « Vous faites » |
| 10 | Urgence | ni fin ni auteur ; refus « MFA… break-glass » | corrigé : « Jusqu'au…, donné par… », et où activer la double vérification |
| 11 | Historique | « Compte actif : actif → désactivé », « terminé » redit | corrigé : « Accès au compte » ; les lignes déjà écrites gardent leur libellé |
| 12 | Rôle, Mes droits | titre vert peu lisible (4,39 pour 4,5) | corrigé |
| 13 | Historique | date en chiffres, pas « Aujourd'hui » | justifié : date exacte, à l'heure du Maroc, comme dans le fichier téléchargé |
| 14 | Tous | menu, recherche, onglets ; champs de 40 px | justifié : coquille de Paramètres et champs communs à l'ERP |
## 2. L'éditeur de rôle vu par un Directeur
Existe : partir d'un rôle, lire en mots ce qu'il permet, voir qui le porte, voir les gains et pertes de chacun avant d'enregistrer, être prévenu d'un rôle presque identique, supprimer avec un remplaçant.
- Manque : prévenir avant de retirer un droit utile à une tâche ouverte. **Conseil : oui, un avertissement sans blocage** ; chaque application doit servir ses dossiers ouverts (même besoin que TR-06).
- Manque : voir l'application comme un rôle (TR-63). **Conseil : plus tard, après les questions 1 et 2.**
## 3. Pages sans session
Connexion, oubli, invitation, double vérification : clavier, noms lus, manque et refus dits sous le champ et annoncés, cibles de 44 px, titre d'onglet propre à chaque page. Un essai par règle qu'un test peut juger ; taille, débordement et contraste mesurés au navigateur à 390 px, au zoom 200 % et au texte 200 % : aucun défaut, axe n'en trouve aucun.
## 4. `/outillage` et le compte sans rôle
- **Le routeur a raison** : sans « Voir les chantiers », on n'ouvre pas l'écran. Le serveur laisse encore lire un compte sans rôle ; c'est écrit dans APFS105 (« compte hérité inchangé ») et vaut pour chaque lecture gardée par `LectureDuModule` : pas changé ici.
- Corrigé à la source : ces comptes se créaient encore, et ils lisaient **prix d'achat et marges**. Retirer un rôle, ou créer un compte sans rôle, donne maintenant « Utilisateur », comme la revue des accès et l'annuaire ; la fiche n'offre plus de rôle vide.
- Chaque déploiement (`init_roles`) donne déjà un rôle aux anciens comptes internes sans rôle : il n'en reste plus après le prochain, et l'écart disparaît. La garde du serveur n'a pas à bouger.
## 5. Contrôles et reste
- Serveur : 1142 essais, outillage compris, 2 rouges connus de ce poste (`test_html_variant_lists_six_screens`, `test_makemigrations_roles_sans_changement`). Écran : 1152 réussis. Forme, style et gardes du serveur : verts.
- Deux essais de garde rouges ici, tenant au poste : `test_nightly_qa_scripts` demande PowerShell ; `test_feuille_neuve_jugee_par_les_tests_de_logique_pure` lit l'attribut `file` du rapport de node, que le Node 22.24 de ce poste n'écrit pas (cause trouvée). La CI tranche.
- Plus aucune tâche décidée au tri : TR-06 attend les autres applications ; TR-63 et la classe H attendent une décision ; TR-56 (F) et TR-78 (I) sont hors de ce lot.
