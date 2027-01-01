# Documents, lane D-facilite-beaute : recontrôle des trois tours

Recontrôle du 01/01/2027 par un agent neuf, qui n'a fait aucune des trois recherches.
Fichiers recontrôlés : `documents-T1-D-facilite-beaute.md`, `documents-T2-D-facilite-beaute.md`,
`documents-T3-D-facilite-beaute.md`.

## Compte

- Points de donnée : **126** (tour 1 : 45 ; tour 2 : 38 ; tour 3 : 43). Tous ont reçu un verdict, pas seulement un échantillon.
- Page source redemandée par moi : 125 points. Le point T1 26 (dl.acm.org, refus 403 au tour 1) n'a pas été rouvert.
- Points jugés sur la page elle-même : **119**. Les 7 autres sont INVÉRIFIABLES.
- Écrans de référence nommés : 21.
- Moyens : WebFetch (une demande au site par page ; les relances ont lu la copie en cache), `pdftotext` sur les PDF que
  WebFetch a enregistrés, 6 recherches web pour les pages qui ne se résolvaient pas (ces extraits ne changent aucun verdict).

| Verdict | Tour 1 | Tour 2 | Tour 3 | Total |
|---|---|---|---|---|
| CONFIRMÉ | 35 | 30 | 35 | **100** |
| NUANCÉ | 4 | 6 | 8 | **18** |
| NON RETROUVÉ | 1 | 0 | 0 | **1** |
| INVÉRIFIABLE | 5 | 2 | 0 | **7** |
| Total | 45 | 38 | 43 | 126 |

