# Rôles et connexion — complément aux exigences (tours 5 à 7)

Complète `roles-exigences-brouillon.md` (R-01 à R-84) avec les neuf fichiers `roles-T5-*`, `roles-T6-*`, `roles-T7-*`.
Aucune page n'a été rouverte pour l'écrire et ces points n'ont pas été recontrôlés : chaque identifiant renvoie au fichier
de lane (T5F/T5S/T5V : tour 5 fonctions, facilité-beauté, voix ; idem T6 et T7). Les points « (résumé) » (T5F-42, T6F-43)
ne fondent rien. Les pages d'éditeur disent une offre, pas un usage. L'écran existant de TAQINOR OS n'a pas été examiné.

## Ce que les tours 5 à 7 ajoutent, par axe

### FONCTIONS

**Nouveau**
- Sort des rôles existants quand le logiciel gagne un droit. Trois comportements lus : le droit s'active tout seul
  (T6F-1, T6F-35, T7F-6, T7F-8, T7F-10), il n'arrive jamais aux rôles créés (T6F-37, T6F-38, T6F-39), il arrive éteint avec
  sa liste (T7F-1). Quand un droit est découpé, chacun garde son accès (T7F-2, T7F-3, T7F-5). Des utilisateurs veulent
  être prévenus et que le droit reste éteint (T6F-35, T6F-36). Une mise à jour qui remet un droit retiré : un auteur (T7F-9).
- Séparer « supprimer » de « modifier » : environ 25 auteurs, 4 fils (T6V-1, T6V-5, T6V-6, T6V-8), repris par T7V-10 et T7V-11.
- Demande d'accès depuis le produit (T6F-5, T6F-34, T7F-11, T7F-12, T7F-14) et sa nuisance (T7F-15, T7F-16, T7F-17,
  T7F-18, T7F-19).
- Connexion bornée par adresse IP ou horaires (T6F-26, T6F-27, T6F-28, T6F-29, T6F-30, T6S-9, T7F-20) avec ses risques.
- Partir des combinaisons de droits réellement utilisées pour bâtir les rôles (T7V-19, T7V-20 : un seul produit).
- Pouvoir d'administration retourné contre des collègues (T5V-10, T5V-11, T5V-12, T5V-13) : établi, hors petites équipes vérifiées.
- Détails d'un ou deux éditeurs : déblocage ponctuel par le PIN d'un collègue (T5F-2), droit indirect (T5F-22), rôle écrit en
  enregistrant ses gestes (T5F-23), avis quand un rôle copié change (T5F-24), comptes système masqués (T5F-14), fiche du
  salarié distincte de l'accès (T5F-19, T5F-20), invitation différée (T6F-3, T6F-16).

**Ce qui renforce le brouillon** : peu de rôles prêts (T5F-1, T5F-29, T5F-30, T6F-2) ; invitation avec état (T5F-6, T6F-3,
T6F-5, T6F-16, T7F-29) ; désactiver plutôt que supprimer (T5F-27, T5F-33) ; coûts et montants à part (T5F-3, T5F-41,
T7F-30, T7V-9) ; rôles à la place de cases, aimés (T7V-18, auditoire d'éditeur et grandes organisations).

**Ce qui contredit ou restreint**
- « Droits uniquement additifs » : exclusions qui l'emportent chez Business Central (T5F-25).
- « Pas plus fort que soi » n'est pas symétrique chez Grafana : retirer un droit qu'on n'a pas est permis (T6F-40).
- « Rôle porté non supprimable » : OpenProject avertit avec les noms mais laisse supprimer (T5S-3) ; Zammad désactive (T5S-21).
- « Rôle proposé le plus limité » : Mautic donne Administrateur par défaut (T5S-25).
- Exceptions par personne : les administrateurs interrogés par Bauer et al. n'en veulent pas (T5S-10, étude de 2009).
- « Droits fins hors du téléphone » : réglages par personne vus sur téléphone (T6S-21, T6S-23, T6S-24).

### FACILITÉ et sécurité

**Nouveau**
- Ne pas désactiver le bouton de connexion (T5S-7, un seul système de design).
- Écran de code : dire où le code est parti (masqué), permettre de corriger, renvoi avec délai (T6S-13, T6S-14, T6S-15,
  T6S-16, T6S-18). Ne vaut que pour un code envoyé, pas pour un code d'application.
- Mesures : des refus qui disent ce qui manque font passer les correctifs peu sûrs de 27 à 1 (T6S-7) ; voir les droits près
  de l'objet aide à repérer les erreurs, un résumé relégué sur le côté n'apporte rien (T6S-1, T6S-2) ; une vue du résultat est
  plus juste qu'une liste d'opérations (T6S-4, T6S-5). Études sur fichiers, photos et ACL, pas sur un ERP.
- Jauge de mot de passe : les jauges courantes n'augmentent pas significativement la résistance (T5S-12).
- Motif écrit au changement d'un droit et envoi des changements aux abonnés (T5S-8, T5S-9 : propositions d'étude).
- Voir ses propres droits (T5S-2), compteur par domaine (T5S-1, T5S-4, T7S-21), retour au défaut visible seulement en cas
  d'écart (T5S-5).
