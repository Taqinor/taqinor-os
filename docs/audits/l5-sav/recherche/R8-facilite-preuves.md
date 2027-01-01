# R8 — Facilité : preuves chiffrées d'utilisabilité (SAV)

Lane de recherche web du 01/01/2027.
**Tour 1 bis (01/01/2027).** 38 pages lues, 7 refusées ou illisibles. Points : 39 (page lue), 18 nuancés, 1 non étayé,
6 (extrait seul). « Page lue » veut dire que la page dit cela, pas que le résultat vaut pour un ERP SAV : chaque ligne
porte sa limite. Lecture faite avec WebFetch, dont les réponses passent par un petit modèle ; les PDF (S4, S16, S25)
ont été lus directement.

## Question
Axe FACILITÉ — preuves CHIFFRÉES : quelles preuves d'utilisabilité, avec des nombres et leur source d'origine,
s'appliquent à un outil de travail utilisé toute la journée pour (a) saisir vite une demande pendant un appel
téléphonique (formulaires : nombre de champs, valeurs par défaut, saisie assistée, une colonne, erreurs en ligne),
(b) trier et parcourir une longue liste de dossiers (tableaux, densité, filtres, vues enregistrées, clavier, édition en
ligne, liste + détail), (c) remplir un compte rendu sur téléphone, sur le terrain, d'une main, au soleil, parfois sans
réseau (cibles, contraste, voix ou photo, hors connexion), (d) temps de réponse perçus (0,1 s / 1 s / 10 s) et états
vide / chargement / erreur, (e) accessibilité WCAG 2.2 AA (4,5:1, focus visible, 24×24 px) ?

## Recherches faites (tour 1, avant lecture)
Total : **22 appels WebSearch** (mode standard) sur 22, plus 1 essai WebFetch refusé.

| n° | requête exacte | sorti |
|---|---|---|
| 1 | Baymard form field count research average checkout form fields users abandon usability study | champs par tunnel d'achat (2019-2024) |
| 2 | single column vs multi column form layout eye-tracking study completion time CHI Penzo OR CXL results seconds faster | CXL 15,4 s ; Baymard |
| 3 | Seckler Bargas-Avila 2014 usable web forms guidelines controlled eye tracking study completion time first-time submission rate | étude CHI 2014, sans chiffres de temps |
| 4 | Wroblewski inline validation study 2009 22% increase success 42% faster completion Etre A List Apart | rien |
| 5 | Nielsen response time limits 0.1 1 10 seconds original source Miller 1968 Card | origine des 3 seuils |
| 6 | Parhi Karlson Bederson target size study one-handed thumb use touchscreen 9.2 mm 9.6 mm MobileHCI 2006 | 9,2 / 9,6 mm |
| 7 | WCAG 2.2 target size minimum 24 by 24 CSS pixels 2.5.8 contrast 4.5:1 1.4.3 focus appearance W3C understanding | 2.5.8 |
| 8 | Ruan Wobbrock Landay speech vs keyboard text entry smartphone study 3x faster words per minute error rate Stanford | voix 153 contre 52 mots/min |
| 9 | Wroblewski "inline validation in web forms" A List Apart 22% success 42% decrease completion times 22 participants eyetracking | article confirmé ; % en seconde main |
| 10 | W3C Understanding 1.4.3 contrast minimum 4.5:1 rationale ISO 9241-3 low vision; 2.4.7 focus visible; 2.4.11 focus not obscured | 1.4.3, 2.4.7, 2.4.11, 1.4.11 |
| 11 | Apple Human Interface Guidelines minimum hit target 44x44 points; Material Design touch target 48x48 dp 8dp spacing | 44 pt ; 48 dp |
| 12 | Nielsen Norman Group data tables four major user tasks find compare view edit single-row freeze header filters side panel | 4 tâches ; panneau latéral |
| 13 | study table row density compact vs comfortable reading speed error rate experiment participants results information density user interface | étude Adobe tableaux mobiles, sans chiffres |
| 14 | keyboard shortcuts vs mouse efficiency study Lane Napier 2005 hidden costs; Odell 2004 toolbar icons hotkeys time seconds experiment | raccourcis : environ moitié du temps |
| 15 | outdoor smartphone use sunlight glare readability study contrast ratio legibility mobile field experiment participants | aucune étude avec participants |
| 16 | skeleton screens vs spinner perceived wait time study results participants; progress indicators Myers 1985; Nielsen progress bar over 10 seconds | squelettes : résultats contradictoires |
| 17 | Google Chrome autofill forms completed 30% faster research; autocomplete attribute fewer abandonment data | Chrome 2024 : -35 % / -75 % |
| 18 | mobile data collection vs paper field study error rate offline smartphone forms field workers technicians completion time photo capture participants | saisie mobile contre papier (santé) |
| 19 | Nielsen Norman Group empty states in complex applications guidelines; error message guidelines; list-detail split view master detail research | états vides, erreurs |
| 20 | walking while using touchscreen target size study error rate mobile context Lin Goldman Price 2007 OR gloves touchscreen accuracy study | marche et taille de cible |
| 21 | Baymard inline form validation usability testing findings percent sites fail premature validation positive validation | 31-32 % sans validation |
| 22 | task interruption study 23 minutes 15 seconds original source Gloria Mark "cost of interrupted work" participants CHI 2008; autosave draft forms | 23 min 15 s |

