# Portail client, recontrôle de la lane C-facilite-beaute (tours 1 à 3), 01/01/2027

Agent neuf : aucune des recherches n'est de moi. Chaque verdict vient d'une page redemandée par moi avec WebFetch (une demande par page), sauf mention « non redemandée ».

## Comptes

- Points de donnée dans les trois fichiers : **104** (T1 : 37 ; T2 : 36 ; T3 : 31).
- Relus sur la page source : **91**.
- Demandés, page non obtenue : **7** (T1-8, T1-15, T1-37, T2-5, T2-14, T2-22, T2-34).
- Non redemandés (refusés ou non résolus pour les chercheurs, non contournés) : **6** (T1-35, T1-36, T2-35, T2-36, T3-30, T3-31).
- L'échantillon dépasse la demande : tous les points accessibles ont été relus, pas seulement les chiffrés et 20 % du reste.
- WebSearch : 2 appels.

| Verdict | T1 | T2 | T3 | Total |
|---|---|---|---|---|
| CONFIRMÉ | 24 | 25 | 25 | **74** |
| NUANCÉ | 8 | 5 | 4 | **17** |
| NON RETROUVÉ (point entier) | 0 | 0 | 0 | **0** |
| INVÉRIFIABLE | 5 | 6 | 2 | **13** |

Aucun point entier n'est démenti. Quelques morceaux de points ne sont pas retrouvés : ils sont dits dans la colonne de droite.

## Limites de ce recontrôle

- La colonne « passage » donne un **repère paraphrasé**, pas une citation mot pour mot : la règle de droit d'auteur de la session interdit de recopier les pages en série. Écart à la demande. Seul le texte officiel de la loi est cité.
- WebFetch résume la plupart des pages avec un petit modèle. Les PDF (loi 43-20, Bank Al-Maghrib, Kent State, Kellogg, PSR, UPI, sites arabes) ont été lus dans leur texte avec pypdf, par extraits.
- Les échecs « ENOTFOUND » sont des échecs de résolution de nom depuis ce poste, pas des refus. D'autres pages des mêmes hôtes (Apple, Baymard) ont répondu dans la même séance. Ces points restent à revoir, je n'ai pas réessayé.
- Aucun écran n'a été regardé visuellement.

## Tableau

### Tour 1