- Connexion mobile de terrain qui échoue : boucle, second facteur refusé, mise à jour (T5V-1, T5V-2, T5V-3, T5V-4, T5V-7).
- Part des salariés qui voient du partage de mots de passe supérieure à celle des patrons (T7V-3, sondage commandé).

**Ce qui renforce** : 2FA imposable, codes de secours, réinitialisation par un administrateur (T5F-8, T5F-15, T5F-36,
T5F-39, T6F-7) ; vérifier l'identité avant réinitialisation (T6F-31) ; compte individuel (T6S-8, T7V-23) ; deux
administrateurs (T6F-31, T6V-21) ; re-identification avant un geste lourd (T6F-9).

**Ce qui contredit ou restreint**
- Verrouillage : le Centre canadien conseille 3 à 5 essais et déblocage par l'administration (T6S-10).
- Mot de passe fixé par l'administrateur : permis chez OpenProject (T5F-28) et SimplyBook (T6F-32), refusé chez Help Scout (T5F-7).
- Composition imposée encore en usage (Skello, T5F-18).
- Clé d'accès : FIDO2 absent de l'application mobile chez Retool (T6F-7) ; les recommandations FIDO visent le grand public (T6S-20).
- Identifiant commun défendu par des praticiens (T5V-20, T5V-21) ; le partage sert aussi à se dépanner et à voir le travail
  des autres (T7V-6, T7V-7) ; donner admin à tous défendu par un auteur (T7V-14), contredit dans le même fil (T7V-15).
- Restreindre la suppression renvoie chaque erreur à l'administrateur (T6V-7, un auteur).

### BEAUTÉ

C'est l'axe le plus enrichi : le brouillon n'avait presque rien. Tout reste un jugement à l'œil, sans mesure d'utilisateurs ;
les mesures en px sur capture sont des estimations.

**Écrans de référence réellement vus (« capture vue »)**
- Connexion ou session : Cloudflare avant et après (T7S-1, T7S-2), AWS avant, après et sessions (T7S-3, T7S-4, T7S-5),
  CIBTP & Moi sur téléphone en français (T7S-7, T7S-8, T7S-9), Login.gov (T7S-10, charte T7S-11), Evervault (T7S-12), Dust
  (T7S-13), Popwork (T7S-14), Unkey (T7S-15), Huly (T7S-16), WorkOS (T7S-17, partielle) ; au tour 5 OpenProject, Help Scout,
  Clockify, Hubstaff, SuiteCRM, SuperOffice (T5S-13), Nextcloud (table « Écrans de référence vus » de T5S) ; au tour 6
  Clockify iPhone, GeoPard, Mbrella, Slack et Profound (saisie du code), Apple, Android (écrans 1 à 8 et 11 à 13 de T6S).
- Membres, rôles, droits, profil : Cloudflare Members (T7S-18), Netlify (T7S-19), HighLevel (T7S-20, T7S-21, T7S-22), Rize
  (T7S-23, T7S-24), Langdock (T7S-25), Mercury (T7S-26), « Moss » (T7S-27), Dust (T7S-28), « Prelude » (T7S-29), Inco
  (T7S-30), TeamViewer (T7S-31) ; au tour 5 OpenProject (T5S-1, T5S-3), Mautic (T5S-4), Help Scout (T5S-6), Metabase (T5S-18,
  T5S-19), Kommo (T5S-22), EspoCRM, Redmine, Snipe-IT (table T5S) ; au tour 6 Telegram (T6S-21, T6S-22).

**Écrans jugés les plus soignés par la lane T7** : connexion, Login.gov, Evervault, Dust, Cloudflare après, AWS après ; rôles
et membres, Mercury, Langdock, Rize (panneau), Prelude, Cloudflare Members.

**Traits récurrents, connexion**
1. Une seule colonne étroite centrée, en carte ou sans carte.
2. Au-dessus du formulaire : un logo, un titre court, au plus une phrase ; ni photo ni illustration (au mieux dégradé ou aplat).
3. Un seul bouton plein, pleine largeur, les autres à contour (contre-exemples : Popwork, Unkey).
4. Environ 3 tailles de texte et 2 graisses ; champs et boutons hauts ; écart entre blocs nettement plus grand qu'entre
   libellé et champ.
5. Une couleur d'accent, sur le bouton et les liens.
6. Aucun état d'erreur vu sur les 29 écrans du tour 7 ; seulement des règles écrites (T7S-35).
7. Clair par défaut ; les écrans sombres vus sont plus décoratifs et leurs gris moins lisibles.

