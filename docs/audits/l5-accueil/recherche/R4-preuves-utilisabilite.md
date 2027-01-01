# R4 — Preuves d'utilisabilité chiffrées (axe : facilité d'usage)

Date de lecture : 01/01/2027.

## Avertissement sur la solidité

- **Une seule page a été réellement lue** (R4-01, résumé Microsoft Research). Tout le reste est **« extrait seul »** et, selon le brief, **ne fonde rien** tant que la page n'a pas été ouverte.
- Cause : le réseau de la session n'a pas résolu `www.nngroup.com`, `www.w3.org`, `pmc.ncbi.nlm.nih.gov` ni `www.telerik.com` (ENOTFOUND). Après ces refus, aucun autre site nouveau n'a été essayé, comme le demandait le message d'erreur.
- Les citations « extrait seul » viennent de la réponse de l'outil de recherche, qui résume les pages. Elles **peuvent être reformulées** et sont à revérifier. Quand aucun texte exact n'a été rendu, la colonne le dit (« pas de citation »).
- Aucune voix d'utilisateur (U) ni site d'avis (P) : hors de cette sous-question.

## Points

| id | type | affirmation (mesure, échantillon, année) | citation | adresse | date de la page | lecture |
|---|---|---|---|---|---|---|
| R4-01 | T | Pouce, une main : 9,2 mm pour une cible isolée et 9,6 mm pour des appuis en série ; en tâche isolée, pas d'écart d'erreur significatif à partir d'environ 9,6 mm (MobileHCI 2006 ; échantillon non indiqué sur la page). | "9.2 mm for discrete tasks" ; "targets of 9.6 mm for serial tasks" | https://www.microsoft.com/en-us/research/?p=155150 | 2006 | **page lue** |
| R4-02 | T | Réplication non évaluée (statut incertain) : erreurs presque stables au-dessus de 7,7 mm, en moyenne sous 3,33 %. | pas de citation | https://issuu.com/denytodorova5/docs/target_size_study-anna_sergeeva-den | non datée | extrait seul |
| R4-03 | E | WCAG 2.2, critère 2.5.8 (AA) : cibles d'au moins 24 × 24 px CSS, sauf exceptions (espacement, texte en ligne, présentation essentielle). | pas de citation exacte | https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html | non datée | extrait seul |
| R4-04 | E | WCAG, critère 2.5.5 (AAA) : 44 × 44 px CSS. | pas de citation exacte | https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html | non datée | extrait seul |
| R4-05 | E | Android : cibles d'au moins 48 × 48 dp, séparées d'au moins 8 dp (environ 9 mm selon Material). | pas de citation exacte | https://support.google.com/accessibility/android/answer/7101858 ; https://m1.material.io/layout/metrics-keylines.html | non datée | extrait seul |
| R4-06 | E | Apple : zone tactile d'au moins 44 × 44 pt. Vu seulement chez des sources secondaires, aucune page Apple obtenue. | "Try to maintain a minimum tappable area of 44 x 44pt for all controls." (auteur secondaire) | https://medium.com/@zacdicko/size-matters-accessibility-and-touch-targets-56e942adc0cc (attribution exacte à vérifier) | non datée | extrait seul |
| R4-07 | T | 1 333 observations en lieux publics (2 mois, janvier 2013) : tenue à une main 49 %, en berceau 36 %, à deux mains 15 %. | "I—and a few other researchers—made 1,333 observations of people using mobile devices" | https://uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php ; chiffres repris par https://www.smartinsights.com/?p=127188 | 02/2013 | extrait seul |
| R4-08 | T | Badge sur une icône : 1 095 participants (15 × 73), les applications avec badge reçoivent plus de clics ; pourcentage non obtenu. Teste la présence du badge, pas la valeur du nombre (PLOS ONE 17(6), 2022). | pas de citation exacte | https://pmc.ncbi.nlm.nih.gov/articles/PMC9246170/ | 30/06/2022 | extrait seul |
| R4-09 | T | Expérience de terrain, 237 participants : notifications groupées 3 fois par jour = plus d'attention et de contrôle, moins de stress ; groupées chaque heure = peu d'effet ; supprimées = plus d'anxiété et de peur de manquer. Mesures auto-déclarées. | "Batching smartphone notifications can improve well-being" (titre) | https://scholars.duke.edu/publication/1402953 | 2019 | extrait seul |
| R4-10 | T | Avertissements répétés : l'adhésion baisse nettement sur 3 semaines ; moins quand l'apparence varie (MIS Quarterly, 2018 ; chiffre non obtenu). | pas de citation exacte | https://scholarsarchive.byu.edu/facpub/6495 | 2018 | extrait seul |
| R4-11 | E | WCAG 3.3.4 (AA), pages à engagement légal ou financier, ou qui modifient ou suppriment des données : l'envoi doit être réversible, OU vérifié avec correction possible, OU confirmé. N'exige pas une confirmation à chaque enregistrement. | "Data entered by the user is checked for input errors and the user is provided an opportunity to correct them." | https://www.w3.org/WAI/WCAG21/Understanding/error-prevention-legal-financial-data.html | non datée | extrait seul |
| R4-12 | T | NN/g : confirmation avant une action irréversible, dialogue précis ; une annulation vaut mieux quand elle est possible (avis d'expert, sans taux d'erreur). | pas de citation exacte | https://www.nngroup.com/articles/confirmation-dialog/ | non datée | extrait seul |
| R4-13 | T | Baymard : le balayage horizontal évite les appuis accidentels ; pour une action fréquente et non critique, l'accepter et offrir l'annulation (sans chiffre). | "it may be more attractive to simply accept the actions rather than slowing down or complicating the dialog" | https://baymard.com/blog/handling-accidental-taps-on-touch-devices | non datée | extrait seul |
| R4-14 | T | Thèse TUM : gestes tactiles plus lents et plus d'erreurs, mais mieux notés (tâches générales, pas de triage ; échantillon et année non obtenus). | pas de citation exacte | https://mediatum.ub.tum.de/doc/1449625/document.pdf | non datée | extrait seul |
| R4-15 | T | 2 expériences en laboratoire : la justesse du choix baisse à cause de l'information réduite affichée sur mobile, pas de la taille de l'écran (choix d'un hôtel parmi 11 ; ICIS 2019, ISR 2022 ; effectif non obtenu). | "mobile display ... but not the mobile device (smaller screen), affects information processing and decreases decision accuracy" | https://cris.bgu.ac.il/en/publications/do-consumers-make-less-accurate-decisions-when-they-use-mobiles-2/ | 2022 | extrait seul |
| R4-16 | T | Sur téléphone, le sentiment d'avoir assez réfléchi baisse, donc la confiance ; effet plus faible pour les achats routiniers (pilote, 9 expériences, 1 étude terrain ; Journal of Marketing). | pas de citation exacte | https://news.miami.edu/mbs/stories/2026/11/why-shopping-on-your-phone-can-make-you-second-guess-a-purchase.html | 11/2026 | extrait seul |
| R4-17 | T | Eyetracking census.gov : 86 % des utilisateurs n'ont pas trouvé la population affichée en grands chiffres rouges (zone prise pour une publicité) ; environ 1/3 n'a jamais vu le compteur (effectif et année non obtenus). | pas de citation exacte | https://www.nngroup.com/articles/fancy-formatting-looks-like-an-ad/ | non datée | extrait seul |
| R4-18 | T | 51 utilisateurs suivis 4 mois : la plupart ne personnalisent pas leur logiciel ; frein principal, le manque de temps (Mackay, CHI 1991 ; ancien, hors écran d'accueil). | pas de citation exacte | https://www.lri.fr/~mackay/pdffiles/CHI91.Triggers.pdf | 1991 | extrait seul |
| R4-19 | T | NN/g : les utilisateurs apprécient une page d'accueil personnalisable mais rencontrent souvent de graves problèmes pour la personnaliser ; bons réglages par défaut importants (sans taux d'usage). | pas de citation exacte | https://www.nngroup.com/reports/customization-features/ | non datée | extrait seul |
| R4-20 | T | Éditeur (Pendo), 615 abonnements : 80 % des fonctions rarement ou jamais utilisées ; 12 % des fonctions font 80 % de l'usage quotidien. Base clients d'un vendeur. | pas de citation exacte | https://www.pendo.io/resources/the-2019-feature-adoption-report/ | 2019 | extrait seul |
| R4-21 | T | BARC, 750+ répondants : part médiane des employés qui utilisent un logiciel d'analyse 17 % ; 36 % dans les organisations de moins de 150 personnes. Édition précédente (1 000+ répondants) : 25 % en moyenne, 44 % dans les petites entreprises. | pas de citation exacte | https://barc.com/?p=161641 ; https://barc.com/?p=138926 | non datée | extrait seul |
| R4-22 | T | Limites de temps de réponse : 0,1 s instantané ; 1 s le fil de pensée tient ; 10 s limite de l'attention, au-delà montrer une progression en pourcentage (Nielsen, 1993). | pas de citation exacte | https://www.nngroup.com/videos/3-response-time-limits-interaction-design/ | 1993 | extrait seul |
| R4-23 | T | Viget, 136 participants : écran squelette perçu plus lent (2,82 s) que la roue (2,41 s) et l'écran vide (2,29 s) ; « chargé vite » 59 % contre 74 % pour la roue. | "the skeleton screen performed the worst by all metrics" | https://viget.com/articles/a-bone-to-pick-with-skeleton-screens | 2017 | extrait seul |
| R4-24 | T | Thèse Drexel, 134 participants, 7 combinaisons : animation en boucle + squelette raccourcit le plus l'attente perçue ; les barres en pourcentage sont plus claires. | "\"Looped Animation + Skeleton Screen\" is most effective in shortening users' perceived wait time." | https://researchdiscovery.drexel.edu/esploro/outputs/graduate/991021889414404721 | 2024 | extrait seul |

## 1. Ce que disent les sources (toutes à confirmer sauf mention)

1. **Taille des cibles** : les seuils convergent vers 9 à 10 mm, 44 pt ou 48 dp pour le confort ; 24 px n'est que le plancher légal d'accessibilité (R4-01 page lue ; R4-03 à R4-06).
2. **Une main et le pouce** sont un cas courant (49 % des observations à une main), sur des téléphones de 2013, plus petits qu'aujourd'hui (R4-07).
3. **Un badge attire le clic** ; aucune source obtenue ne mesure l'effet du nombre lui-même (R4-08).
4. **Grouper les notifications** (3 fois par jour) a fait mieux que le flux continu ; les supprimer a augmenté l'anxiété (R4-09).
5. **Les avertissements répétés s'usent** (R4-10). Conséquence prudente (inférence, non mesurée ici) : ne pas compter sur une confirmation systématique.
6. **Irréversible : vérification ou confirmation ; réversible : annulation** (R4-11, R4-12, R4-13). Aucune comparaison expérimentale chiffrée annulation contre confirmation trouvée.
7. **Décider sur téléphone** : le risque mesuré vient de l'information retirée de l'écran, plus que de sa taille (R4-15) ; la confiance dans la décision peut baisser (R4-16). Contexte consommateur, pas approbation en entreprise.
8. **Une mise en forme tape-à-l'œil d'un chiffre peut le faire ignorer** (R4-17).
9. **Peu de gens personnalisent** : preuve ancienne et indirecte (R4-18, R4-19). Aucun taux récent pour une page d'accueil.
10. **Les tableaux de bord d'analyse sont peu utilisés** en moyenne, davantage dans les petites structures (R4-21) ; données d'enquête, sur des logiciels de BI et non sur l'accueil d'un ERP.
11. **Attente** : repères 0,1 / 1 / 10 s (R4-22) ; l'avantage de l'écran squelette n'est pas établi (R4-23, R4-24).

## 2. Produits étudiés en profondeur

Aucun : la sous-question porte sur les preuves publiées, pas sur des produits.

## 3. Contre-arguments

- **Squelettes** : l'avis courant les dit plus rapides ; le test Viget dit l'inverse (R4-23), la thèse Drexel les favorise en combinaison (R4-24).
- **Téléphone = décisions moins bonnes** : contredit en partie, la taille d'écran seule n'est pas en cause à information égale (R4-15).
- **Confirmer protège** : l'accoutumance aux avertissements le fragilise (R4-10), mais il s'agit d'avertissements de permissions, pas de dialogues de suppression.
- **Gestes de balayage** : protègent des appuis accidentels (R4-13) mais une thèse trouve plus d'erreurs avec les gestes (R4-14).

## 4. Zones minces (non établi)

- **Grille de lanceurs contre liste de tâches** : aucune comparaison directe trouvée. Requête : « launcher grid vs task list » dans l'ACM Digital Library.
- **Ce qu'on regarde sur l'écran d'accueil d'une application de travail** : aucun chiffre intranet ou tableau de bord (rapports NN/g « Intranet Design Annual », probablement payants).
- **Taux de personnalisation** d'un accueil : aucun chiffre récent.
- **Nombre dans le badge** (compte exact, « 99+ », simple point) : rien.
- **Actions par lot** sur des approbations et validation « au tampon » : seulement des seuils de blogs d'éditeurs sans étude (ex. https://www.decryptiondigest.com/blog/access-certification-fatigue-fix-identity-governance), non retenus.
- **Balayage contre boutons** pour accepter ou refuser : aucun taux d'erreur.
- **Annulation contre confirmation** : aucune expérience chiffrée.
- **Accessibilité du pouce** (zones atteignables) : pas de mesure avec erreurs obtenue.
- **États vides et erreurs** : aucune mesure avant/après. WCAG 4.1.3 (messages d'état) non couvert.
- **Seuil d'attente tolérable** (Nah 2004) : non vérifié.

## 5. Sources qui ont refusé ou échoué

| adresse | message |
|---|---|
| https://www.nngroup.com/articles/confirmation-dialog/ et /touch-target-size/ | getaddrinfo ENOTFOUND www.nngroup.com |
| https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html | getaddrinfo ENOTFOUND www.w3.org |
| https://pmc.ncbi.nlm.nih.gov/articles/PMC9246170/ | getaddrinfo ENOTFOUND pmc.ncbi.nlm.nih.gov |
| https://www.telerik.com/docs/default-source/blogs-docs/parhi-mobilehci06-pdf | getaddrinfo ENOTFOUND www.telerik.com |
| https://www.microsoft.com/en-us/research/wp-content/uploads/2008/01/p1399-karlson.pdf | fichier trop gros (limite 10 485 760 octets), pas un refus |

Ces échecs ENOTFOUND viennent des domaines autorisés de la session cloud, pas forcément des sites. Pour transformer les points en « page lue », il faut autoriser ces hôtes (et ceux des autres adresses du tableau) dans les réglages réseau, ou relire depuis le poste du bureau.

## 6. Compte

- Recherches : 25 / 25.
- WebFetch : 7 appels ; **pages lues : 1** ; échecs : 6.
- Points : 24 — E : 5 (R4-03, 04, 05, 06, 11) ; T : 19 ; U : 0 ; P : 0.
- Page lue : 1 point ; extrait seul : 23 points.
- Langues : anglais uniquement.