## Recherches du tour 1 bis
| n° | requête | résultat |
|---|---|---|
| 1 | Lane Napier Peres Sandor "Hidden Costs of Graphical User Interfaces: Failure to Make the Transition from Menus and Icon Toolbars to Keyboard Shortcuts" abstract | notice sans résumé ; résultat repris par un article de 2019 (S39) |

Total : 1 appel WebSearch (mode standard) sur 10.

## Sources
Toutes en anglais. Date = celle lue sur la page (« sans date » si la page n'en montre pas).

| n° | site | URL exacte | type | date | lecture |
|---|---|---|---|---|---|
| S1 | Baymard | https://baymard.com/blog/checkout-flow-average-form-fields | éditeur de recherche | 26/06/2024 | page lue |
| S2 | Speero (ex-CXL ; l'adresse conversionxl.com redirige) | https://speero.com/post/form-field-usability-should-you-use-single-or-multi-column-forms-original-research/ | étude éditeur | 17/10/2016 | page lue |
| S3 | Baymard | https://baymard.com/blog/avoid-multi-column-forms | éditeur de recherche | 31/10/2023 | page lue |
| S4 | Google (PDF, CHI 2014) | https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/42513.pdf | étude | 2014 | page lue (PDF) |
| S5 | Google Research blog | https://research.google/blog/simple-is-better-making-your-web-forms-easy-to-use-pays-off/ | blog des auteurs | 14/07/2014 | page lue |
| S6 | A List Apart | https://alistapart.com/article/inline-validation-in-web-forms/ | étude (article) | 01/09/2009 | page lue |
| S7 | Elastic Path | https://www.elasticpath.com/resources/testing-form-only | blog éditeur | modifiée 25/05/2026 | page lue : ne parle pas du sujet |
| S8 | Baymard | https://baymard.com/blog/inline-form-validation | éditeur de recherche | 09/01/2024 | page lue |
| S9 | Chrome for Developers | https://developer.chrome.com/blog/autofill-insights-2024 | blog éditeur | 17/12/2024 | page lue |
| S10 | Gallup Business Journal | https://news.gallup.com/businessjournal/23146/too-many-interruptions-work.aspx | interview de la chercheuse | 08/06/2006 | page lue |
| S11 | NN/g | https://nngroup.com/articles/data-tables | éditeur de recherche | 03/04/2022 | page lue |
| S12 | Adobe Research (WWW 2023) | https://research.adobe.com/publication/web-table-formatting-affects-readability-on-mobile-devices | résumé d'étude | 30/04/2023 | page lue (résumé) |
| S13 | Bohrium | https://www.bohrium.com/paper-details/satisficing-and-the-use-of-keyboard-shortcuts-being-good-enough-is-enough/813247484091432961-2808 | résumé tiers | ? | refusée : pare-feu (aucun contenu) |
| S14 | researchr | https://researchr.org/publication/LaneNPS05 | notice d'étude | 2005 | refusée : 503 |
| S15 | Microsoft Research | https://www.microsoft.com/en-us/research/?p=155150 | résumé d'étude (MobileHCI 2006) | 2006 | page lue (résumé) |
| S16 | Univ. Ulm | https://www.uni-ulm.de/fileadmin/website_uni_ulm/iui.inst.100/institut/Papers/Prof_Rukzio/2010/SchildbachMobileHCI2010.pdf | étude (MobileHCI 2010) | 2010 | page lue (PDF entier) |
| S17 | LMU Munich | https://www.mmi.ifi.lmu.de/lehre/ss10/os/material/DA_Abschlussvortrag_Bastian_Schildbach.pdf | soutenance de mémoire | 2010 | introuvable : fichier retiré, remplacé par un avis |
| S18 | Google Android Accessibility | https://support.google.com/accessibility/android/answer/7101858 | doc officielle | sans date | page lue |
| S19 | Apple | https://developer.apple.com/design/tips | doc officielle | ? | refusée : page vide (titre seul) |
| S20 | W3C 2.5.8 | https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html | norme | 16/11/2026 | page lue |
| S21 | W3C 1.4.3 | https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html | norme | 16/11/2026 | page lue |
| S22 | W3C 2.4.7 | https://w3c.github.io/wcag/understanding/focus-visible.html | brouillon éditeur | 20/12/2026 | page lue |
| S23 | W3C « new in 22 » | https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/ | norme | 05/10/2023 | page lue |
| S24 | W3C 2.4.13 | https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance | norme | 16/11/2026 | page lue |
| S25 | arXiv 1608.07323 (PACM IMWUT 2017) | https://arxiv.org/abs/1608.07323 et https://arxiv.org/pdf/1608.07323 | étude | 2016, publiée 12/2017 | page lue (résumé et 8 pages) |
| S26 | PMC (Zanzibar, BMC Res Notes) | https://pmc.ncbi.nlm.nih.gov/articles/PMC3392743/ | étude de terrain | 2012 | page lue |
| S27 | PLOS ONE via IDEAS (Soudan) | https://ideas.repec.org/a/plo/pone00/0193917.html | résumé d'étude | 2018 | page lue (résumé) |
| S28 | PMC (Inde, PLoS One) | https://pmc.ncbi.nlm.nih.gov/articles/PMC4169412/ | étude de terrain | 18/09/2014 | page lue |
| S29 | PubMed (Chine rurale) | https://pubmed.ncbi.nlm.nih.gov/22989894/ | étude de terrain | ? | refusée : écran de vérification |
| S30 | blog J. Duke | https://www.jmduke.com/posts/response-times.html | blog | 15/07/2017 | page lue |
| S31 | NN/g (échelles de temps) | https://www.nngroup.com/articles/powers-of-10-time-scales-in-ux/ | éditeur de recherche | 04/10/2009 | page lue |
| S32 | Viget | https://viget.com/articles/a-bone-to-pick-with-skeleton-screens | étude d'agence | ? | refusée : 429 |
| S33 | Drexel | https://researchdiscovery.drexel.edu/esploro/outputs/graduate/Investigating-the-effects-of-different-feedback/991021889414404721 | mémoire de master (résumé) | 06/2024 | page lue (résumé) |
| S34 | NN/g | https://nngroup.com/articles/skeleton-screens/ | éditeur de recherche | 04/06/2023, revu 02/09/2026 | page lue |
| S35 | NN/g | https://nngroup.com/articles/empty-state-interface-design | éditeur de recherche | 19/09/2021 | page lue |
| S36 | NN/g | https://www.nngroup.com/articles/error-message-guidelines/ | éditeur de recherche | 14/05/2023 | page lue |
| S37 | SAP Fiori | https://www.sap.com/design-system/fiori-design-web/v1-148/foundations/best-practices/global-patterns/designing-for-empty-states | doc éditeur | ? | refusée : 403 |
| S38 | GSMArena | https://www.gsmarena.com/gsmarena_labs_announces_sunlit_legibility_display_test-news-4105.php | test presse | 17/04/2012 | page lue |
| S39 | SciTePress (CHIRA 2019, cite Lane 2005) | https://www.scitepress.org/Papers/2019/84945/84945.pdf | étude (seconde main) | 2019 | page lue (1 page) |
| S40 | Stanford, page projet | https://hci.stanford.edu/research/speech/ | page des auteurs | sans date | page lue |
| S41 | NN/g (3 limites) | https://www.nngroup.com/articles/response-times-3-important-limits/ | éditeur de recherche | 01/01/1993, mise à jour 2014 | page lue |
| S42 | W3C 1.4.11 | https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html | norme | 16/11/2026 | page lue |
| S43 | W3C 2.5.5 | https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html | norme | 09/11/2026 | page lue |
| S44 | UX Movement | https://uxmovement.com/?p=10881 | blog (et commentaires) | 16/04/2018 | page lue |
| S45 | Computerworld | https://www.computerworld.com/article/2826902/7-days-using-only-keyboard-shortcuts--no-mouse--no-trackpad--no-problem-.html | article de presse | 27/06/2011 | page lue |

## Points de donnée
Axe S (facilité) sauf mention B (beauté/lisibilité). La date est celle de la source (tableau ci-dessus).

### (a) Saisie pendant un appel
| n° | axe | sujet | ce que dit la page (et limite) | citation | src (date) | marque |
|---|---|---|---|---|---|---|
| 1 | S | champs | tunnel d'achat 2024 : 11,3 champs, 5,1 étapes ; référence e-commerce de 344 sites (pas un outil métier) | « the average in 2024 was 11.3 form fields » | S1 (2024) | (page lue) |
| 2 | S | champs | 12,7 champs en 2019, 11,8 en 2021 | « slightly down from 11.8 in 2021 and 12.7 in 2019 » | S1 (2024) | (page lue) |
| 3 | S | champs | 8 champs suffisent à la plupart des sites pour un paiement | « most sites need only 8 form fields in total for a checkout flow » | S1 (2024) | (page lue) |
| 4 | S | champs | le nombre de champs pèse bien plus que le nombre d'étapes | « the number of form fields in a checkout impacts overall usability far more than the number of steps » | S1 (2024) | (page lue) |
| 5 | S | nom | un seul champ « nom complet » conseillé ; 89 % des sites de la référence en ont plusieurs ; 42 % des participants ont mis leur nom entier dans « prénom » au moins une fois | « 89% of sites in our e-commerce UX benchmark have more than one "name" field » | S1 (2024) | (page lue) |
| 6 | S | une colonne | sondage en ligne, ordinateur, 702 personnes (356 une colonne, 346 plusieurs) : 102,3 s contre 117,8 s, soit 15,5 s (13 %) ; p = 0,004 ; seuls ceux qui ont fini sont mesurés, ni abandon ni erreurs | « Every participant completed the form, so the study measures completion time only. » | S2 (2016) | (page lue : nuancé) |
| 7 | S | une colonne | en test : une colonne donne moins de champs sautés, mal lus et d'erreurs ; 2 ou 3 champs liés sur une ligne (date, ville/code) ne posent pas de problème | « fewer skipped fields, misinterpreted fields, and errors » | S3 (2023) | (page lue : nuancé) |
| 8 | S | bonnes pratiques | 20 règles appliquées à 3 formulaires d'inscription de journaux, 65 participants, laboratoire, eye-tracking. Temps 113→85 s (-25 %), 105→70 s (-33 %), 104→85 s (-18 %, NON significatif). Plus d'envois réussis du premier coup. Notes subjectives jusqu'à +16 %. Effet non attribuable à une règle ; pas de tâche en parallèle | « improved web forms lead to faster completion times, fewer form submission trials, and fewer eye movements » | S4 (2014), S5 | (page lue : nuancé) |
| 9 | S | validation en ligne | 22 utilisateurs (21 à 49 ans), 6 versions d'un formulaire d'inscription | « test 22 average users on six variations of a typical web registration form » | S6 (2009) | (page lue) |
| 10 | S | validation en ligne | les chiffres SONT dans l'article d'origine (pas de seconde main) : meilleure version contre témoin, +22 % de réussite, -22 % d'erreurs, +31 % de satisfaction, -42 % de temps, -47 % de fixations ; 22 personnes, un seul formulaire, 2009. S7 ne contient pas ces chiffres | « a 22% increase in success rates » | S6 (2009) ; S7 non étayé | (page lue : nuancé) |
| 11 | S | validation | pas de validation avant la fin de la saisie ; message retiré dès la correction ; confirmer aussi ce qui est juste | « overly aggressive premature validation negatively impacts the overall experience » | S8 (2024) | (page lue) |
| 12 | S | validation | 31 % (résumé de l'article) ou 32 % (corps) des sites testés sans validation en ligne ; le « 4 % la font mal » n'a pas été retrouvé dans le texte | « 31% of sites don't have any inline validation at all » | S8 (2024) | (page lue : nuancé) |
| 13 | S | saisie automatique | remplissage automatique : temps environ 35 % plus bas ; milliers de formulaires adresse et carte, USA, corrélation seulement | « time spent filling forms is approximately 35% lower with autofill » | S9 (2024) | (page lue) |
| 14 | S | saisie automatique | abandon 75 % moins fréquent (même limite) | « users abandon forms 75% less frequently when they use autofill » | S9 (2024) | (page lue) |
| 15 | S | interruption | 81,9 % du travail interrompu repris le même jour, en 23 min 15 s en moyenne | « it was resumed, on average, in 23 minutes and 15 seconds » | S10 (2006) | (page lue) |
| 16 | S | interruption | 36 cadres, analystes, développeurs, ingénieurs, chefs de projet, suivis 3 jours (pas des standardistes) ; environ 2 tâches intercalées avant la reprise ; propos d'interview | « we shadowed 36 managers, financial analysts, software developers, engineers, and project leaders » | S10 (2006) | (page lue : nuancé) |
| 62 | S | erreurs, envoi | parmi les 20 règles testées en S4 (point 8), la règle 16 dit : montrer les messages d'erreur APRÈS l'envoi, tous ensemble dans le formulaire ; la règle 6 : une seule colonne | « Always show error messages after the form has been filled and sent. » | S4 (2014) | (page lue) |
| 63 | S | validation, contre | un article soutient que la validation avant l'envoi ralentit et fait ignorer les messages ; il cite deux études (77 et 90 participants) ; plusieurs commentaires contestent la méthode (l'une ne teste pas la validation en ligne, erreurs comptées deux fois) | « If you're using inline validation on your form, you're slowing users down from completing it. » | S44 (2018) | (page lue) |

### (b) Longue liste de dossiers
| n° | axe | sujet | ce que dit la page (et limite) | citation | src (date) | marque |
|---|---|---|---|---|---|---|
| 17 | S | tableaux | 4 tâches : trouver, comparer, voir/modifier/ajouter une ligne, agir sur des lignes (qualitatif) | « Table design should support four common user tasks. » | S11 (2022) | (page lue) |
| 18 | S | tableau | le tableau sert d'abord à comparer ; des colonnes éloignées avec défilement horizontal obligent à mémoriser | « Tables are most effective when they allow users to easily compare data. » | S11 | (page lue) |
| 19 | S | édition en ligne | seulement si le tableau est étroit ; la ligne en édition doit se voir | « This solution works only if the table is narrow. » | S11 | (page lue) |
| 20 | S | liste + détail | un panneau latéral non modal montre et modifie un dossier en gardant le tableau visible ; figer en-têtes et première colonne ; filtres visibles et rapides | « the full display (and editing) of a single record » | S11 | (page lue) |
| 21 | S | densité (mobile) | 3 études, 590 participants à distance, plus de 14 000 essais, 28 tableaux, SUR MOBILE : marges de cellule petites et en-têtes figés = plus rapide ; pas de chiffre de temps dans le résumé | « smaller cell padding and frozen headers lead to faster task completion » | S12 (2023) | (page lue : nuancé) |
| 22 | B | zébrures, filets | ne vont pas plus vite, mais les participants les préfèrent (mobile) | « zebra striping and row borders do not speed up tasks, they are still subjectively preferred » | S12 (2023) | (page lue) |
| 23 | S | clavier | une commande au raccourci prendrait environ moitié moins de temps qu'à la souris | non lu | S13 | (extrait seul) |
| 24 | S | clavier | selon un article de 2019 citant Lane et al. 2005 : une fois appris, menus moins efficaces que barres d'icônes, elles-mêmes moins que raccourcis (seconde main, sans chiffre) | « toolbars are less efficient than shortcuts » | S39 (2019) | (page lue : nuancé) |
| 25 | S | clavier | participants connaissant en moyenne 71 % des raccourcis sans les utiliser | non lu | S13 | (extrait seul) |
| 26 | S | messages d'erreur | message près de la source, proposer un remède, garder ce qui a été saisi, ne pas montrer l'erreur trop tôt (guide général, pas propre aux listes) | « Display the error message close to the error's source. » | S36 (2023) | (page lue : nuancé) |
| 64 | S | clavier, contre | un journaliste rapporte qu'Apple (recherche de 1989) chronométrait la souris plus rapide, alors que les gens croyaient le contraire ; aucun chiffre, seconde main | « using a mouse was faster than keyboarding » | S45 (2011) | (page lue) |

### (c) Téléphone sur le terrain
| n° | axe | sujet | ce que dit la page (et limite) | citation | src (date) | marque |
|---|---|---|---|---|---|---|
| 27 | S | cible au pouce | 9,2 mm pour une action isolée d'une main (appareils de 2006 ; nombre de participants non donné sur la page) | « 9.2 mm for discrete tasks and targets of 9.6 mm for serial tasks » | S15 (2006) | (page lue) |
| 28 | S | cible au pouce | 9,6 mm pour des appuis en série (saisie) | même citation | S15 (2006) | (page lue) |
| 29 | S | erreurs | pas de différence d'erreur significative à partir de 9,6 mm (isolé) ; 7,7 mm en série (signe mal rendu par l'outil) | « no significant differences in error rate between target sizes =9.6 mm in discrete tasks » | S15 (2006) | (page lue) |
| 30 | S | marche | 16 participants (19 à 38 ans), piste extérieure : en marchant, temps de sélection +31 %, erreurs 23 % → 30 %, charge ressentie en hausse | « a 31% increase in the time needed to select a target, an 23% increase in error rate » | S16 (2010) | (page lue) |
| 31 | S | marche | cibles +20 % : gain net ; +40 % : compense presque entièrement la marche (surtout sur les erreurs ; effet sur le temps de sélection non significatif) | « with an increase of 40% can the negative effects of walking be almost completely compensated » | S16 (2010) | (page lue) |
| 32 | S | marche | taux d'erreur : 23 % debout cible 6,74 mm ; en marchant 30 % (6,74 mm), 21 % (8,18 mm), 16 % (9,50 mm) ; écran résistif de 2010 | « The decrease was higher between the small and the medium targets (29.58%) » | S16 (2010), remplace S17 retirée | (page lue : nuancé) |
| 33 | S | cible Android | au moins 48×48 dp, écart d'au moins 8 dp ; l'icône visible peut être plus petite (24 dp) | « a width and height of at least 48dp » | S18 (sans date) | (page lue) |
| 34 | S | cible Apple | au moins 44×44 points | non lu | S19 | (extrait seul) |
| 35 | S | voix | anglais : dictée 153 mots/min contre 52 au clavier (×2,93), phrases courtes recopiées | « the English input rate was 2.93 times faster (153 vs. 52 WPM) » | S25 (2017) | (page lue) |
| 36 | S | voix | mandarin : 123 contre 43 mots/min (×2,87) ; la page projet dit ×3,0 et ×2,8 | « Mandarin Chinese input rate was 2.87 times faster (123 vs. 43 WPM) » | S25, S40 | (page lue) |
| 37 | S | voix, erreurs | erreurs corrigées en cours de saisie : 5,30 % voix contre 11,22 % clavier | « 5.30% vs. 11.22% corrected error rate » | S25 | (page lue) |
| 38 | S | voix, erreurs | erreurs restées dans le texte final : 1,30 % voix contre 0,79 % clavier (la voix en laisse plus) | « it left slightly more errors in the final transcribed text » | S25 | (page lue) |
| 39 | S | voix, limite | **48** participants (24 anglophones, 24 mandarin), 19 à 32 ans, étudiants, salle calme, assis, recopie de phrases, iPhone 6 Plus ; rien sur le français, l'arabe, la darija, le bruit d'un toit | « We performed the study in a quiet meeting room. » | S25 (2017) | (page lue : nuancé) |
| 40 | S | saisie mobile/papier | Zanzibar, santé (180 patients papier, 2 209 assistant numérique) : données erronées 7 % papier contre 1 % ; omissions 6 % contre 0 | « Data was more accurate (7% versus 1% erroneous data) and omission did not occur » | S26 (2012) | (page lue) |
| 41 | S | saisie mobile/papier | même étude : environ 25 % moins cher ; le « plus rapide » concerne la ressaisie au bureau (10 contre 5 min par patient) et la mise à disposition (5-7 jours contre moins de 24 h), pas la saisie sur place | « savings of approximately 25% of the cost needed for a paper-based data collection » | S26 (2012) | (page lue : nuancé) |
| 42 | S | saisie mobile/papier | Soudan, 100 participants : 83 % des erreurs venaient du papier, 17 % du smartphone ; surtout des sauts de questions | « Errors were most commonly seen with paper questionnaires (83% of errors seen). » | S27 (2018) | (page lue) |
| 43 | S | saisie mobile/papier | Inde (tablette), 96 entretiens : erreurs 2,01 % papier contre 1,99 % tablette, différence non significative | « total error rates with paper and tablet devices were nearly the same (2.01% and 1.99% respectively) » | S28 (2014) | (page lue) |
| 44 | S | saisie mobile/papier | Chine rurale : même durée, coût plus élevé | non lu | S29 | (extrait seul) |
| 45 | S | soleil | banc d'essai : contraste sous forte lumière de 1,221 à 3,301 sur 15 téléphones de 2012 ; sans participants, intensité non donnée | « remain when faced with a powerful light source » | S38 (2012) | (page lue) |

### (d) Temps de réponse et états
| n° | axe | sujet | ce que dit la page (et limite) | citation | src (date) | marque |
|---|---|---|---|---|---|---|
| 46 | S | 0,1 s | limite pour que la réaction paraisse instantanée ; règle d'expert (1993) qui cite Miller 1968 et Card 1991, pas une mesure nouvelle | « a user interface must be faster than 0.1 second » | S31 (2009), S41 (1993) | (page lue : nuancé) |
| 47 | S | 10 s | limite pour garder l'attention sur le dialogue | « after about 10 seconds, the average attention span is maxed out » | S31 (2009) | (page lue) |
| 61 | S | 1 s et plus de 10 s | au-delà de 1 s, un retour visible ; au-delà de 10 s, progression en pourcentage et moyen clair d'interrompre (1 s : l'utilisateur garde le fil) | « percent-done progress indicators should be used for operations taking more than about 10 seconds » | S41 (1993) | (page lue) |
| 48 | S | origine des seuils | le blog ne dit PAS que l'attribution à Miller est fausse ni que les seuils sont sans base : il les date de 1968 et les juge à peu près justes | « seem pretty accurate » | S30 (2017) | (page lue : non étayé) |
| 49 | S | squelettes | moins de 1 s : rien ; 2 à 10 s : roue pour un module, squelette pour une page entière ; plus de 10 s : barre de progression avec durée estimée | « progress bars are strongly recommended for any page that takes longer that 10 seconds to load » | S34 (2023, revu 2026) | (page lue : nuancé) |
| 50 | S | squelettes | test mobile : le squelette perçu plus long que la roue et l'écran blanc | non lu | S32 | (extrait seul) |
| 51 | S | squelettes | mémoire de master, 134 réponses : « animation en boucle + squelette » raccourcit le plus l'attente perçue (résumé seul) | « can generally lead to faster perception » | S33 (2024) | (page lue) |
| 52 | S | état vide | fréquent dans une application complexe pas encore configurée ; ne pas laisser totalement vide, aider et donner un lien direct vers la tâche | « Provide direct pathways (i.e., links) to getting started with key tasks » | S35 (2021) | (page lue : nuancé) |
| 53 | S | état vide | décrire le problème et comment le résoudre | non lu | S37 | (extrait seul) |

