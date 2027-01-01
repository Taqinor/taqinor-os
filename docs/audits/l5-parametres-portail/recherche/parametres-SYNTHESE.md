# Paramètres — synthèse de la recherche web (L5, 01/01/2027)

Recherche seulement : aucun code, aucune maquette, aucune tâche de plan. Méthode : `.claude/skills/go-deep/L5.md` § 3 bis et
`brief-recherche.md`. Sept tours (le plafond), trois lanes neuves par tour (fonctions, facilité et beauté, voix), toutes sur
sonnet, puis un recontrôle par six agents neufs. Les preuves sont dans les 21 fichiers `parametres-T<n>-<lane>.md` ; les
numéros de points cités ici (`T1S-31`, `T4F-05`…) y renvoient. Verdicts du recontrôle : `parametres-recontrole.md`.

## Ce qu'il faut savoir avant de lire
- **Volume** : 662 recherches web, environ 990 pages lues, 1 349 points de donnée, chacun avec URL, date, citation courte.
- **Comment les pages ont été ouvertes** : l'outil de lecture intégré refusait tous les sites dans cette session, même après
  l'ouverture du réseau par le fondateur. Chaque page a donc été ouverte une à une par une requête directe, puis convertie en
  texte. Conséquences : les pages rendues par script (Reddit, Quora, Zoho, Material 3, une partie de Shopify et de HubSpot)
  sont vides et comptées comme non lues ; aucune capture d'écran n'a été vue, donc **aucun jugement visuel de première main** :
  l'axe beauté repose sur ce que les équipes et les guides ÉCRIVENT de leurs écrans.
- **Nature des preuves** : l'axe fonctions repose surtout sur des documentations d'éditeurs (elles disent ce qui existe, pas
  ce dont on a besoin) ; l'axe voix sur des forums, des portails de votes, des études et des praticiens.
- **Ce qui manque** est dit en fin de fichier (`## Non couvert`) : en premier, la voix d'administrateurs marocains ou
  arabophones et celle d'installateurs solaires.

## Notre usage aujourd'hui (rappel de `inventaire-parametres.md` et `usage-prod.md`, pas de la recherche)
- 33 onglets dans `/parametres` en 6 familles, plus 28 pages à part dans un second menu : deux navigations superposées.
- Quatre façons d'enregistrer, parfois mêlées dans un même onglet ; une phrase annonce le mode mais se trompe sur certains onglets.
- La recherche ignore 12 onglets et toutes les pages à part ; elle ouvre l'onglet, pas le champ ; « relance » mène au mauvais écran.
- Réglages en double ou éclatés : TVA (2 endroits), modèles de messages (6), équipes (3), export (5), checklists (2).
- Quatre sections montrent des boutons actifs qui échouent faute de droit ; quatre montrent un échec de lecture comme une liste vide.
- En production : 133 changements de réglages en tout, par 4 personnes ; rôles, profil de société et utilisateurs en font 107.
  Le journal ne couvre que 6 sections. Jamais servis : modèles de messages et d'e-mails, conditions de paiement, statuts, approbations.
- Coût mesuré dans le code des trois tâches principales : ajouter un membre (environ 6 clics, hors Paramètres), changer la
  validité d'un devis (4 clics + le champ, et un second texte « validité » ailleurs), modifier une cadence (4 à 5 clics, cachée
  sous Avancé → Référentiels, introuvable par la recherche).

## Axe 1 — FONCTIONS

**Ce que font les meilleurs**
- Ils rangent par objet, en 5 à 9 familles au premier niveau, et séparent ce qui vaut pour la société de ce qui vaut pour la
  personne (HubSpot, Pipedrive, Front, Calendly, Freshservice, Help Scout, Cal.com, Toggl : T1F-14, T1F-15, T1F-29, T7F-04 à 15, T7F-24, T7F-46).
- Ils disent l'effet d'un réglage avant de l'appliquer, surtout s'il touche l'existant ou ne se défait pas (Odoo, HubSpot,
  Pipedrive, Jobber, Linear, Stripe, Twenty : T1F-10, 22, 26, 33, 45, 47 ; T5F-39, 43, 63).
- Ils tiennent un journal des changements avec l'ancienne et la nouvelle valeur (GitHub, Oracle, LaunchDarkly, NetSuite :
  T1S-56 à 58, T5F-30) ; les voix se plaignent là où le journal est partiel ou sans ancienne valeur (T2F-04, 05, 61, 62, 73 à 75, 79).
- Les modèles de documents et de messages sont livrés prêts, non modifiables mais duplicables, avec aperçu, variables et
  comportement dit quand une donnée manque (ServiceTitan, Enerflo, Qoyod : T2F-07, 08, 09, 11, 36, 81).
- Les statuts dont le logiciel dépend (gagné, perdu, devis envoyé) sont verrouillés ; la souplesse passe par des libellés
  (Close, Teamleader, Freshsales, ServiceM8 : T4F-05, 06, 11, 18 à 20).
- Les relances s'arrêtent seules quand le client répond ou accepte, avec des fenêtres d'envoi et des dates blanches
  (Close, ServiceM8, Fergus : T4F-42 à 52).
- Les webhooks ont un journal des envois et un bouton de test ; les clés ont une portée réduite (Enerflo, Solo, Shopify,
  Frappe, Housecall Pro, ServiceTitan : T2F-13, 29, 42, 44, 45, 47, 54, 63 à 65) ; Zapier montre toutes les connexions et leur état sur une page (T3F-60 à 63).
- Les modèles WhatsApp peuvent être refusés, reclassés ou mis en pause par Meta : leur état doit se voir (T4F-72 à 85).
- Changer l'identité légale ne réécrit pas les pièces émises, ou le choix est posé (Help Scout, Spendesk, Zoho Books : T7F-02, T7F-56, T6F-42).