**Traits récurrents, membres et rôles**
1. Titre grand, une phrase, un seul bouton d'action ; recherche ou filtres dans la même zone.
2. Rangées à deux niveaux (nom fort, détail gris), filets horizontaux seuls ; la grille complète avec icônes répétées paraît
   la plus chargée.
3. Rôle en texte ou liste déroulante ; la pastille sert à l'état ou à signaler l'administrateur.
4. Le sensible est dit en mots (« Always has every permission », « No access to bank accounts », « Included with the Admin role »).
5. Groupes annoncés par un surtitre ou un titre et une phrase ; cartes repliables avec compteur.
6. Actions en pied de panneau, action destructrice à l'écart en rouge (le caractère collant ne se vérifie pas sur image fixe).

**Mots d'ambiance (fichier T7)** : calme (Evervault, Dust, Login.gov) ; net (AWS après, Cloudflare après) ; rassurant (Mercury,
Langdock, Login.gov) ; rangé (Mercury, Cloudflare Members, Rize) ; chaleureux à doser (CIBTP, Popwork) ; le cinématographique
(Huly, Unkey) convient mal à un outil utilisé toute la journée.

**Chiffres des systèmes de design**
- Carbon (T7S-32) : en-tête de colonne 14 px gras 600, rangée 14 px 400, titre 20 px 400 ; rangées de 24, 32, 40, 48, 64 px ;
  la très grande hauteur seulement pour des données sur deux lignes.
- Cloudscape (T7S-33) : confortable par défaut ; compact pour les vues chargées, jamais appliqué en entier aux alertes et
  messages de validation.
- Atlassian (T7S-34) : corps 14/20, grand 16/24, petit 12/16 avec parcimonie ; titres de 12 à 32 px en gras ; graisse
  moyenne à côté des icônes.

**Ce qui contredit** : Huly, Unkey et WorkOS misent sur le sombre et le décor (contre-argument du fichier T7) ; interrupteurs
suivis d'« Enregistrer » chez trois éditeurs (T6S-24, T7S-21, T7S-23), contre la règle reprise en R-63.

## Exigences existantes : preuves ajoutées ou contredites

Les R-id absents du tableau ne reçoivent rien de neuf.