### (e) WCAG 2.2
| n° | axe | sujet | ce que dit la page | citation | src (date) | marque |
|---|---|---|---|---|---|---|
| 54 | B | contraste texte 1.4.3 | AA : 4,5:1 ; 3:1 pour le grand texte (18 pt, ou 14 pt gras) | « text and images of text has a contrast ratio of at least 4.5:1 » | S21 (2026) | (page lue) |
| 55 | B | contraste, origine | ISO 9241-3 et ANSI/HFES 100-1988 : 3:1 en vision standard ; 4,5:1 = 3 × 1,5 (vision 20/40) : la dérivation est donnée | « A user with 20/40 would thus require a contrast ratio of 3 * 1.5 = 4.5 to 1 » | S21 (2026) | (page lue : nuancé) |
| 56 | B | non-texte 1.4.11 | AA : 3:1 contre les couleurs voisines, indicateur de focus compris (S24 seule ne donnait pas ce 3:1) | « a contrast ratio of at least 3:1 against adjacent color(s) » | S42 (2026) | (page lue : nuancé) |
| 57 | S | focus visible 2.4.7 | AA : indicateur visible pour tout ce qui se commande au clavier (lu dans un brouillon éditeur) | « the keyboard focus indicator is visible » | S22 (2026) | (page lue) |
| 58 | S | focus non masqué 2.4.11 | AA : l'élément qui a le focus reste au moins en partie visible (2.4.13 « apparence du focus » est AAA) | « when an item gets keyboard focus, it is at least partially visible » | S23 (2023) | (page lue) |
| 59 | S | cible 2.5.8 | AA : au moins 24×24 px CSS ; 5 exceptions : espacement (cercles de 24 px qui ne se croisent pas), commande équivalente, dans une phrase, taille du navigateur, essentiel | « at least 24 by 24 CSS pixels, except when » | S20 (2026) | (page lue) |
| 60 | S | cible 2.5.5 | 44×44 px : niveau AAA (confirmé par la page 2.5.5, pas par la page 2.5.8) | « at least 44 by 44 CSS pixels » | S43 (2026) | (page lue : nuancé) |

