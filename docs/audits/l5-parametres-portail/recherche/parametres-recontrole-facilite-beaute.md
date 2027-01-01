# Paramètres — recontrôle neuf de la lane P-facilite-beaute (tours 1 à 4)

Date : 01/01/2027. Recontrôle par un agent qui n'a fait aucune des recherches.

## Ce qui a été fait

- Points de donnée dans les quatre fichiers : **184** (T1 : 45, T2 : 51, T3 : 50, T4 : 38).
- Points recontrôlés : **184 sur 184** (la page citée a été demandée pour chacun ; pas un échantillon).
- Liens des « écrans de référence nommés » : tous demandés.
- Recherches web : **7** (plafond 20). Aucune adresse redemandée, aucune copie d'archive, aucun navigateur.
- Lecture : WebFetch, qui reste un lecteur qui résume. Texte complet reçu pour quelques pages (Android design, Windows,
  Apple, Stripe, Microsoft « Mirroring ») ; étude FSE 2015 lue directement dans le texte extrait de son PDF. Les autres
  verdicts reposent sur les passages rapportés par le lecteur.
- **Écart à la consigne, à savoir** : la demande voulait le passage exact (20 mots au plus) par point. Je ne recopie pas les
  passages des pages (limite de citation d'œuvres protégées) : la dernière colonne donne le sens de la page avec mes mots et
  ses chiffres, à relire à l'adresse du fichier de lane. Une seule citation courte, au point T1-12.
- Deux pages contenaient du texte destiné aux agents (pydantic.dev ; docs.stripe.com, qui propose d'installer un outil) :
  ignoré.

## Décompte

| fichier | CONFIRMÉ | NUANCÉ | NON RETROUVÉ | INVÉRIFIABLE | total |
|---|---|---|---|---|---|
| T1 | 35 | 6 | 0 | 4 | 45 |
| T2 | 35 | 7 | 0 | 9 | 51 |
| T3 | 37 | 7 | 0 | 6 | 50 |
| T4 | 33 | 5 | 0 | 0 | 38 |
| **Total** | **140** | **25** | **0** | **19** | **184** |

« NON RETROUVÉ » = 0 au niveau des points entiers ; quand seule une partie d'un point manque à la page, le verdict est NUANCÉ.

INVÉRIFIABLE : presque toujours un nom de domaine non résolu par l'outil (`ENOTFOUND`). Cela ressemble à des pannes de
l'outil, pas à des refus des sites (d'autres pages de design.va.gov, m1.material.io et developer.chrome.com ont répondu
pendant la même passe). Non retentées, selon la consigne. INVÉRIFIABLE ne veut donc pas dire faux.

## À retirer ou à reformuler

### Change un écran

1. **Bouton Enregistrer, Grafana (T1-16, repris en T2, T3, T4).** La règle « activé seulement après un changement » est
   celle de l'enregistrement **en ligne** (champs ou lignes), pas une règle générale de formulaire. Un résultat de moteur
   sur la même page (résumé) ajoute que Grafana déconseille de **cacher** le bouton jusqu'à un changement. Si cela se
   confirme, la « troisième voie » du tour 4 (barre qui n'existe qu'après un changement) ne concilie pas Grafana.
2. **« Recherche qui mène au réglage précis » (synthèse T1, « 6 sources »).** HubSpot, Firefox et Chatwoot disent qu'on
   cherche dans les réglages, pas que la recherche ouvre le champ. Appui direct lu : VS Code (liste filtrée de réglages,
   adresse propre à un réglage). La source Android n'a pas pu être relue. Ne pas écrire « 6 sources ».
3. **Fil d'Ariane dans les résultats de recherche (T1-4).** Seule règle (Android AOSP) non relue ; le résumé de moteur de
   la même page ne le montre pas. Reste : une demande isolée (T3-9). Ne pas en faire une exigence sur cette preuve.
4. **Droits : cacher / désactiver / lecture seule (T3-27 à 30).** La page Smashing citée n'a pas répondu ; la règle est
   reprise sur le site du même auteur (smart-interface-design-patterns.com/articles/hidden-vs-disabled/), à citer à sa
   place. T3-30 (lecture seule GitLab) est une **proposition non livrée**. GitLab (T3-28, 29) et Emarsys (T3-31) tiennent ;
   ils divergent sur l'infobulle.
5. **Saisie d'un nom pour confirmer, « seconde source » (T2-38).** L'extension Dotance annonce **moins de 10
   installations** : ne pas la présenter comme un écran de référence ni comme une vraie confirmation. Primer (T1-22) et
   Smashing (T1-25) tiennent seuls.
6. **Droite à gauche.** Les règles tiennent (Apple, Wikimedia, Microsoft, article développeur). À corriger : T2-20, les
   16 px et l'interligne 1,5 des Émirats sont des règles **générales**, pas propres à l'arabe (seul « pas d'espacement de
   lettres » vise l'arabe ; le texte justifié est proscrit dans les deux langues). T2-19 : la page montre un mot arabe
   élargi. T2-15 (Material) et T2-22 (Chrome) : non relus.
7. **Accessibilité.** T1-29 : la cible de 24 px a des exceptions (dont l'espacement) et le critère 3.3.7 est de niveau A,
   pas AA. T2-7 le dit mieux. 320 px (1.4.10), 3.3.4, 4.1.3, 2.4.11, 2.5.7 : conformes au texte du W3C, niveau AA.

### Chiffres

8. **Étude CHI 2014 (T2-45, 47, 48).** 65 personnes, 20 règles, 3 formulaires : confirmés (résumé officiel et billet
   research.google). Les **-18 % à -33 %**, les rangs **7e et 9e** et la « règle jugée la plus grave » ne sont **pas
   vérifiés** : le PDF cité ne répond pas, et ni le résumé officiel ni le billet ne donnent de pourcentage. Ne pas les
   écrire dans la synthèse sans relecture du PDF. T2-46 (format annoncé avant, erreurs bien placées) : confirmé par le
   billet.
9. **« Moins de 5 % » (T1-19).** Exact, mais : plusieurs centaines d'utilisateurs de Microsoft Word, grand public (les
   programmeurs et graphistes en changeaient beaucoup), année de l'étude non dite, billet de 2011. Ne dit rien d'un ERP.
10. **6,1 à 16,7 % (T3-1).** Exact, mais ce sont des **paramètres de configuration de logiciels serveur** (stockage,
    Apache, MySQL), pas des pages de réglages. T3-2 : 53,3 % est le haut d'une fourchette **17,5 à 53,3 %** (MySQL, 45
    erreurs).
11. **Seuil de 15 réglages (T1-1)** : confirmé (Android, applications mobiles). La page Windows (source de T1-8) vise plutôt
    4 ou 5 réglages au total : ces seuils parlent d'applications grand public, pas d'un ERP d'une centaine de sections.
12. **VA « 4 ou 5 sections », « onglets au mieux 3 » (T3-10, 11, 47)** : non relus. Les seuils de Windows (T3-13, 14) sont
    confirmés et peuvent porter la règle seuls.

### Formulations

13. T1-5 : la liste de verbes à éviter n'a pas « Configurer » (elle a : définir, changer, modifier, éditer, gérer,
    utiliser, sélectionner, choisir, en anglais).