**Ce que nous faisons** : presque toutes ces fonctions existent déjà (journal, corbeille, exports, webhooks, clés, modèles,
cadences, statuts, applications activables). Le module n'est pas pauvre, il est dispersé et inégal.

**Écart probable**
- Le journal ne couvre que 6 sections sur plus de 30.
- Les modèles de messages vivent à 6 endroits ; aucun n'a jamais été rempli en production.
- Rien ne dit l'effet d'un changement sur les devis déjà émis ; deux textes « validité » coexistent.
- Pas de date d'effet pour un taux qui change (T6V-01 à 10).
- L'état des envois (webhooks, e-mail, WhatsApp) n'est pas réuni.
- À vérifier à l'écran (non lu dans le code) : verrouillage des statuts système, arrêt des cadences sur réponse.

**Proposition** : ne presque rien AJOUTER. Réunir (modèles, exports, équipes, TVA), couvrir (journal partout), dire (effet,
portée, état), et retirer de la vue ce qui ne sert pas. Voir le tableau des exigences.

## Axe 2 — FACILITÉ

**Ce que disent les guides, les études et les voix**
- Le premier problème rapporté par les administrateurs est le réglage introuvable : dispersion, même écran sous deux noms,
  deux chemins (8 auteurs, 7 fils au tour 1 : T1V-01, 02, 05, 25, 29, 31, 41, 42, 47, 48 ; confirmé aux tours 3, 5 et 7).
  Le second est la mise en route lourde, sans ordre (11 auteurs, 9 fils : T1V-11 à 44).
- Remèdes documentés : regrouper par sujet, peu d'éléments par écran, un ou deux niveaux (Android, Windows, Apple, NN/g,
  Shopify, Linear : T1S-01, 02, 08, 10, 12, 17, 20, 26) ; supprimer le fourre-tout « Général » et les grilles de tuiles
  (T2S-14, 15, 22) ; une recherche qui tolère d'autres mots, montre où vit le réglage et le surligne (T2S-01 à 09) ; un lien
  direct vers le réglage précis (étude chiffrée : T2S-10, 11).
- Un seul mode d'enregistrement par page, annoncé, jamais mêlé ; une barre de modifications non enregistrées (Primer, GitLab,
  Shopify, NN/g : T1S-31 à 41). Un interrupteur agit tout de suite ; s'il faut enregistrer, c'est une case à cocher (T2S-33 à 37).
- Le retour après enregistrement doit rester visible près de l'action : un message qui disparaît est manqué (T4S-27 à 33).
  L'enregistrement qui échoue en silence est une plainte forte (environ 12 auteurs : T3V-07 à 13).
- La plupart des gens ne changent jamais une valeur par défaut : elle doit être juste (T1S-43 à 48 ; chiffres : T6S-16, 40, 47).
- Dangereux : friction proportionnée, annuler plutôt que confirmer, effet nommé, saisie du nom seulement si irréversible
  (T1S-49 à 55, 67).
- Vide, chargement, erreur et indisponible sont quatre états distincts ; sans droit, on montre en lecture seule et on
  explique (T1S-59 à 66 ; T3S-01 à 05).
- Formulaire : une colonne, libellé au-dessus, aide essentielle visible, erreur à côté du champ (T2S-29 à 32, 42 à 46).
- Champs de nombre : la virgule décimale française et l'espace des milliers sont rejetés ou réinterprétés par le champ
  numérique standard (8 pages : T5S-01 à 17).
- Listes de référence : archiver une valeur plutôt que la supprimer ; réordonner avec des boutons monter/descendre et au
  clavier, pas seulement par glisser (T3S-08 à 18 ; T4S-43, 44).
- On ne sait plus pourquoi un champ ou une automatisation existe (T5V-15, 21, 22 ; T6V-30 à 33, 40).

**Ce que nous faisons** : la recherche existe mais ignore 12 onglets ; quatre modes d'enregistrement ; erreurs avalées ;
boutons actifs sans droit ; la règle maison « un champ de nombre ne rejette jamais la saisie » existe déjà pour l'écran de devis.

**Écart probable** : c'est ici que l'écart est le plus grand, et il recoupe exactement les deux premières plaintes des voix
(introuvable, dispersé). Les trois tâches principales le montrent déjà dans notre propre code.

**Proposition** : une seule navigation, une recherche qui couvre tout et ouvre le champ, une adresse par réglage, un seul
modèle d'enregistrement, des états honnêtes. Voir le tableau.

## Axe 3 — BEAUTÉ

**Ce qui est écrit (aucune capture vue)**
- Hiérarchie par le poids visuel : navigation, icônes et séparateurs en retrait (Linear, Primer, Carbon : T7S-01 à 06, 19 ; T2S-19, 20).
- Petite échelle typographique, corps de 13 à 14 px, peu de graisses (Apple, Fluent, Atlassian, Geist, Butterick : T7S-10 à 17).
- Colonne de réglages bornée, environ 45 à 90 caractères ou 720 à 1 020 px (7 sources : T7S-08, 09, 11, 35, 37, 38, 40, 41).
- Espacement sur un pas de 4/8 px ; la proximité groupe mieux que les traits (T7S-15, 18, 19, 34).
- Rayons et ombres fixés par rôle, élévation rare ; couleur à sens fixe, jamais seule pour hiérarchiser ; animation de 70 à
  300 ms seulement si elle explique (T7S-07, 14, 21 à 31).
