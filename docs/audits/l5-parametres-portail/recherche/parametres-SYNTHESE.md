# Paramètres : synthèse de la recherche (01/01/2027)

**Comment lire les preuves.** `T1-fonctions n°6` veut dire : point 6 du fichier `parametres-T1-P-fonctions.md`. Même règle pour `facilité` (fichiers `facilite-beaute`) et `voix`. Chaque point cité a passé le recontrôle. La marque « (n) » signale un point nuancé au recontrôle : il n'est utilisé que dans sa version corrigée. Les nombres d'auteurs sont ceux du recomptage. Sous trois auteurs, c'est une anecdote.

**Trois limites à garder en tête.**
- Les pages ont été lues par un outil qui les résume. Aucun produit n'a été essayé, aucun écran n'a été vu en image.
- Notre côté est connu par la lecture du code et par des comptages en production, pas par l'écran.
- Aucune étude lue ne porte sur la page de réglages d'un logiciel de gestion. Les chiffres viennent d'ailleurs, et c'est dit à chaque fois.

**Mots utiles.** *Portée* : ce qu'un changement touche (le futur seulement, ou aussi l'existant). *Journal* : la liste des changements faits. *Rôle* : un groupe de droits donné à une personne. *Cadence* : la suite des relances d'un prospect. *Bac à sable* : une copie du logiciel pour essayer sans risque. *Héritage* : une agence reprend les réglages de la société sauf exception. *WCAG* : la norme internationale d'accessibilité des écrans.

## 1. En bref

1. Moins d'entrées, rangées par objet de travail (devis, clients, stock, équipe), dans un seul menu au lieu de deux.
2. Un réglage vit à un seul endroit. On le trouve par la recherche, ou depuis l'écran où il sert.
3. Chaque page a une seule façon d'enregistrer, et dit clairement « enregistré » ou « échec ».
4. Chaque réglage sensible dit ce qu'il change : les prochains devis seulement, ou aussi les anciens.
5. Les droits viennent en quelques profils de métier. Un refus nomme le droit qui manque.
6. Avant tout envoi automatique à un client, on voit le message et on se l'envoie à soi-même.
7. À NE PAS faire : promettre « annuler » depuis le journal ; ajouter bac à sable, copies ou héritage entre sociétés.
8. À NE PAS faire : tout enregistrer sans bouton ; porter tous les réglages au téléphone.

## 2. Par axe

### 2.1 Fonctions

**Ce que font les meilleurs**
- **Des rôles prêts à l'emploi.** Jobber propose quatre profils de droits (T1-fonctions n°5). SolarPlus, outil solaire, a neuf rôles nommés par métier, et un seul peut gérer les comptes (T2-fonctions n°116). Coperniq en a cinq (T2-fonctions n°118).
- **La portée est parfois écrite.** Buildertrend : nouveaux chantiers seulement (T2-fonctions n°103). HubSpot : durée de validité appliquée aux nouveaux devis (T4-fonctions n°310 (n)). Qoyod : renommer l'entreprise change aussi les anciennes factures (T4-fonctions n°313). La règle change d'un réglage à l'autre. Il faut donc l'écrire réglage par réglage.
- **Voir avant d'envoyer.** Square montre le document comme le client le verra (T2-fonctions n°110). Okta et Easy Invoice envoient un essai à soi-même (T3-fonctions n°201, 205). Mais cinq autres produits ne décrivent aucun essai (T3-fonctions n°209) : ce n'est pas un standard.
- **Un journal lisible.** L'ancienne et la nouvelle valeur sont décrites chez deux logiciels de gestion seulement : ServiceTitan, pour les rôles et droits (T1-fonctions n°12), et Business Central, à activer table par table (T4-fonctions n°331). PostHog le fait aussi, mais c'est un autre métier (T2-facilité n°32). Revenir en arrière depuis le journal n'est pas un standard.

**Ce que disent les administrateurs**

| thème | auteurs recomptés | poids |
|---|---|---|
| E-mails et rappels partis aux clients sans le vouloir | environ 21, 12 fils | fort ; une part vise de vieilles versions d'Odoo |
| Journal des changements | 17, dont 7 l'ont vécu | moyen : presque tous sur un seul fil de comptabilité, surtout des cabinets ; aucune petite équipe nette |
| Donner juste les droits nécessaires | 11 à 13, 6 fils | fort |
| Allure des devis et factures sans code | 9 ou plus (tour 1), 8 (tour 2) | réel ; le premier groupe est ancien (2012-2022) |
| Option grisée, absente ou refusée sans raison | 6, 4 fils | moyen |
| Ne voir que ce que nous utilisons | 5 nets, 2 implicites | moyen |
| Réglage introuvable | 4 nets | faible à moyen |
| Enregistré mais sans effet | 4 (5 avec un fil du tour 2) | faible à moyen |
| Enfermé dehors après un changement de droits | 4, 2 fils | faible, mais grave |
| Par où commencer ; numérotation | 3 au plus chacun | très faible |