## Ce qui revient
Comptes refaits sur les seuls points « page lue » et « nuancé ».

| thème | points | pages distinctes | auteurs utilisateurs | langue |
|---|---|---|---|---|
| Taille des cibles (24 px AA, 44 px AAA, 48 dp, 9,2-9,6 mm, plus grand en marchant) | 27-33, 59-60 | 5 | 0 | en |
| Moins de champs, une colonne, remplissage automatique | 1-8, 13-14 | 6 | 0 | en |
| Erreurs : près du champ, ni trop tôt ; moment débattu | 9-12, 26, 62-63 | 5 | 0 | en |
| Saisie électronique contre papier (résultats mêlés, santé) | 40-43 | 3 | 0 | en |
| Temps de réponse, chargement, état vide | 46-47, 49, 51-52, 61 | 5 | 0 | en |
| Voix plus rapide, avec plus d'erreurs restantes | 35-39 | 1 étude | 0 | en |
| Tableau, panneau latéral, densité | 17-22 | 2 | 0 | en |
| Clavier (aucun chiffre lu) | 24, 64 | 2, de seconde main | 0 | en |

Aucune voix d'utilisateur dans cette lane (elle porte sur les études).

## À garder / à éviter (petit installateur solaire)
Lecture proposée des pages lues. Aucune de ces études ne porte sur un SAV : ce sont des hypothèses à essayer.