| R-id | ids T5–T7 qui appuient | ids qui contredisent ou restreignent | effet sur la proposition |
|---|---|---|---|
| R-01 | T7S-2, T7S-4, T7S-10, T7S-12, T7S-13, T6S-19 | T7S-14, T7S-15 | reformuler : « L'écran de connexion tient en une colonne étroite (carte ou non), logo, titre court, une méthode mise en avant avec le seul bouton plein, les autres à contour ; erreurs sous le champ, sans saut. » |
| R-02 | T6S-16, T6S-17 | — | inchangée |
| R-03 | T7S-10 | — | inchangée |
| R-05 | T5S-12 | T5F-18, T5S-13 | inchangée ; ne pas ajouter de jauge en couleur seule |
| R-06 | — | T5F-37 | inchangée (GLPI offre encore l'expiration) |
| R-07 | — | T5S-13 | inchangée (rejetée) |
| R-10 | T5F-6, T5F-28, T6S-10 | — | renforcer : alerte sur la ligne de la personne et bouton de déblocage |
| R-11 | T5F-18, T6S-15 | — | reformuler, ajouter : « Les renvois sont limités en nombre et la limite est dite. » |
| R-12 | T5S-24, T5S-25, T5F-19 | — | reformuler, ajouter : « Seul le dernier lien envoyé vaut, et le message le dit. » |
| R-13 | T5F-7, T6F-6, T6F-33 | T5F-28, T6F-32, T5S-14 | inchangée ; l'usage diverge |
| R-14 | T6F-6, T6F-11, T5F-8 | T6F-12 | renforcer ; voir R-101 pour le lien copiable |
| R-15 | T5F-7, T5F-18, T6F-16, T6F-33 | T6F-32, T5F-28 | inchangée |
| R-16 | T5F-6, T6F-3, T6F-5, T6F-16, T7F-29, T5F-19, T5F-35, T5F-28 | — | renforcer |
| R-17 | T6F-2, T5S-23 | T5S-25 | inchangée |
| R-18 | T6S-8, T7V-23, T7V-6, T7V-7, T5F-30 | T5V-20, T5V-21 | renforcer le besoin ; le partage répond aussi à « voir le travail d'un absent », à traiter par un droit et non par le mot de passe |
| R-19 | T6S-16, T6S-17, T6S-15 | — | renforcer : champ unique, clavier numérique, remplissage automatique, saisie non effacée |
| R-20 | T6F-31 | — | inchangée |
| R-21 | T5F-15, T6F-7, T5F-36 | T5F-31 | renforcer ; Zammad bloque le travail jusqu'à l'enrôlement, Crisp n'impose qu'une fois tous enrôlés |
| R-22 | T5F-8, T5F-15, T5F-39 | — | renforcer |
| R-23 | T5F-8, T5F-36, T5F-39, T6F-31, T5V-22 | — | reformuler : « … après vérification que la personne qui demande est bien le titulaire (consigne affichée) … » |
| R-24 | T5F-31, T7S-18 | — | renforcer |
| R-26 | T5F-7, T7S-5, T5F-13 | — | reformuler, ajouter : « Changer son mot de passe coupe les autres sessions. » |
| R-27 | T5F-7, T5F-38 | — | inchangée |
| R-29 | T7F-25 | — | inchangée |
| R-30 | T5V-1, T5V-2 | — | renforcer : le vérifier aussi sur l'application mobile |
| R-31 | T6F-9, T5F-38 | — | renforcer (quatre produits avec ceux du brouillon) ; peut passer « retenue » |
| R-32 | T6S-19 | T6F-7, T6S-20, T5V-6 | affaiblir, reformuler : « … une clé d'accès, seulement si elle marche aussi sur l'application mobile ; le mot de passe reste en secours. » |
| R-34 | T5F-6, T6F-16, T7S-18, T7S-19, T7S-26 | — | renforcer |
| R-35 | T7S-19 | — | inchangée (filtres écrits en clair) |
| R-36 | T5F-33 | T5F-9 | renforcer |
| R-37 | T5F-27, T5F-33 | T5F-13 | renforcer : couper aussi les jetons |
| R-38 | T5F-13 | — | inchangée |
| R-39 | T5F-17, T5F-27, T5F-33, T7S-26 | — | renforcer : les personnes retirées restent listées, estompées |
| R-40 | T5F-20, T6F-32 | — | inchangée |
| R-41 | T6S-11, T7F-13 | — | inchangée |
| R-43 | T5F-29, T7S-25, T7S-26, T7S-29, T7V-18, T7V-23 | — | reformuler, ajouter : « La phrase dit aussi ce que le rôle ne donne pas. » |
| R-44 | T6F-2, T7S-25 | — | renforcer : ajouter la date de dernière modification du rôle |
| R-45 | T6F-2, T5S-21 | — | reformuler : « … se désactive (réversible) ou se supprime … » |
| R-46 | T7V-19 | — | inchangée |
| R-47 | T6F-24, T7V-13, T7V-22 | — | renforcer |
| R-48 | T6F-2 | T5S-3, T5S-21 | inchangée ; désactiver est l'autre voie |
| R-49 | T5S-3, T6F-24 | — | renforcer |
| R-50 | T7S-25, T5F-10, T5F-24 | — | renforcer : dire « ce rôle a toujours tous les droits » en mots |
| R-51 | T6F-2, T5F-21, T7S-21 | — | renforcer |
| R-53 | T7S-23, T7V-20, T5F-5 | T5S-10 | inchangée (à trancher) ; si retenue, chaque interrupteur dit « inclus dans le rôle » |
| R-54 | — | T5F-34 | inchangée (rejetée) |
| R-55 | T6F-1, T5F-21, T5S-18, T6S-3 | T5S-22, T6S-4 | reformuler, ajouter : « Le niveau est un mot, jamais seulement une couleur, une icône ou un cran. » La grille dépliable gagne sur certaines tâches (T6S-4) : « matrice contre liste » reste non tranché |
| R-56 | T5S-1, T5S-4, T7S-21 | — | renforcer (voir R-90) |
| R-57 | T5F-22 | — | inchangée |
| R-58 | T6S-1 | — | inchangée (rejetée) |
| R-59 | T5F-3, T5F-41, T7F-30, T7V-9 | — | renforcer |
| R-60 | T7F-30 | — | reformuler, ajouter : « Ce qui ne peut pas être restreint est écrit. » |
| R-61 | T5F-11, T5S-15, T7S-23, T7S-25, T7S-26 | — | reformuler : « … portent une marque visible et une phrase qui dit le risque (ex. changer l'adresse d'un compte permet d'en prendre le contrôle). » |
| R-62 | T6F-24, T6F-9 | — | renforcer |
| R-63 | — | T6S-24, T7S-21, T7S-23 | inchangée (guides), pratique contraire chez trois éditeurs : à trancher sur la maquette |
| R-64 | T6F-17, T6V-24 | — | renforcer |
| R-65 | T6F-6, T6F-17, T6S-4, T6S-5, T5S-11 | — | renforcer |
| R-66 | T6S-7, T6F-22, T7F-14 | — | renforcer : le refus nomme le droit manquant, pas seulement la personne à contacter |
| R-67 | T5S-20, T5S-19, T6F-8 | — | inchangée ; jamais d'icône de verrou sans phrase |
| R-69 | T5S-9, T7F-8 | — | renforcer |
| R-70 | T6S-11, T6S-12, T7F-6 | — | renforcer |
| R-71 | T5F-6 | — | inchangée |
| R-72 | T5F-37 | — | inchangée |
| R-73 | T6F-31, T6V-21, T6F-29, T5V-22 | T7V-11 | renforcer (T7V-11 : « 1 à 2 » administrateurs, à ne pas dépasser sans raison) |
| R-74 | T6F-25, T6F-19, T6S-23, T6F-32, T5F-1, T5F-12 | — | renforcer |
| R-75 | T5F-12 | — | inchangée |
| R-76 | T5F-12, T6F-4 | T6F-40 | inchangée ; retrait sans détenir le droit : à ne pas copier sans décision (un seul éditeur) |
| R-78 | T6S-23, T6S-24, T6S-21 | — | renforcer, reformuler : « Au téléphone on invite, suspend, déconnecte une personne et change son rôle ; la composition des rôles peut rester au bureau. » |
| R-79 | T7S-14, T7S-16, T7S-9 | — | reformuler, ajouter : « Aucun texte utile en gris très pâle. » |
| R-80 | T7S-35, T7S-36 | — | renforcer : un envoi de code ou de courriel qui échoue est signalé ; une seule raison par message |
| R-81 | T7S-31 | — | renforcer |
| R-82 | T7S-5 | — | inchangée |
| R-83 | T7S-18, T7S-25, T7S-26 | T7S-20 | renforcer (voir R-103) |
| R-84 | — | T6F-14 | inchangée (rejetée) ; un lien permanent connecte quiconque le détient |

## Exigences nouvelles

| id | axe | preuve | référence nommée | exigence observable | « fait quand » | proposition et raison |
|---|---|---|---|---|---|---|
| R-85 | F | T6F-35, T6F-36, T6F-37, T6F-38, T6F-39, T7F-1, T7F-6, T7F-8 | Sage Intacct | Quand le logiciel gagne un droit, l'éditeur de rôles le signale à l'administrateur et dit quels rôles le reçoivent ; un rôle créé par la société ne le reçoit pas tout seul. | Après mise à jour, la liste « nouveaux droits » montre chacun avec ses rôles (zéro compris) ; aucun rôle personnalisé n'a changé. | retenue : plus de trois sources, deux sens d'échec (activé en silence, jamais arrivé) ; aucun avis dans l'écran n'a été vu chez un produit lu, la forme est à dessiner. |
| R-86 | F | T7F-2, T7F-3, T7F-5, T7F-4 | Xero | Quand un droit est découpé ou des rôles renommés, chacun garde exactement son accès, et l'écran le dit. | Comparaison des droits effectifs avant et après mise à jour : identique pour chaque compte. | retenue : trois éditeurs. |
| R-87 | F | T7F-4, T7F-27, T7V-22, T7S-6 | Xero, Float | Une réorganisation des rôles (dont la réduction des 33) est annoncée aux personnes : « votre accès est inchangé » ou la liste de ce qui change. | Chaque compte touché voit le message à la connexion suivante. | retenue : trois annonces d'éditeur et une plainte de surprise. |
| R-88 | F | T7F-9, T6F-35 | Odoo (forum) | Une mise à jour ne remet jamais un droit que l'administrateur a retiré d'un rôle à lui. | Après déploiement, un droit retiré d'un rôle personnalisé reste retiré. | différenciante : un seul auteur pour la réécriture ; les rôles système restent réappliqués (décision du 19/11/2026), ce que R-50 montre. |
| R-89 | F | T7V-19, T7V-20 | Confluence | Un écran de regroupement part des combinaisons de droits réellement utilisées, classées par nombre de personnes, propose le rôle le plus proche et marque « sur mesure » le reste. | Les 33 rôles apparaissent groupés par droits identiques ou proches, avec porteurs ; rien ne change sans validation. | différenciante : un seul produit (anecdote), mais touche directement 33 rôles pour 9 comptes ; se combine avec R-46, R-47, R-52. |
| R-90 | B | T5S-1, T5S-4, T7S-21, T7S-25 | Mautic, HighLevel | Chaque domaine de droits affiche un compteur « accordés / total » sur son en-tête replié. | Cocher un droit met le compteur à jour ; un domaine à zéro se voit sans l'ouvrir. | retenue : trois produits comptent par domaine (Langdock compte par rôle). |
| R-91 | S | T5S-2 | OpenProject | Chacun voit ses propres droits, en mots, depuis « mon compte ». | Un compte sans droit d'administration ouvre la liste de ce qu'il peut faire. | différenciante : une source (anecdote) ; réutilise l'écran de R-65 en lecture seule. |
| R-92 | S | T5S-5, T5F-5 | Help Scout | « Revenir aux droits d'origine » n'apparaît que si le rôle diffère de son modèle. | Rôle intact : pas de lien ; un droit changé : le lien apparaît et liste les écarts. | différenciante : un seul produit. |
| R-93 | B | T5S-6, T7S-21, T7S-23 | Help Scout, Rize | « Enregistrer » et « Annuler » restent en pied de l'éditeur, inactifs tant que rien n'a changé ; l'action destructrice est à l'écart. | Sur un long rôle, les deux boutons sont atteignables sans remonter ; sans changement, Enregistrer est inactif. | retenue : trois captures ; le caractère collant n'est dit que pour Help Scout. |
| R-94 | S | T5S-7, T7S-15 | USWDS | Le bouton de connexion n'est jamais désactivé ; un envoi incomplet dit ce qui manque. | Formulaire vide, clic : message sous le champ, bouton jamais grisé. | différenciante : une seule recommandation (anecdote) ; coût nul. |
| R-95 | S | T6S-13, T6S-14, T6S-15, T6S-16, T6S-18 | GOV.UK, Visa | Quand un code est envoyé, l'écran dit où (adresse ou numéro masqué), permet de corriger la destination ou de choisir une autre voie, renvoie avec un délai et annonce la durée de validité. | Écran de code : destination partiellement masquée, lien de renvoi, durée écrite. | retenue : quatre sources écrites et des captures ; ne vise pas le code d'une application d'authentification. Le numéro ne se révèle pas quand l'écran l'interdit (T6S-14). |
| R-96 | F | T6V-1, T6V-5, T6V-6, T6V-8, T7V-10, T7V-11 | Sage 200, Asana (forums) | Le droit de supprimer est distinct du droit de modifier, et n'est donné par aucun niveau « modification ». | Un rôle qui crée et modifie devis, leads ou factures ne peut rien supprimer sans la case de suppression. | retenue : environ 25 auteurs ; cohérent avec D-ASEC-50. Prévoir que l'erreur remonte à l'administrateur (T6V-7). |
| R-97 | F | T6F-34, T6F-5, T7F-11, T7F-12, T7F-14, T6S-6 | Google Play Console, Datadog | Depuis l'écran de refus, la personne peut demander le droit, avec un motif, à une seule personne désignée ; la fonction se coupe ; pas d'approbation automatique. | La demande arrive à une personne, qui accorde ou refuse ; tracée ; interrupteur pour désactiver. | différenciante : offre d'outils de structures plus grandes et nuisance rapportée (T7F-15, T7F-16, T7F-17, T7F-18, T7F-19) ; à 9 comptes R-66 suffit au socle. |
| R-98 | S | T6F-26, T6F-27, T6F-28, T6F-29, T6F-30, T6S-9, T7F-20, T7F-21, T7F-23, T7F-24, T7F-25 | Pipedrive, Atlassian, PracticePanther | Connexion limitée à des adresses IP ou à des heures. | Sans objet tant que rejetée. | rejetée : équipe au téléphone et sur chantier ; risques écrits de s'enfermer (T7F-21, T7F-23), de bloquer le téléphone (T6F-26), de perdre la saisie (T7F-25) ; le mobile n'est même pas couvert chez Pipedrive (T7F-20) ; aucune petite équipe témoin. Si demandé : exempter un administrateur et avertir avant d'activer. |
| R-99 | F | T5S-8 | Bauer et al. (étude 2009) | Un changement de droits accepte un motif court, visible au journal. | Champ facultatif à la validation ; le motif apparaît dans le journal de R-69. | différenciante : proposition d'une seule étude ; facultatif pour ne pas freiner. |
| R-100 | F | T7F-26, T5S-9, T6F-35 | SafetyCulture | La personne dont l'accès change est prévenue, ainsi que l'autre administrateur. | Changer le rôle d'un compte envoie une notification qui dit ce qui change. | différenciante : un éditeur lu pour la personne (anecdote), une étude pour les administrateurs. |
| R-101 | F | T6F-11, T6F-12, T6F-6, T5F-30 | Salla | Le lien d'invitation peut être copié pour WhatsApp, reste à usage unique et limité dans le temps, et l'entrée attend l'accord de l'administrateur. | « Copier le lien » sur une invitation en attente ; après usage, le compte reste « à approuver ». | différenciante : répond au courriel qui n'arrive pas ; l'accord avant entrée n'est vu que chez Salla. |
| R-102 | F | T6F-3, T6F-16, T5F-6 | Fleetio, Softr | On peut créer le compte maintenant et envoyer l'invitation plus tard. | Un compte « non invité » existe avec son rôle et un bouton « Inviter ». | différenciante : confort (arrivée préparée), non demandé par les utilisateurs lus. |
| R-103 | B | T7S-18, T7S-19, T7S-26, T7S-28, T7S-20 | Mercury, Cloudflare Members | Listes de personnes et de rôles : deux niveaux de texte, filets horizontaux seuls, état en pastille discrète, rôle en texte, un seul bouton d'action ; pas de grille complète ni de corbeille sur chaque ligne (contre-exemple T7S-20). | Capture de la liste comparée à la référence : ces cinq points sont vérifiables. | retenue : quatre captures concordantes. |
| R-104 | B | T7S-32, T7S-33, T7S-34 | Carbon, Cloudscape, Atlassian | Échelle courte : corps 14 px, en-têtes 14 px en 600, deux graisses ; hauteur de rangée choisie selon le nombre de lignes (64 px seulement pour deux lignes chez Carbon) ; une densité compacte ne réduit pas les messages d'erreur. | Aucune taille hors échelle sur les écrans du module ; 12 px réservé à l'accessoire. | retenue : trois systèmes de design ; les jetons du produit existant priment s'ils sont déjà conformes (à vérifier). |
| R-105 | B | T7S-26, T7S-29, T7S-25, T5S-1, T6S-1, T6S-2 | Mercury, OpenProject | Là où l'on choisit ou lit un rôle (invitation, fiche, liste), on voit à côté ce qu'il permet et ne permet pas. | Choisir un rôle affiche sa phrase « peut / ne peut pas » sans changer d'écran. | retenue : quatre produits et une étude ; complète R-43. |
| R-106 | B | T7S-2 | Cloudflare Access | L'écran de connexion porte en tête le nom et le logo de la société. | Logo et nom visibles au-dessus du formulaire. | différenciante : une référence (anecdote) ; rassurant et peu coûteux. |
| R-107 | S | T5F-38, T5F-11 | Salla, Kimai | Changer l'adresse de connexion d'un compte demande une confirmation renforcée et se signale comme droit sensible. | Le changement redemande l'identité ou un code sur un autre canal, et est journalisé. | différenciante : deux éditeurs ; ferme une voie de prise de compte. |
| R-108 | F | T5F-2 | Loyverse | Un collègue habilité débloque un geste une fois avec son code, sans élargir le rôle. | Sans objet tant que rejetée. | rejetée : une source, suppose un appareil partagé. |
| R-109 | F | T5F-23, T5F-25 | Business Central | Rôle écrit en enregistrant ses gestes ; exclusions qui l'emportent. | Sans objet tant que rejetée. | rejetée : trop lourd pour moins de dix personnes. |
| R-110 | S | T6F-13, T6F-15 | Salla, Softr | Suppression automatique d'un compte sans rôle ; déconnexion au changement de pays. | Sans objet tant que rejetée. | rejetée : une source chacune ; destructif, ou gênant en mobilité. |
| R-111 | F | T7V-21 | Confluence | Plafond du nombre de rôles personnalisés. | Sans objet tant que rejetée. | rejetée : un produit, contesté ; R-52 et R-89 freinent la prolifération sans interdire. |
| R-112 | S | T6V-10, T6V-11, T6V-12, T6V-13 | Figma, ClickUp | Restreindre qui peut inviter parce qu'une invitation coûte un siège. | Sans objet. | rejetée : pas de sièges payants dans l'ERP interne ; qui peut écrire les comptes est réglé par ASEC10. |

## Contradictions avec les décisions ASEC (complément)

Les décisions ne sont pas rouvertes ; seul ce que les tours 5 à 7 ajoutent.

| décision | ce que les tours 5 à 7 ajoutent | verdict |
|---|---|---|
| ASEC4, verrou compte+IP, 10 essais, 15 minutes | Le Centre canadien (organisations à bénévoles) : 3 à 5 essais, verrou du compte, déblocage réservé à l'administration (T6S-10). Tryton limite par adresse et distingue les appareils connus (T5F-17). | **Écart nouveau** sur le seuil et le déblocage avec T6S-10 (le brouillon notait un accord sur le seuil) ; **appui** à une limite par adresse avec T5F-17. |
| ASEC14, même réponse que faux | Rien sur le message de connexion ; les refus informatifs de T6S-7 portent sur les droits, pas sur la connexion. L'administrateur peut être alerté sur la ligne du compte (T5F-6). | Pas de contradiction. |
| ASEC11, droits par module et agenda | Droit indirect, exercé seulement par une opération métier (T5F-22) : même famille que la replanification sous une garde de lecture. | Pas de contradiction ; à dire en clair dans l'éditeur (R-55). |
| ASEC10, comptes et Admin Ventes | « Pas plus fort que soi » confirmé (T5F-12, T6F-4) ; Grafana permet de retirer sans détenir (T6F-40). | Pas de contradiction avec la décision. |
| D-ASEC-50, exports et suppression au Responsable | Suppression séparée de la modification, très demandée (T6V-1, T6V-6). | Accord avec le principe d'un code de suppression distinct. |
| Portée du « Commercial responsable », rôles système réappliqués | Plaintes sur les droits changés par mise à jour sans avis (T6F-35, T7F-8, T7F-9). | Pas de contradiction avec la décision ; risque d'écran : un changement de rôle système par le code devrait être annoncé (R-85, R-87). |
| ASEC4 à ASEC48 et D-ASEC-50, restriction IP ou horaire | Aucune décision ne la prévoit (R-98 rejetée). | Sans objet. |

## Affirmations qui changent l'écran (tours 5 à 7)

176 points de donnée cités en appui ou en contradiction d'une ligne « retenue » ou « différenciante » (nouvelle ou
existante), à rouvrir par un vérificateur indépendant.

T5F-1, T5F-3, T5F-5, T5F-6, T5F-7, T5F-8, T5F-9, T5F-10, T5F-11, T5F-12, T5F-13, T5F-15, T5F-17, T5F-18, T5F-19, T5F-20, T5F-21, T5F-22, T5F-24, T5F-27, T5F-28, T5F-29, T5F-30, T5F-31, T5F-33, T5F-35, T5F-36, T5F-37, T5F-38, T5F-39, T5F-41, T5S-1, T5S-2, T5S-3, T5S-4, T5S-5, T5S-6, T5S-7, T5S-8, T5S-9, T5S-10, T5S-11, T5S-12, T5S-13, T5S-14, T5S-15, T5S-18, T5S-19, T5S-20, T5S-21, T5S-22, T5S-23, T5S-24, T5S-25, T5V-1, T5V-2, T5V-6, T5V-20, T5V-21, T5V-22, T6F-1, T6F-2, T6F-3, T6F-4, T6F-5, T6F-6, T6F-7, T6F-8, T6F-9, T6F-11, T6F-12, T6F-16, T6F-17, T6F-19, T6F-22, T6F-24, T6F-25, T6F-29, T6F-31, T6F-32, T6F-33, T6F-34, T6F-35, T6F-36, T6F-37, T6F-38, T6F-39, T6F-40, T6S-1, T6S-2, T6S-3, T6S-4, T6S-5, T6S-6, T6S-7, T6S-8, T6S-10, T6S-11, T6S-12, T6S-13, T6S-14, T6S-15, T6S-16, T6S-17, T6S-18, T6S-19, T6S-20, T6S-21, T6S-23, T6S-24, T6V-1, T6V-5, T6V-6, T6V-7, T6V-8, T6V-21, T6V-24, T7F-1, T7F-2, T7F-3, T7F-4, T7F-5, T7F-6, T7F-8, T7F-9, T7F-11, T7F-12, T7F-13, T7F-14, T7F-15, T7F-16, T7F-17, T7F-18, T7F-19, T7F-25, T7F-26, T7F-27, T7F-29, T7F-30, T7S-2, T7S-4, T7S-5, T7S-6, T7S-9, T7S-10, T7S-12, T7S-13, T7S-14, T7S-15, T7S-16, T7S-18, T7S-19, T7S-20, T7S-21, T7S-23, T7S-25, T7S-26, T7S-28, T7S-29, T7S-31, T7S-32, T7S-33, T7S-34, T7S-35, T7S-36, T7V-6, T7V-7, T7V-9, T7V-10, T7V-11, T7V-13, T7V-18, T7V-19, T7V-20, T7V-22, T7V-23

## Reste (tours 5 à 7)

98 autres points de donnée des neuf fichiers (dont T5F-42 et T6F-43, « (résumé) », qui ne fondent rien).

**roles-T5-fonctions.md** : T5F-2, T5F-4, T5F-14, T5F-16, T5F-23, T5F-25, T5F-26, T5F-32, T5F-34, T5F-40, T5F-42

**roles-T5-facilite-beaute.md** : T5S-16, T5S-17

**roles-T5-voix.md** : T5V-3, T5V-4, T5V-5, T5V-7, T5V-8, T5V-9, T5V-10, T5V-11, T5V-12, T5V-13, T5V-14, T5V-15, T5V-16, T5V-17, T5V-18, T5V-19, T5V-23, T5V-24

**roles-T6-fonctions.md** : T6F-10, T6F-13, T6F-14, T6F-15, T6F-18, T6F-20, T6F-21, T6F-23, T6F-26, T6F-27, T6F-28, T6F-30, T6F-41, T6F-42, T6F-43

**roles-T6-facilite-beaute.md** : T6S-9, T6S-22

**roles-T6-voix.md** : T6V-2, T6V-3, T6V-4, T6V-9, T6V-10, T6V-11, T6V-12, T6V-13, T6V-14, T6V-15, T6V-16, T6V-17, T6V-18, T6V-19, T6V-20, T6V-22, T6V-23, T6V-25

**roles-T7-fonctions.md** : T7F-7, T7F-10, T7F-20, T7F-21, T7F-22, T7F-23, T7F-24, T7F-28

**roles-T7-facilite-beaute.md** : T7S-1, T7S-3, T7S-7, T7S-8, T7S-11, T7S-17, T7S-22, T7S-24, T7S-27, T7S-30, T7S-37

**roles-T7-voix.md** : T7V-1, T7V-2, T7V-3, T7V-4, T7V-5, T7V-8, T7V-12, T7V-14, T7V-15, T7V-16, T7V-17, T7V-21, T7V-24