**Écart probable chez nous** (`inventaire-parametres.md`, `usage-prod.md`)
- Presque tout existe déjà : 33 onglets et 27 pages séparées. Le manque n'est pas dans le nombre de fonctions.
- Le même réglage vit à plusieurs endroits : TVA (2), productible et tarif (2), équipes (3), listes de contrôle (2), mode démo (2), exports (5), modèles de messages (au moins 6).
- Certains écrans montrent un bouton actif alors que le serveur refuse : Modèles de documents, Tarification, Référentiels, Réalisations.
- « Sécurité du compte » (mot de passe, double code, sessions) n'existe que dans Paramètres. Un compte normal ne peut pas l'atteindre.
- « Équipe & rôles » n'a pas de bouton pour créer un membre.
- L'usage est étroit. Sur 133 changements notés, faits par 4 personnes : rôles 66, profil de la société 29, calepinage 21, utilisateurs 12, tarification 4, notifications 1. Le journal ne couvre que les parties qui y écrivent : « absent » ne veut pas dire « inutilisé ». Ces chiffres incluent les sociétés de test.

**Proposition.** Regrouper et retirer avant d'ajouter. Les ajouts utiles sont peu nombreux : profils de rôles, portée écrite, aperçu et essai, liste de ce qui part au client.

**Honnêteté.** Le côté solaire repose surtout sur trois éditeurs (Enerflo, SolarPlus, Coperniq) ; ce sont leurs pages d'aide, pas des avis de clients. La « liste de ce qui part au client » est notre déduction, pas une demande lue.

### 2.2 Facilité

**Ce que font les meilleurs**
- **Un seul lieu.** HubSpot réunit tous les réglages à gauche, et ouvrir Réglages depuis un outil mène aux réglages de cet outil (T1-facilité n°39). Payaca est passé de 13 onglets à 7 familles, avec les anciens liens redirigés et une recherche sur ce que couvre chaque rubrique (T4-fonctions n°346 (n)).
- **Peu de niveaux.** Windows conseille 5 à 10 entrées à gauche (T3-facilité n°13). Au-delà de deux niveaux, l'usage est en général mauvais (T1-facilité n°10).
- **Une règle d'enregistrement par page.** Bouton pour les champs, effet immédiat pour les interrupteurs hors formulaire (T1-facilité n°12, 13). Jamais d'enregistrement tout seul pour l'argent ou la sécurité (T4-facilité n°16).
- **Dire pourquoi c'est bloqué**, à l'écran et pas dans une bulle (T3-facilité n°29).
- **Dire quand ça rate** : « échec du chargement », une explication, « Réessayer ». « Vide » ne s'affiche qu'après un chargement réussi (T3-facilité n°33, 34).

**Ce que les chiffres disent, avec prudence.** Dans une étude sur des logiciels de serveur, 17,3 à 48,5 % des problèmes signalés venaient du fait de trouver ou de régler un paramètre (T3-facilité n°3). C'est un autre public que le nôtre.

**Écart probable chez nous**
- La recherche ignore 12 onglets et toutes les pages séparées. Elle ouvre l'onglet, pas le champ. « relance » mène aux factures impayées, pas aux cadences.
- Cliquer sur un onglet ne change pas l'adresse. Plusieurs liens (« Activer », « Ouvrir Applications ») arrivent sur la page Société.
- Quatre façons d'enregistrer, parfois deux sur le même onglet (Leads, Avancé).
- Des erreurs cachées : « Chargement… » sans fin dans Messages ; échec montré comme une liste vide dans Référentiels, Réalisations, Statuts, Alertes KPI ; 10 erreurs avalées dans `ParametresEntreprise.jsx`.
- **Déjà là :** seuls les champs changés sont envoyés, une protection évite d'écraser le travail d'un autre, un avertissement s'affiche si l'on quitte sans enregistrer.

**Proposition.** Un menu, une recherche complète, une adresse par section, une règle d'enregistrement par page, des erreurs honnêtes.

**Honnêteté.**
- **Disputé : le bouton quand rien n'a changé.** Toujours actif chez Primer et Garden (T1-facilité n°12, T4-facilité n°12). Barre qui apparaît au changement chez Shopify (T4-facilité n°17).
- **Disputé : contrôler un champ dès qu'on le quitte.** Oui pour Baymard, et dans la plupart des cas pour NN/g (T1-facilité n°32, T3-facilité n°40 (n)). Non pour GOV.UK (T1-facilité n°33).
- **Aucune comparaison mesurée** entre menu latéral, onglets et cartes.
- **Recherche qui mène au réglage précis :** lue directement chez un seul produit, VS Code (T1-facilité n°21). Ce n'est pas un standard.
- **Téléphone :** preuve mince. Les applications lues montrent très peu de réglages de société (T2-facilité n°3, T3-facilité n°25).

### 2.3 Beauté

**Ce que font les meilleurs**
- Une seule colonne à largeur limitée, sans étirer les champs (T1-facilité n°7, 8).
- Le menu plus discret que le contenu, moins de traits, moins d'icônes colorées (T2-facilité n°23, 24).
- Les champs groupés par l'espace : 12 champs en 3 groupes de 4 paraissent moins lourds (T2-facilité n°25).
- Dans les tableaux : texte à gauche, nombres à droite, titres jamais coupés (T4-facilité n°27).
- Attention à l'excès : sur le forum de Ghost, des utilisateurs se plaignent de bruit, de texte peu lisible et de liens trop loin à droite (T2-facilité n°31).

**Écart probable chez nous.** Deux menus superposés, des onglets de 20 à 31 champs. Sur petit écran, le menu se pose en pleine largeur au-dessus du contenu, sans repli. Nos feuilles de style n'ont pas été lues.

**Proposition.** Calme et constance : même mise en page partout, groupes courts, un seul bouton principal.

