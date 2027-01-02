# Lot 4 — exigences sans décision du fondateur (02/01/2027)

Source des exigences : `recherche/SYNTHESE-RECHERCHE.md` § 5 (lis seulement les lignes de tes identifiants) ; `inventaire/I2-approbations.md` et
`inventaire/I1-accueil.md` pour l'existant. Interdit : tout ce qui dépend de H1 à H11 (`decisions-a-poser.md`), notamment la bande « À traiter »,
les chiffres des tuiles, l'onglet « Mes demandes », la confirmation, l'annulation, la fiche de la demande.

Règles communes : touche SEULEMENT les fichiers nommés ; rien dans `frontend/src/ui/`, `components/layout/`, ni la navigation Ventes ; si un
composant partagé ne permet pas la chose, n'y touche pas et dis-le. Un test rouge avant, vert après, par point (montre le rouge). Libellés en
français, avec accents. Aucune nouvelle dépendance, aucune migration. Un commit par point ; un changement visible porte « À PROUVER À L'ÉCRAN »
dans son message. Pas de push. Aucun nouveau fichier de test si un fichier voisin existe (garde `scripts/check_test_placement.py`).

## Lane 4A — la boîte (`pages/approbations/ApprobationsPage.jsx` et ses tests)
1. **E4** : sans choix de l'utilisateur, la file demande `trier=urgence` (en retard d'abord, puis le plus ancien) ; l'option par défaut du
   sélecteur le dit ; une phrase au-dessus de la liste définit le mot : « En retard : 3 jours ouvrés ou plus », le nombre venant de `sla_jours` dans la
   réponse du serveur (lane 4C l'ajoute ; absent → pas de phrase, jamais un nombre supposé).
2. **B6** : la colonne d'ancienneté dit l'attente en mots : 0 → « demandé aujourd'hui » ; 1 → « attend depuis 1 jour ouvré » ; n → « attend depuis n jours
   ouvrés » ; en retard → « En retard · attend depuis n jours ouvrés ». Aucune couleur tant que ce n'est pas en retard.
3. **B2** : dans la ligne et la carte mobile, la demande passe d'abord, puis qui et combien, et la source ensuite. La carte mobile de `DataTable` prend
   la 1re colonne pour titre et la colonne `mobileMetric` (sinon la 1re alignée à droite) pour chiffre en grand : lis `ui/datatable/DataTable.jsx` vers la ligne
   1562. Un montant absent ne montre aucun « — » en grand ni ligne vide sur téléphone.
4. **B3** : rouge réservé au retard et à l'urgent : la priorité « haute » n'est pas rouge, « urgente » peut l'être ; les relances ne sont pas rouges. Chaque
   état porte un mot. « Approuver » et « Refuser » restent écrits en entier.
5. **A10 et A8** : les deux boutons font au moins 48 px de haut au téléphone et 44 au bureau au doigt, 8 px d'écart au moins. Lot : après un lot
   partiel, les lignes en échec restent cochées SI `DataTable` le permet sans le modifier ; sinon, dis-le et propose ce qu'il faudrait.

## Lane 4B — l'accueil (`pages/home/HomeMenu.jsx`, `lib/apps/appPrefs.js`, `lib/apps/landing.js` et leurs tests)
1. **Poste partagé** : favoris, récents, ordre et dernière app d'un compte ne passent plus au compte suivant du même navigateur. Contrainte :
   `PinnedApps.jsx` et `AppLauncher.jsx` lisent les clés actuelles en dur et ne se modifient pas. Voie proposée : dans `appPrefs.js`, une fonction
   `adopterCompte(userId)` : si la clé « propriétaire » nomme un autre compte, ranger les listes actuelles sous le compte d'avant, remettre celles du nouveau
   (ou rien) dans les clés actuelles, prévenir par les événements existants. Première fois sans propriétaire : le compte présent garde les listes.
   L'appeler là où l'on atterrit (`resolveLandingFromAuth`) et au montage de l'accueil AVANT la première lecture. Un même compte : aucune écriture.
2. **E8, changement de société** : `landingApresBasculeSociete` ne doit plus mener à une page interdite ou désactivée dans la nouvelle société. Lis
   `router/index.jsx` (garde `/`) et `CompanySwitcher.jsx` (lecture seule) ; voie la plus simple si elle tient : recharger vers `/`, dont la garde connaît le
   compte rechargé, sans suivre le « dernier module » de la société quittée (règle ODY34, à garder).
3. **E6** : quand la lecture de « ma journée » échoue, l'accueil le dit (« Visites du jour : non chargé » et « Réessayer »), la grille reste intacte, et « aucune
   visite » ne se confond plus avec « panne ». Rien pendant la première seconde d'attente, rien quand il n'y a pas de visite.

## Lane 4C — le serveur (`apps/reporting/approbations.py` et les tests voisins) ; aucun test Django ne tourne ici : la CI jugera, dis-le
1. Ajouter `sla_jours` (entier) à la réponse de `approbations-en-attente` et à son schéma, y compris la réponse sans société. Cherche si un schéma ou un
   contrat figé contient cette réponse (`git grep approbations-en-attente`) et mets-le à jour s'il existe un générateur utilisable ici.
2. **E4** : test de l'ordre `trier=urgence` (en retard d'abord, puis le plus ancien).
3. **A19** : test « un envoi qui échoue ne bloque ni n'annule la décision », pour chaque source (automation, ged, installations, workflow) : l'envoi
   de l'avis lève, la décision est gardée, l'API répond 200, l'échec est journalisé. Lis le code de chaque source ; si l'une est en défaut, et que le remède est
   hors de `apps/reporting` ou `apps/automation`, ne corrige pas : rapporte fichier, ligne, effet. N'écris un test que si tu l'attends vert.
4. **A7** : pour chaque source, qui est prévenu à la création, à la décision et au refus, et où mène le lien ? Un tableau dans ton message final
   (fichier:ligne), pas de correction.
