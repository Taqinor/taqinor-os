# Portail client : recontrôle du tour 7, facilité et beauté

## Compte

- Points dans le fichier : 39, dont 18 NEUF. Recontrôlés : 26 (les 18 NEUF et 8 des 21 autres, soit 38 %).
- CONFIRMÉ : 21. NUANCÉ : 5 (n° 14, 15, 16, 19, 22). NON SOUTENU : 0. INVÉRIFIABLE : 0.
- Faux neufs : 2 (n° 3 et 13, règle déjà dans POR-R29). Partiellement déjà connus : 2 (n° 12 et 16).
- Restent 16 NEUF après retrait des 2 faux neufs (n° 12 et 16 gardés pour leur part neuve).

## Tour 7

| n° | affirmation (une ligne) | source | verdict | passage retrouvé ou raison |
|---|---|---|---|---|
| 1 | L'état vide prend la place de l'élément | Carbon, états vides | CONFIRMÉ | « Empty states should replace the element that would ordinarily show. » |
| 2 | Petite tuile vide : dessin, titre, ligne, bouton | image Carbon | CONFIRMÉ | Image rouverte : boîte grise en volume, barre de titre, barre de ligne, bouton cerclé de bleu ; les autres tuiles sont blanches. |
| 3 | Écran de panne avec « Retry » | image Carbon | CONFIRMÉ, faux neuf | Image : « Something’s wrong », « We were unable to connect to the service. Click Retry to try again or View Log… », bouton « Retry », lien « View log ». « Réessayer » est déjà dans POR-R29 ; seul le dessin est neuf. |
| 4 | Recherche sans résultat | image Carbon | CONFIRMÉ | « No results found », « Try adjusting your search or filter options… », « Clear filters ». |
| 5 | Page d'explication : dessin, texte, bouton, lien | image Carbon | CONFIRMÉ | Conforme. Détail : deux paragraphes et une troisième ligne courte. Écran de bureau, textes d'exemple. |
| 6 | Squelette, quelques secondes | Carbon, chargement et image | CONFIRMÉ | « They should only appear for only a few seconds… ». Image : en-têtes en barres, lignes vides. La page réserve le squelette aux composants à conteneur (tuiles, listes), pas aux boutons ni aux champs. |
| 7 | Chargement progressif | image Carbon | CONFIRMÉ | « Resource list », bouton, en-têtes et filtres présents, lignes vides. |
| 8 | Forme et mot, pas la couleur seule | image et page Carbon | CONFIRMÉ | Image conforme (le « triangle rouge » est un triangle rectangle). « Relying solely on color to convey status is insufficient… ». |
| 10 | Le mot d'état est un adjectif | GOV.UK, étiquette | CONFIRMÉ | « Use adjectives (descriptive words) and not verbs (action words) ». Raison donnée : un verbe fait croire qu'on peut cliquer. |
| 11 | Peu de bandeaux, un seul par page | GOV.UK, bandeau | CONFIRMÉ | Les deux phrases retrouvées. C'est un « avoid » : sinon combiner les messages ou montrer le plus important ; le récapitulatif d'erreurs remplace le bandeau. |
| 12 | Dire quoi et comment réparer ; mots à écarter | GOV.UK, erreur | CONFIRMÉ, en partie connu | Phrase et liste retrouvées (please, sorry, valid, invalid, forbidden, oops, jargon, codes). « Dire quoi faire » est déjà dans POR-R29 ; la liste de mots est neuve. |
| 13 | Chaque alerte dit quoi faire ; longueurs | VA | CONFIRMÉ, faux neuf | « …tells the person what to do next to resolve the issue. » Titre : 50 signes ; alerte courte : 100 (« Aim for », jusqu'à 150 sur dérogation). La règle principale est déjà POR-R29 ; seules les longueurs sont neuves. |
| 14 | Messages d'envoi et « taille maximale annoncée » | GOV.UK, envoi | NUANCÉ | « could not be uploaded – try again » exact. La taille est dite dans un message d'erreur (« must be smaller than 2MB ») ; la lecture rouverte ne montre pas d'annonce avant l'envoi. |
| 15 | 80 signes au plus, interligne 1,5 (AAA) | W3C 1.4.8 | NUANCÉ | Le critère demande qu'« a mechanism is available » pour y parvenir. « Content is not required to use these values » ; le navigateur peut fournir le mécanisme. Ce n'est donc pas une limite imposée à la page. Rien sur l'arabe : exact. L'interligne 1,5 était déjà vu aux tours précédents pour l'arabe. |
| 16 | fr-MA et ar-MA : point des milliers, virgule décimale | CLDR JSON | NUANCÉ, en partie connu | Données relues : fr-MA « , » et « . », monnaie « #,##0.00 ¤ », décimal « #,##0.### » ; ar-MA chiffres latins, marque U+200F en tête du montant. Le fr de France met une espace : exact. Mais c'est une convention de données, pas une mesure de l'usage au Maroc. Point et virgule « en régions occidentales » déjà relevés (T1-facilité n° 29, W3C alreq) ; le cas fr-MA est neuf. |
| 17 | Dates ar-MA | CLDR JSON | CONFIRMÉ | « dd\u200f/MM\u200f/y » ; ماي، يوليوز، غشت، شتنبر، نونبر، دجنبر. |
| 18 | 41,9 % des 60 ans et plus savent lire et écrire | HCP, PDF relu | CONFIRMÉ | « environ quatre PA sur dix (41,9%) savent lire et écrire. » Champ : 60 ans et plus, RGPH 2024. Hommes 57,2, femmes 27,4 ; urbain 55,1, rural 18,9 ; femmes rurales 5,9 ; 60-64 ans 47,2 ; 65-69 ans 46,9 ; 70-74 ans 42,8 ; 75 ans et plus 27,8. Aucune définition de l'alphabétisation ni langue précisée trouvée dans le texte (recherche par mots). |
| 19 | Interfaces sans texte nettement préférées | Microsoft Research | NUANCÉ | « strongly preferred over standard text-based interfaces » exact. La page dit « 570 study participants » (pas « plus de 570 ») pour l'ensemble du projet, dans des communautés pauvres et peu lettrées d'Inde, des Philippines et d'Afrique du Sud. Rien sur l'âge. Éditeur. |
| 20 | 123 participants, 0,8 % par an | NN/g | CONFIRMÉ | Les deux passages retrouvés ; aucun taux de réussite dans la page rendue. |
| 21 | Plus gros n'est pas toujours mieux | Frontiers 2022 | CONFIRMÉ | « bigger may not always mean better font sizes for older adults. » 10,5-15 pt à 59-79 ans vient d'une seule étude citée (Hou et al., 2020). |
| 22 | Vignettes « safe bet » ; facultatives sur téléphone | Baymard | NUANCÉ | « safe bet no matter the platform » et « Consider » sur mobile : exacts. Mais la page dit que sur téléphone on manque bien moins les autres photos, parce qu'on balaie. Le risque de les manquer vise surtout l'ordinateur. |
| 25 | Section vide Jobber avec un bouton | image Jobber | CONFIRMÉ | « Need some work done? », « Send us a request to fill us in on the details », « New Request » ; menu à icônes et mots ; écran large. |
| 26 | Facture à payer Jobber | image Jobber | CONFIRMÉ | « Awaiting Payment », émise et échéance, 324,75 $ en grand, carte ou ACH, « Pay $324.75 », « Download PDF ». L'image montre aussi un pourboire et un lien de parrainage. |
| 27 | Après paiement | image Jobber | CONFIRMÉ | « Payment Successful! A $0.01 deposit may appear… There’s no action needed on your part! » |
| 37 | Virement attendu | image et page MultiSafepay | CONFIRMÉ | Montant, banque, IBAN et référence encadrés, titulaire, rappel de la référence ; statut « Awaiting the customer to transfer the funds. » |
| 39 | Galerie non modifiable une fois partagée | CompanyCam | CONFIRMÉ | « Cannot be changed or disabled once shared », sous « Photo Galleries », avec « The gallery link stays active permanently ». |

## À retirer

- Le statut NEUF des n° 3 et 13 : la règle « dire quoi faire et proposer Réessayer » est déjà POR-R29.
- Dans « Thèmes neufs » : « toujours dire comment réparer » (connu) ; garder « mots d'erreur à écarter ».

## À reformuler

- Thème « Plusieurs photos : des vignettes évitent de les manquer » : « Baymard conseille d'envisager des vignettes sur téléphone pour trouver une image précise ; le balayage évite en général de manquer les photos (boutiques en ligne) ».
- N° 15 et « Longueur de ligne (80 caractères au plus) » : « AAA : un moyen doit permettre 80 signes au plus ; la page n'est pas obligée d'appliquer la valeur ».
- N° 16 et « Nombres au Maroc » : « la convention CLDR fr-MA et ar-MA est le point des milliers et la virgule ; usage réel non vérifié ».
- « Ce qui revient le plus », n° 5 : Microsoft Research ne porte pas sur les âgés. Une seule source (HCP) pour les âgés ; l'autre porte sur des personnes peu lettrées d'autres pays.
- N° 14 : « message d'erreur donnant la taille maximale ».
- N° 19 : « 570 participants » sans « plus de ».

## Limites

- Les pages web sont rendues par un petit modèle : les citations sont celles qu'il a rendues. Images et PDF du HCP lus directement.
- Non recontrôlés : n° 9, 23, 24, 28 à 36, 38. Les adresses et dates des sources non citées ici ne sont pas revérifiées. Le compte « 23 images vues » n'est pas revérifié.
- Frontiers : seuls les 100 000 premiers caractères lus. HCP : recherche d'une définition par mots-clés, pas de lecture intégrale.
- « Déjà connu » : recherche par mots-clés dans la synthèse et les fichiers T1 à T6, pas de relecture intégrale.
- Aucune recherche web faite pour ce recontrôle.