**Honnêteté.** C'est l'axe le plus faible. Les appuis sont des guides d'éditeurs et un petit nombre d'avis. L'idée « plus beau semble plus facile » vient d'une étude de 1995 sur des distributeurs de billets ; elle n'excuse que de petits défauts (T2-facilité n°26). Il faudra juger sur maquette.

### 2.4 Maroc et arabe : preuve mince

Aucune voix marocaine, arabe ou d'installateur solaire n'a été trouvée. Qoyod (arabe) et EBP Maroc sont lus par leurs propres pages. La fiche Maroc d'EBP cite des fonctions françaises ; l'ICE (identifiant de l'entreprise) et la retenue à la source n'y figurent pas (T3-fonctions n°223).

## 3. Tableau des exigences

Ordre : facilité de navigation, enregistrement, droits, portée, envois, présentation, puis idées rejetées.

| id | axe | preuve | référence nommée | exigence observable à l'écran | « fait quand » | retenue, différenciante ou rejetée, et pourquoi |
|---|---|---|---|---|---|---|
| PAR-R01 | Facilité | T4-fonctions n°346 (n) ; T3-facilité n°13, 17, 20 ; T1-facilité n°10 ; T3-voix n°37, 38, 40, 41 | Payaca, Windows, Workday | Un seul menu de réglages, 5 à 10 familles, deux niveaux au plus. Les pages séparées y ont leur place ou disparaissent du menu. | On compte une seule zone de menu et 10 familles au plus ; aucune page de réglage n'est atteignable uniquement par un autre menu. | **Retenue.** 33 onglets et 27 pages pour 4 personnes qui règlent : c'est le premier gain. |
| PAR-R02 | Facilité | T2-fonctions n°106 ; T4-fonctions n°351 ; T4-facilité n°7 | Buildertrend, Joblogic | Les familles portent des noms d'objets de travail : Société, Devis et prix, Clients et relances, Chantiers et stock, Équipe et droits, Messages. Pas de famille « Avancé » fourre-tout. | Trois personnes de l'équipe placent 10 réglages dans la bonne famille sans aide ; on note les erreurs. | **Retenue.** L'onglet Avancé a 31 champs de sujets mêlés. Le choix exact des familles reste à tester. |
| PAR-R03 | Facilité | T2-fonctions n°139 ; T3-facilité n°17 | Réglages Apple (contre-exemple), GitLab | Un réglage se modifie à un seul endroit. Ailleurs, on voit au plus sa valeur et un lien. | TVA, productible, tarif, équipes, listes de contrôle, mode démo et export ont chacun un seul écran de modification. | **Retenue.** Les doublons sont relevés dans l'inventaire ; un texte y envoie même au mauvais onglet pour la TVA. L'appui extérieur est mince (un chroniqueur, un guide). |
| PAR-R04 | Facilité | T3-fonctions n°238 (n) ; T3-facilité n°13 ; T3-voix n°38 | WooCommerce, Windows | Les pages qu'on ne fait que lire (sauvegardes, limites, dépendances, délais de service, doublons, pièces jointes, diagnostic IA, couverture des traductions) sont réunies sous une seule entrée « État du système », en bas. | Le menu quotidien ne contient plus aucune page en lecture seule ; l'entrée « État du système » les ouvre toutes. | **Retenue.** On range, on ne supprime rien. |
| PAR-R05 | Facilité | T4-fonctions n°346 (n) ; T1-facilité n°39 ; T2-fonctions n°139 ; T1-voix n°1, 2 | Payaca, HubSpot | La recherche couvre toutes les sections et toutes les pages, avec les mots courants de l'équipe. Un mot à double sens donne les deux réponses, chacune avec sa famille. | « relance », « TVA », « mot de passe », « logo », « export » et « ICE » mènent chacun à la bonne section ; zéro section absente de l'index. | **Retenue.** Aujourd'hui 12 onglets et toutes les pages séparées manquent. Mener au champ exact est un plus, pas un standard. |
| PAR-R06 | Facilité | T4-fonctions n°346 (n) ; T1-facilité n°21 ; T3-facilité n°17 | Payaca, VS Code | Chaque section a sa propre adresse. Le bouton Retour marche. Les anciens liens mènent encore au bon endroit. | On copie l'adresse d'une section, on l'ouvre dans un autre onglet : même section. « Activer » et « Ouvrir Applications » arrivent sur Applications. | **Retenue.** Des liens de l'application arrivent aujourd'hui sur la mauvaise page. |
| PAR-R07 | Facilité | T2-fonctions n°138 ; T1-facilité n°39 ; T3-facilité n°17 | GitLab, HubSpot | Depuis un devis, une relance ou un chantier, un lien « Régler » mène à la section exacte. Seules les personnes autorisées le voient. | Depuis un devis, la durée de validité par défaut s'ouvre en un clic. | **Retenue**, limitée aux réglages vraiment modifiés (validité, cadences, tarif, rôles). |
| PAR-R08 | Facilité | T1-facilité n°12, 13 ; T4-fonctions n°347 ; T3-facilité n°39 ; T4-facilité n°16 | Primer, Payaca | Une page suit une seule règle : soit un bouton Enregistrer pour tout, soit des interrupteurs immédiats. Jamais les deux mêlés. | Sur chaque page, on change deux champs et un clic les enregistre tous ; aucune page n'a deux boutons Enregistrer visibles à la fois. | **Retenue.** Leads et Avancé mêlent les deux. Payaca a abandonné l'enregistrement tout seul pour un bouton par page. |
| PAR-R09 | Facilité | T4-facilité n°15, 20 ; T1-facilité n°14, 27 ; T1-voix n°23, 24, 30 | Pajamas (GitLab), Primer, norme WCAG | Après un clic, l'écran dit « Enregistré » près du bouton. En cas d'échec, la saisie reste et l'erreur est écrite près du champ. Un lecteur d'écran l'annonce. | On coupe le réseau, on enregistre : message d'échec, saisie intacte. On le rétablit : « Enregistré », et la valeur est là après rechargement. | **Retenue.** « Enregistré mais sans effet » : 4 auteurs. |
| PAR-R10 | Facilité | T4-facilité n°13 | Garden (Zendesk) | Quitter une page avec des changements non enregistrés ouvre un avertissement, sur tous les écrans de réglage. | On modifie un champ puis on clique ailleurs dans le menu : l'avertissement paraît, sur chaque page à bouton. | **Retenue.** Déjà là pour une partie ; à étendre aux pages séparées. Un seul appui extérieur. |
| PAR-R11 | Facilité | T3-facilité n°33, 34 | Ministère australien | Un échec de lecture se dit : « Chargement impossible », une phrase, « Réessayer ». « Aucun élément » ne paraît qu'après une lecture réussie. | On coupe le réseau sur Messages, Référentiels, Réalisations, Statuts et Alertes KPI : aucun chargement sans fin, aucune fausse liste vide. | **Retenue.** Une fausse liste vide peut pousser à tout ressaisir. |
| PAR-R12 | Facilité | T4-fonctions n°306, 322 ; T3-fonctions n°237 ; T3-facilité n°28, 29 ; T1-voix n°20, 25, 28, 29 | Qoyod, ServiceNow, Android, GitLab | Si l'on peut lire sans modifier, une phrase le dit en haut et aucun bouton d'enregistrement n'est proposé. Si un réglage dépend d'un autre, la raison est écrite à côté. | Avec un compte sans droit de modifier, les 4 onglets Modèles de documents, Tarification, Référentiels et Réalisations montrent la phrase et aucun bouton qui échoue. | **Retenue.** Ces 4 onglets montrent aujourd'hui un bouton que le serveur refuse. |
| PAR-R13 | Facilité | T3-facilité n°31 ; T1-fonctions n°14 ; T4-fonctions n°324 | Emarsys, ServiceTitan, Android | Une page interdite nomme le droit manquant, dit à qui le demander et offre Retour. | On ouvre l'adresse d'une section interdite : le nom du droit est en français, sans code. | **Retenue.** |
| PAR-R14 | Fonctions | T1-fonctions n°27 (n) ; T3-fonctions n°235 ; T2-facilité n°29 | Pipedrive, Connecteam, Klaviyo | « Mon compte » (mot de passe, double code, sessions, langue, notifications) est séparé de Paramètres et ouvert à tous. | Un technicien change son mot de passe seul, sans accès à Paramètres. | **Retenue.** C'est un manque de sécurité, pas un confort. |
| PAR-R15 | Fonctions | T1-fonctions n°5 ; T2-fonctions n°108, 116, 118 ; T1-voix n°10, 11, 12, 13, 14, 17 | Jobber, Buildertrend, SolarPlus, Coperniq | Quelques profils de métier prêts : direction, commercial, bureau, technicien. Chacun dit en une phrase ce qu'il permet. On copie un profil pour l'ajuster. | On crée un commercial sans ouvrir la liste détaillée des droits. | **Retenue.** Les rôles sont le premier sujet de réglage (66 sur 133). Il y a 33 rôles pour 9 comptes, sociétés de test comprises : à nettoyer d'abord. |
| PAR-R16 | Facilité | T1-fonctions n°6 ; T2-fonctions n°121 (n) ; T4-facilité n°21, 27 | Jobber, Qoyod, Workato | Les droits sont groupés par sujet. Cocher un droit coche ceux dont il dépend, et l'écran le dit. Les droits sans effet disparaissent. | On coche « modifier un devis » : « voir les devis » se coche, avec une phrase. Chaque droit affiché a un effet vérifié. | **Retenue.** L'écran des rôles n'a pas été lu dans l'inventaire : une partie existe peut-être. |
| PAR-R17 | Fonctions | T2-fonctions n°117 ; T1-voix n°15, 16 | SolarPlus | Chaque rôle dit en clair s'il voit les prix d'achat et les marges. Le refus vaut aussi pour les exports et les recherches. | Avec un rôle sans ce droit, aucun prix d'achat n'apparaît à l'écran, dans un export ou dans un PDF. | **Retenue.** Un répondant rappelle que cacher à l'écran ne bloque pas l'export (T1-voix n°16). |
| PAR-R18 | Fonctions | T1-fonctions n°17 ; T1-voix n°21, 22 | Odoo (mise en garde) | On ne peut pas retirer ses derniers droits d'administration à la société. L'écran refuse et dit pourquoi. | On essaie de rétrograder le seul administrateur : refus expliqué, rien n'a changé. | **Retenue.** Peu d'auteurs (4), mais l'accident bloque toute la société. |
| PAR-R19 | Fonctions | T2-fonctions n°103, 109, 134 ; T3-fonctions n°210, 212 ; T4-fonctions n°310 (n), 312, 313, 314 | Buildertrend, HubSpot, Qoyod, Zoho | À côté du bouton, une phrase dit la portée : « Vaut pour les prochains devis. Les devis envoyés ne changent pas. » Nom, logo et identité de la société ont leur propre phrase. | On change validité, TVA, tarif et logo : pour chacun, la phrase est juste et un devis déjà envoyé garde ses chiffres. | **Retenue.** Sens confirmé chez plusieurs éditeurs, mais la règle varie : la vérifier chez nous réglage par réglage avant d'écrire la phrase. |
| PAR-R20 | Fonctions | T1-fonctions n°12, 28 ; T4-fonctions n°331 ; T2-facilité n°32, 33 ; T2-voix n°1 à 8, 10, 11 | ServiceTitan, Business Central, PostHog | Le journal dit qui, quand, quel réglage, ancienne valeur, nouvelle valeur, en mots de l'équipe. On filtre par section et par personne. Il est accessible depuis la section. | On change le tarif : une ligne lisible paraît avec les deux valeurs, sans nom technique. | **Retenue, petite.** Le journal existe déjà ; il s'agit de le rendre lisible et complet. Voix surtout de cabinets comptables. |
| PAR-R21 | Fonctions | T2-fonctions n°110 ; T3-fonctions n°208 (n), 240 ; T1-voix n°31, 32 ; T2-voix n°23, 24, 26, 28, 34 | Square, GoHighLevel | En réglant l'allure d'un document ou d'un message, on voit le résultat comme le client, avec un exemple rempli. | On change le logo ou la couleur : l'aperçu change avant d'enregistrer. | **Retenue.** À faire pour le devis d'abord. |
| PAR-R22 | Fonctions | T3-fonctions n°201, 202, 203, 205, 206 | Okta, AfterShip, AppDirect, Easy Invoice | « M'envoyer un essai » envoie le message à soi-même, marqué comme essai. Il est proposé avant d'activer un envoi automatique. | On clique : le message arrive à sa propre adresse, rien ne part au client. | **Retenue.** Lu chez quatre produits, absent des pages de cinq autres (T3-fonctions n°209) : utile, mais pas un standard. |
| PAR-R23 | Fonctions | T3-voix n°1 à 8, 10, 12, 13, 16 à 18 ; T4-fonctions n°350 ; T3-fonctions n°234 | Commusoft, Connecteam | Une page « Ce qui part au client » : chaque message automatique, son déclencheur, son canal, son destinataire, un interrupteur. | Le nombre de lignes égale le nombre d'envois automatiques trouvés dans le code ; en couper un arrête l'envoi, vérifié par un essai. | **Différenciante.** Le problème est bien attesté (environ 21 auteurs, 12 fils). La page unique est notre déduction : aucune voix ne la demande ainsi. |
| PAR-R24 | Fonctions | T3-fonctions n°213 ; T1-facilité n°21 ; T3-facilité n°7 | Cosmolex, VS Code, Oracle | « Remettre le texte d'origine » sur un modèle, avec une confirmation. Un texte modifié est signalé. | On modifie un modèle, on remet l'origine : le texte de départ revient. | **Retenue**, limitée aux modèles et aux tarifs. Ce n'est pas un « annuler » général. |
| PAR-R25 | Fonctions | T4-fonctions n°338, 339 ; T1-fonctions n°21 (n) | Business Central, Oracle (contre-exemple), Odoo | Un import de données ou de réglages montre d'abord ce qui sera créé, changé ou refusé. Rien ne s'écrit avant l'accord. | On charge un fichier avec deux erreurs : elles sont listées, et rien n'a été écrit. | **Retenue.** Utilisé rarement : ne pas l'enrichir au-delà. |
| PAR-R26 | Facilité | T1-fonctions n°26, 32 ; T2-fonctions n°127, 128, 130 ; T1-facilité n°22, 25, 26 | GitHub, Primer, Zoho, ERPNext | Les gestes à risque (purger, réinitialiser, supprimer) sont en bas, à part, avec un bouton qui nomme l'acte. L'écran dit ce qu'on peut récupérer et pendant combien de temps. | Aucun geste à risque ne touche un réglage courant. Chaque confirmation nomme ce qui sera perdu. | **Retenue.** |
| PAR-R27 | Facilité | T3-fonctions n°227 ; T2-fonctions n°114, 119, 135 (n) | MangoApps, Enerflo, Coperniq | Une courte liste « Il reste à régler » ouvre directement l'étape. Elle disparaît une fois finie. Quand un réglage manque ailleurs, le message dit lequel et mène au bon endroit. | Sans RIB ni logo, la liste les cite et un clic ouvre le champ. Tout rempli, la liste n'est plus là. | **Retenue, petite.** « Par où commencer » n'a que 3 auteurs au plus. On simplifie « Prise en main », on n'ajoute pas un écran. |
| PAR-R28 | Fonctions | T2-fonctions n°116 ; T4-facilité n°10 | SolarPlus, Google Admin | Ajouter, suspendre, changer de rôle et réinitialiser un mot de passe se font au même endroit que la liste des membres. | Depuis « Équipe et droits », on ajoute un membre avec son rôle sans changer de page. | **Retenue.** Rôles et utilisateurs font 78 changements sur 133, et cette page n'a pas de bouton de création. |
| PAR-R29 | Facilité | T4-facilité n°32, 33, 34, 37, 38 ; T1-facilité n°5 (n) ; T3-fonctions n°236 (n) | Material, Ring UI, GOV.UK, Android | Un libellé nomme le réglage en peu de mots, sans négation ni code interne. Une phrase d'aide au plus, et rien d'essentiel caché dedans. La valeur actuelle se voit sans ouvrir. | On relit chaque page à voix haute : aucun sigle inexpliqué, aucune aide de plus de trois lignes. | **Retenue.** |
| PAR-R30 | Beauté | T1-facilité n°7, 8 ; T2-facilité n°23, 24, 25, 31 | Windows, Linear, Android | Une colonne à largeur limitée. Groupes courts séparés par de l'espace. Menu plus discret que le contenu. Icônes seulement si elles aident. | Sur grand écran, le contenu ne s'étire pas. Aucun groupe ne montre plus d'une poignée de champs sans titre. | **Retenue.** Preuve mince : à juger sur maquette par le fondateur. |
| PAR-R31 | Beauté | T4-facilité n°26, 27, 28 | NN/g, EUI (Elastic) | Dans les tableaux (rôles, membres, tarifs) : titres visibles au défilement, première colonne fixe, nombres à droite. | On fait défiler la grille des droits : le nom du droit et celui du rôle restent visibles. | **Retenue.** Guides seulement, pas de mesure. |
| PAR-R32 | Facilité | T3-facilité n°12, 14 ; T1-facilité n°28 | VA, Windows, norme WCAG | Sur petit écran, le menu se replie derrière un bouton et le contenu vient en premier. Rien ne déborde sur le côté, sauf les grands tableaux. | À 320 pixels de large, le premier réglage est visible sans faire défiler tout le menu. | **Retenue.** Aujourd'hui le menu s'affiche en entier avant le contenu. |
| PAR-R33 | Facilité | T4-facilité n°10 ; T2-facilité n°3 ; T3-facilité n°25 | Google Admin, Stripe, Shopify | Au téléphone, deux gestes urgents se font sans gêne : suspendre un compte, réinitialiser un mot de passe. Le reste se lit, sans plus. | Au téléphone, on suspend un compte en moins d'une minute, sans zoomer. | **Retenue, petite.** Preuve mince ; l'étendue est à trancher (section 4). |
| PAR-R34 | Facilité | T2-facilité n°14, 17, 18 | Wikimedia | Dans l'écran ou les modèles en arabe, téléphones, e-mails, RIB et ICE restent lisibles de gauche à droite. | On saisit un numéro +212 dans un modèle arabe : l'ordre des chiffres et le signe + sont justes. | **Retenue** pour les textes envoyés en arabe. Aucune preuve ne demande un écran de réglages en arabe. Les points cités parlent des téléphones et e-mails ; RIB et ICE sont notre extension. |
| PAR-R35 | Fonctions | T4-fonctions n°320 ; T3-fonctions n°223 | Dynamics, pour l'idée de revoir ensemble les réglages liés | Ce qui va ensemble se voit ensemble : cadences de relance avec les heures d'appel autorisées ; identité marocaine (ICE, IF, RC, patente, CNSS) avec la mention des documents où elle s'imprime. | On règle une cadence et l'heure d'appel sur la même page. Chaque identifiant dit où il paraît. | **Différenciante.** Les champs existent déjà, c'est un rangement. L'idée vient de notre inventaire ; aucun concurrent lu ne montre cet ensemble. |
| PAR-R36 | Fonctions | T1-fonctions n°12, 28 ; T4-fonctions n°331 ; T2-facilité n°33 ; T3-fonctions n°214 (n) | HubSpot (autre objet) | Annuler un changement depuis le journal. | Sans objet. | **Rejetée.** Aucun journal lu ne le décrit pour les réglages. HubSpot restaure la version d'un automatisme, pas un réglage. L'ancienne valeur affichée suffit pour la ressaisir. |
| PAR-R37 | Fonctions | T1-fonctions n°25 ; T4-fonctions n°301, 302, 335, 336, 337, 341 | Zoho, HubSpot, Sage, Adobe | Bac à sable, copie de réglages entre sociétés, valeurs héritées par agence. | Sans objet. | **Rejetée.** Conçu pour de grandes organisations ou plusieurs sociétés. Ici, une petite équipe et 133 changements. L'aperçu et l'essai couvrent le besoin. |
| PAR-R38 | Facilité | T3-fonctions n°219 ; T3-facilité n°20 | SmartSuite, Workday | Favoris ou pages épinglées dans les réglages. | Sans objet. | **Rejetée.** Avec 10 familles au plus et une recherche complète, c'est un deuxième menu de plus. |
| PAR-R39 | Facilité | T1-fonctions n°31 ; T3-fonctions n°224 ; T1-facilité n°43 (n) | Microsoft 365, Janus | Un bouton « mode simple / mode avancé ». | Sans objet. | **Rejetée.** Deux versions du même écran à expliquer et à tenir à jour. Regrouper (R01, R04) donne le même calme. Un réglage caché par un mode redevient introuvable. |
| PAR-R40 | Facilité | T4-facilité n°16, 20 ; T4-fonctions n°347 ; T1-facilité n°13 | Payaca, NN/g | Tout enregistrer tout seul, sans bouton. | Sans objet. | **Rejetée.** Déconseillé pour l'argent et la sécurité, or prix et droits sont le cœur de ce module. Un produit a fait marche arrière. |
| PAR-R41 | Facilité | T1-facilité n°22, 24, 26 | Primer, NN/g, norme WCAG | Une confirmation, ou un mot à retaper, à chaque enregistrement. | Sans objet. | **Rejetée.** À garder pour ce qui ne se rattrape pas (R26). Trop de confirmations font cliquer sans lire. |
| PAR-R42 | Facilité | T2-facilité n°3, 9 ; T3-facilité n°25 | Stripe, Shopify | La totalité des réglages pensée pour le téléphone. | Sans objet. | **Rejetée.** Les applications lues ne le font pas. La demande lue se limite à 2 auteurs, une anecdote. |
| PAR-R43 | Fonctions | T3-fonctions n°217 ; T2-voix n°23, 24, 26 | WorkGuru | Un éditeur libre de documents, ou des modèles Word à charger. | Sans objet. | **Rejetée ici.** Le besoin d'allure est réel, mais l'aperçu et quelques options (R21) y répondent. Aucun modèle de document personnalisé n'existe chez nous, et un texte libre peut montrer un mauvais chiffre au client. |

**Décompte :** 43 lignes, dont 33 retenues, 2 différenciantes, 8 rejetées.

## 4. Ce qui est à trancher par le fondateur

1. **La forme du menu.**
   - A. Menu à gauche, toujours visible. Le plus cité : HubSpot, Windows, CodePen passé des onglets du haut à un menu vertical (T1-facilité n°39, T3-facilité n°13, 21).
   - B. Page d'accueil en cartes, puis une page par famille. Citée chez MangoApps (T3-fonctions n°226) et dans un projet jamais construit (T4-facilité n°7).
   - Aucune comparaison mesurée. La maquette tranchera. Le menu à gauche est le plus proche de ce que nous avons.
2. **Le bouton Enregistrer quand rien n'a changé.**
   - A. Toujours visible et actif (T1-facilité n°12, T4-facilité n°12). Simple, jamais de bouton mort.
   - B. Une barre « Enregistrer / Annuler » qui paraît au premier changement (T1-facilité n°17, T4-facilité n°17). On voit tout de suite qu'il reste quelque chose à enregistrer.
   - Pas d'étude. Choisir l'un des deux et s'y tenir partout.
3. **Quand signaler une erreur de saisie.**
   - A. Dès qu'on quitte le champ (T1-facilité n°32, T3-facilité n°40 (n)).
   - B. Seulement au moment d'enregistrer (T1-facilité n°33).
   - Les sources sérieuses se contredisent. Le seul essai chiffré lu date de 2009 : un formulaire d'inscription, 22 testeurs (T1-facilité n°31).
4. **Le sort des parties jamais remplies.** En production, zéro ligne pour : modèles de messages, modèles d'e-mail, traductions modifiées, conditions de paiement, statuts personnalisés, règles d'approbation, modèles de documents sur mesure, réglages de caisse.
   - A. Les retirer du menu et garder les données.
   - B. Les montrer seulement si l'application liée est active.
   - C. Les garder.
   - Les voix vont vers « ne voir que ce que nous utilisons » (5 auteurs nets, 2 implicites). Mais zéro peut aussi vouloir dire « introuvable ».
5. **Où vivent les membres et les rôles.**
   - A. Tout dans Paramètres, « Équipe et droits ».
   - B. Tout dans la page Utilisateurs, avec un lien depuis Paramètres.
   - Aucune preuve ne tranche. Un seul des deux, pas les deux.
6. **Une famille interdite : cachée ou expliquée ?**
   - A. Cachée (T1-fonctions n°14, T3-facilité n°28). Menu plus court.
   - B. Visible avec une phrase (T4-fonctions n°306). On sait que cela existe.
   - GitLab fait les deux : caché faute de droit, expliqué si un autre réglage commande (T3-facilité n°28, 29).
7. **Ce qu'on peut changer au téléphone.**
   - A. Deux gestes urgents seulement (R33).
   - B. Aussi les petits réglages courants, comme une durée ou un message.
   - Preuve mince. Mieux vaut demander à ceux qui règlent s'ils l'ont déjà fait au téléphone.
8. **Prévenir quand le RIB ou les droits changent.**
   - A. Un e-mail au fondateur à chaque changement sensible. Lu chez un seul produit (T4-fonctions n°332).
   - B. Le journal seulement (R20).
   - Un RIB changé touche l'argent reçu. Le risque est clair, mais l'usage chez les autres n'est pas établi.

## 5. À essayer à l'écran avant d'écrire une tâche

Rien de ceci n'a été joué. L'inventaire vient du code seul.

1. **Les trois tâches réelles, chronométrées** avec une personne de l'équipe : ajouter un membre, changer la validité d'un devis, modifier une cadence. Noter les hésitations.
2. **La validité :** la changer, puis regarder un nouveau devis, un devis déjà envoyé et son PDF. « Modèles de documents » contient un texte « 30 jours » écrit en dur ; le lien entre les deux n'est pas vérifié.
3. **Nom, logo, couleur, RIB :** les changer sur une société de test, puis rouvrir un PDF déjà envoyé. A-t-il bougé ?
4. **Un compte responsable sans droit de modifier :** ouvrir Modèles de documents, Tarification, Référentiels, Réalisations. Que dit l'écran au clic ?
5. **Réseau coupé** sur Messages, Référentiels, Réalisations, Statuts, Alertes KPI.
6. **La recherche :** « relance », « TVA », « mot de passe », « ICE », « export ».
7. **Leads et Avancé :** modifier un champ à bouton et un champ immédiat, puis quitter. Qu'est-ce qui est gardé ?
8. **L'écran des rôles :** il n'a pas été lu. Vérifier les droits dépendants, la copie d'un rôle, le retrait du dernier administrateur.
9. **Le journal :** les valeurs avant et après sont-elles lisibles par un non-technicien ? Quelles parties n'y écrivent pas ?
10. **Petit écran :** hauteur du menu avant le premier réglage ; bouton Enregistrer visible quand le clavier est ouvert.
11. **Ce qui part au client :** dresser la liste des envois automatiques depuis le code. Sans elle, R23 ne peut pas être chiffrée.

## 6. Tour par tour

Une « recherche » est une question tapée dans un moteur. Un « point » est un fait relevé sur une page.

**Fonctions**

| tour | cherché | lu | nouveau |
|---|---|---|---|
| 1 | Jobber, ServiceTitan, Odoo, Zoho en détail ; survol de onze autres | 39 sources, 40 points | premier tour, pas de part |
| 2 | autres produits, solaire, arabe, portée, sauvegardes | 31 sources, 41 points | 8 thèmes ; aucune part donnée |
| 3 | essai d'envoi, aperçu, retour en arrière, France et Maroc, petites équipes de terrain | 34 sources, 40 points | 4 thèmes, « nettement plus que 5 % » |
| 4 | portée affichée, retour à une valeur, copie, dépendances | 40 pages, 54 points | 4 thèmes, 20 points sur 54, environ 37 % (environ 24 % sans le premier thème) |

**Facilité et beauté**

| tour | cherché | lu | nouveau |
|---|---|---|---|
| 1 | guides d'éditeurs et normes | 39 pages, 45 points | premier tour, pas de part |
| 2 | téléphone, arabe, beauté, journal, bouton | 38 pages, 51 points | 9 thèmes ; aucune part donnée |
| 3 | navigation, droits, états d'erreur, accessibilité, refontes mesurées | 42 pages, 50 points | 4 thèmes, environ 19 % |
| 4 | menu, onglets ou cartes, téléphone, barre d'enregistrement, écrans denses, libellés | 37 pages, 38 points | 3 thèmes, 13 points sur 38, environ 34 % (environ 13 à 15 % des thèmes) |

**Voix**

| tour | cherché | lu | nouveau |
|---|---|---|---|
| 1 | forums Frappe, Odoo, Dolibarr, Zoho ; avis EspoCRM | 37 pages, 51 points | premier tour, pas de part |
| 2 | Xero, Sage, LinuxFr, avis Trustpilot | 36 pages, 47 points | 2 thèmes ; aucune part donnée |
| 3 | avis sur les outils de métier, Xero, Odoo, Frappe | 31 pages, 41 points | 1 thème sur 5, « bien au-dessus du seuil de 5 % » |

**Arrêt.** La recherche s'est arrêtée après quatre tours, trois pour les voix. La règle du brief n'est pas atteinte : ni deux tours de suite à 5 % de nouveauté ou moins, ni le septième tour. D'autres thèmes restent donc probablement à trouver.

**Recontrôle**

| lane | points | confirmés | nuancés | non retrouvés | invérifiables |
|---|---|---|---|---|---|
| Fonctions | 169 sur 175 | 132 | 22 | 1 | 14 |
| Facilité et beauté | 184 sur 184 | 140 | 25 | 0 | 19 |
| Voix | 139 sur 139 | 122 | 13 | 0 | 4 |

## Non couvert

**Ce qu'aucun tour n'a trouvé**
- Une étude propre aux pages de réglages d'un logiciel de gestion.
- Une comparaison mesurée entre menu latéral, onglets et cartes, ou entre les deux comportements du bouton Enregistrer.
- Une voix marocaine, arabe ou d'installateur solaire.
- Le rôle et la taille d'entreprise de la plupart des auteurs cités.
- Un produit qui montre tous ses envois automatiques aux clients sur une seule page.
- Une image d'écran : tous les jugements de beauté viennent de textes.

**Ce que nous n'avons pas lu chez nous**
- L'écran des rôles, la page Journal, la page Entités, les feuilles de style, et les contrôles de droits du serveur hors de Paramètres.

**Sites qui ont refusé la lecture**
- Aides et communautés d'éditeurs : Tradify, Salesforce (développeurs et administrateurs), communauté HubSpot, Wafeq, Workiz, Wave, Yext, FieldPulse, MoonInvoice, SAP, Zendesk, 3CX, Workday Canvas, Oracle Alta, Personio, blog Frappe.
- Avis, forums et presse : Capterra (.fr et .com), Mozilla Connect, MacRumors, Minecraft Feedback, Medium, Indie Hackers, TechRepublic, CORE, SaaSFrame, Khamsat, Hsoub Academy.

**Sites dont l'adresse n'a pas répondu** (panne de nom de domaine de notre côté ou du leur, ce n'est pas un refus)
- Métier et solaire : OpenSolar, ServiceM8, Housecall Pro, Aurora Solar, Reonic, Solargraf, Scanifly, Buildxact, communauté Jobber.
- Gestion : QuickBooks, Dolibarr (site et wiki), EBP (site français), Clementine, OpenConcerto, communauté Sage (tour 4).
- Systèmes de design et forums : Cloudscape, Carbon, Atlassian, PatternFly, design public américain, Firefox, Hacker News, communautés Atlassian et Monday, ElectriciansForums, Hsoub I/O. D'autres n'ont manqué qu'à un tour (Stripe, Intercom, Discourse, Moodle, VS Code).
- Au recontrôle seulement : Fergus, Wafeq (site), JobNimbus, Google Workspace, ServiceM8 (développeurs), Gainsight, Esper, Android (source), trois fils Jira. Les points concernés ne fondent rien ici.

**Lus en partie :** le guide d'Apple sur les réglages (titre seul) et le guide de démarrage d'Axonaut (PDF illisible).