| Fichier | N° | Affirmation | Source | Verdict | Repère relu, ou raison (20 mots au plus) |
|---|---|---|---|---|---|
| T1 | 1 | Connexion AA : lien e-mail admis, collage permis, pas de code recopié | W3C 3.3.8 | CONFIRMÉ | Niveau AA ; technique G218 ; recopie manuelle d'un code non conforme. |
| T1 | 2 | Lien sans mot de passe, 7 jours, renvoi automatique | aide Housecall Pro | CONFIRMÉ | Lien actif 7 jours, nouveau lien envoyé automatiquement ; page du 16/07/2026. |
| T1 | 3 | Lien e-mail ou SMS ; après 14 jours, e-mail ou 4 chiffres | aide Jobber | CONFIRMÉ | Vérification possible au-delà de 14 jours sans envoi d'un lien. |
| T1 | 4 | Liens non désactivables ; qui a le lien voit tout | aide Jobber (2 pages) | CONFIRMÉ | Ni désactivation ni réinitialisation ; toute personne détenant le lien voit tout. |
| T1 | 5 | Code 5 chiffres, 15 min, délai après 10 erreurs | GOV.UK | CONFIRMÉ | Les trois valeurs présentes ; espaces et tirets acceptés. |
| T1 | 6 | Champ texte, clavier numérique, `one-time-code` | web.dev | CONFIRMÉ | `type=number` déconseillé ; saisie manuelle toujours possible. |
| T1 | 7 | WhatsApp : copier le code, un toucher Android, iOS 26 | Meta | CONFIRMÉ | Remplissage clavier à partir d'iOS 26 ; un toucher demande du code Android. |
| T1 | 8 | Lien magique cassé en entreprise | forum Auth0 | INVÉRIFIABLE | Nom de domaine non résolu. |
| T1 | 9 | Ne pas redemander une information (niveau A) | W3C 3.3.7 | CONFIRMÉ | Niveau A ; préremplie ou proposée, trois exceptions. |
| T1 | 10 | Préremplir, proposer des choix, valider au fil | Apple | CONFIRMÉ | Les trois conseils présents ; journal daté du 21/06/2023. |
| T1 | 11 | Cible tactile 24 × 24 px CSS (AA) | W3C 2.5.8 | CONFIRMÉ | 24 par 24, niveau AA, cinq exceptions dont l'espacement. |
| T1 | 12 | Menu caché 57 % contre 86 %, 179 participants, 15 %, 20 % | NN/g | NUANCÉ | Chiffres présents ; 179 = étude entière, effectif mobile absent ; « 12/2015 » non retrouvé. |
| T1 | 13 | Suivi : dernière nouvelle, mots simples, historique, prévenir, lien direct | NN/g | NUANCÉ | Règles présentes ; lien unique et direct, « sans reconnexion » non retrouvé. |
| T1 | 14 | Suivi sans notification inquiète | NN/g | CONFIRMÉ | Retrouvé sur la page (le point n'était qu'en résumé). |
| T1 | 15 | 50 % classent le suivi premier ; 25 % sans date fiable | Baymard | INVÉRIFIABLE | Nom de domaine non résolu. |
| T1 | 16 | Ligne entière cliquable ; statuts pris pour des boutons | GOV.UK | CONFIRMÉ | Aucun effectif ; le composant reste à tester, dit la page. |
| T1 | 17 | Seuils d'attente 1 s, 2-10 s, 10 s | NN/g | CONFIRMÉ | Les trois seuils présents. |
| T1 | 18 | PDF précédé d'une page web ; pages et poids annoncés | NN/g | CONFIRMÉ | Page « passerelle », nombre de pages et taille près du lien ; 28/06/2020. |
| T1 | 19 | Approuver, dessiner ou taper, demander des modifications | aide Jobber | NUANCÉ | « Demander des modifications » n'apparaît que si l'option est activée. |
| T1 | 20 | Récapitulatif, liens Modifier, déclaration au-dessus du bouton | GOV.UK | CONFIRMÉ | Retour au récapitulatif après modification ; libellé d'action. |
| T1 | 21 | Une question par page ; barres mal tenues sur petit écran | GOV.UK | NUANCÉ | Tester d'abord sans barre ; le motif « petit écran » n'est pas écrit ainsi. |
| T1 | 22 | Facture hébergée : détail, état, paiement, PDF, marque, partiel | Stripe | CONFIRMÉ | Couleur et icône ; paiement partiel activable. |
| T1 | 23 | Lien expiré à 30 jours (120 max), secours par e-mail | Stripe | NUANCÉ | Secours par e-mail seulement pour factures envoyées par e-mail ; sinon « contactez l'entreprise ». |
| T1 | 24 | Virement : compte propre au client, rapprochement auto | Stripe | CONFIRMÉ | Référence puis montant ; exemples UE, Royaume-Uni, Japon, Mexique, États-Unis, pas le Maroc. |
| T1 | 25 | Tableaux mobiles : sans zoom, en-têtes fixes, accordéons | NN/g | CONFIRMÉ | Les quatre conseils présents ; 17/09/2017. |
| T1 | 26 | RTL : miroir, progression, boutons ; chiffres d'un nombre non inversés | Apple | CONFIRMÉ | Omis par la lane : inverser l'ORDRE des numéros d'une progression. |
| T1 | 27 | Paragraphe selon sa langue ; arabe +10 % ; pas d'interlettrage | Apple (page et vidéo) | NUANCÉ | +2 pt ou +10 % face à du latin en CAPITALES ; interlettrage nul si police non optimisée. |
| T1 | 28 | Maghreb : chiffres 0-9 | Apple vidéo, W3C alreq | CONFIRMÉ | Vidéo : Maroc, Algérie, Tunisie ; alreq ne nomme pas la Tunisie. |
| T1 | 29 | Virgule décimale, point des milliers à l'ouest | W3C alreq | CONFIRMÉ | Exemple « 1.234,5 » ; l'inverse existe. |
| T1 | 30 | Isoler téléphones (`dir=ltr`) et données (`bdi`) | W3C | NUANCÉ | Le téléphone est un exemple de fragment à envelopper ; `bdi` pour les données. |
| T1 | 31 | Codex : ce qui se met en miroir ou non | Codex | CONFIRMÉ | La progression par étapes EST en miroir ; horloges et lecteurs non. |
| T1 | 32 | Material : progression RTL, média LTR, graphiques non inversés | Material v1 | CONFIRMÉ | Les trois règles présentes. |
| T1 | 33 | Lecteurs arabes : F inversé ; présent sur téléphone | NN/g | CONFIRMÉ | F en miroir dans les langues de droite à gauche. |
| T1 | 34 | Espèces à la livraison ; carte +43 % par rapport à 2020 | trade.gov | NUANCÉ | +43 % AU COURS DE 2020 (CMI), pas par rapport à 2020 ; page du 31/07/2025. |
| T1 | 35 | WhatsApp 75 % d'usagers | telquel | INVÉRIFIABLE | Site refusé aux chercheurs ; non redemandé. |
| T1 | 36 | Lien magique échoué après lancement | blog public britannique | INVÉRIFIABLE | Non résolu pour les chercheurs ; non redemandé. |
| T1 | 37 | Frise Freedom Forever | aide, PDF | INVÉRIFIABLE | 404 pour la lane ; le lien PDF ne se résout pas non plus. |

