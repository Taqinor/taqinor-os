# Contre-vérification de R8-facilite-preuves.md et R15-facilite-tour2.md

Points contrôlés : 81 (chiffres 61, principaux sans chiffre 20, échantillon 0). Verdicts : CONFIRME 69 · PARTIEL 9 · FAUX 0 · ILLISIBLE 3 · SANS-SOURCE 0.

| Fichier | Points | chiffres | principaux | échantillon | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE |
|---|---|---|---|---|---|---|---|---|---|
| R8 | 57 | 46 | 11 | 0 | 49 | 5 | 0 | 3 | 0 |
| R15 | 24 | 15 | 9 | 0 | 20 | 4 | 0 | 0 | 0 |

- Chaque point n'est compté que dans une règle (chiffre avant principal). Tous les points « page lue » et « nuancé » ont été contrôlés : il ne reste rien pour l'échantillon d'un sur cinq.
- R8 dépasse 45 points : les 57 ont été contrôlés, rien n'a été laissé.
- Non contrôlés car hors consigne : les « extrait seul » (R8 : 23, 25, 34, 44, 50, 53 ; R15 : P4, P5, P8, P9, P10, P15, P25, P30, P33, P34, P37) et les « non étayé » (R8 : 48 ; R15 : P19, P29).
- Lecture : WebFetch (réponses passées par un petit modèle) ; les PDF enregistrés par WebFetch (S4, S16, S25 en partie, S39 de R8 ; S6, S26, S29 en partie de R15) ont été lus directement.