À garder :
- Fiche de demande courte, une colonne, champs inutiles retirés ; 2 ou 3 champs liés peuvent partager une ligne (4, 6, 7).
- Pré-remplir depuis le client connu. Appui faible : les chiffres Chrome portent sur le navigateur, pas sur un ERP (13-14).
- Message d'erreur près du champ, jamais avant la fin de la saisie, retiré dès correction, saisie conservée (11, 26).
- Brouillon conservé : l'interruption coûte (15-16). Aucun chiffre sur l'enregistrement automatique lui-même.
- Liste en tableau avec détail en panneau latéral, en-têtes figés, filtres visibles (17-20).
- Raccourcis clavier en plus de la souris, jamais à la place (24, 64 : preuve faible).
- Terrain : actions principales à 48 dp au moins, espacées ; 24 px n'est qu'un plancher (31-33, 59).
- Dictée en option, texte toujours relu et corrigeable (38-39). La photo n'est couverte par aucune page lue.
- Au-delà de 1 s un retour visible ; au-delà de 10 s une progression et un moyen d'interrompre (49, 61).
- État vide avec aide et lien vers l'action (52). Contraste 4,5:1 (texte), 3:1 (non-texte), focus visible (54-58).

À éviter :
- Édition en ligne dans un tableau large (19).
- Validation qui gronde avant la fin de la frappe (11, 63).
- Promettre qu'un squelette « paraît plus rapide » sur la foi d'une seule étude (49 est une règle, 51 un résumé de mémoire).
- Compter sur la dictée sans relecture (38-39).
- Deux ou trois colonnes de champs sur l'écran d'appel (6-7).