### Tour 2

| Fichier | N° | Affirmation | Source | Verdict | Repère relu, ou raison |
|---|---|---|---|---|---|
| T2 | 1 | 20 personnes, 1,05 contre -0,55, 19 paires sur 21, 3,4 s | PDF Kent State | CONFIRMÉ | Lu : 20 étudiants, 21 paires, p<0,001, 3,42 s, échantillon de convenance. |
| T2 | 2 | 1995 : 26 variantes, 252 personnes ; petits défauts seulement | NN/g | CONFIRMÉ | Chiffres et limite présents ; revu le 01/09/2026. |
| T2 | 3 | 10 règles de crédibilité | Stanford | CONFIRMÉ | Dix règles ; mai-juin 2002. |
| T2 | 4 | Quatre facteurs de confiance | NN/g | CONFIRMÉ | Les quatre nommés ; 08/05/2016. |
| T2 | 5 | Suivi Domino's : moins d'anxiété et d'appels | The Hustle | INVÉRIFIABLE | Nom de domaine non résolu. |
| T2 | 6 | Montrer le travail : +22,2 %, -19,2 % | PDF Kellogg | CONFIRMÉ | Reprise de Buell et al. 2017 : qualité déclarée, temps de traitement. |
| T2 | 7 | 4,68 millions de colis ; l'inaction tardive pèse plus | PDF Kellogg | CONFIRMÉ | Effectif, dates (01-07/2017) et publication du 29/10/2020 lus. |
| T2 | 8 | +20 % ; 12,7 contre 15,6 jours | Chicago Booth | CONFIRMÉ | Les trois valeurs présentes. |
| T2 | 9 | Fourchette préférée sauf trop large (15-75 min) | Chicago Booth | CONFIRMÉ | Étude en ligne, livraison de repas simulée. |
| T2 | 10 | Date plutôt que durée ; 5-7 jours ; prise comme promesse | Baymard | CONFIRMÉ | « Certains » participants ; article du 27/06/2023. |
| T2 | 11 | Fausse barre TurboTax | Waterloo | CONFIRMÉ | Animation sans lien avec le serveur ; question laissée ouverte. |
| T2 | 12 | Page de confirmation : référence, suite, contact, trace | GOV.UK | CONFIRMÉ | Les quatre éléments ; certains la mettent en favori. |
| T2 | 13 | Carte : une page, ordre, espaces, logos, pas « CVV » | GOV.UK | CONFIRMÉ | Test trimestriel indiqué. |
| T2 | 14 | Devis mobile, signer en bas | OneCrew | INVÉRIFIABLE | Nom de domaine non résolu. |
| T2 | 15 | Dessiner, taper ou importer | Dropbox | CONFIRMÉ | Une phrase de la page, signature enregistrable. |
| T2 | 16 | Sept études : signature électronique freine moins la triche | Virginia | CONFIRMÉ | Stylet « pourrait » égaler, à vérifier ; 30/09/2015. |
| T2 | 17 | Loi 43-20 : trois niveaux (art. 4-6), recevabilité (art. 7) | PDF adala | CONFIRMÉ | Art. 7 : ne peuvent « être refusés au seul motif que cette signature se présente sous une forme électronique ». |
| T2 | 18 | Signature simple : fiabilité à prouver en litige | Legal500 | NUANCÉ | Sans présomption, la charge est dite peser sur « le défendeur » ; 27/05/2021. |
| T2 | 19 | 20 personnes, 90 % contre 10 %, 45 % échouent à installer, p=0,058 | arXiv | NUANCÉ | 45 % = « difficultés techniques diverses », pas un échec d'installation. |
| T2 | 20 | Barre jusqu'à 5 ; menu caché le moins découvrable | NN/g | CONFIRMÉ | 4-5 visibles ; plus de 5, difficile ; 15/11/2015. |
| T2 | 21 | 3 à 5 destinations ; tiroir moins bon | Android | CONFIRMÉ | Trois à cinq ; le tiroir oblige à atteindre le haut. |
| T2 | 22 | Apple : barre d'onglets, libellés, onglet vide expliqué | Apple | INVÉRIFIABLE | Nom de domaine non résolu ce jour-là pour cette page. |
| T2 | 23 | Au moins 1 cm × 1 cm, environ 2 mm d'écart | NN/g | NUANCÉ | 1 cm confirmé ; les 2 mm sont un minimum « souvent recommandé », cité en passant. |
| T2 | 24 | Noto Kufi Arabic, Alexandria, 16 px minimum, interligne 1,5 | design system des Émirats | NUANCÉ | 16 px « recommandé, sauf si le contexte exige moins » ; reste conforme. |
| T2 | 25 | `dir=rtl` ne suffit pas | dev.to | CONFIRMÉ | Propriétés logiques, `bdi dir=ltr`, pas d'interlettrage, un auteur. |
| T2 | 26 | Flutter : +212 inversé, `ar_MA` retombe sur `ar`, mois non marocains | dev.to | NUANCÉ | Source fidèle, mais propre à Flutter : voir la mesure web ci-dessous. |
| T2 | 27 | Polices : système, WOFF2, `unicode-range`, `font-display`, SVG | web.dev | CONFIRMÉ | Les cinq conseils présents. |
| T2 | 28 | 200 $, 400 kbit/s, 5 s, 130-170 Ko | infrequently.org | CONFIRMÉ | Toutes les valeurs ; octobre 2017. |
| T2 | 29 | Android Maroc 12/2026 : 16=21 %, 15=17 %, 13/14=14 %, 11/12=8 % | Statcounter | CONFIRMÉ | 21,25 ; 16,55 ; 13,59 ; 13,53 ; 7,87 ; 7,72 (% des Android, mobile+tablette). |
| T2 | 30 | Écrans mobiles Maroc 12/2026 | Statcounter | CONFIRMÉ | 12,96 ; 12,79 ; 7,3 ; 5,78 ; 5,31 ; 5,12 %. |
| T2 | 31 | 75,7 % des possesseurs de mobile ont un smartphone (2018) | FNH | CONFIRMÉ | Champ : individus équipés d'un mobile, année 2018. |
| T2 | 32 | Filtres de messagerie consomment le lien ; deux remèdes | Supabase | CONFIRMÉ | Code à saisir, ou page à bouton. |
| T2 | 33 | Même panne en entreprise, hôpital ; 2 participants | GitHub Supabase | CONFIRMÉ | 27/12/2025 et 14/01/2026. |
| T2 | 34 | 80 personnes : esthétique sans effet sur l'utilisabilité perçue | Tuch et al. | INVÉRIFIABLE | Page Google 404, page universitaire 403 ; seul un résumé de moteur concorde. |
| T2 | 35 | Un paiement raté ramène au liquide | medias24 | INVÉRIFIABLE | Site refusé aux chercheurs ; non redemandé. |
| T2 | 36 | Yousign : lien, doigt, code SMS | Yousign | INVÉRIFIABLE | Non résolu pour les chercheurs ; non redemandé. |

