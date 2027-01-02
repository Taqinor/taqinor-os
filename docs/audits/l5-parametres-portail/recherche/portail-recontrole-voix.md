# Portail client — recontrôle des voix (lane C-voix, tours 1 à 3) — 01/01/2027

Agent neuf, qui n'a fait aucune des recherches. Pages rouvertes avec WebFetch, une demande par page. Aucune recherche
WebSearch. Aucun site refusé n'a été relancé.

## Comment lire ce fichier

- **Même limite que les chercheurs** : WebFetch passe lui aussi par un petit modèle qui résume. Je lui ai demandé les mots
  exacts en langue d'origine. « Identique » veut dire : il a retrouvé mot pour mot la citation déjà écrite dans le fichier
  au numéro indiqué. Les passages ne sont pas recopiés ici (règle de citation), ils se lisent dans les trois fichiers.
- Les comptes portent sur la partie visible de chaque page (souvent 20 avis sur des milliers) : ordres de grandeur.
- Deux pages (otovo.co.uk page 2, greenhomesystems) ont reçu une seconde question, servie par le cache de l'outil.
- Le PDF Ipsos était illisible pour le lecteur ; l'outil l'a enregistré dans le dossier de session et j'en ai extrait le
  texte localement (`python -I`, pypdf).

## Thèmes recomptés

« Sollicité » : avis « sur invitation » ou « vérifié ». « Spontané » : sans invitation, ou fil de forum.