Lecture de la dernière colonne : c'est ce que la page dit, **reformulé en français**, avec les chiffres exacts. Les phrases
des sources ne sont pas recopiées (limite de citation sur les pages que j'ai ouvertes). Le lien de chaque point est celui du
même numéro dans le fichier d'origine. Limite de méthode : hors PDF, la page est lue à travers le même lecteur qui résume ;
pour les PDF, j'ai lu le texte extrait.

## Tableau, tour 1

| Fichier | N° | Affirmation | Source | Verdict | Constat sur la page, ou raison |
|---|---|---|---|---|---|
| T1 | 1 | Zone de dépôt plus grande, toujours visible, bouton gardé | GOV.UK | CONFIRMÉ | Zone plus grande, visible en permanence ; l'ancien composant n'avait aucune cible visuelle. |
| T1 | 2 | Un message précis par erreur | GOV.UK | CONFIRMÉ | Six messages d'exemple : taille (moins de 2 Mo), format, 10 fichiers au plus, vide, virus, protégé. |
| T1 | 3 | Trois états par fichier, erreur sur le fichier, limites dans la description | Carbon | INVÉRIFIABLE | Redirigé vers un hôte `www.` qui ne se résout pas. |
| T1 | 4 | Zone active avant que le fichier soit dedans, aperçu fantôme | NN/g | CONFIRMÉ | Les deux y sont (23/02/2020). |
| T1 | 5 | Au doigt, préférer un menu sauf preuve que le glisser est attendu | NN/g | CONFIRMÉ | Glisser seulement avec preuve de test et sans solution moins coûteuse ; l'exemple mobile est un déplacement entre dossiers. |
| T1 | 6 | Toute action par glissement faisable sans glisser (AA) | WCAG 2.5.7 | CONFIRMÉ | Niveau AA, avec exceptions (essentiel, comportement du navigateur) ; le dépôt de fichiers n'est pas cité. |
| T1 | 7 | Cibles d'au moins 24 x 24 px CSS, avec exceptions | WCAG 2.5.8 | CONFIRMÉ | 24 par 24, AA ; exceptions : espacement, équivalent, en ligne, navigateur, essentiel. |
| T1 | 8 | Au téléphone : cibles plus grandes, appareil photo, galerie, fichiers | DWP | NUANCÉ | Écrit comme hypothèse à explorer, non testée, pas comme règle établie. |
| T1 | 9 | Pause et reprise, jamais d'échec muet, avertir avant grosse photo | DWP | NUANCÉ | Les trois idées y sont, mais comme hypothèses sans résultat de test. |
| T1 | 10 | Des usagers croient que déposer, c'est envoyer | DWP | CONFIRMÉ | Remontées d'équipes, aucun chiffre ; propose de distinguer ajouté et soumis. |
| T1 | 11 | Retour immédiat près du contrôle, « 3 of 5 » | DWP | CONFIRMÉ | Exemple présent ; sections explicitement hypothétiques, ce que le point dit déjà. |
| T1 | 12 | Usagers hésitant devant la pièce à fournir ; une seule pièce nommée aide | DfE | INVÉRIFIABLE | L'hôte ne se résout pas. Un extrait de recherche concorde (résumé, non compté). |
| T1 | 13 | Photos hors ligne mises en file, bandeau d'attente | CompanyCam | CONFIRMÉ | File puis envoi automatique ; bandeau avec le nombre d'éléments en attente. |
| T1 | 14 | File consultable : réessayer, sauvegarder, arrière-plan | CompanyCam | CONFIRMÉ | Réessayer tout ou un, enregistrer sur l'appareil, réglage d'envoi en arrière-plan. |
| T1 | 15 | Photo rangée au projet avec date, heure, auteur ; recherche | CompanyCam (blog) | CONFIRMÉ | Rangement au projet, moment et auteur ; recherche par personne, tag, date. |
| T1 | 16 | Numérisation automatique, coins, multi-pages, emplacement | Apple | CONFIRMÉ | Les quatre y sont ; la page mentionne iOS 26. |
| T1 | 17 | Demande de fichiers : titre seul, sans compte, notification, fermeture | Dropbox | NUANCÉ | « Titre seul » est une déduction. L'échéance manque aussi sur Plus et Family, offres payantes. |
| T1 | 18 | Emplacement réservé pour la pièce demandée | Odoo 19 | CONFIRMÉ | Emplacement créé dans le dossier ; destinataire ; échéance facultative. |
| T1 | 19 | Dépôt par Nouveau ou glissé, 64 Mo, Échap | Odoo 19 | CONFIRMÉ | Les trois y sont (64 Mo sur Odoo Online). |
| T1 | 20 | La recherche est un dernier recours (plus de 230 publications) | Revue, arXiv | CONFIRMÉ | Texte lu : plus de 230 publications ; recherche seulement quand la navigation échoue. |
| T1 | 21 | Dossiers plus utilisés qu'étiquettes, même préférées | idem | CONFIRMÉ | Repose sur une étude (2013) ; la revue juge la conclusion sur les étiquettes peu tranchée. |
| T1 | 22 | Retrouver au téléphone échoue plus | idem | CONFIRMÉ | Une seule étude connue des auteurs (2017) : plus d'échecs, moins efficace. |
| T1 | 23 | Naviguer active l'orientation, chercher le langage (17) | IRMf | CONFIRMÉ | 17 participants ; publié le 01/10/2015. |
| T1 | 24 | 71 recherches : 43 trouvées, 28 non ; 153 s et 226 s | Photos de famille | CONFIRMÉ | Tableau identique (61 % et 39 %) ; 18 participants, photos anciennes. |
| T1 | 25 | 31 participants, préférence pour parcourir ; 29 % et 17 % | CHI 2004 | CONFIRMÉ | Chiffres exacts ; les pourcentages sont des types de dossiers de fichiers. |
| T1 | 26 | Navigation 56-68 %, recherche 4-15 % | TOIS 2008 | INVÉRIFIABLE | Refus 403 au tour 1, non rouvert. Les mêmes chiffres sont confirmés en T2 4. |
| T1 | 27 | 15 organisations : après échecs, on cesse de chercher | NN/g | CONFIRMÉ | 15 organisations ; certains abandonnent la recherche pour la navigation (2022). |
| T1 | 28 | Dates, icônes étiquetées, filtres chiffrés, suggestion, tri | NN/g | CONFIRMÉ | Les cinq y sont. |
| T1 | 29 | Aucun résultat : le dire, garder la requête, suite, pas d'humour | NN/g | CONFIRMÉ | Les quatre y sont (humour : grande prudence). |
| T1 | 30 | Pastilles Type, Personnes, Modifié ; tout effacer | Google Drive | CONFIRMÉ | Cumulables avec du texte. |
| T1 | 31 | Vues enregistrées ; dépôt partout | Paperless-ngx | CONFIRMÉ | Tableau de bord, barre latérale ou les deux. |
| T1 | 32 | Plein texte, meilleurs d'abord, approché en option | Paperless-ngx | CONFIRMÉ | Approché désactivé par défaut. |
| T1 | 33 | Pouvoir effacer l'historique de recherche | Android | CONFIRMÉ | Écrit dans les principes de vie privée. |
| T1 | 34 | Cartes moins faciles à balayer que les listes | NN/g | CONFIRMÉ | Écrit tel quel (06/11/2016). |
| T1 | 35 | Pas de « vide » pendant le chargement ; vide avec action | NN/g | CONFIRMÉ | Les deux y sont (19/09/2021). |
| T1 | 36 | Trois vides distincts, sans code ni impasse | Carbon | INVÉRIFIABLE | Hôte `www.` non résolu. |
| T1 | 37 | Aperçu sans télécharger, balayage, volet à droite | Dropbox | CONFIRMÉ | Les trois y sont (volet : moitié droite du navigateur). |
| T1 | 38 | PDF pénible au téléphone ; page web à lire, PDF en téléchargement | NN/g | CONFIRMÉ | Les deux y sont (09/08/2020). |
| T1 | 39 | Partage en un dialogue | Google Drive | CONFIRMÉ | Restreint ou toute personne avec le lien, rôle, copier le lien. |
| T1 | 40 | Liens publics sans connexion, expiration facultative, lot | Paperless-ngx | CONFIRMÉ | Lot livré en archive ZIP avec un seul lien. |
| T1 | 41 | Pièces d'identité et contrats circulent par WhatsApp au Maroc | Hespress | CONFIRMÉ | Banques et administrations ; loi 09-08 ; 11/12/2026. |
| T1 | 42 | Messageries utiles ; outil pro, par chantier, règles | FFB | INVÉRIFIABLE | Hôte non résolu. Extrait de recherche en partie concordant (non compté). |
| T1 | 43 | Partage natif : HTTPS, geste, repli téléchargement | web.dev | NUANCÉ | Cette page dit HTTPS et le repli, pas le geste ; le geste est dit par la page de T2 25. |
| T1 | 44 | iPhone en HEIC par défaut, refuser gênerait | DWP | NON RETROUVÉ | La page ouverte ne parle ni de HEIC ni d'iPhone. |
| T1 | 45 | Plans hors ligne et téléchargeables | Procore | CONFIRMÉ | Les deux listés parmi les fonctions. |

## Tableau, tour 2

| Fichier | N° | Affirmation | Source | Verdict | Constat sur la page, ou raison |
|---|---|---|---|---|---|
| T2 | 1 | Échec 38 % au téléphone, 23 % à l'ordinateur (60) | Yanai | CONFIRMÉ | Fichiers ; 60 participants, leur propre nuage ; temps sans différence significative. PDF daté de 2017. |
| T2 | 2 | Plus profond, moins retrouvé ; l'écran ne montre pas tout | Yanai | NUANCÉ | La profondeur est un résultat ; le manque de place à l'écran est une explication proposée, non mesurée. |
| T2 | 3 | 50 s contre 18 s, 11 % contre 1,6 % (62), à double attention | Bergman 2012 | NUANCÉ | Chiffres exacts (50,11 et 17,75 s ; 7 et 1 échecs), mais mesurés **sans** la tâche de mémoire. |
| T2 | 4 | Navigation 56-68 %, recherche 4-15 %, dernier recours | Bergman 2012 | CONFIRMÉ | Même chiffres, estimés par les participants (N = 519). |
| T2 | 5 | Un meilleur moteur change peu l'usage | Crossref, TOIS 2008 | CONFIRMÉ | Le résumé d'auteur dit qu'il y a eu peu d'effets ; publié en 2008. |
| T2 | 6 | 71 % d'échec (dossiers d'ordinateur), 29 % (téléphone) | BIU, notice 2022 | CONFIRMÉ | Photos de famille ; 71 % contre 43 % dans l'étude d'origine ; effectif non donné. |
| T2 | 7 | Vignette utile si elle distingue ; à droite si parfois absente | NN/g | CONFIRMÉ | Les deux y sont (06/12/2015). |
| T2 | 8 | Liste pour les niveaux larges, grille à 2 colonnes pour le proche | NN/g | NUANCÉ | Il s'agit de menus de navigation mobiles (catégories de sites marchands), pas de listes de fichiers. |
| T2 | 9 | Icône + couleur environ 37 % plus rapide sur mobile | NN/g | CONFIRMÉ | 37 % contre texte seul, 96 participants, mobile seulement (2016). |
| T2 | 10 | 67 s, 86 s, 95 s selon le type de vignette | Woodruff, CHI 2001 | INVÉRIFIABLE | Hôte non résolu. L'extrait de recherche a repris les chiffres de ma requête : sans valeur de preuve. |
| T2 | 11 | Teinte sans effet ; couleur groupée 2,1 s contre 3,0 s | PMC 9792669 | CONFIRMÉ | 30 étudiants ; 2,11 s contre 2,96 s ; icônes de carte ; 2022. |
| T2 | 12 | Icônes multicolores mieux jugées (200), aucun temps chiffré | Microsoft | CONFIRMÉ | La page affirme aussi des tâches plus rapides, sans chiffre. |
| T2 | 13 | Première colonne lisible, en-têtes figés, 1 à 2 actions | NN/g | CONFIRMÉ | Les trois y sont (03/04/2022). |
| T2 | 14 | Densité confortable par défaut, compacte en option partout | Cloudscape | CONFIRMÉ | Les deux y sont. |
| T2 | 15 | Hiérarchie de poids, peu d'icônes, séparateurs adoucis | Linear | CONFIRMÉ | Tout y est (12/03/2026). |
| T2 | 16 | La densité se mesure sur plusieurs moments | Buttondown | CONFIRMÉ | Définition présente (21/05/2024). |
| T2 | 17 | Le beau excuse les petits défauts, pas les gros | NN/g | CONFIRMÉ | Écrit tel quel (03/02/2024). |
| T2 | 18 | Colonnes et Quick Look loués ; trois reproches | Hacker News | CONFIRMÉ | Éloges et les trois reproches présents (100 000 premiers caractères). |
| T2 | 19 | Things 3, Craft, Notes, Agenda ; aucun navigateur de fichiers loué | Mac Power Users | CONFIRMÉ | Le Finder n'apparaît que dans une liste générale. |
| T2 | 20 | Espace, flèches, plein écran, zoom, grille, annotation, partage | Apple | CONFIRMÉ | Tout y est. |
| T2 | 21 | Depuis l'aperçu : imprimer et changer de mode | Box | CONFIRMÉ | Ces deux actions, rien sur le zoom. |
| T2 | 22 | PDF intégré : première page seulement sur iOS | WebKit 253671 | NUANCÉ | C'est le rapport d'une personne (09/03/2023), statut NEW, sans confirmation de WebKit ni essai sur iOS actuel. |
| T2 | 23 | Document WhatsApp : 100 Mo, légende 1024, icône selon extension | Meta | CONFIRMÉ | Tout y est (API d'entreprise). |
| T2 | 24 | wa.me : numéro et texte, pas de pièce jointe | WhatsApp | CONFIRMÉ | Aucune pièce jointe mentionnée. |
| T2 | 25 | HTTPS, geste, `canShare()` d'abord | web.dev | CONFIRMÉ | Les trois y sont ; PDF et images compris. |
| T2 | 26 | Aperçu disparu dans WhatsApp : 8 comptes, 2022-2025 | Adobe | CONFIRMÉ | 8 comptes visibles (un 9e possible), 03/2022 à 04/2025, remède partiel. |
| T2 | 27 | PDF renommé « DOC-...-WA... » sans extension | Adobe | NUANCÉ | Renommage confirmé (02/09/2023, un plaignant) ; la perte d'extension n'est pas retrouvée. |
| T2 | 28 | Les PDF suivants rouvrent le premier (8 comptes) | Samsung SA | CONFIRMÉ | Problème confirmé ; 8 comptes dans le fil, dont 4 visibles disent l'avoir. |
| T2 | 29 | Expiration choisie ou imposée ; mot de passe facultatif | Files.com | CONFIRMÉ | Baisser la durée maximale expire les vieux liens. |
| T2 | 30 | Fixer une expiration, vérifier le partage par défaut | Box | CONFIRMÉ | Les deux y sont (22/11/2024). |
| T2 | 31 | Liste alignée d'un côté ; chiffres, logos, photos non inversés | Apple HIG | CONFIRMÉ | Tout y est. Les chiffres d'un indicateur de progression, eux, s'inversent d'ordre. |
| T2 | 32 | Arabe : environ 2 points de plus | Apple HIG | CONFIRMÉ | Quand il côtoie des capitales latines. |
| T2 | 33 | Ce qui se retourne ou non ; nombres de gauche à droite | Material 1, Codex | CONFIRMÉ | Concordant ; la coche vient de Codex seul ; pas d'alignements mélangés dans une liste. |
| T2 | 34 | Isoler les noms de fichiers (`bdi`, `dir="auto"`) | W3C | CONFIRMÉ | Les noms de fichiers sont cités nommément. |
| T2 | 35 | Extension arabe du mauvais côté ; clos | Mozilla 1126843 | CONFIRMÉ | Clos en doublon après un premier « fonctionne chez moi ». |
| T2 | 36 | Flèches, Début/Fin, Maj+Espace, Maj+flèches | ARIA APG | CONFIRMÉ | Tout y est. |
| T2 | 37 | Toujours une alternative au glissement : menu, annonces, focus | Atlassian | INVÉRIFIABLE | Hôte non résolu. Un extrait de recherche va dans le même sens (non compté). |
| T2 | 38 | Flèches captées ; formulaire « Déplacer » préféré par beaucoup | GitHub | NUANCÉ | Préféré par **plusieurs** de leurs testeurs sans commande vocale, pas par « beaucoup d'autres ». |

## Tableau, tour 3

| Fichier | N° | Affirmation | Source | Verdict | Constat sur la page, ou raison |
|---|---|---|---|---|---|
| T3 | 1 | Texte dépouillé, écran mieux occupé, vignettes agrandies | OneDrive 2017 | CONFIRMÉ | Les trois y sont (09/10/2017). |
| T3 | 2 | Dossiers colorés pour repérer ; aucune autre raison de dessin | OneDrive 2023 | NUANCÉ | La page donne aussi la personnalisation comme raison. |
| T3 | 3 | Liste pleine largeur nette mais datée ; conteneur revenu | 9to5Google | CONFIRMÉ | Les deux articles le disent. |
| T3 | 4 | Couleurs plus nettes que celles de PDF Expert | MacStories | CONFIRMÉ | Gris foncé et en-têtes rouges jugés trop forts ; page sans date. |
| T3 | 5 | Aplats, couleurs sobres, jugé moderne | MacStories | NUANCÉ | Les couleurs sont dites plus sobres **que celles de Calendars 5** ; vers 12/2013. |
| T3 | 6 | Vignettes pour retrouver ; détails à côté ou ailleurs | Android | CONFIRMÉ | Les deux y sont. |
| T3 | 7 | Colonne principale, vignettes 40 px, état vide avec action | Shopify | NUANCÉ | Les 40 px sont dans le code d'exemple, pas énoncés comme règle. |
| T3 | 8 | Rendre les pages visibles ; 3,5 Mo, 14 Mo ; par tranches | PDF.js | CONFIRMÉ | Pour une page lettre à 96 ppp ; 14 Mo sur écran dense. |
| T3 | 9 | Android 12, zoom, recherche, enregistrement, pas en privé | Chrome | CONFIRMÉ | Tout y est (enregistrement = téléchargement). |
| T3 | 10 | `pdfViewerEnabled` ; sinon autre logiciel | Norme HTML | CONFIRMÉ | Définition conforme. |
| T3 | 11 | Seule la première page au téléphone (un rapporteur) | Obsidian | CONFIRMÉ | iOS et Android ; bureau correct ; 05/09/2026 ; un fil antérieur est mentionné. |
| T3 | 12 | Arrière-plan restreint, reprises sans fin, mémoire ; remèdes | Dropbox | CONFIRMÉ | 10 min par 24 h donné en exemple ; les reprises sans fin concernaient l'ancienne version. |
| T3 | 13 | Premiers envois jusqu'à 4 fois plus rapides | Dropbox | CONFIRMÉ | Maximum, grosses photothèques ; aucun taux de réussite (16/03/2022). |
| T3 | 14 | La veille annule ; batterie et réseau aussi | WeTransfer | CONFIRMÉ | Les trois y sont. |
| T3 | 15 | Envoi reprenable pour gros fichiers ou lien lent | Google Cloud | CONFIRMÉ | Recommandation présente. |
| T3 | 16 | Reprise HTTP : brouillon version 12 | IETF | CONFIRMÉ | 06/07/2026 ; ce brouillon expire le 07/01/2027. |
| T3 | 17 | File locale, états, réessayer ; Chromium seul ; 7 jours Safari | Smashing | CONFIRMÉ | Les 7 jours visent les données IndexedDB sans interaction avec le site. |
| T3 | 18 | Photos 5 à 12 Mo ; causes d'échec dont HEIC | Filestack | CONFIRMÉ | Tout y est ; chiffres de vendeur. |
| T3 | 19 | Réduire avant l'envoi ; orientation non traitée | pqina | CONFIRMÉ | L'article ne parle pas de l'orientation (01/01/2023). |
| T3 | 20 | `capture` demande l'appareil photo ; face indicative | W3C | CONFIRMÉ | Recommandation du 01/02/2018. |
| T3 | 21 | Safari 17 lit et modifie le HEIC | WebKit | CONFIRMÉ | Import et retouche dans le navigateur. |
| T3 | 22 | Débit montant mobile moyen 18,8 Mbit/s au Maroc | Hespress, nPerf | CONFIRMÉ | Janvier à juillet 2026 ; article du 10/08/2026. |
| T3 | 23 | Couper à la fin ou au milieu : deux défauts ; retour au milieu | KDE 497664 | CONFIRMÉ | Conforme ; corrigé en 25.04.0. |
| T3 | 24 | Seulement 20 caractères visibles (un plaignant) | Box | CONFIRMÉ | Un auteur ; remède : élargir la colonne (23/05/2025). |
| T3 | 25 | Noms courts et parlants ; longs moins reconnaissables | Édimbourg | CONFIRMÉ | Conforme, codes et initiales à éviter. |
| T3 | 26 | 25 à 30 caractères, date ISO, ordre constant | Caroline du Nord | CONFIRMÉ | Conforme. |
| T3 | 27 | Date absolue par défaut ; relative si mise à jour fréquente | GitLab | NUANCÉ | La même page dit la préférence « format relatif » activée par défaut : contradiction interne. |
| T3 | 28 | Relative le plus souvent ; « quoi + quand + par qui » | Cloudscape | NUANCÉ | Le « par qui » n'est ajouté que s'il est utile. |
| T3 | 29 | 289 personnes, 1 557 fichiers ; freins au retour | AJIM 2020 | NUANCÉ | Chiffres exacts ; « ancienneté » désigne le délai depuis la dernière consultation. |
| T3 | 30 | 59,8-81,1 % avec une proposition, 80,2-98,1 % avec trois | MailCat | CONFIRMÉ | Six utilisateurs, simulation, courriels. |
| T3 | 31 | 59 participants, 25,5 % de 1 856 ; 22,2 % et 42,4 % | KondoCloud | CONFIRMÉ | « Près de la moitié » = parmi les 36 qui voyaient les suggestions. |
| T3 | 32 | 58,3 % veulent des groupes ; 2 sur 683 en remontant | KondoCloud | CONFIRMÉ | Conforme ; 13 autres de ces déplacements ont été faits à la main. |
| T3 | 33 | Trois niveaux de confiance ; plus de 90 % ; environ 60 % | Dropbox | NUANCÉ | Forte confiance : 94 % (règle simple), **90 %** (modèle), pas « plus de 90 » ; global 61 % et 59 %. |
| T3 | 34 | Fichiers liés éloignés, à traiter ensemble (50 comptes) | SIGIR 2021 | CONFIRMÉ | 50 utilisateurs Google Drive et Dropbox. |
| T3 | 35 | L'apprentissage ignore la boîte d'entrée | Paperless-ngx | CONFIRMÉ | Page ouverte : plus un simple résumé. |
| T3 | 36 | Seuils 1 s et 10 s du squelette | NN/g | CONFIRMÉ | Conforme (04/06/2023). |
| T3 | 37 | Barre dès 10 s, compte d'étapes, attente 3 fois plus longue | NN/g | CONFIRMÉ | Le « 3 fois » compare une barre en boucle à **aucun** indicateur. |
| T3 | 38 | Squelette pour listes et tableaux, jamais menus ni modales | Carbon | CONFIRMÉ | Conforme. |
| T3 | 39 | Squelette bref non annoncé | GitLab | CONFIRMÉ | Conforme. |
| T3 | 40 | Attente, progression, résultats, erreurs à annoncer | WCAG 4.1.3 | CONFIRMÉ | Niveau AA, sans déplacer le focus. |
| T3 | 41 | Erreur près de la source, sans code, pas la couleur seule | NN/g | CONFIRMÉ | Conforme (14/05/2023). |
| T3 | 42 | Panne : réessayer, sort des saisies, contact, ni 500 ni rouge | GOV.UK | CONFIRMÉ | Conforme. |
| T3 | 43 | Vide : message court, **une seule** action, verbe | Atlassian | NUANCÉ | La page n'impose pas une action unique : principale et secondaire permises, « pas trop ». |

## Écrans de référence nommés

| Tour | Écran | Verdict | Constat |
|---|---|---|---|
| 1 | GOV.UK File upload | CONFIRMÉ | Zone visible, bouton, libellés d'erreur. |
| 1 | Carbon File uploader | INVÉRIFIABLE | Hôte `www.` non résolu. |
| 1 | CompanyCam, bandeau et file | NUANCÉ | Le lien montre le bandeau ; « réessayer » est sur la page d'aide du point 14. |
| 1 | Apple, numériser | CONFIRMÉ | Conforme. |
| 1 | Dropbox, demande de fichiers | CONFIRMÉ | Dépôt sans compte, fermeture. |
| 1 | Dropbox, aperçu | CONFIRMÉ | Liste et aperçu côte à côte, balayage. |
| 1 | Google Drive, Partager | CONFIRMÉ | Conforme. |
| 1 | Google Drive, filtres | CONFIRMÉ | Conforme. |
| 1 | Odoo Documents, demander | CONFIRMÉ | Emplacement réservé. |
| 1 | Paperless, vues enregistrées | CONFIRMÉ | Conforme. |
| 2 | Finder, colonnes et Quick Look | NUANCÉ | La page Apple liée ne parle **pas** de la vue en colonnes. |
| 2 | Linear | CONFIRMÉ | Conforme ; pas un écran de fichiers. |
| 2 | Box mobile | CONFIRMÉ | Imprimer et mode d'affichage seulement. |
| 2 | Atlassian, menu à côté du glisser | INVÉRIFIABLE | Hôte non résolu. |
| 2 | Apple HIG, liste droite à gauche | CONFIRMÉ | Exemples correct et faux présents (texte de remplacement des images). |
| 3 | OneDrive 2017 | CONFIRMÉ | Conforme. |
| 3 | Documents de Readdle | CONFIRMÉ | Conforme, ancien. |
| 3 | PDF Expert 5 | CONFIRMÉ | Conforme (favoris compris), ancien. |
| 3 | Google Drive Android | CONFIRMÉ | Conforme. |
| 3 | Dropbox, revue des rangements | CONFIRMÉ | Accepter, changer, refuser. |
| 3 | Shopify, page de liste | CONFIRMÉ | Gabarit avec code d'exemple. |

Total : 17 confirmés, 2 nuancés, 2 invérifiables. Aucune capture regardée et aucun produit essayé, ni par les lanes ni ici.

## À retirer ou à reformuler

### À retirer
- **T1 44** (HEIC, page DWP) : non retrouvé. Pour le HEIC, s'appuyer sur T3 18 (vendeur) et T3 21.
- **T2 3**, la mention « tâche de laboratoire à double attention » : les 50 s, 18 s, 11 % et 1,6 % sont sans cette tâche.
- **T2 27**, « sans extension ». La conclusion « nom avec extension » du thème 4 du tour 2 ne s'appuie pas sur ce fil.

### À reformuler avant d'en tirer une exigence
- **T3 43** : ne pas exiger « une seule action » au nom d'Atlassian. Écrire : peu d'actions, dont une principale.
- **T2 22** (et thème 3 du tour 2) : « ne pas compter sur un PDF intégré sur iOS » reste une précaution à **essayer sur un
  iPhone réel**. Les deux appuis sont un bogue jamais confirmé (2023) et un rapport isolé (T3 11).
- **T1 8, T1 9** (et T1 11) : ce sont des hypothèses DWP. L'exigence se fonde sur CompanyCam et Dropbox, pas sur DWP.
- **T3 33** : « au moins 90 % en forte confiance, environ 60 % au global ».
- **T3 27** : GitLab ne tranche pas nettement « absolue ou relative » ; la page se contredit.
- **T2 8** et la section « Nouveau » du tour 2 (grille à 2 colonnes pour des éléments reconnus à l'image) : l'étude vise des
  menus de sites marchands. Pour des photos de chantier, c'est une proposition à maquetter, pas un résultat.
- **T2 2** : garder la profondeur des dossiers ; présenter l'explication par l'écran comme une hypothèse.
- **T2 38** : « plusieurs testeurs », pas « beaucoup d'autres ».
- **T1 17** : échéance absente des offres Basic, Plus et Family ; « titre seul » est déduit.
- **T1 43** : citer `web.dev/articles/web-share` (T2 25) pour le geste de l'utilisateur.
- **T3 2, 5, 7, 28, 29** : précisions du tableau.
- **Thème 6 du tour 3** (« les raisons données sont toujours la sobriété ») : trop fort. Les dossiers colorés (T3 2) et les
  icônes multicolores mieux jugées (T2 12) sont des raisons de beauté non sobres, présentes dans les mêmes recherches.
- **Thème 2 du tour 2** (suivant et précédent dans l'aperçu) : Box ne l'appuie pas. Quick Look (T2 20) et Dropbox (T1 37) oui.
- **Contre-argument du tour 3** (74,5 % de suggestions non acceptées) : ajouter que 10,7 % des actions suggérées ont été
  faites à la main ; « non accepté » n'est pas « mauvaise suggestion ».

### À ne pas utiliser seuls (invérifiables)
| Point | Autre appui vérifié |
|---|---|
| T1 3 (Carbon, états) | T1 2, T1 14 |
| T1 12 (DfE) | T1 18 (Odoo) |
| T1 26 (TOIS) | T2 4, T2 5 |
| T1 36 (Carbon, vides) | T1 35, T3 43 (reformulé) |
| T1 42 (FFB) | aucun dans ces trois fichiers |
| T2 10 (Woodruff, 67/86/95 s) | aucun : ne citer aucun de ces chiffres |
| T2 37 (Atlassian, glisser) | T1 5, T1 6, T2 38 |