### Tour 3

| Fichier | N° | Affirmation | Source | Verdict | Repère relu, ou raison |
|---|---|---|---|---|---|
| T3 | 1 | Redimensionner efface le tracé ; ratio d'écran | signature_pad | CONFIRMÉ | Effacement par le navigateur, `redraw()` ou `clear()`. La rotation est une déduction. |
| T3 | 2 | Case de signature absente sur téléphone | Jotform | CONFIRMÉ | 30/03/2015, réglé en changeant d'intégration. |
| T3 | 3 | « Toucher pour signer » sans effet, 2 auteurs | Adobe | CONFIRMÉ | Deux utilisateurs, janvier 2025. |
| T3 | 4 | Nom impossible à taper sur Android | Adobe | CONFIRMÉ | 09/10/2019, bascule dessiné/tapé proposée. |
| T3 | 5 | Champ étiqueté + identité du compte | WebAIM | CONFIRMÉ | Un avis, 23/03/2022. |
| T3 | 6 | Signature au clavier ; taper, dessiner, importer | Section508 | CONFIRMÉ | Concerne surtout les formulaires PDF ; revu 07/2026. |
| T3 | 7 | Page de signature vide au lecteur d'écran | Deque | CONFIRMÉ | Aide sans réponse, copie accessible réclamée. |
| T3 | 8 | Souris mauvaise ; renvoyer vers le téléphone ; 1 auteur | Documenso 1136 | NUANCÉ | Signature d'inscription ; 3 commentateurs ; renvoi au téléphone non retrouvé. |
| T3 | 9 | Neuf jalons, responsable, fenêtre, retard annoncé | Rework | CONFIRMÉ | Contexte américain ; 60 à 120 jours annoncés. |
| T3 | 10 | Cinq mois sur « permis déposé » | TheCooldown | CONFIRMÉ | « Rien déposé » vient d'un AUTRE particulier ; 21/09/2026. |
| T3 | 11 | Section « Et maintenant ? », appréciée en test | design history GOV.UK | CONFIRMÉ | Aucun effectif publié. |
| T3 | 12 | Six étapes, durée, étape client, état intermédiaire | OrderStatusPro | CONFIRMÉ | 03/03/2026, avis d'éditeur. |
| T3 | 13 | Point hebdomadaire en quatre rubriques | JLC | CONFIRMÉ | Harth Builders, quatre rubriques. |
| T3 | 14 | Bodhi : suivi, nouvelles, documents, photos | Electrek | CONFIRMÉ | Textos, e-mail, application. |
| T3 | 15 | Visite rare, navigation oubliée, pages longues | Baymard | CONFIRMÉ | Les trois constats présents. |
| T3 | 16 | Instantané plafonné à 20 000 DH ; moyenne 3,70 KDH ; 29 M contre 16,3 M | PDF Bank Al-Maghrib | CONFIRMÉ | Pages 21 et 55 lues. Les plafonds propres à chaque banque : non vérifiés. |
| T3 | 17 | Virement dominant ; paiement mobile 28 M, aides sociales | PDF Bank Al-Maghrib | CONFIRMÉ | Présentation p. 22 : 19,7 M (2024) puis 28 M (2025). |
| T3 | 18 | Confiance 58 %, cadenas 47 %, code 43 %, carte 65 % | FNH (Visa/CMI) | CONFIRMÉ | Août 2018, effectif non donné. |
| T3 | 19 | Règles variables, code SMS, litiges | Le Matin | CONFIRMÉ | 27/09/2026. |
| T3 | 20 | Perception de risque ; 9,7 à 19,7 M (2023-2025) | Le360 | NUANCÉ | La page dit bien 2025, mais Bank Al-Maghrib date 19,7 M de 2024. |
| T3 | 21 | Vérification du bénéficiaire = filet ; 2 444 | PDF PSR | CONFIRMÉ | Enquête en ligne, Royaume-Uni, janvier 2023. |
| T3 | 22 | 46 personnes ; 82,58 contre 65,38 % ; badge 8,26 | PDF UPI | CONFIRMÉ | Simulateur, Inde. |
| T3 | 23 | Lydec 2,0/5, 70 avis, français | App Store | CONFIRMÉ | Boutique américaine, 4 avis visibles. |
| T3 | 24 | Instantané : rapide, week-ends, application bancaire | Industries.ma | CONFIRMÉ | 27/10/2026, aucun plafond mentionné. |
| T3 | 25 | 14, 16 ou 12 px ; Droid Arabic Kufi ; plus de 5 s | PDF arXiv | NUANCÉ | Plage 12 à 16 px ; Kufi sur 7 sites sur 73 pour les titres ; « 5 s » non retrouvé. |
| T3 | 26 | Formes complexes et voyelles brèves | thèse de Leiden | CONFIRMÉ | Résumé de la thèse. |
| T3 | 27 | Photos réelles regardées ; confiance non mesurée | NN/g | CONFIRMÉ | Oculométrie seulement ; revu 13/08/2026. |
| T3 | 28 | 23 Ko, 4 s à moins de 2 s, rebond -29 % | web.dev OpenSooq | CONFIRMÉ | Valeurs présentes. |
| T3 | 29 | Jumia : +33 %, -50 %, 80 % de données en moins | web.dev Jumia | NUANCÉ | « Jumia Travel » ; la page dit aussi « 2 fois moins » de données. |
| T3 | 30 | Texte sombre sur fond clair en plein jour | PubMed | INVÉRIFIABLE | Mur de témoins ; non redemandé. |
| T3 | 31 | Attrait sans effet sur la confiance | Doria | INVÉRIFIABLE | 403 pour la lane ; non redemandé. |