| Thème | Annoncé | Recompté | Pages rouvertes (n° des fichiers) | Dates | Pays | Type d'entreprise | Sollicité ? | Verdict |
|---|---|---|---|---|---|---|---|---|
| Silence après signature ou paiement (T1) | environ 35, 10 entreprises | environ 48, 10 entreprises, **pannes après pose comprises** | T1 : 1-4, 7-9, 11-14 | 2022-2026 | R.-U., FR, BE, US | solaire | presque tous spontanés | NUANCÉ |
| Même thème (T2) | au moins 25, 6 pages | environ 35 | T2 : 16, 17, 19, 20, 23, 24 | 2012-2026 | ES, FR | solaire (ES), cuisines (FR, 2012-2016 et 2026) | spontané ; cuisinella non précisé | CONFIRMÉ |
| Suivi de production (T1) | environ 10 | **3** sur une application (Otovo ES 2, Sunrun 1), après retrait d'apps.apple.com | T1 : 5, 11 | 2023-2026 | ES, US | solaire | 2 spontanés, 1 sollicité | NUANCÉ |
| Application en panne ou incomplète (T2) | environ 12, 4 fils | environ 13 à 16, 4 fils | T2 : 17, 20, 21, 22 | 2022-2026 | ES | solaire | spontané | CONFIRMÉ |
| Tenu au courant à chaque étape | environ 7 | environ 9 | T1 : 2, 3, 11, 13 | 2023-2026 | R.-U., US | solaire | environ la moitié sollicités | CONFIRMÉ |
| Paiement et acompte (T1) | environ 7 | environ 9, deux sens opposés : 6 rassurés de ne rien avancer, 2 inquiets | T1 : 1-3, 7, 13 | 2023-2026 | R.-U., FR, US | solaire | 4 des 6 « rassurés » sont vérifiés | NUANCÉ |
| Paiement et acompte (T2) | environ 15 | environ 20 parlent d'argent ; **le conseil « ne pas tout avancer » n'est relu que 2 fois** | T2 : 4, 5, 16-19, 23, 24 | 2010-2026 | ES, FR, MA | solaire, cuisines, maçonnerie | spontané | NUANCÉ |
| Obtenir ses documents | environ 6 | au moins 6 ; **VD2E n'en fait pas partie** | T1 : 2, 3, 9, 10, 13 | 2024-2026 | R.-U., US, FR | solaire | mélangé | CONFIRMÉ |
| Dossier administratif après la pose | au moins 20, 5 fils | environ 40 auteurs, **4 fils** (le fil Victron sort) | T2 : 17-20, 16, 25 | 2021-2026 | ES | solaire | spontané | NUANCÉ |
| Chantier suivi de loin au Maroc | environ 20, 6 fils | **environ 5 clients** expriment le problème ; les 20 sont ceux qui conseillent d'être sur place | T2 : 1-5 (6-8 non rouvertes) | 2009-2019 | MA (diaspora) | maçonnerie, pas solaire | forum | NUANCÉ |
| Installateur disparu | environ 7, 2 fils et 1 guide | environ 6 ; guide invérifiable | T2 : 17, 19, 21, 26 | 2023-2026 | ES, R.-U. | solaire | spontané | CONFIRMÉ |
| Portail muet | environ 18, DE et FR | environ 16, **allemand seulement** (Enpal, thermondo, 1komma5 ; Effy n'en est pas) | T3 : 1, 3, 5, 10 | 2025-2026 | DE | solaire, chauffage | presque tous spontanés | NUANCÉ |
| Portail utile | environ 17 | environ 22, dont **14 chez Wren (cuisines)** ; solaire environ 4 ; Effy 3 à 4 | T3 : 1, 3, 5, 8, 10 | 2021-2026 | R.-U., DE, FR | cuisines surtout | solaire et Effy : surtout sollicités ; Wren : souvent sans étiquette | NUANCÉ |
| État faux ou périmé | environ 5 | 5 | T3 : 1, 6, 7, 10 | 2025-2026 | US, DE, FR | solaire, rénovation | spontané | CONFIRMÉ |
| Promesse de rappel ou de date non tenue | environ 20 | environ 15 au sens strict (environ 27 avec les relances) ; au Maroc **5**, télécom et meubles | T3 : 12-16 | 2020-2026 | MA, Émirats | télécom, meubles ; **aucun installateur** | spontané ; IKEA : presse, période Covid | NUANCÉ |
| Réponses automatiques (T1) | environ 4 | au moins 4 | T1 : 2, 12 | 2025-2026 | R.-U., US | solaire | spontané | CONFIRMÉ |
| Méfiance prix, matériel, disparition (T2) | environ 18 | plus de 20 participants, conseilleurs compris | T2 : 1-5, 9 | 2009-2025 | MA | maçonnerie, panneaux | forum, commentaires | NUANCÉ |
| Accès au portail impossible (T3) | 3 | 4 | T3 : 1, 3 | 2024-2026 | DE | solaire, chauffage | 1 sollicité | CONFIRMÉ |
| Introuvable ou infaisable dans le portail (T3) | environ 4 | au moins 4 | T3 : 1, 3 | 2024-2026 | DE | solaire, chauffage | mélangé | CONFIRMÉ |

## Les deux chiffres d'enquête

| Chiffre | Source rouverte | Année, population, mode | Verdict |
|---|---|---|---|
| WhatsApp 83 % (T1-27) | Hespress FR, 14/09/2026 (Sunergia) | 11/05 au 11/06/2026, 1 005 personnes, téléphone ; âge et milieu non précisés | CONFIRMÉ |
| WhatsApp 70 %, préféré 24 % et 35 % chez les 45 ans et plus (T1-28) | PDF Ipsos, 10/2024 | 500 personnes de 18 ans et plus, panel en ligne ; **base : utilisateurs de réseaux sociaux** | NUANCÉ |
| Paiement à la livraison : plus de 8 acheteurs sur 10 (T1-30) | Hespress FR, 04/11/2025 (enquête TIC de l'ANRT) | données 2024 ; 24,9 % ont acheté en ligne ; base exacte non dite ; source ANRT non ouverte | CONFIRMÉ (de seconde main) |

## Points recontrôlés

J'ai rouvert bien plus que les 20 % demandés : chaque point dont la page pouvait être demandée.

### Écartés, non retrouvés, nuancés

| Fichier | N° | Affirmation | Source | Verdict | Raison |
|---|---|---|---|---|---|
| T1 | 20, 21, 22 | avis d'applications | apps.apple.com | ÉCARTÉ | site redemandé après un refus ; non rouvert |
| T1 | 19 | client Green Home Systems sans réponse | trustpilot greenhomesystems | **NON RETROUVÉ** | la phrase existe, mais l'avis porte sur une commande de **ruban adhésif** chez un autre vendeur (TG Supplies), classé par erreur sur cette fiche |
| T1 | 4 | rappel promis puis rien | otovo.co.uk | NUANCÉ | la première moitié est du client ; la fin de la citation (« then hearing nothing ») vient de la **réponse de l'entreprise**. Le client écrit bien n'avoir eu aucun rappel |
| T1 | 8 | documents après paiement | otovo.co.uk p. 2 | NUANCÉ | mots identiques, avis 5 étoiles du 19/02/2024 ; le lien « après paiement » n'est pas établi |
| T1 | 15 | acompte, RIB par mail | EDF Nantes | NUANCÉ | mots identiques ; l'avis (vérifié) signale une **alerte de messagerie** sur ce mail, pas une attente de paiement |
| T1 | 28 | WhatsApp Ipsos | PDF Ipsos | NUANCÉ | base = utilisateurs de réseaux sociaux |
| T2 | 5 | bons au lieu de factures ; entrepreneur parti | yabiladi 4442900 | NUANCÉ | première partie identique (27/07/2011) ; « parti après le gros oeuvre » non relu |
| T2 | 20 | suivi perdu, application de remplacement en échec | OCU 12067 | NUANCÉ | plus de suivi ni d'injection depuis le 16/09 (20/10/2026) ; l'échec d'une autre application n'est pas ressorti |
| T2 | 22 | documents envoyés, aucune nouvelle | OCU 7586 | NUANCÉ | envoyés à l'administration de l'industrie : le retard n'est pas imputé à l'installateur |
| T2 | 26 | aucun espace client, 10 auteurs | OCU 10258 | NUANCÉ | 9 auteurs ; aucun espace client, confirmé |
| T2 | 32 | client d'installateur sans attestation | Victron p. 2 | NUANCÉ, **à retirer** | mots présents (14/12/2024), mais l'auteur a **posé lui-même** un kit acheté en ligne |
| T2 | 33 | aucune application pour comparer | renewableheatinghub | NUANCÉ | installateur disparu : identique ; il a une application pour un de ses deux systèmes |
| T2 | 34 | raisons d'ignorer un portail | Buildium | NUANCÉ | raisons avancées par l'éditeur, sans chiffre d'enquête ; « mal pratique au téléphone » non retrouvé |
| T2 | 35 | SMS 59,3 %, e-mail 52,4 % | Buildium | NUANCÉ | chiffres présents (locataires) ; taille de l'échantillon et chiffre du portail absents |
| T3 | 2 | messages sans réponse pour un numéro réseau | Enpal Kundenportal | NUANCÉ | absence de réponse confirmée (03/11/2026), mais avis **5 étoiles** ; le numéro de dossier n'est pas ressorti |
| T3 | 15 | pas d'accès avant vente de maison | Enpal | NUANCÉ | absence d'accès identique (29/06/2026) ; la vente de maison non relue |
| T3 | 24 | démarches en ligne à 50 km | Wren | NUANCÉ | démarches par le portail confirmées (13/12/2021) ; distance non relue |
| T3 | 25 | trop de portails, proche de 84 ans | Wren | NUANCÉ | grief sur les portails confirmé (24/06/2023) ; le proche âgé n'est pas ressorti |
| T3 | 32 | Orange : personne n'a appelé | orange.ma | NUANCÉ | identique, mais daté du 19/04/2026 par le lecteur, et non du 13/05/2026 |

### Invérifiables

| Fichier | N° | Affirmation | Source | Raison |
|---|---|---|---|---|
| T1 | 26 | 59 % SMS, 68 % preuve photo | Housecall Pro | nom non résolu |
| T1 | 34, 35, 36 | résumés de moteur | Enphase, ConsumerAffairs, Jobber | jamais lus ; sites vides ou refusants, non relancés |
| T2 | 8, 9, 10 | payer à l'avancement, artisan disparu, bon contact | expat.com | site ayant répondu 403 au tour 2, non relancé |
| T2 | 16 | SAV sans espace client | masolaire.ma | nom non résolu |
| T2 | 36 | pièces à conserver | Solar United Neighbors | nom non résolu |
| T3 | 39 | état du raccordement dans le portail Enpal | enpal.de/faq | nom non résolu |

### Confirmés

| Fichier | N° | Objet | Source | Passage |
|---|---|---|---|---|
| T1 | 1, 2 | acompte puis silence, numéro mort (31/05/2025) | forum OVO | identique |
| T1 | 3, 5 | messages d'IA, rapport introuvable | otovo.co.uk | identique |
| T1 | 6, 7 | tenu informé (vérifié), pas d'acompte | otovo.co.uk p. 2 | identique |
| T1 | 9 | trois e-mails sans réponse (01/09/2022) | otovo.fr | identique |
| T1 | 10, 11, 12 | pas de nouvelles, pas de suivi centralisé | VD2E | identique |
| T1 | 13 | pas de suivi client (avis unique de la fiche) | installationpanneausolaire | identique |
| T1 | 14 | accès à l'application à réclamer | EDF Nantes | identique |
| T1 | 16, 17 | aucune nouvelle, assistant IA (pannes après pose) | Palmetto | identique |
| T1 | 18 | ni nouvelles ni calendrier | Freedom Forever | identique |
| T1 | 23, 24 | tenu informé, manque de communication | Sunrun | identique |
| T1 | 25 | lien sans mot de passe, non révocable | aide Jobber | identique sur le fond |
| T1 | 27, 29, 30 | enquêtes Sunergia, Ipsos (usages), ANRT | voir plus haut | chiffres présents |
| T1 | 31, 32, 33 | arnaques, Visa 52 %, vendeur Dashy (promotionnel) | Le Matin, FNH | présents |
| T2 | 1, 2, 3 | suivre depuis l'étranger, être sur place | yabiladi 9946294 | identique (23/06/2019) |
| T2 | 4, 6, 7 | peur d'être trompé, surveillance, retenue | yabiladi 4442900, 7528128, 3913544 | identique |
| T2 | 11, 12 | méfiance matériel, compteur | Hespress AR | présent |
| T2 | 13, 14, 15 | factures non reçues, SMS annoncés, relais Sunergia | Hespress AR, Le360, Digivize | présent |
| T2 | 17, 18, 19 | WhatsApp sans réponse, personne ne répond, dossier introuvable | OCU 11777, 12067 | identique |
| T2 | 21, 23, 24 | dossier non déposé, ni aide ni papiers, ne pas tout payer | OCU 7586, 9871 | identique ou même sens |
| T2 | 25, 27 | application en panne, production seule | OCU 10258, 6949 | identique |
| T2 | 28, 29, 30, 31 | cuisinistes : plus de rappel | faireconstruire, custplace | identique |
| T3 | 1, 3, 6, 9, 17, 18, 19 | Enpal (T3-19 : vérifié, 19/11/2025) | Enpal Kundenportal | identique |
| T3 | 4, 5, 8, 16 | thermondo (T3-16 sur invitation) | thermondo | identique |
| T3 | 7 | message au portail sans réponse | 1komma5 | identique |
| T3 | 10, 11, 14 | état périmé, demande invisible, pas de date | Freedom Forever `?search=portal` | identique |
| T3 | 12, 26 | portail disant que tout va bien, méfiance | Sunrun `?search=portal` | identique |
| T3 | 13, 20 | statut « validé » à tort, démarches simples | Effy | identique |
| T3 | 21, 22, 23 | portail utile | Wren | identique |
| T3 | 27 | préférer un interlocuteur joignable | thermondo | identique |
| T3 | 28, 29, 30, 31, 33, 34, 35 | promesses non tenues, écrit refusé | Kitea, inwi, Orange, Danube, The National | identique |
| T3 | 36, 37, 38 | YouGov Émirats (2024), Maroc (2016), Harris (2019) | presse | chiffres présents |
| T3 | 40, 41, 42 | interlocuteur unique, application SRM, note 2,2 | pv-magazine, Le Matin, Google Play | présent |

## Bilan par verdict (114 points)

| Verdict | T1 | T2 | T3 | Total |
|---|---|---|---|---|
| CONFIRMÉ | 24 | 23 | 36 | 83 |
| NUANCÉ | 4 | 8 | 5 | 17 |
| NON RETROUVÉ | 1 | 0 | 0 | 1 |
| INVÉRIFIABLE | 4 | 5 | 1 | 10 |
| ÉCARTÉ | 3 | 0 | 0 | 3 |

## À retirer ou à reformuler

1. **Retirer T1-19** (ruban adhésif, pas un client solaire) et **T1-20 à 22** (apps.apple.com).
2. **« Suivi de production, raison de revenir la mieux attestée » (T1)** : ne tient plus. Il reste 3 avis sur une application.
   Seul le versant « application en panne ou incomplète » reste solide, et il est espagnol.
3. **« Chantier suivi de loin : environ 20 » (T2)** : écrire « environ 5 clients ; une vingtaine de participants
   conseillent la présence sur place », forums de 2009 à 2019, construction de maisons.
4. **Retirer T2-32** (auto-installateur) ; le thème administratif repose sur 4 fils espagnols, où le blocage vient souvent
   du distributeur ou de l'administration (fil 7586 : installateur mis en cause par 1 auteur sur 18).
5. **« Portail muet, allemand et français » (T3)** : allemand seulement, trois entreprises.
6. **« Portail utile » (T3)** : surtout des cuisines britanniques. Ne pas écrire que les clients solaires se servent
   volontiers de leur portail : environ 4 avis solaires, le plus souvent vérifiés.
7. **Silence** : titrer « après signature ou paiement, pannes après pose comprises » ; les avis Palmetto et beaucoup
   d'avis Otovo R.-U. portent sur le dépannage.
8. **Promesses non tenues** : ne jamais les présenter comme des clients d'installateur ; au Maroc, 5 avis de télécom et de
   meubles.
9. **Paiement** : séparer « ne rien avancer rassure » (avis vérifiés) de « argent versé puis silence ». Le conseil de payer
   selon l'avancement est rare dans les pages rouvertes.
10. **T1-4** : supprimer la fin de citation venue de l'entreprise. **T1-28** : préciser la base. **T2-26** : 9 auteurs.
    **T2-34** : avis d'éditeur, sans chiffre.
11. Les 10 points invérifiables ne doivent fonder aucune exigence.

Rien dans ce recontrôle n'apporte de voix marocaine sur un portail d'installateur : le manque signalé par les trois tours
reste entier.