14. T1-42 : le reproche de page fourre-tout visait la page « Newsletter » de Buttondown, pas la page unique.
15. T1-43 : Toptal demande de séparer l'avancé, pas de le replier.
16. T2-4 : « listes plus courtes » n'est pas dans le billet Linear.
17. T2-30 : fil Ghost n° 2, la répartition « 6 contre, 2 pour, 2 neutres » ne se reproduit pas (environ 5 / 2 / 3).
18. T2-35 : l'heure absolue peut être au survol ; le groupage vise des retouches rapprochées d'une même fiche, pas « un
    enregistrement ».
19. T2-40 : le groupage de Simple History ne vise que les réglages de l'extension elle-même.
20. T2-44 : la phrase « garder le bouton actif » est celle d'un guide cité par l'auteur.
21. T3-8 : la page ne dit pas que le fil d'Ariane est absent des résultats. T3-26 : « envisager », pas « doit ». T3-40 :
    « dans la plupart des cas », pas « jamais ». T3-44 : le W3C accepte un groupe **ou** fieldset/legend ; MDN n'en parle
    pas. T3-23 : « jugé dur à trouver » non rapporté.
22. T4-2 : 4 clics depuis la **page d'accueil des réglages**, pas depuis l'accueil. T4-22 : vue **proposée**. T4-23 : deux
    listes d'états mêlées, et « dire pourquoi et qui peut » ne vise que le retrait de rôles sensibles. T4-25 : NN/g ne dit
    pas « préféré ». T4-19 : la conséquence (« on ne sait pas si l'on a changé ») n'est pas confirmée.
23. Synthèse T4 « rangement par portée, 5 éditeurs » : la portée (organisation / projet / compte) est nette chez Expo et
    Sentry ; JumpCloud parle d'un menu au survol, Pydantic d'un menu repliable, Statsig d'une remontée dans le menu.

## Écrans de référence nommés

| écran | s'ouvre | montre ce qui est dit |
|---|---|---|
| VS Code (T1) | oui | oui : filtre, barre « modifié », remise par défaut, adresse d'un réglage |
| Windows / WinUI Gallery `SettingsPage.xaml` (T1) | oui | oui : cartes et dépliants avec icône ; c'est un écran d'exemple (thème, son) |
| Shopify gabarit Settings (T1) | oui | oui : barre d'enregistrement, sous-titres, badge d'état « non connecté » |
| Android AOSP (T1) | non (DNS) | non vérifié |
| Primer suppression, nommé « GitHub » (T1) | oui | confirmation par saisie et bouton nommé : oui. C'est un guide, pas l'écran GitHub, et sans journal d'audit |
| Google Workspace journal (T1) | oui | en partie : ancienne et nouvelle valeur pour certains événements |
| HubSpot (T1) | oui | oui |
| Firefox 2026 (T1) | oui | oui |
| Linear 2024 (T2) | oui | oui : quatre sections, tableaux d'utilisateurs et d'équipes, notifications par canal |
| Slack mobile (T2) | oui | oui (billet de 2020) |
| GoHighLevel (T2) | non (DNS) | non vérifié |
| PostHog (T2) | oui | oui : avant / après, filtres ; pas d'annulation |
| Dotance (T2) | oui | oui d'après la fiche, mais moins de 10 installations |
| GNOME (T2) | non (DNS) | non vérifié |
| MangoApps (T3) | oui | cartes, accès rapide, filtrage par rôle : oui ; « la recherche remplace les cartes » : non rapporté |
| Windows NavigationView (T3) | oui | oui |
| VA navigation latérale (T3) | oui | oui : repli derrière un bouton |
| Firefox bug 2014603 (T3) | oui | oui : fil d'Ariane en en-tête, livré en 151 |
| GitLab lecture seule (T3) | oui | proposition, non livrée |
| Emarsys écran interdit (T3) | oui | oui |
| Ministère australien (T3) | oui | oui : échec avec Réessayer |
| Google Admin téléphone (T4) | oui | oui : comptes, groupes, appareils, journaux |
| Workato (T4) | oui | oui : sections, droits dépendants cochés ensemble |
| GitLab « mon rôle » (T4) | oui | tiroir proposé ; chiffres absents |
| Sentry (T4) | oui | oui : trois portées |
| Expo (T4) | oui | oui : pages Sécurité et Avancé (captures non vérifiées) |
| Shopify barre (T4) | oui | oui : comparaison à la valeur enregistrée |

## Tableau des points

« s. N » = numéro de source dans le fichier de lane. Verdicts : CONFIRMÉ, NUANCÉ, INVÉRIFIABLE.

### T1

| fichier | n° | affirmation | source | verdict | ce que dit la page, ou raison |
|---|---|---|---|---|---|
| T1 | 1 | Sous-écrans à partir de 15 réglages | s.1 Android design | CONFIRMÉ | Règle écrite telle quelle : 15 ou plus, regrouper sous un sous-écran |
| T1 | 2 | Plus de 10-15 éléments submergent ; « Avancé » dès 3 | s.2 AOSP | INVÉRIFIABLE | Domaine non résolu ; un résumé de moteur concorde (ne fonde rien) |
| T1 | 3 | La vue d'ensemble montre la valeur actuelle | s.2 AOSP | INVÉRIFIABLE | Idem ; résumé concordant |
| T1 | 4 | Résultat de recherche : titre, sous-texte, fil d'Ariane | s.2 AOSP | INVÉRIFIABLE | Idem ; le résumé ne montre pas cette règle |
| T1 | 5 | Même nom groupe / sous-écran ; pas de verbes génériques | s.1 | NUANCÉ | Même nom : oui ; « Configurer » n'est pas dans la liste |
| T1 | 6 | Réglage dépendant sous son parent, grisé avec la raison | s.1 | CONFIRMÉ | Sous le parent, brève explication de l'indisponibilité |
| T1 | 7 | Écran large : liste et détail, largeur maximale | s.1 | CONFIRMÉ | Pas de pleine largeur ; largeur maximale ou contenu d'appoint |
| T1 | 8 | Windows : une colonne 1000-1100 px, une carte par réglage | s.3 | CONFIRMÉ | Conforme ; page mise à jour le 16/12/2026 |
| T1 | 9 | Un seul niveau de dépliage ; grisé expliqué | s.3 | CONFIRMÉ | Les deux règles figurent |
| T1 | 10 | Au-delà de 2 niveaux, utilisabilité faible | s.21 NN/g 2006 | CONFIRMÉ | Conforme (« en général ») |
| T1 | 11 | Navigation verticale à gauche, à droite en RTL | s.19 NN/g 2021 | CONFIRMÉ | Conforme ; la page ne parle pas des réglages |
| T1 | 12 | Un mode par formulaire ; un bouton ; toujours actif | s.4 Primer | CONFIRMÉ | Vise aussi le formulaire inchangé : « disable the save button if the form is invalid or unchanged » est proscrit (Primer) |
| T1 | 13 | Explicite pour champs et listes, immédiat pour interrupteurs | s.4 | CONFIRMÉ | Conforme |
| T1 | 14 | Saisies conservées en cas d'échec ; pas de toasts | s.4 | CONFIRMÉ | Toasts évités « pour l'instant », pour l'accessibilité |
| T1 | 15 | Auto seulement à faible impact, jamais mêlé | s.6 Grafana | CONFIRMÉ | Aussi exclu pour ce qui touche d'autres personnes |
| T1 | 16 | Bouton actif après changement ; alerte ; portée annoncée | s.6 | NUANCÉ | L'activation après changement est dans l'enregistrement en ligne ; alerte et nombre d'utilisateurs : oui |
| T1 | 17 | Barre Enregistrer / Annuler ; sous-titres ; état | s.8 Shopify | CONFIRMÉ | Conforme |
| T1 | 18 | Interrupteur à effet immédiat, pas dans un formulaire | s.16 NN/g 2018 | CONFIRMÉ | Conforme |
| T1 | 19 | Moins de 5 % avaient changé un réglage | s.22 UIE 2011 | CONFIRMÉ | Utilisateurs de Word, plusieurs centaines de fichiers ; année d'étude non dite |
| T1 | 20 | Défaut = choix de la majorité, peu de risque | s.1 | CONFIRMÉ | Conforme |
| T1 | 21 | Marque « modifié », filtre, remise par défaut, lien | s.26 VS Code | CONFIRMÉ | Les quatre sont décrits |
| T1 | 22 | Zone de danger ; saisie réservée à l'irréversible ; annulation | s.5 Primer | CONFIRMÉ | Conforme |
| T1 | 23 | Bouton nommé ; Delete contre Remove ; désactiver | s.5 | CONFIRMÉ | Conforme |
| T1 | 24 | Confirmation rare et précise | s.17 NN/g | CONFIRMÉ | Publiée en 2018, revue le 07/08/2026 |
| T1 | 25 | Dangereux = droits, envois, signatures ; effort ; 2e personne | s.25 Smashing | CONFIRMÉ | 2e personne évoquée pour les enjeux élevés |
| T1 | 26 | 3.3.4 AA : réversible, vérifié ou confirmé | s.12 W3C | CONFIRMÉ | Au moins un des trois ; pas de confirmation à chaque enregistrement |
| T1 | 27 | 4.1.3 AA : confirmation annoncée sans prendre le focus | s.13 W3C | CONFIRMÉ | Application du critère ; la page n'a pas d'exemple « enregistrement de réglage » |
| T1 | 28 | 1.4.10 AA : pas de défilement horizontal à 320 px | s.14 W3C | CONFIRMÉ | Exception des contenus à deux dimensions |
| T1 | 29 | 2.5.8, 2.4.11, 2.5.7, 3.3.7 | s.11 W3C | NUANCÉ | 24 px avec exceptions ; 3.3.7 est de niveau A, les trois autres AA |
| T1 | 30 | Onglets verticaux : flèches, Début/Fin, activation manuelle | s.15 APG | CONFIRMÉ | Automatique seulement si le panneau s'affiche sans délai |
| T1 | 31 | 22 testeurs : +22 / -22 / -42 / +31 % | s.23 ALA 2009 | CONFIRMÉ | Meilleure variante, formulaire d'inscription |
| T1 | 32 | Valider à la sortie ; 31 % sans validation en ligne | s.24 Baymard 2024 | CONFIRMÉ | Commerce en ligne |
| T1 | 33 | GOV.UK : pas à la sortie du champ ; résumé en haut | s.9 | CONFIRMÉ | Conforme |
| T1 | 34 | « (optional) », pas d'astérisque, indice court | s.10 | CONFIRMÉ | Conforme |
| T1 | 35 | Seuils de chargement 1 s, 2-10 s, 10 s | s.18 NN/g | CONFIRMÉ | Conforme ; revu le 02/09/2026 |
| T1 | 36 | Pas d'état totalement vide | s.20 NN/g 2021 | CONFIRMÉ | Conforme |
| T1 | 37 | Journal : acteur, action, date, pays ; 180 jours ; export | s.31 GitHub | CONFIRMÉ | Conforme |
| T1 | 38 | Journal : ancienne et nouvelle valeur ; héritage | s.32 Google | NUANCÉ | Documenté pour certains types d'événements |
| T1 | 39 | Réglages en un lieu ; la recherche globale les trouve | s.29 HubSpot | CONFIRMÉ | Conforme ; ne dit pas « ouvre le champ » |
| T1 | 40 | Firefox : « Général » supprimé ; entretiens, tests, tri de cartes | s.33 | CONFIRMÉ | 16/06/2026, aucun chiffre |
| T1 | 41 | Chatwoot : mise en page unique et recherche | s.34 | CONFIRMÉ | Ne dit pas si la recherche ouvre le réglage |
| T1 | 42 | Buttondown : page fourre-tout, lente, déroutante | s.35 | NUANCÉ | Lente et déroutante : oui ; « fourre-tout » visait une autre page |
| T1 | 43 | 4-5 catégories ; avancé replié ; retour visible | s.37 Toptal | NUANCÉ | Avancé « séparé », pas « replié » |
| T1 | 44 | Titres 22 px contre 16 | s.38 UX Movement | INVÉRIFIABLE | Domaine non résolu |
| T1 | 45 | Catégories par usage, recherche, deux niveaux | s.36 Graphiste | CONFIRMÉ | 05/2022, maj 07/2026 |

### T2

| fichier | n° | affirmation | source | verdict | ce que dit la page, ou raison |
|---|---|---|---|---|---|
| T2 | 1 | Slack : préférences au premier niveau | s.21 | CONFIRMÉ | Onglet « Vous », 13/05/2020 |
| T2 | 2 | Tout balayage a un bouton ; pas un bureau rétréci | s.21 | CONFIRMÉ | Conforme |
| T2 | 3 | Application Stripe : aucun réglage de compte ou d'équipe | s.35 | CONFIRMÉ | Liste sans ces réglages ; graphiques personnalisables |
| T2 | 4 | Linear : notifications par canal, listes plus courtes | s.19 | NUANCÉ | Par canal : oui ; « plus courtes » absent |
| T2 | 5 | Panneau du bas : action rapide, pas empilé, Fermer | s.22 NN/g | CONFIRMÉ | 11/06/2023 |
| T2 | 6 | L'argument d'accessibilité au pouce est largement faux | s.22 | CONFIRMÉ | Conforme |
| T2 | 7 | 24 px ou espacement ; 24 passe, 18 échoue | s.27 W3C | CONFIRMÉ | AA ; exemple des éléments de menu |
| T2 | 8 | Pas de type number pour téléphone ou numéro | s.33 web.dev | CONFIRMÉ | tel pour le téléphone, text pour une carte |
| T2 | 9 | Administration au téléphone presque impossible, 2 auteurs | s.38 Auth0 | CONFIRMÉ | 17-18/09/2026 ; sauf avec un téléphone pliant |
| T2 | 10 | Ordre des chiffres gardé ; chiffres selon le pays | s.3 Apple | CONFIRMÉ | Conforme |
| T2 | 11 | Retourner curseurs, progression, retour ; pas logos, coches, horloges | s.3 | CONFIRMÉ | Conforme |
| T2 | 12 | Environ 2 points de plus à côté de capitales latines | s.3 | CONFIRMÉ | Conforme |
| T2 | 13 | 3 lignes ou plus : alignement selon la langue | s.3 | CONFIRMÉ | Conforme |
| T2 | 14 | Téléphones à gauche ; e-mails et URL non retournés ; interrupteurs retournés | s.1 Wikimedia | CONFIRMÉ | Conforme |
| T2 | 15 | Material v1 : coche, icônes, nombres en RTL | s.2 | INVÉRIFIABLE | Domaine non résolu |
| T2 | 16 | Miroir des contrôles, barre à gauche, pas toutes les icônes | s.4 Microsoft | CONFIRMÉ | 08/04/2024 ; adresse canonique déplacée |
| T2 | 17 | `dir="ltr"` téléphone et e-mail, `auto` pour texte libre | s.5 dev.to | CONFIRMÉ | Le champ `tel` est déjà de gauche à droite sans `dir` |
| T2 | 18 | Numéro +962 et montant négatif à l'envers | s.5 | CONFIRMÉ | Conforme |
| T2 | 19 | L'espacement casse l'arabe ; le remettre à zéro | s.5 | NUANCÉ | Un moteur élargit le mot ; la remise à zéro non rapportée |
| T2 | 20 | Arabe : 16 px, 1,5, sans espacement ni justification | s.6 Émirats | NUANCÉ | 16 px et 1,5 sont des règles générales |
| T2 | 21 | Hampes arabes plus grandes ; pas de valeur chiffrée | s.7 alreq | CONFIRMÉ | 02/10/2025 ; lu sur 100 000 des 138 010 caractères |
| T2 | 22 | `text-align: start` ; pas de hauteur fixe | s.34 Chrome | INVÉRIFIABLE | Domaine non résolu |
| T2 | 23 | Linear : barre latérale atténuée | s.20 | CONFIRMÉ | 12/03/2026, toute l'application |
| T2 | 24 | Moins de séparateurs, icônes réduites, gris chaud | s.20 | CONFIRMÉ | Conforme |
| T2 | 25 | Espacement libellé ; 12 champs en 3 groupes | s.29 NN/g | CONFIRMÉ | 02/08/2020 |
| T2 | 26 | 1995, 252 personnes, 26 variantes ; petits défauts | s.28 NN/g | CONFIRMÉ | Interfaces de distributeur de billets |
| T2 | 27 | Réglages pas un échec ; page d'accueil des réglages | s.18 Linear | CONFIRMÉ | 02/02/2022 ; la formule est dans le titre |
| T2 | 28 | Quatre sections, équipe sur une vue, tableaux | s.19 | CONFIRMÉ | Conforme |
| T2 | 29 | Klaviyo : onglets, sécurité dans Compte | s.36 | CONFIRMÉ | 03/05/2023, aucun chiffre d'effet |
| T2 | 30 | Ghost : fil 1 = 5 mécontents ; fil 2 = 10 auteurs, 6/2/2 | s.31, 32 | NUANCÉ | 5 et 10 confirmés ; répartition environ 5/2/3 |
| T2 | 31 | Griefs : bruit, icônes, lisibilité, titres inertes, liens à droite | s.31, 32 | CONFIRMÉ | Tous présents dans l'un des deux fils |
| T2 | 32 | PostHog : avant / après par champ | s.11 | CONFIRMÉ | Conforme |
| T2 | 33 | Filtres et export ; pas d'annulation | s.11 | CONFIRMÉ | CSV ou Excel |
| T2 | 34 | GoHighLevel : tiroir avant / après, 60 jours | s.12 | INVÉRIFIABLE | Domaine non résolu |
| T2 | 35 | Libellé précis, heure absolue, groupage, immuable, vide | s.13 | NUANCÉ | Heure absolue au moins au survol ; groupage par fenêtre de temps |
| T2 | 36 | Journal sans détail inutilisable (service britannique) | s.14 | INVÉRIFIABLE | Domaine non résolu |
| T2 | 37 | Dotance : annuler, points de retour, journalisé | s.25 | CONFIRMÉ | Moins de 10 installations |
| T2 | 38 | Taper le nom pour les réglages qui enferment ; secrets masqués | s.25 | CONFIRMÉ | Conforme |
| T2 | 39 | Quickbase : restaurer des champs ; valeur tronquée | s.26 | CONFIRMÉ | Plafond 0,5 Mo par entrée |
| T2 | 40 | On/Off ; modifications répétées groupées | s.24 | NUANCÉ | Groupage pour les réglages de l'extension seulement |
| T2 | 41 | Court : désactivable ; long : ne pas désactiver | s.10 PatternFly | CONFIRMÉ | Conforme ; la raison donnée n'a pas été rapportée |
| T2 | 42 | Désactiver après envoi ; un bouton principal ; à gauche | s.10 | CONFIRMÉ | Conforme |
| T2 | 43 | Smashing : éviter le bouton désactivé | s.8 | INVÉRIFIABLE | Domaine non résolu |
| T2 | 44 | Axess Lab : garder actif ; pas d'étude | s.9 | NUANCÉ | La phrase est citée d'un guide ; l'auteur dit que personne n'étudie le sujet |
| T2 | 45 | CHI 2014, 65 personnes : -18 à -33 % | s.16 | INVÉRIFIABLE | PDF non résolu ; 65, 20 règles, 3 formulaires confirmés ailleurs ; aucun pourcentage vu |
| T2 | 46 | Effet dû au format annoncé et aux erreurs bien placées | s.16 | CONFIRMÉ | Par le billet research.google, pas par le PDF |
| T2 | 47 | Experts : 7e et 9e rang | s.16 | INVÉRIFIABLE | PDF non résolu |
| T2 | 48 | Une colonne, erreurs après envoi, pas de réinitialiser | s.16 | INVÉRIFIABLE | PDF non résolu |
| T2 | 49 | Une colonne, format annoncé, taille du champ | s.30 NN/g | CONFIRMÉ | 01/05/2016 |
| T2 | 50 | GNOME : réglages introuvables en sous-sections | s.17 | INVÉRIFIABLE | Domaine non résolu |
| T2 | 51 | GitLab : plan de test de recherche, sans résultat | s.15 | CONFIRMÉ | La page renvoie à des analyses externes |

### T3

| fichier | n° | affirmation | source | verdict | ce que dit la page, ou raison |
|---|---|---|---|---|---|
| T3 | 1 | 6,1-16,7 % réglés par la majorité ; 54,1 % rarement | s.1 FSE 2015 | CONFIRMÉ | « Rarement » = moins de 1 % des utilisateurs |
| T3 | 2 | Jusqu'à 53,3 % d'erreurs par défaut gardé | s.1 | NUANCÉ | Fourchette 17,5-53,3 % ; haut = MySQL, 24 cas sur 45 |
| T3 | 3 | 17,3-48,5 % : trouver ou régler le paramètre | s.1 | CONFIRMÉ | Appels au support et questions de forum |
| T3 | 4 | Recherche par mots clés dans les manuels peu efficace | s.1 | CONFIRMÉ | Une recherche sur les noms de paramètres fait mieux (plus de 60 %) |
| T3 | 5 | Séparer les rares ; 51,9 % à cacher ou retirer | s.1 | CONFIRMÉ | Stockage, effet sur moins de 1 % des utilisateurs |
| T3 | 6 | Preuve faible ; 83,2 % gardent le mot de passe | s.2 arXiv | CONFIRMÉ | Étudiants, étude de 2016 citée ; lecture sur 100 000 caractères |
| T3 | 7 | Remise par défaut réglage par réglage | s.39 Oracle | CONFIRMÉ | Aucune marque « modifié » |
| T3 | 8 | Fil d'Ariane en sous-page, pas dans les résultats | s.37 Firefox | NUANCÉ | Sous-page, livré en 151 ; la page ne parle pas des résultats |
| T3 | 9 | Demande de fil d'Ariane dans les résultats | s.36 Opera | CONFIRMÉ | Anecdote ; non datée |
| T3 | 10 | Onglets 3 au plus ; latérale au-delà de 4-5 | s.3 VA | INVÉRIFIABLE | Domaine non résolu |
| T3 | 11 | Onglets défilants durs à trouver | s.3 | INVÉRIFIABLE | Idem |
| T3 | 12 | Latérale 1-2 niveaux, repliée au mobile | s.4 VA | CONFIRMÉ | 03/12/2026 |
| T3 | 13 | Haut : 5 au plus ; gauche : 5 à 10 | s.12 Windows | CONFIRMÉ | Conforme |
| T3 | 14 | Paliers 640 et 641-1007 px | s.12 | CONFIRMÉ | Conforme |
| T3 | 15 | Deux sortes d'onglets ; le moins possible | s.7 NN/g | CONFIRMÉ | 2024, revu 2026 |
| T3 | 16 | Accordéon si peu de sections lues | s.8 NN/g | CONFIRMÉ | Tout montrer si la majorité est utile |
| T3 | 17 | Pas de pages ajoutées au menu ; raccourci vers la section | s.19 GitLab | CONFIRMÉ | Conforme ; la même page interdit de mêler manuel et automatique |
| T3 | 18 | 43 correctifs, 5 mis à jour, aucun planifié | s.20 GitLab | CONFIRMÉ | Non datée |
| T3 | 19 | 4 catégories, accès rapide 6, recherche, droits | s.32 MangoApps | CONFIRMÉ | Conforme |
| T3 | 20 | Une page Configuration ; 10 épingles | s.33 Workday | CONFIRMÉ | Conforme |
| T3 | 21 | CodePen : menu vertical ; tickets non chiffrés | s.30 | CONFIRMÉ | 14/09/2020 |
| T3 | 22 | Figma : administration séparée | s.28 | CONFIRMÉ | Conforme |
| T3 | 23 | GitHub : réglages rapprochés (lien dur à trouver) | s.31 | NUANCÉ | Rapprochement oui ; difficulté non rapportée |
| T3 | 24 | Home Assistant : 14 auteurs, 10 plaintes | s.35 | INVÉRIFIABLE | Domaine non résolu |
| T3 | 25 | Shopify mobile : réglages d'application seulement | s.34 | CONFIRMÉ | Aussi notifications de compte |
| T3 | 26 | Accordéons au mobile ; le retour referme | s.9 NN/g 2015 | NUANCÉ | Conseil à envisager, pas obligation |
| T3 | 27 | Cacher si jamais permis ; sinon désactiver ; dire pourquoi | s.14 Smashing | INVÉRIFIABLE | Domaine non résolu ; même règle sur le site du même auteur |
| T3 | 28 | Caché sans droit ; désactivé expliqué sinon | s.22 GitLab | CONFIRMÉ | Conforme |
| T3 | 29 | Raison à l'écran, pas en infobulle | s.22 | CONFIRMÉ | Le clavier n'atteint pas l'infobulle |
| T3 | 30 | Lecture seule : recherche gardée, boutons retirés | s.21 GitLab | NUANCÉ | Proposition non livrée |
| T3 | 31 | Désactiver avec infobulle ; page « refusé » nommant le droit | s.23 Emarsys | CONFIRMÉ | Bouton Retour |
| T3 | 32 | On ne doit jamais se demander pourquoi | s.19 | CONFIRMÉ | Conforme |
| T3 | 33 | Section en échec : titre, explication, Réessayer | s.24 Australie | CONFIRMÉ | Conforme |
| T3 | 34 | Vide après chargement réussi ; « Loading » caché | s.24 | CONFIRMÉ | Conforme |
| T3 | 35 | Message d'attente verbe + objet, annoncé | s.6 VA | CONFIRMÉ | aria-live poli |
| T3 | 36 | Ne pas démarrer en erreur ; un bouton principal | s.25 Superset | CONFIRMÉ | Hors fenêtres et en-têtes |
| T3 | 37 | Désactiver tant que l'obligatoire manque | s.25 | CONFIRMÉ | Donné comme exemple |
| T3 | 38 | VA déconseille fortement de désactiver | s.5 | CONFIRMÉ | Exception après envoi |
| T3 | 39 | Deux boutons par section : saisies perdues | s.26 Drupal | CONFIRMÉ | 1 signalement |
| T3 | 40 | Erreur dès le champ quitté ; résumé en plus | s.10 NN/g | NUANCÉ | « Dans la plupart des cas » |
| T3 | 41 | À la sortie plutôt que pendant la frappe | s.13 Smashing | INVÉRIFIABLE | Domaine non résolu |
| T3 | 42 | Erreur seulement après interaction | s.5 VA | CONFIRMÉ | Conforme |
| T3 | 43 | Libellé d'interrupteur fixe ; Espace | s.15 APG | CONFIRMÉ | Conforme |
| T3 | 44 | fieldset + legend ; aria-checked ; pas de mixte | s.15, 16 | NUANCÉ | Groupe ou fieldset ; le reste conforme |
| T3 | 45 | Légende courte | s.17 W3C | CONFIRMÉ | Conforme |
| T3 | 46 | Étapes, progression dans le titre, données gardées | s.18 W3C | CONFIRMÉ | Conforme |
| T3 | 47 | Onglets après le h1, focus conservé | s.3 VA | INVÉRIFIABLE | Domaine non résolu |
| T3 | 48 | Tealium : 8 à 29 %, 15 à 48 % | s.29 | CONFIRMÉ | Témoignage de vendeur, effectif non dit, pas des réglages |
| T3 | 49 | Atlassian : 2,7 % contre environ 5 % | s.27 | CONFIRMÉ | 5 % est une attente, pas une mesure ; pas des réglages |
| T3 | 50 | 98 études, médiane 62 % | s.11 NN/g | CONFIRMÉ | Chiffre d'un livre de 2023 cité par NN/g ; pas des réglages |

### T4

| fichier | n° | affirmation | source | verdict | ce que dit la page, ou raison |
|---|---|---|---|---|---|
| T4 | 1 | Expo : pages dédiées, menu latéral, trois portées | s.1 | CONFIRMÉ | 14/10/2026, aucun résultat |
| T4 | 2 | Statsig : 4 clics de l'accueil ; membres remontés | s.2 | NUANCÉ | 4 clics depuis l'accueil des réglages |
| T4 | 3 | Sentry : trois portées, raccourcis projets | s.3 | CONFIRMÉ | 03/12/2026 |
| T4 | 4 | Logfire : menu latéral repliable, Cmd+K, aucune plainte | s.7 | CONFIRMÉ | 02/04/2026 ; réticences internes |
| T4 | 5 | JumpCloud : 33 entrées enfouies ; menu au survol | s.26 | CONFIRMÉ | 02/02/2026 |
| T4 | 6 | Zoho : demande des tuiles, 1 auteur | s.25 | CONFIRMÉ | Non datée |
| T4 | 7 | 142 réglages, 2 personnes, 8 catégories | s.6 | CONFIRMÉ | Projet jamais construit |
| T4 | 8 | Avant / après avant un enregistrement en cascade | s.6 | CONFIRMÉ | Conception non construite |
| T4 | 9 | Deux colonnes défendues et critiquées | s.29 Polaris | CONFIRMÉ | Conçue pour beaucoup de réglages à expliquer |
| T4 | 10 | Google Admin au téléphone : comptes, groupes, journaux | s.8 | CONFIRMÉ | Conforme |
| T4 | 11 | Consoles mobiles incomplètes, 2015 | s.9 | CONFIRMÉ | 18/04/2015 |
| T4 | 12 | Garden : bouton toujours actif même sans changement | s.4 | CONFIRMÉ | Conforme |
| T4 | 13 | Témoin, clics ignorés, Annuler, modale | s.4 | CONFIRMÉ | Annuler abandonne sans vider ni recharger |
| T4 | 14 | Pas de bouton désactivé pour la validation | s.21 Pajamas | CONFIRMÉ | Le cas « rien changé » n'est pas traité |
| T4 | 15 | État « enregistré » sur le bouton ; toast sinon | s.20 | CONFIRMÉ | Conforme |
| T4 | 16 | Auto : état près du champ ; pas pour argent, sécurité, vie privée | s.20 | CONFIRMÉ | Conforme |
| T4 | 17 | Barre quand un champ diffère ; abandon confirmé en option | s.5 Shopify | CONFIRMÉ | Conforme |
| T4 | 18 | Demande de désactivation sans changement | s.19 GitLab | CONFIRMÉ | Auteur et statut non affichés |
| T4 | 19 | Adobe : boutons affichés sans modification | s.31 | NUANCÉ | Plainte et 1 vote : oui ; conséquence non rapportée |
| T4 | 20 | Retirer le bouton surprend ; « Saved » par champ | s.22 NN/g 2015 | CONFIRMÉ | Perte de contrôle ; aucune donnée |
| T4 | 21 | Workato : sections, dépendances, droits morts retirés | s.11 | CONFIRMÉ | 02/2021 |
| T4 | 22 | GitLab : « ce que mon rôle permet » en tiroir | s.10 | NUANCÉ | Vue proposée ; testée sans chiffres |
| T4 | 23 | Open edX : états distincts, droits à risque, refus motivé | s.34 | NUANCÉ | Deux listes d'états mêlées ; refus motivé pour le retrait de rôles sensibles |
| T4 | 24 | Procurify : page rôles refaite | s.27 | CONFIRMÉ | 29/05/2025, aucun détail |
| T4 | 25 | Quatre tâches ; colonnes figées ; panneau préféré | s.33 NN/g | NUANCÉ | Panneau cité comme option, modale déconseillée |
| T4 | 26 | Tableaux mobiles : en-têtes, colonne, défilement, colonnes | s.32 NN/g 2017 | CONFIRMÉ | Conforme |
| T4 | 27 | Alignements des colonnes | s.13 EUI | CONFIRMÉ | En-têtes jamais coupés |
| T4 | 28 | Défilement plutôt que cartes sauf 3 colonnes au plus | s.13 | CONFIRMÉ | Conforme |
| T4 | 29 | Cartes sous 600 px, sinon zone accessible | s.28 Chrome | CONFIRMÉ | Largeur du conteneur |
| T4 | 30 | Lignes horizontales, blanc, retour à la ligne | s.14 Garden | CONFIRMÉ | Conforme |
| T4 | 31 | Trois densités ; actions rares en menu | s.12 Dynatrace | CONFIRMÉ | Conforme |
| T4 | 32 | Libellé court, mot clé en tête, sans négation | s.15 Material v1 | CONFIRMÉ | Conforme |
| T4 | 33 | Texte secondaire = état actuel | s.15 | CONFIRMÉ | Conforme |
| T4 | 34 | Nommer le réglage ; 3 mots ; réserve sous le libellé | s.16, 17 | CONFIRMÉ | Ou infobulle pour la réserve (Ring UI) |
| T4 | 35 | Pas de toggle pour un oui/non ; libellé avant | s.18 MACSF | CONFIRMÉ | Conforme |
| T4 | 36 | 20 personnes, 18 prototypes | s.30 | CONFIRMÉ | De seconde main |
| T4 | 37 | L'aide est moins lue ; une phrase ; preuve faible | s.23 DWP | CONFIRMÉ | Conforme |
| T4 | 38 | Aide si besoin prouvé ; au-delà de 3 lignes peu lue | s.24 GOV.UK | CONFIRMÉ | Conforme |

## Limites de ce recontrôle

- Un verdict CONFIRMÉ dit que la page soutient l'affirmation, pas que l'affirmation vaut pour TAQINOR : aucun chiffre lu
  ne porte sur la page de réglages d'un ERP.
- Les « écarts probables avec l'inventaire » (T1) et les sections « Contre-argument » appuyées sur des résumés n'ont pas été
  recontrôlés.
- Aucun écran n'a été vu en image ni essayé.