| Fichier | Point | Règle | URL rouverte | Verdict | Ce que dit la page (citation ≤ 20 mots, date) | Correction à porter |
|---|---|---|---|---|---|---|
| R8 | 1 | chiffre | https://baymard.com/blog/checkout-flow-average-form-fields | PARTIEL | « the average in 2024 was 11.3 form fields » ; 5,1 étapes ; 26/06/2024 | « 344 sites » vient du menu général du site ; l'article ne dit pas sur combien de sites la moyenne est calculée. |
| R8 | 2 | chiffre | https://baymard.com/blog/checkout-flow-average-form-fields | CONFIRME | « slightly down from 11.8 in 2021 and 12.7 in 2019 » ; 2024 | |
| R8 | 3 | chiffre | https://baymard.com/blog/checkout-flow-average-form-fields | CONFIRME | « most sites need only 8 form fields in total for a checkout flow » ; 2024 | |
| R8 | 4 | principal | https://baymard.com/blog/checkout-flow-average-form-fields | CONFIRME | « impacts overall usability far more than the number of steps » ; 2024 | |
| R8 | 5 | chiffre | https://baymard.com/blog/checkout-flow-average-form-fields | CONFIRME | « 89% of sites in our e-commerce UX benchmark have more than one “name” field » ; 42 % confirmé | |
| R8 | 6 | chiffre | https://speero.com/post/form-field-usability-should-you-use-single-or-multi-column-forms-original-research/ | CONFIRME | « Every participant completed the form, so the study measures completion time only. » ; 356/346 ; 102,3/117,8 s ; p 0,004 ; 17/10/2016 | |
| R8 | 7 | chiffre | https://baymard.com/blog/avoid-multi-column-forms | CONFIRME | « fewer skipped fields, misinterpreted fields, and errors » ; 2 ou 3 champs liés ; 31/10/2023 | |
| R8 | 8 | chiffre | https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/42513.pdf ; https://research.google/blog/simple-is-better-making-your-web-forms-easy-to-use-pays-off/ | PARTIEL | « We refrained from applying guideline 3 » ; N=65 ; 113→85, 105→70, 104→85 s (p<.111) ; 2014 | 19 règles appliquées, pas 20 : la règle 3 (formulaire court, pas de champ inutile) n'a PAS été testée. Le reste est exact (inscription à des journaux, laboratoire). |
| R8 | 9 | chiffre | https://alistapart.com/article/inline-validation-in-web-forms/ | CONFIRME | « test 22 average users on six variations of a typical web registration form » ; 01/09/2009 | |
| R8 | 10 | chiffre | https://alistapart.com/article/inline-validation-in-web-forms/ ; https://www.elasticpath.com/resources/testing-form-only | CONFIRME | « a 22% increase in success rates » ; -22 %, +31 %, -42 %, -47 % ; S7 : chiffres absents | |
| R8 | 11 | principal | https://baymard.com/blog/inline-form-validation | CONFIRME | « premature validation negatively impacts the overall experience » ; 09/01/2024 | |
| R8 | 12 | chiffre | https://baymard.com/blog/inline-form-validation | PARTIEL | « Yet 32% of sites in our e-commerce UX benchmark fail to provide any field validation at all. » (résumé vidéo) | 31 % est dans les points clés ET le corps ; 32 % seulement dans le résumé de la vidéo (pas dans le corps). |
| R8 | 13 | chiffre | https://developer.chrome.com/blog/autofill-insights-2024 | CONFIRME | « time spent filling forms is approximately 35% lower with autofill » ; « thousands » de formulaires ; USA ; 17/12/2024 | |
| R8 | 14 | chiffre | https://developer.chrome.com/blog/autofill-insights-2024 | CONFIRME | « users abandon forms 75% less frequently when they use autofill » ; corrélation | |
| R8 | 15 | chiffre | https://news.gallup.com/businessjournal/23146/too-many-interruptions-work.aspx | CONFIRME | « it was resumed, on average, in 23 minutes and 15 seconds » ; 81,9 % ; 08/06/2006 | |
| R8 | 16 | chiffre | https://news.gallup.com/businessjournal/23146/too-many-interruptions-work.aspx | CONFIRME | « we shadowed 36 managers, financial analysts, » ; 3 jours ; environ 2 tâches intercalées | |
| R8 | 17 | chiffre | https://nngroup.com/articles/data-tables | CONFIRME | « Table design should support four common user tasks » ; 03/04/2022 | |
| R8 | 18 | principal | https://nngroup.com/articles/data-tables | CONFIRME | « Tables are most effective when they allow users to easily compare data » ; mémorisation confirmée | |
| R8 | 19 | principal | https://nngroup.com/articles/data-tables | CONFIRME | « This solution works only if the table is narrow. » | |
| R8 | 20 | principal | https://nngroup.com/articles/data-tables | CONFIRME | « A nonmodal side panel allows for the full display (and editing) of a single record » | |
| R8 | 21 | chiffre | https://research.adobe.com/publication/web-table-formatting-affects-readability-on-mobile-devices | CONFIRME | « smaller cell padding and frozen headers lead to faster task completion » ; 590, >14 000, 28 ; 30/04/2023 | |
| R8 | 22 | principal | https://research.adobe.com/publication/web-table-formatting-affects-readability-on-mobile-devices | CONFIRME | « zebra striping and row borders do not speed up tasks, they are still subjectively preferred » | |
| R8 | 24 | principal | https://www.scitepress.org/Papers/2019/84945/84945.pdf | CONFIRME | « toolbars are less efficient than shortcuts » ; 2019, cite Lane 2005 (p. 229-230) | |
| R8 | 26 | principal | https://www.nngroup.com/articles/error-message-guidelines/ | CONFIRME | « Display the error message close to the error's source » ; 14/05/2023 | |
| R8 | 27 | chiffre | https://www.microsoft.com/en-us/research/?p=155150 | CONFIRME | « target size of 9.2 mm for discrete tasks and targets of 9.6 mm for serial tasks » ; 2006 | |
| R8 | 28 | chiffre | https://www.microsoft.com/en-us/research/?p=155150 | CONFIRME | même phrase : 9,6 mm en série | |
| R8 | 29 | chiffre | https://www.microsoft.com/en-us/research/?p=155150 | CONFIRME | « no significant differences in error rate between target sizes » ; 9,6 isolé, 7,7 série | |
| R8 | 30 | chiffre | https://www.uni-ulm.de/fileadmin/website_uni_ulm/iui.inst.100/institut/Papers/Prof_Rukzio/2010/SchildbachMobileHCI2010.pdf | CONFIRME | « an 31% increase in the time needed to select a target » ; 16 pers., 19-38 ans ; 23→30 % ; 2010 | |
| R8 | 31 | chiffre | (même PDF Ulm) | CONFIRME | « with an increase of 40% can the negative effects of walking be almost completely compensated » | |
| R8 | 32 | chiffre | (même PDF Ulm) | CONFIRME | Fig. 7 : 23, 30, 21, 16 % ; 6,74/8,18/9,50 mm ; écran résistif (Nokia 5800) | |
| R8 | 33 | chiffre | https://support.google.com/accessibility/android/answer/7101858 | CONFIRME | « at least 48dp » ; écart 8 dp ; icône 24 dp ; sans date | |
| R8 | 35 | chiffre | https://arxiv.org/pdf/1608.07323 | CONFIRME | « the English input rate was 2.93 times faster (153 vs. 52 WPM) » ; déc. 2017 | |
| R8 | 36 | chiffre | https://arxiv.org/pdf/1608.07323 ; https://hci.stanford.edu/research/speech/ | CONFIRME | « 2.87 times faster (123 vs. 43 WPM) » ; page projet : 3,0x et 2,8x | |
| R8 | 37 | chiffre | https://arxiv.org/pdf/1608.07323 | PARTIEL | Résumé : 5,30 % contre 11,22 % ; p. 2 : anglais 3,93 contre 4,72 %, mandarin 6,67 contre 17,73 % | Préciser « moyenne anglais + mandarin ». En anglais l'écart est faible (3,93 contre 4,72 %). |
| R8 | 38 | chiffre | https://arxiv.org/pdf/1608.07323 | PARTIEL | « it left slightly more errors in the final transcribed text » ; p. 2 : anglais 0,55/0,35 %, mandarin 2,06/1,22 % | Préciser que 1,30/0,79 % est la moyenne des deux langues. |
| R8 | 39 | chiffre | https://arxiv.org/pdf/1608.07323 | CONFIRME | « We performed the study in a quiet meeting room. » ; 24+24, 19-32 ans, assis, iPhone 6 Plus | |
| R8 | 40 | chiffre | https://pmc.ncbi.nlm.nih.gov/articles/PMC3392743/ | ILLISIBLE | Écran de vérification du navigateur, aucun contenu | Non contrôlé ; ne rien fonder dessus sans autre lecture. |
| R8 | 41 | chiffre | https://pmc.ncbi.nlm.nih.gov/articles/PMC3392743/ | ILLISIBLE | idem | idem |
| R8 | 42 | chiffre | https://ideas.repec.org/a/plo/pone00/0193917.html | CONFIRME | « Errors were most commonly seen with paper questionnaires (83% of errors seen) » ; 100 ; 2018 | |
| R8 | 43 | chiffre | https://pmc.ncbi.nlm.nih.gov/articles/PMC4169412/ | ILLISIBLE | Écran de vérification du navigateur, aucun contenu | Non contrôlé. Le contre-argument « saisie électronique pas toujours plus juste » repose sur ce seul point. |
| R8 | 45 | chiffre | https://www.gsmarena.com/gsmarena_labs_announces_sunlit_legibility_display_test-news-4105.php | CONFIRME | « remain when faced with a powerful light source » ; 1,221 à 3,301 ; 15 ; 17/04/2012 | |
| R8 | 46 | chiffre | https://www.nngroup.com/articles/powers-of-10-time-scales-in-ux/ ; https://www.nngroup.com/articles/response-times-3-important-limits/ | CONFIRME | « a user interface must be faster than 0.1 second » ; 1993 cite Miller 1968 et Card 1991 | |
| R8 | 47 | chiffre | https://www.nngroup.com/articles/powers-of-10-time-scales-in-ux/ | CONFIRME | « after about 10 seconds, the average attention span is maxed out » ; 04/10/2009 | |
| R8 | 61 | chiffre | https://www.nngroup.com/articles/response-times-3-important-limits/ | CONFIRME | « For delays of more than 1 second, indicate to the user that the computer is working » ; interruption >10 s | |
| R8 | 49 | chiffre | https://nngroup.com/articles/skeleton-screens/ | CONFIRME | « strongly recommended for any page that takes longer that 10 seconds to load » ; 04/06/2023, revu 02/09/2026 | |
| R8 | 51 | chiffre | https://researchdiscovery.drexel.edu/esploro/outputs/graduate/Investigating-the-effects-of-different-feedback/991021889414404721 | CONFIRME | « can generally lead to faster perception » ; 134 ; mémoire de master, 06/2024 | |
| R8 | 52 | principal | https://nngroup.com/articles/empty-state-interface-design | CONFIRME | « Provide direct pathways (i.e., links) to getting started with key tasks » ; 19/09/2021 | |
| R8 | 54 | chiffre | https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html | CONFIRME | « text and images of text has a contrast ratio of at least 4.5:1 » ; AA ; 3:1 ; 16/11/2026 | |
| R8 | 55 | chiffre | https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html | CONFIRME | « A user with 20/40 would thus require a contrast ratio of 3 * 1.5 = 4.5 to 1. » | |
| R8 | 56 | chiffre | https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html | CONFIRME | « a contrast ratio of at least 3:1 against adjacent color(s) » ; AA ; 16/11/2026 | |
| R8 | 57 | principal | https://w3c.github.io/wcag/understanding/focus-visible.html | CONFIRME | « the keyboard focus indicator is visible » ; AA ; brouillon, 20/12/2026 | |
| R8 | 58 | principal | https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/ | CONFIRME | « when an item gets keyboard focus, it is at least partially visible » ; 2.4.13 AAA ; 05/10/2023 | |
| R8 | 59 | chiffre | https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html | CONFIRME | « at least 24 by 24 CSS pixels, except when » ; AA ; 5 exceptions ; 16/11/2026 | |
| R8 | 60 | chiffre | https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html | CONFIRME | « at least 44 by 44 CSS pixels » ; AAA ; 09/11/2026 | |
| R8 | 62 | chiffre | (PDF Google S4) | CONFIRME | « Always show error messages after the form has been filled and sent. » ; 2014 | |
| R8 | 63 | chiffre | https://uxmovement.com/?p=10881 | CONFIRME | « you're slowing users down from completing it » ; 77 et 90 ; commentaires critiques ; 16/04/2018 | |
| R8 | 64 | chiffre | https://www.computerworld.com/article/2826902/7-days-using-only-keyboard-shortcuts--no-mouse--no-trackpad--no-problem-.html | CONFIRME | « using a mouse was faster than keyboarding » ; Apple, 1989 ; 27/06/2011 | |
| R15 | P1 | chiffre | https://developer.chrome.com/blog/autofill-insights-2024 | CONFIRME | « This is a correlational study, so keep in mind that the results may be skewed. » ; 75 %, 35 % ; 17/12/2024 | |
| R15 | P2 | chiffre | https://pmc.ncbi.nlm.nih.gov/articles/PMC6003713/ | PARTIEL | 1re lecture : 83,7 / 81,6 / 80,6 %, 2007, non publié, taille non dite ; 2e lecture : reCAPTCHA | Chiffres confirmés. La citation « no benefit to the use of dynamic fields » n'a pas pu être retrouvée mot pour mot. |
| R15 | P3 | chiffre | https://econpapers.repec.org/RePEc:sae:medema:v:34:y:2014:i:2:p:147-158 | CONFIRME | « Opt-out defaults resulted in a greater number of items ordered and specifically increased commission errors » ; 45 internes, 3 cas ; 2014 | |
| R15 | P6 | principal | (même résumé) | CONFIRME | Résumé : pour les éléments à faible impact, les médecins ont peu de chances de corriger le défaut | |
| R15 | P7 | chiffre | https://www.cs.umd.edu/~ben/papers/Sears1994Split.pdf | CONFIRME | « performance times were reduced by 17 to 58% depending on the site and menus » ; 6 + 11 ; 38-2 ; mars 1994 | |
| R15 | P11 | chiffre | https://www.icmi.com/resources/2012/multitasking-can-lead-to-multiple-failures | CONFIRME | « people aren’t naturally very good at doing two things at once » ; 50 % ; 2012, maj 2018 | |
| R15 | P12 | chiffre | https://baymard.com/research-articles/how-to-design-applied-filters ; https://baymard.com/blog/ecommerce-filter-ui ; https://baymard.com/research-articles/back-button-expectations | CONFIRME | « filters should still be applied » ; « Include both a "Clear All" option » ; 27 % (2020) | |
| R15 | P13 | chiffre | https://baymard.com/blog/ecommerce-filter-ui ; https://baymard.com/research-articles/how-to-design-applied-filters | CONFIRME | « 20% of ecommerce sites fail to keep applied filters visible » ; 28 % ; 17/04/2026 | |
| R15 | P14 | principal | https://cloudscape.design/patterns/general/filter-patterns/saved-filter-sets/ ; https://design.basis.com/patterns/saved-views | PARTIEL | « This will be the default view until the user creates and selects a new view. » ; Cloudscape 28/09/2023 | Cloudscape DÉCRIT des retours à l'état de base : resélectionner le jeu d'origine, retirer les jetons, « clear filters ». Supprimer « aucun bouton de retour ». |
| R15 | P16 | principal | https://dev.to/subraatakumar/your-offline-first-app-can-lose-correct-data-without-showing-any-error-1bm4 | CONFIRME | « Keep unresolved conflicts visible. » ; 5 états ; « Local version » / « Server version » ; 12/07/2026 | |
| R15 | P17 | principal | (même page) | CONFIRME | « The synchronization request succeeds. » ; écrasement présenté comme possible (« may replace ») | |
| R15 | P18 | chiffre | https://forum.dimagi.com/t/unsync-ed-data-mobile-workers-report/2204 | CONFIRME | « pull forms off the phones and submit from another device » ; 1 plainte, 1 réponse (éditeur) ; 2015 | |
| R15 | P20 | principal | https://psnet.ahrq.gov/perspective/what-makes-good-checklist | CONFIRME | « immediately after an interruption to the checklist » ; fatigue, débordement ; 01/10/2010 | |
| R15 | P21 | chiffre | https://link.springer.com/article/10.1186/s12913-025-12569-0 | CONFIRME | « The overall compliance rate with the World Health Organization Surgical Safety Checklist was 73% » ; 13 ; 17 867 ; 04/04/2025 | |
| R15 | P22 | chiffre | https://pmc.ncbi.nlm.nih.gov/articles/PMC9188150 ; https://pmc.ncbi.nlm.nih.gov/articles/PMC6727909 | PARTIEL | « completeness rate computed by retrospective chart audit was 60.8%. » ; 172 ; 81 % ; 2022 | Éthiopie confirmée. Les chiffres de l'autre audit (96,8 / 74 / 73,6 / 97,6 %) n'ont pas pu être contrôlés : PMC6727909 illisible (écran de vérification). |
| R15 | P23 | chiffre | https://link.springer.com/article/10.1186/s12913-025-12569-0 | CONFIRME | « 76% for "Sign In," 61% for "Time Out," and 62% for "Sign Out." » | |
| R15 | P24 | principal | https://psnet.ahrq.gov/perspective/what-makes-good-checklist | CONFIRME | « A poorly designed or overly lengthy checklist can harm performance » ; 2010 | |
| R15 | P26 | principal | https://help.servicetitan.com/mobile/docs/manage-photos-videos-and-files-in-the-servicetitan-field-mobile-app | CONFIRME | « Photos taken through the Field Mobile App are not geotagged. » ; 28/10/2026 | |
| R15 | P27 | principal | https://help.trimble.com/doc/viewpoint-field-view/viewpoint-field-view/field-view-app-on-mobile-devices/projects-on-a-device/working-with-photos | CONFIRME | « Once you save the annotation, you cannot delete or change them. » ; 06/11/2026 | |
| R15 | P28 | chiffre | https://cs.uwaterloo.ca/~dvogel/gi2026/papers/1026b.pdf (p. 1-2, 7-10) | PARTIEL | p. 10 : 13 % contre Letter Chords, 30 % contre SoftCuts, 53 % contre la barre à trois niveaux ; N=120 ; juin 2026 | Contre les raccourcis : 13 à 30 % (pas 13 à 53 %). Les 53 % sont contre la barre à naviguer. Mise en forme de texte sur téléphone. |
| R15 | P31 | principal | https://nextjournal.com/blog/command-bar | CONFIRME | « We were already providing a command palette at Nextjournal but it did little for increasing discoverability. » ; 30/06/2021 | |
| R15 | P32 | chiffre | https://www.nngroup.com/articles/powers-of-10-time-scales-in-ux/ ; https://www.cs.umd.edu/users/ben/papers/Shneiderman1984Response.pdf (p. 265-269) | CONFIRME | « More than 10 seconds, and you break the flow. » ; p. 267 : Miller 1968, 17 situations | |
| R15 | P35 | chiffre | https://mdpi.com/2076-3417/12/5/2293 | CONFIRME | « missing data and information » ; 1 ERP, Arabie saoudite, 4 experts ; 22/02/2022 | |
| R15 | P36 | chiffre | https://jyx.jyu.fi/jyx/Record/jyx_123456789_45302/Description | CONFIRME | « highlight the 21 usability problems in ERP error messages » ; 2014 | |

## Échantillon
Règle 3 : 0 point dans les deux fichiers (tous les points éligibles relevaient déjà d'un chiffre ou d'un principal). Taux de FAUX sans objet ; sur l'ensemble : 0 FAUX sur 81. Aucun lot à reprendre.

## Texte adressé aux agents
Aucun dans les pages rouvertes. La page S17 de R8 (avis LMU) n'a pas été rouverte : aucun point contrôlé ne la cite.