## Écrans de référence nommés

- **Ouverts et conformes** : Jobber devis, Housecall Pro, Stripe facture, GOV.UK (liste de tâches, récapitulatif, confirmation, carte), Apple droite à gauche, Dropbox (une phrase, aucun écran), dossier en attente GOV.UK, Bodhi (article de presse), signature_pad, Lydec (fiche de boutique, pas l'écran de paiement), PSR (rapport, pas un écran).
- **Ouvert, description à corriger** : « Jobber, accueil client » : la page ne décrit aucun écran d'accueil, seulement des rubriques (demandes, devis, rendez-vous, factures, portefeuille, contact, parrainage).
- **Non ouverts** : Domino's, OneCrew, Apple barre d'onglets, frise Freedom Forever (noms non résolus) ; Wise (404 pour la lane, non redemandé). Ne pas les citer comme référence vue.

## Compléments trouvés en relisant, qui changent un écran

1. **Loi 43-20, art. 2** : la signature simple exige « un procédé fiable d'identification électronique garantissant le lien avec l'acte » et exprimant le consentement. Un nom tapé derrière un lien transférable sans vérification ne le garantit pas d'évidence. L'art. 76 modifie l'art. 417-3 du DOC : la pleine force va à la signature **qualifiée** avec horodatage qualifié. Avis de juriste toujours nécessaire.
2. **Arabe, frise** : Apple, Codex et Material mettent la progression par étapes en miroir. La « contradiction » du tour 1 entre Codex et Material porte sur horloges et lecteurs média, pas sur la frise. Le désaccord réel porte sur les graphiques temporels.
3. **Mois marocains sur le web (mesuré ici)** : avec Node 24.19.0 (ICU 78.3), `toLocaleDateString('ar-MA')` rend « ماي » et « غشت », chiffres 0-9 et « د.م. » ; `'ar'` rend « مايو » et « أغسطس ». `frontend/src/lib/format.js` traduit déjà `ar` en `ar-MA`. Non mesuré sur un navigateur de téléphone.

## À retirer ou à reformuler

- **T1-34** : écrire « +43 % de paiements en ligne par cartes marocaines au cours de 2020 ».
- **T3-20** : retirer « 9,7 à 19,7 millions (2023-2025) » ; prendre Bank Al-Maghrib : 19,7 M en 2024, 28 M en 2025.
- **T2-19** : « 45 % ont eu des difficultés techniques », pas « échouent à installer ».
- **T2-23** : garder 1 cm × 1 cm ; ne pas présenter 2 mm comme une exigence de NN/g.
- **T2-26** : retirer l'exigence « dates numériques » fondée sur les mois : `ar-MA` donne les mois marocains sur le web. Garder l'isolation des numéros.
- **T3-25** : retirer « titres et menus en Droid Arabic Kufi » comme pratique dominante et « plus de 5 s ».
- **T2-18** : ne pas écrire qui porte la charge de la preuve sans juriste.
- **T1-12** : ne pas écrire « 179 participants sur mobile » ni « étude de 12/2015 ».
- **T1-23** : le lien de secours par e-mail chez Stripe ne vaut que pour les factures envoyées par e-mail.
- **T1-27** : « +10 % » seulement face à du latin en capitales.
- **Ne fondent aucune exigence** : les 13 points INVÉRIFIABLES. En particulier T1-15 (50 % / 25 %), T1-35 (WhatsApp 75 % : aucun chiffre d'usage de WhatsApp n'est établi), T2-22 (règles Apple des onglets ; T2-20 et T2-21 suffisent pour « 3 à 5 »), T2-34 (80 personnes).
- **Propositions sans preuve, à garder étiquetées comme telles** : « premier écran = la chose à faire maintenant » ; « concevoir d'abord pour 360 px » (déduction de T2-30, où 414 px pèse presque autant) ; « qui, depuis quand, prochaine nouvelle ».