- Mesures : l'attrait au premier regard culmine à une complexité visuelle moyenne (4,2 sur 10) ; trop chargé coûte plus que trop
  sobre (près de 40 000 participants, sites web et non logiciels de gestion : T4S-04 à 07). La beauté masque les petits défauts, pas les gros (T4S-08 à 11).
- Contre-voix lues : contraste trop faible et panneaux indistincts fatiguent (T7S-57 à 63) ; trop de blanc gêne qui travaille
  dedans toute la journée (T7S-40, 54 à 56) ; les icônes de navigation sans libellé ne sont pas comprises (T4S-17, 19, 20).
- Écrans de référence NOMMÉS, décrits par une page lue : Linear (réglages), Raycast v2, Obsidian 1.13, Réglages Système de
  macOS, Front, Klaviyo, PostHog, Shopify admin, Vercel, Supabase (`parametres-T7-P-facilite-beaute.md` et `parametres-T1-P-facilite-beaute.md`, section « Sources ouvertes »).

**Ce que nous faisons** : non jugé. Rien n'a été joué à l'écran (l'inventaire le dit) et cette session n'a vu aucune capture.

**Écart probable** : inconnu tant que l'étape 0 à l'écran n'est pas faite. Le seul indice sûr est structurel : deux barres de
navigation superposées et des sections de 850 à 1 350 lignes contredisent « peu d'éléments par écran ».

**Proposition** : quatre mots d'ambiance à soumettre au fondateur avec la maquette — *calme, net, dense sans être serré,
prévisible*. Références de comparaison par paires pour les juges : Linear (réglages) et Réglages Système de macOS pour le
rangement, Shopify admin pour la barre d'enregistrement, Front pour l'accueil des réglages. Le goût du fondateur tranche.

## Tableau des exigences

Décision : **retenue** (à maquetter), **différenciante** (personne ou presque ne le fait, à décider par le fondateur),
**rejetée** (et pourquoi). « Renvoyée » = rejetée ICI parce qu'elle appartient à un autre module de la campagne.
Colonne recontrôle : voir `parametres-recontrole.md` ; une exigence retenue ne s'appuie que sur des points tenus.

| id | axe | preuve (n° de points) | référence nommée | exigence observable | « fait quand » | décision |
|---|---|---|---|---|---|---|
| P-01 | S | T1S-01, 02, 08, 12, 17, 20, 26 ; T2S-14, 15, 22 ; T7F-04, 06, 13, 24 | Front, Calendly, Freshservice (5 à 9 familles) ; Linear | Une seule navigation pour tout le module : 5 à 9 familles nommées par objet, un niveau de sous-entrées, aucune famille « Avancé » ni « Général » fourre-tout | Les 33 onglets et les 28 pages à part sont atteints par le même menu ; aucun second menu ; aucune famille ne s'appelle Avancé ou Général | retenue |
| P-02 | S | T1V-01, 02, 05, 25, 29, 31, 41, 42, 47, 48 ; T7F-16, 27 | plaintes ERPNext, Dolibarr, Odoo, Invoice Ninja | Un réglage n'existe qu'à un endroit et sous un seul nom ; les doublons (TVA, équipes, checklists, mode démo, productible) sont fusionnés ou l'un renvoie à l'autre | La liste des doublons de l'inventaire est à zéro ; un test échoue si deux écrans écrivent le même champ | retenue |
| P-03 | S | T2S-01 à 05, 08, 09 ; T1S-15, 16 ; T1F-16, 17 ; T5V-27, 29, 30 | HubSpot (recherche des réglages), Notion, Raycast, Obsidian | La recherche couvre tous les réglages et toutes les pages, accepte les synonymes (« relance », « cadence », « rappel »), montre la famille du résultat, ouvre la section ET met le champ en évidence | Chacun des réglages de l'index est trouvé par son libellé et par au moins un synonyme ; « relance » propose les cadences ET les factures impayées en disant laquelle est laquelle ; le champ est surligné à l'arrivée | retenue |
| P-04 | S | T2S-10, 11 ; T1S-25, 27, 28 ; T3S-40, 52 à 54 | étude CyLab (lien direct : 64 % de réussite contre moins de 25 %) ; Vercel, Cloudflare | Chaque section et chaque réglage a une adresse ; cliquer change l'adresse ; tout lien d'un écran métier mène au réglage précis | Recharger la page rouvre la même section ; les liens « Ouvrir Applications », « Paramètres → Équipe » et prestations C&I arrivent au bon endroit | retenue |
| P-05 | F | T1F-14, 29 ; T7F-05, 12, 46 | HubSpot, Pipedrive, Front, Cal.com | Ce qui vaut pour la société est séparé de ce qui vaut pour la personne (mot de passe, double authentification, sessions, préférences de notification, thème) ; la partie personnelle est ouverte à tout compte | Un commercial atteint « Sécurité du compte » sans le palier responsable ; aucun réglage de société n'est dans l'espace personnel | retenue |
| P-06 | S | T2S-16, 39, 65 ; T7F-14 ; T3F-29, 51 | Android et Linear (valeur sous le libellé) ; Front, Calendly (accueil) | La valeur ou l'état actuel se lit dans la liste sans ouvrir ; une page d'accueil des réglages montre ce qui est incomplet ou en erreur, avec le lien direct | Sur l'accueil : champs légaux manquants, envois en échec, connexions à refaire ; dans chaque famille, chaque ligne montre sa valeur | retenue |
| P-07 | S | T3V-42, 52 ; T5V-41, 56, 57 ; T5S-35 à 39 | EspoCRM, Odoo, Axonaut (plaintes) | Un module éteint dans « Applications » retire ses réglages de la navigation et de la recherche | Éteindre le point de vente fait disparaître ses entrées ; le rallumer les rend | retenue |
| P-08 | S | T1S-31 à 41 ; T7S-36, 39, 50 ; T3S-22 à 24 | Shopify (barre d'enregistrement contextuelle), Primer, GitLab | Un seul modèle d'enregistrement par page, dit à l'écran ; formulaire = barre « modifications non enregistrées » avec Enregistrer et Annuler ; liste = enregistrement immédiat par ligne ; jamais les deux dans le même bloc | Aucune page ne mêle les deux modes ; la phrase d'annonce est juste partout ; quitter avec des changements demande confirmation, sans changement non | retenue |
| P-09 | S | T4S-27 à 34, 36 ; T3V-07, 08, 10 à 13 ; T5S-51 à 55 | GitHub (message persistant), Akaunting (plaintes d'échec silencieux) | Après enregistrement, un état « Enregistré » reste visible près de l'action ; un échec est dit à côté du champ, la saisie est gardée, le bouton n'est jamais grisé sans raison écrite | Couper le réseau puis enregistrer : message d'erreur visible, valeur saisie toujours là ; aucun `catch` muet dans le module | retenue |
| P-10 | S | T2S-33 à 37 ; T5S-56, 57 | NN/g, Atlassian, Apple | Un interrupteur agit tout de suite ; tout réglage qui attend « Enregistrer » est une case à cocher | Aucun interrupteur dans un formulaire à barre d'enregistrement | retenue |
| P-11 | S, B | T2S-29 à 32, 42 à 46 ; T7S-08, 09, 11, 35, 37, 38, 40, 41 | Primer, GOV.UK, Fluent 2 | Une colonne de champs, libellé au-dessus, aide essentielle visible sous le champ (pas en infobulle), largeur bornée (720 à 1 020 px), erreur à côté du champ qui dit comment corriger | Mesuré à 1 440 px : colonne dans la borne ; aucune aide nécessaire cachée en infobulle | retenue |
| P-12 | S | T5S-01 à 06, 09, 10, 14, 15, 17 ; T4S-55 à 57 | GOV.UK (champ texte à clavier numérique), MDN | Tout champ de nombre accepte la virgule et le point, l'espace des milliers, n'est jamais modifié par la molette, et montre son unité (jours, %, DH, kWh) à côté | « 7,5 », « 7.5 » et « 1 250 » sont acceptés partout ; un test le garde, comme sur l'écran de devis | retenue |
| P-13 | S | T1S-43 à 48 ; T6S-16, 40, 47 ; T4S-37, 38 ; T2V-43 à 48 | VS Code (réglages modifiés marqués et filtrables) ; plaintes Odoo (retour à l'origine impossible) | Chaque réglage a un défaut juste pour un installateur marocain ; une valeur différente du défaut est marquée, filtrable, et « Rétablir le défaut » existe par réglage | Un filtre « modifiés » liste les écarts au défaut ; rétablir remet la valeur et l'écrit au journal | retenue |
| P-14 | F, S | T1F-10, 22, 26, 33, 45, 47 ; T1S-49 à 55, 67 ; T5F-27, 39, 43, 63 | HubSpot, Pipedrive, Linear, Stripe ; Primer et GOV.UK pour la friction | Avant d'appliquer un réglage qui touche l'existant ou ne se défait pas, l'écran dit sur quoi il agit (nouveaux devis seulement, ou aussi les devis envoyés, combien) ; confirmation proportionnée ; annulation quand c'est possible ; saisie du nom seulement pour l'irréversible | Changer validité, TVA, numérotation, échéancier : une phrase dit l'effet et le nombre de pièces touchées ; les actions irréversibles sont réunies en bas, à part | retenue |
| P-15 | F | T2V-37, 39, 40 ; T7F-02, 56 ; T6F-42 | Help Scout, Spendesk, Zoho Books | Changer nom, ICE, IF, RC, adresse ou RIB ne réécrit pas les pièces déjà émises, ou le choix « nouvelles pièces / toutes » est posé ; le changement est journalisé | Un devis envoyé avant le changement garde l'ancienne identité sur son PDF ; le journal montre avant et après | retenue (le comportement actuel du PDF est à vérifier à l'étape 0) |
| P-16 | F | T6V-01 à 06, 08 à 10 | plaintes Square, WooCommerce, WHMCS (changement de taux de TVA) | Un taux ou une mention légale peut changer à une date d'effet, avec la règle dite pour les devis en cours | Programmer un taux au 1er du mois suivant : les devis créés avant gardent l'ancien, la règle est écrite à l'écran | différenciante (preuves étrangères et anciennes ; utile au Maroc où les taux bougent en loi de finances — à décider) |
| P-17 | F | T1S-56 à 58 ; T2S-54 à 58 ; T2F-04, 05, 61, 62, 73 à 75, 79 ; T5F-30 | GitHub (journal d'audit), NetSuite (historique ouvert depuis le réglage), n8n et Cloudflare (comparer, restaurer) | Le journal couvre TOUTES les sections : qui, quand, ancienne valeur, nouvelle valeur ; il s'ouvre depuis la section concernée ; une valeur passée peut être rétablie | Un changement dans n'importe quelle section produit une ligne avec avant et après ; le journal filtré s'ouvre depuis la section | retenue |
| P-18 | S | T5V-15, 21, 22 ; T6V-30 à 33, 40 | plaintes Jira et HubSpot (champs et automatisations inexpliqués) | Une règle d'automatisation, un champ personnalisé, un statut ajouté portent une note « pourquoi », visible dans la liste | Créer une règle propose la note ; la liste la montre | retenue (preuves venant surtout de praticiens intéressés : poids moyen) |
| P-19 | S | T1S-59 à 64 | NN/g, Primer, Atlassian, Carbon | Vide, chargement, erreur et indisponible sont quatre écrans différents ; un échec de lecture n'est jamais montré comme une liste vide | Serveur coupé : Référentiels, Réalisations, Statuts, Alertes KPI, Messages montrent une erreur avec « Réessayer » | retenue |
| P-20 | S | T1S-06, 11, 66 ; T3S-01 à 05 ; T4S-48 | Cloudscape, Carbon, USWDS | Sans le droit de modifier : la section est en lecture seule, le dit en une phrase et nomme qui peut changer ; aucun bouton actif qui échoue | Avec un rôle responsable sans `parametres_modifier` : Documents, Tarification, Référentiels, Réalisations sont en lecture seule | retenue |
| P-21 | F, S | T2F-07, 08, 09, 11, 36, 81 ; T2V-30, 31, 33, 34, 36, 38, 46 ; T3S-19 à 21 ; T4S-54 | ServiceTitan et Enerflo (modèles fournis, dupliqués, aperçu) ; plaintes Sage, Odoo, Qoyod | Tous les modèles (devis, e-mail, WhatsApp, relances) sont dans une seule famille, rangés par canal ; chacun a un aperçu sur une vraie pièce, la liste des variables, le comportement si une donnée manque, et « Revenir au modèle d'origine » | Les 6 emplacements actuels n'en font qu'un ; modifier un texte montre l'aperçu avant d'enregistrer | retenue |
| P-22 | F | T4F-72, 73, 75, 76, 77, 80, 85 | Meta (états des modèles), respond.io | Chaque modèle WhatsApp montre son état chez Meta (approuvé, refusé, en pause, reclassé) et la raison | Un modèle refusé est marqué et n'est plus proposé à l'envoi | retenue si l'ERP envoie par l'API WhatsApp ; sinon sans objet (à vérifier à l'étape 0) |
| P-23 | F | T4F-42, 44, 46, 48, 49, 52 ; T2F-18, 21, 34, 52 | Close (séquences, dates blanches), ServiceM8, Housecall Pro | Les cadences se règlent à un seul endroit avec leur message, leur canal, les heures permises et l'arrêt sur réponse ou acceptation | Cadences, heures d'appel et de message, Ramadan et vendredi sont sur le même écran ; « cadence » et « relance » y mènent | retenue |
| P-24 | S | T3S-08 à 18 ; T4S-43, 44 ; T2F-10, 26, 69 | HubSpot et Oracle (archiver une valeur), W3C (glisser : alternative au clic), GitHub | Listes de référence (motifs, canaux, étapes, unités, taux) : même tableau partout ; archiver au lieu de supprimer une valeur utilisée ; ordre modifiable par monter/descendre et au clavier | Supprimer une valeur utilisée propose l'archivage et dit où elle sert ; l'ordre se change sans souris | retenue |
| P-25 | F | T4F-05, 06, 11, 18, 19, 20 | Close, Teamleader, ServiceM8 | Les statuts dont le logiciel dépend ne peuvent être ni supprimés ni détournés ; seuls libellé et ordre se changent, et l'écran le dit | Dans « Statuts », les statuts système portent un cadenas et une phrase | retenue (déjà la règle maison pour les étapes de `STAGES.py`) |
| P-26 | S | T1V-11, 13, 15 à 18, 27, 32, 43, 44 ; T3S-29 à 32 ; T2F-02, 03 ; T5F-04, 05, 25 | ServiceTitan (liste numérotée), Business Central (assistants cochés) | La prise en main est une liste courte, ordonnée, où chaque étape ouvre le bon réglage, peut être fermée et rouverte | Chaque étape mène au champ ; la liste se ferme ; elle reste rouvrable depuis l'accueil des réglages | retenue (chiffre à garder en tête : ces listes sont peu terminées, médiane 10 % selon une source de vendeur, T3S-29) |
| P-27 | F | T2V-08, 10, 11, 12 | plaintes Xero (coordonnées bancaires et modèles modifiables par trop de monde) | Modifier le RIB ou un modèle imprimé demande un droit à part et prévient le directeur | Un responsable sans ce droit voit le RIB en lecture seule ; le directeur reçoit une notification à chaque changement | retenue (une seule fraude alléguée, mais le risque est direct : le RIB est sur chaque devis) |
| P-28 | F | T2F-13, 29, 42, 44, 45, 47, 54, 63 à 65 ; T3F-60 à 63 | Shopify et Enerflo (journal des envois), Zapier (page des connexions) | Une page « Connexions » réunit e-mail, WhatsApp, webhooks, clés, exports planifiés avec l'état de chacun, le dernier envoi, un bouton de test et l'erreur en clair | Une clé révoquée ou un envoi en échec apparaît en rouge sur cette page et sur l'accueil | retenue |
| P-29 | F | T3F-46, 47 ; T7F-35, 36 ; T6F-55, 56 | Google Workspace (envoi d'essai), Zoho Books (domaine) | L'e-mail d'envoi se vérifie par un envoi d'essai depuis l'écran ; l'état du domaine est dit | Bouton « M'envoyer un essai » ; résultat affiché | retenue |
| P-30 | S | T2F-14, 46, 71 ; T3S-19 à 21 | ServiceTitan (copie d'essai), HubSpot (aperçu) | Un réglage qui change un document montre l'aperçu du document avant d'enregistrer | Changer un texte, une couleur, le logo ou l'échéancier montre le PDF d'essai | retenue (sous forme d'aperçu) ; un bac à sable complet est rejeté, voir P-R1 |
| P-31 | S | T3S-33, 34 ; T5V-13, 39, 55 | Android (un volet à la fois) | Sur téléphone : liste des familles, puis la section en pleine largeur avec retour ; barre d'enregistrement collée qui ne masque pas le champ actif | À 390 px de large : aucune double barre, aucun défilement horizontal | retenue (priorité basse : l'administrateur règle au bureau) |
| P-32 | S | T2S-47 à 51 ; T4S-31, 32 | WCAG 2.2 (2.5.8, 2.4.11, 3.2.2, 4.1.3) | Cibles d'au moins 24 px, focus visible jamais masqué par une barre collée, aucun changement de contexte à la saisie, messages d'état annoncés | Contrôle automatique d'accessibilité sans erreur sur chaque famille ; parcours complet au clavier | retenue |
| P-33 | B | T7S-07, 10, 12 à 19, 21 à 23, 25 à 31, 34 ; T2S-19, 20 ; T4S-04 à 07 | Linear, Primer, Apple HIG, Atlassian, Geist | Trois tailles de texte au plus, corps 13 à 14 px, espacement sur un pas de 4/8 px, groupes séparés par l'espace plutôt que par des traits, une couleur d'accent à sens fixe, élévation rare, transitions de 300 ms au plus | Relevé sur la maquette puis sur l'écran : tailles, pas, couleurs conformes ; jugé par paires contre les références nommées | retenue (à confirmer par le goût du fondateur) |
| P-34 | B, S | T5S-27 à 30 ; T7S-40, 54 à 56 | Cloudscape (densité), plaintes ClickUp et GitHub (trop de blanc) | Densité confortable mais pas aérée : une famille tient sans défilement excessif à 1 440 × 900 ; contraste AA partout (norme, voir P-32) | Contraste mesuré à 4,5:1 au moins ; nombre de réglages visibles par écran relevé | retenue |
| P-35 | S | T4S-17, 19, 20 | NN/g (icônes sans libellé) | Toute entrée de navigation a un libellé visible ; l'icône seule n'existe pas | Aucune entrée en icône seule, menu replié compris | retenue |
| P-36 | F | T3F-43, 49, 56, 57 ; T5S-60, 61 | Qoyod, Zoho Books (agences) ; Google (hérité / appliqué ici) | Quand une valeur de société est surchargée plus bas (par client, par équipe, par devis), l'écran dit d'où vient la valeur et permet d'y revenir | Sur un réglage surchargé : « valeur de la société » ou « modifié ici », et « revenir à la valeur de la société » | retenue là où une surcharge existe déjà ; aucune nouvelle couche d'héritage |
| P-37 | F | T6F-41, 45 à 47 | Zoho Books, Daftra | Nom de société, mentions et libellés des pièces en deux langues (français, arabe) | Un devis peut sortir en arabe avec l'identité de la société en arabe | différenciante (à décider par le fondateur ; concerne aussi le moteur de devis, hors de ce module) |
| P-38 | F | T6F-28, 34 à 36, 38, 39 | Salesforce, Microsoft 365 (assistant qui prépare un réglage, confirmation avant d'écrire) | Un assistant trouve un réglage, explique son effet et prépare le changement, que l'administrateur confirme ; tout passe au journal | Demander « passe la validité des devis à 45 jours » ouvre le réglage pré-rempli avec l'aperçu de l'effet, sans rien écrire | différenciante (l'ERP a déjà un copilote ; aucune voix d'utilisateur ne le demande ; à décider) |
| P-R1 | F | T2F-14, 46, 71 ; contre : T2F-46 (Enerflo teste en production) | ServiceTitan, Zoho | Bac à sable complet ou copie de la société pour essayer les réglages | — | rejetée : lourd pour moins de dix personnes ; l'ERP d'essai existe déjà côté équipe technique ; l'aperçu (P-30) couvre le besoin |
| P-R2 | F | T3F-13 à 16, 18 à 20, 25, 64 à 67 ; T5F-34 à 48 | Slack, Airtable, GitHub | Transfert de propriété du compte, politique de mots de passe et de session, double authentification imposée | — | renvoyée au module « Rôles et connexion » (preuves transmises : thèmes K49, K89, K90) |
| P-R3 | F | T4V-26 à 31 | portail ClickUp (1,6 k votants) | L'administrateur fixe et verrouille les préférences de notification de l'équipe | — | renvoyée au module « Notifications » |
| P-R4 | S | T5S-19 à 22 | NN/g (mode sombre) | Thème clair, sombre ou système au choix | — | rejetée ici : c'est un choix de toute l'application, pas du module ; le sombre n'est pas meilleur en lecture (T5S-19, 20) |
| P-R5 | F | T6F-26, 27, 29 à 33 | MRPeasy, Verkada, Meraki | Accès temporaire du support ou d'un prestataire, avec durée et journal | — | rejetée : l'éditeur et l'utilisateur sont la même société ; sans objet aujourd'hui |
| P-R6 | F | T5F-24 ; T5F-17, 26 | Google, SAP | Accord d'un second administrateur pour un réglage sensible | — | rejetée : deux administrateurs au plus ; la notification au directeur (P-27) suffit |
| P-R7 | S | T7S-35, 37, 45, 46 | Obsidian, Courier | Réglages dans une fenêtre ou un calque au-dessus du travail | — | rejetée : les sources se contredisent ; une centaine de sections demande une page entière avec adresses (P-04) |
| P-R8 | F | T6F-06 ; T5F-32, 33 | Katana, Oracle, Tryton | Listes de prix par client ; barèmes d'objectifs et de commissions | — | rejetée ici : fonctions de catalogue et de ventes, hors du module ; preuves faites de sommaires |

## Contre-arguments gardés (à relire avant la maquette)
- **Enregistrement automatique** : NN/g, Primer et GitLab recommandent le bouton explicite par défaut pour des réglages
  (T1S-31 à 40) ; d'où P-08, qui garde l'immédiat seulement pour les listes.
- **Moins de préférences** contre « les utilisateurs aiment les réglages » (Linear) : débat ouvert ; la recherche ne justifie
  pas de supprimer des réglages, seulement de cacher ceux des modules éteints (P-07).
- **Libellés à gauche et densité compacte** (Salesforce, Ant Design) contre libellé au-dessus (P-11) : les deux existent ;
  les études lues favorisent le libellé au-dessus pour la vitesse de lecture, pas pour la densité.
- **Répéter un réglage à deux endroits** est parfois recommandé (Android) : P-02 l'autorise sous forme de renvoi, pas de double saisie.
- **Refondre casse les habitudes** (K16, 5 tours) : toute refonte du rangement doit garder les anciens noms dans la recherche
  et rediriger les anciennes adresses ; c'est le risque principal de cette campagne, même avec 4 utilisateurs.
- **Une page d'accueil des réglages** est jugée utile par certains, fourre-tout par d'autres (T4S-62 contre K24) : P-06 la
  limite à l'état et aux alertes, sans y ranger de réglages.
- **Un bon défaut ne suffit pas toujours** : une étude de 33 personnes conclut qu'aucun jeu de défauts ne convient à la plupart (tour 6).
- **Mise en route** : selon une plateforme à classement payé, 78 % de ceux qui ont changé de CRM l'ont configuré seuls
  (tour 4) ; la « lourdeur » rapportée par les forums vient surtout d'ERP complets (Odoo, ERPNext, Tryton, Dolibarr).

## Tour par tour — ce qui a été cherché, ce qui est sorti de neuf

Compte des thèmes : l'orchestrateur tient une liste numérotée (K1 à K106). Un thème est « neuf » s'il ne recoupe aucune
ligne déjà tenue. Aux tours 5 à 7 les lanes ont aussi compté elles-mêmes (entre parenthèses). Le classement est un jugement.

| tour | cherché | recherches | pages lues | points | thèmes neufs / déjà tenus | part |
|---|---|---|---|---|---|---|
| 1 | Large : Odoo, HubSpot, Pipedrive, Jobber, Dolibarr, Sellsy, Axonaut ; guides de systèmes de design et NN/g ; forums Odoo, Dolibarr, ERPNext, HubSpot, Hacker News | 76 | 150 | 203 | 21 / 0 | — |
| 2 | Logiciels de métier et solaires (ServiceTitan, Housecall Pro, Enerflo, Solo) ; études chiffrées et refontes racontées ; voix non techniques (Xero, Sage, Shopify, Qoyod) | 97 | 145 | 202 | 27 / 21 | 129 % |
| 3 | Multi-société, localisation, propriété du compte (Slack, Airtable, GitHub, Zoho, Wafeq) ; autres systèmes de design, téléphone, édition en masse ; forums de logiciels libres (Akaunting, Invoice Ninja, Manager, Tryton) | 110 | 155 | 184 | 19 / 48 | 40 % |
| 4 | Réglages propres au CRM et aux interventions (Close, Freshsales, Teamleader, ServiceM8, Commusoft, JobNimbus, Meta WhatsApp) ; beauté mesurée et navigation ; études de PME (dont Maroc) et portails de votes | 98 | 152 | 216 | 16 / 67 | 24 % |
| 5 | Mesure de saturation : ERP de PME d'autres pays (Business Central, NetSuite, SAP B1, Sage, Holded, Lexware), suites d'administration ; revues de conception ; avis longs et communautés | 78 | 150 | 205 | 13 / 83 (lanes : F 16 sur 29, S 6 sur 23, V 3 sur 28) | 16 % |
| 6 | Stock et monde arabe, accueil des réglages, assistants IA ; recherche scientifique sur la configuration ; praticiens et éditeurs | 112 | 104 | 160 | 10 / 96 (lanes : F 4 sur 23, S 4 sur 25, V 3 sur 16 ; 7 avec au moins 3 auteurs) | 10 % |
| 7 | Rangement comparé de dix produits ; langage visuel et écrans nommés ; dernier essai Maghreb, solaire, départs | 91 | 136 | 179 | lanes : F 4 sur 27, S 6 sur 18, V 3 sur 18 ; 7 avec au moins 3 auteurs, dont aucun pour les voix dans le champ | environ 7 % (établis), 12 % (tous) |

**Règle d'arrêt** : arrêt au septième tour, le plafond écrit du brief. La règle « deux tours de suite à 5 % au plus sur les
trois axes » n'est PAS atteinte. Par axe : les **voix** sont saturées dans les lieux lisibles (3 thèmes neufs faibles à chacun
des tours 5, 6 et 7, aucun établi au tour 7) ; la **facilité** l'est presque (les neufs des tours 5 à 7 sont des détails de
saisie et de finition) ; les **fonctions** et la **beauté** produisaient encore du neuf au tour 7, mais en périphérie
(articles composés, signature d'e-mail centrale, rayons et animations) et non sur la coque du module.

Nouveautés marquantes par tour : (1) introuvable, mise en route lourde, modes d'enregistrement, défauts ; (2) modèles
impossibles à régler, RIB modifiable par trop de monde, retour à l'origine, webhooks muets, une colonne et valeur visible ;
(3) propriétaire unique, échec silencieux de l'enregistrement, héritage non dit, édition en masse ; (4) statuts verrouillés,
arrêt des relances sur réponse, état des modèles WhatsApp, message qui disparaît, grille de droits ; (5) virgule décimale,
politique de connexion, planchers non affaiblissables, « pourquoi ce réglage existe » ; (6) date d'effet d'un taux, règles
« si… alors » mal comprises, assistant IA, pièces en deux langues ; (7) rayons, couleur à sens fixe, animation courte,
conteneur des réglages, signature d'e-mail centrale.

## Recontrôle
Détail point par point : `parametres-recontrole.md` (six agents neufs, sonnet, qui n'avaient fait aucune recherche).

635 points rouverts sur 1 349 : les 456 points qui fondaient une exigence, plus 179 tirés au hasard parmi les autres (20 %).

| classe | points | tenu | citation approchée | non tenu | invérifiable |
|---|---|---|---|---|---|
| CLÉ (fonde une exigence) | 456 | 439 | 1 | 15 | 1 |
| échantillon | 179 | 168 | 1 | 9 | 1 |

- Aucune citation inventée. Les points « non tenu » sont des phrases françaises allant plus loin que la page ; un seul dit le
  contraire de sa source (T5S-16 : le fil Odoo finit par une solution).
- Retirés des preuves du tableau ci-dessus : T1F-15, T1S-81, T2V-32, T2V-35, T3V-09, T3V-43, T4F-43, T4F-64 (page refusée à
  la réouverture), T5F-56, T5S-16, T6F-40, T6V-07, T7F-10, T7F-15, T7S-24. T2S-24 (non tenu) n'y figurait pas.
  Les plages de numéros citées dans le texte des trois axes (au-dessus du tableau) se lisent sans ces points ; ce texte cite
  aussi des points non rouverts (par exemple T7S-57 à 63 sur le contraste), qui ne fondent aucune exigence.
- Aucune exigence ne perd toutes ses preuves. La plus touchée est P-16 (date d'effet d'un taux) : le code lu chez WooCommerce
  ne change que le libellé de la taxe, pas le taux ; l'exigence repose sur les plaintes Square, WHMCS et Hospitable.
- Taux d'erreur sur l'échantillon : 9 sur 179 (5.0 %). Les 714 points jamais rouverts ne fondent aucune exigence.
- Écart à la méthode : un échantillon en échec devait renvoyer sa lane ; le plafond de sept tours étant atteint, les points
  fautifs ont été rectifiés par écrit dans chaque fichier de lane (section « Corrections après recontrôle ») au lieu d'un nouveau tour.

## Sources refusées (jamais contournées)
Liste complète dans chaque fichier de lane. Les principales, avec ce qu'elles auraient apporté :
- **Voix** : Reddit, Quora (illisibles) ; Trustpilot (403) ; GitHub Issues (403) ; ux.stackexchange (403) ; communautés
  QuickBooks, Zoho, Salesforce, HubSpot (en partie), monday, Jobber ; forums de métier mikeholt, contractortalk,
  electriciantalk ; forums solaires fermés ; dumas.ccsd.cnrs.fr et erudit (anti-robot) ; Capterra France.
- **Fonctions** : aide de Zoho (pages vides), Xero, QuickBooks, Zendesk, monday, Tradify, Workiz, AccuLynx, EBP, OpenSolar,
  Aurora Solar, Synchroteam, Kizeo, Lucca, Gusto, ClickUp, Brevo, Foodics, Cin7 ; une partie de Shopify et de Salesforce.
- **Facilité et beauté** : système de design de l'État (systeme-de-design.gouv.fr, 403 à chaque tour), Material 3 (script),
  une partie de Polaris et d'Atlassian, Medium et uxdesign.cc, core.ac.uk, guide de la Digital Government Authority saoudienne.

## Non couvert
- **Aucun écran vu.** Ni les nôtres (étape 0 non faite : c'est le travail de la session suivante), ni ceux des références
  (lecture en texte seulement). Aucune comparaison visuelle n'est fondée ; les écrans nommés sont décrits par des pages.
- **Voix du Maroc et du Maghreb** : une thèse sur une entreprise marocaine et quelques articles ; aucun administrateur
  marocain, algérien ou tunisien parlant de ses écrans de réglages. Cherché à chaque tour à partir du deuxième.
- **Voix en arabe** : des pages d'éditeurs (Qoyod, Daftra, Salla) et des demandes de prestation ; presque aucun témoignage
  de première main sur le paramétrage, malgré plus de 60 requêtes en arabe.
- **Installateurs solaires** : aucun ne parle de ses réglages dans une page lisible ; les logiciels solaires lus (Enerflo,
  Solo, Solargraf, SolarPlus) le sont par leur documentation.
- **Logiciels français d'artisans** (Obat, Batappli, Tolteck, EBP, Praxedo, Kizeo, Extrabat) : aide refusée ou absente ;
  survolés seulement.
- **Récits de départ** causés par la configuration : deux cas, dont un publicitaire.
- **Études chiffrées absentes** : enregistrement automatique contre bouton ; usage mesuré d'une recherche dans les réglages ;
  annuler contre confirmer ; densité et alignement dans un logiciel de gestion ; beauté d'une page de réglages.
- **Réglages propres au Maroc** (ICE, IF, RC, patente, CNSS, retenue à la source, jours fériés à date lunaire) : vus dans
  deux pages produit et un guide ; aucun taux ni règle n'a été vérifié à une source officielle — ne rien en tirer sans vérifier.
- **Points non établis** : kits et grilles de prix, conversions d'unités, traductions d'interface, fenêtre de maintenance,
  objets personnalisés, confidentialité (CNDP) — une ou deux sources d'éditeur chacun, insuffisant pour une exigence.
- **Notre propre usage au-delà des comptes** : qui cherche quoi dans les réglages, combien de temps, où il abandonne — non
  mesuré ; les journaux du serveur repartent de zéro à chaque deploy.