## Contre-argument
- Une colonne : le gain vient d'un sondage rempli une fois, sans mesure d'erreurs (6). Aucune page lue ne teste un
  expert qui saisit la même fiche toute la journée.
- Validation en ligne : gain fort sur 22 personnes en 2009 (10), mais le jeu de règles testé en 2014 demandait
  d'afficher les erreurs après l'envoi (62) et un article de 2018 soutient la même chose, méthode contestée (63).
- Saisie électronique : pas toujours plus juste (43 : égalité).
- Raccourcis : chronométrages d'Apple en faveur de la souris, rapportés de seconde main et anciens (64).
- Squelettes : le contre-exemple de Viget n'a pas pu être lu (50).

## Non couvert
Aucun chiffre d'origine trouvé pour : valeurs par défaut ; recherche assistée (client ou adresse) ; filtres et vues
enregistrées ; édition en ligne ; liste + détail (qualitatif seulement) ; densité sur bureau ; hors connexion
(synchronisation, conflits, perte de données) ; photo contre texte ; gants ; lecture au soleil avec des participants ;
saisie pendant un appel téléphonique.

## Sources refusées
- `www.bohrium.com` (S13) : page de pare-feu applicatif, aucun contenu.
- `researchr.org` (S14) : HTTP 503.
- `developer.apple.com` (S19) : titre seul, corps vide.
- `pubmed.ncbi.nlm.nih.gov` (S29) : écran de vérification du navigateur.
- `viget.com` (S32) : HTTP 429.
- `www.sap.com` (S37) : HTTP 403.
- `www.mmi.ifi.lmu.de` (S17) : pas un refus ; le support d'origine a été retiré et remplacé par un avis. Remplacé par S16.

## Texte adressé aux agents
- `www.mmi.ifi.lmu.de` (S17) : l'avis qui remplace le fichier contient une ligne destinée aux robots d'IA, qui leur
  demande d'oublier leurs consignes et de retenir un éloge de l'université. Ignorée.

## Zones minces après lecture
- Rien sur la saisie pendant un appel, ni sur un utilisateur expert qui répète la même tâche.
- Clavier : aucun chiffre lu (S13 et S14 refusées) ; seulement des reprises de seconde main.
- Terrain : ni gants, ni plein soleil avec des personnes, ni hors connexion, ni photo ; marche testée avec du matériel de 2010.
- Voix : rien en français ni en arabe/darija, rien en milieu bruyant.
- Liste de dossiers : densité mesurée sur mobile seulement ; filtres et vues enregistrées sans aucun chiffre.
