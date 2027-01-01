# R8 — Facilité : preuves chiffrées d'utilisabilité (SAV)

Lane de recherche web du 01/01/2027. **Aucune page n'a été ouverte** : le seul essai (W3C, target-size-minimum) a échoué
(hôte non autorisé). TOUS les points sont **(résumé)** : lus dans le résultat d'une recherche. Aucun ne fonde seul une
décision ; relire l'URL indiquée avant de changer un écran.

## Question
Axe FACILITÉ — preuves CHIFFRÉES : quelles preuves d'utilisabilité, avec des nombres et leur source d'origine,
s'appliquent à un outil de travail utilisé toute la journée pour (a) saisir vite une demande pendant un appel
téléphonique (formulaires : nombre de champs, valeurs par défaut, saisie assistée, une colonne, erreurs en ligne),
(b) trier et parcourir une longue liste de dossiers (tableaux, densité, filtres, vues enregistrées, clavier, édition en
ligne, liste + détail), (c) remplir un compte rendu sur téléphone, sur le terrain, d'une main, au soleil, parfois sans
réseau (cibles, contraste, voix ou photo, hors connexion), (d) temps de réponse perçus (0,1 s / 1 s / 10 s) et états
vide / chargement / erreur, (e) accessibilité WCAG 2.2 AA (4,5:1, focus visible, 24×24 px) ?

## Recherches faites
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

## Sources
Toutes en anglais, toutes (résumé). Date : celle rapportée par la recherche, sinon « ? ».

| n° | site | URL exacte | type | date |
|---|---|---|---|---|
| S1 | Baymard | https://baymard.com/blog/checkout-flow-average-form-fields | éditeur de recherche | 2024 |
| S2 | CXL | https://conversionxl.com/research-study/form-field-usability/ | étude éditeur | ? |
| S3 | Baymard | https://baymard.com/blog/avoid-multi-column-forms | éditeur de recherche | ? |
| S4 | Google Research (CHI 2014) | https://research.google.com/pubs/archive/42513.pdf | étude | 2014 |
| S5 | Google Research blog | https://research.google/blog/simple-is-better-making-your-web-forms-easy-to-use-pays-off/ | blog des auteurs | 2014 |
| S6 | A List Apart | https://alistapart.com/article/inline-validation-in-web-forms/ | étude (article) | 2009 |
| S7 | Elastic Path | https://www.elasticpath.com/resources/testing-form-only | blog éditeur (2nde main) | ? |
| S8 | Baymard | https://baymard.com/blog/inline-form-validation | éditeur de recherche | ? |
| S9 | Chrome for Developers | https://developer.chrome.com/blog/autofill-insights-2024 | blog éditeur | 12/2024 |
| S10 | Gallup Business Journal | https://news.gallup.com/businessjournal/23146/too-many-interruptions-work.aspx | interview de la chercheuse | ? |
| S11 | NN/g | https://nngroup.com/articles/data-tables | éditeur de recherche | ? |
| S12 | Adobe Research | https://research.adobe.com/publication/web-table-formatting-affects-readability-on-mobile-devices | étude | ? (DOI voisin WWW 2023, à vérifier) |
| S13 | Bohrium (résumé d'étude) | https://www.bohrium.com/paper-details/satisficing-and-the-use-of-keyboard-shortcuts-being-good-enough-is-enough/813247484091432961-2808 | résumé tiers | ? |
| S14 | researchr | https://researchr.org/publication/LaneNPS05 | notice d'étude | 2005 |
| S15 | Microsoft Research | https://www.microsoft.com/en-us/research/?p=155150 | étude (MobileHCI 2006) | 2006 |
| S16 | Univ. Ulm | https://www.uni-ulm.de/fileadmin/website_uni_ulm/iui.inst.100/institut/Papers/Prof_Rukzio/2010/SchildbachMobileHCI2010.pdf | étude (MobileHCI 2010) | 2010 |
| S17 | LMU Munich | https://www.mmi.ifi.lmu.de/lehre/ss10/os/material/DA_Abschlussvortrag_Bastian_Schildbach.pdf | soutenance de mémoire | 2010 |
| S18 | Google Android Accessibility | https://support.google.com/accessibility/android/answer/7101858 | doc officielle | ? |
| S19 | Apple | https://developer.apple.com/design/tips | doc officielle | ? |
| S20 | W3C 2.5.8 | https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html | norme | WCAG 2.2 |
| S21 | W3C 1.4.3 | https://w3.org/WAI/WCAG21/Understanding/contrast-minimum.html | norme | WCAG 2.1 |
| S22 | W3C 2.4.7 | https://w3c.github.io/wcag/understanding/focus-visible.html | norme (brouillon éditeur) | ? |
| S23 | W3C « new in 22 » | https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/ | norme | 2023 ? |
| S24 | W3C 1.4.11 / 2.4.13 | https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance | norme | WCAG 2.2 |
| S25 | Stanford HCI / arXiv | https://www.arxiv.org/abs/1608.07323 | étude | 2016 |
| S26 | PMC (Zanzibar) | https://www.ncbi.nlm.nih.gov/pmc/articles/PMC3392743/ | étude de terrain | ? |
| S27 | PLOS ONE via IDEAS (Soudan) | https://ideas.repec.org/a/plo/pone00/0193917.html | étude de terrain | ~2018 |
| S28 | PMC (Inde) | https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4169412/ | étude de terrain | ? |
| S29 | PubMed (Chine rurale) | https://pubmed.ncbi.nlm.nih.gov/22989894/ | étude de terrain | ? |
| S30 | Synthèse « response times » | https://www.jmduke.com/posts/response-times.html | blog | ? |
| S31 | NN/g | https://www.nngroup.com/articles/powers-of-10-time-scales-in-ux/ | éditeur de recherche | ? |
| S32 | Viget | https://viget.com/articles/a-bone-to-pick-with-skeleton-screens | étude d'agence | 2017 |
| S33 | Drexel (thèse) | https://researchdiscovery.drexel.edu/esploro/outputs/graduate/Investigating-the-effects-of-different-feedback/991021889414404721 | thèse | 2024 |
| S34 | NN/g | https://nngroup.com/articles/skeleton-screens/ | éditeur de recherche | ? |
| S35 | NN/g | https://nngroup.com/articles/empty-state-interface-design | éditeur de recherche | ? |
| S36 | NN/g | https://www.nngroup.com/articles/error-message-guidelines/ | éditeur de recherche | ? |
| S37 | SAP Fiori | https://www.sap.com/design-system/fiori-design-web/v1-148/foundations/best-practices/global-patterns/designing-for-empty-states | doc éditeur | ? |
| S38 | GSMArena | https://www.gsmarena.com/gsmarena_labs_announces_sunlit_legibility_display_test-news-4105.php | test presse | 2012 |

## Points de donnée
Tous **(résumé)**. Axe S (facilité) sauf mention. « Limite » = ce qui empêche de le transposer tel quel.

### (a) Saisie pendant un appel
| n° | axe | sujet | ce qui est dit (et limite) | qui parle | src | lu |
|---|---|---|---|---|---|---|
| 1 | S | champs | tunnel d'achat moyen 2024 : 11,3 champs, 5,1 étapes (e-commerce ; échantillon non donné) | Baymard | S1 | (résumé) |
| 2 | S | champs | moyenne 12,7 champs en 2019, 11,8 en 2021 | Baymard | S1 | (résumé) |
| 3 | S | champs | 8 champs suffisent à la plupart des sites marchands | Baymard | S1 | (résumé) |
| 4 | S | champs | le nombre de champs pèse bien plus que le nombre d'étapes (qualitatif) | Baymard | S1 | (résumé) |
| 5 | S | nom | un seul champ « nom complet » conseillé ; 89 % des sites testés en ont plusieurs | Baymard | S1 | (résumé) |
| 6 | S | une colonne | formulaire de sondage : 15,4 s plus vite en une colonne (n=356 contre 346, seuil 95 %) ; sondage grand public, pas un outil métier | CXL | S2 | (résumé) |
| 7 | S | une colonne | en test qualitatif, une colonne : moins de champs sautés, mal lus, erreurs ; plusieurs colonnes : page plus courte | Baymard | S3 | (résumé) |
| 8 | S | bonnes pratiques | 20 règles appliquées ensemble à de vrais formulaires, 65 participants, eye-tracking : temps plus court, plus d'envois réussis du premier coup, satisfaction plus haute ; moyennes chiffrées non lues ; l'effet n'est pas attribuable à une règle | étude CHI 2014 | S4, S5 | (résumé) |
| 9 | S | validation en ligne | 22 utilisateurs, 6 variantes d'un formulaire d'inscription : plus rapides, moins d'erreurs, plus satisfaits | A List Apart / cabinet Etre | S6 | (résumé) |
| 10 | S | validation en ligne | +22 % de réussite, -22 % d'erreurs, -42 % de temps : chiffres repris en seconde main, non confirmés dans l'article (à lire avant usage) | Elastic Path | S7 | (résumé) |
| 11 | S | validation | ne pas valider avant la fin de la saisie ; retirer le message dès la correction ; confirmer aussi ce qui est juste (qualitatif) | Baymard | S8 | (résumé) |
| 12 | S | validation | 31 à 32 % des sites testés sans validation en ligne ; 4 % la font mal (sources internes légèrement discordantes) | Baymard | S8 | (résumé) |
| 13 | S | saisie automatique | avec remplissage automatique, temps environ 35 % plus bas (corrélation, USA, adresses et cartes) | Google Chrome | S9 | (résumé) |
| 14 | S | saisie automatique | abandon 75 % moins fréquent (même limite : les utilisateurs de l'autofill sont peut-être plus habiles) | Google Chrome | S9 | (résumé) |
| 15 | S | interruption | 81,9 % du travail interrompu repris le même jour, après 23 min 15 s en moyenne (ce chiffre ne vaut que pour ce sous-ensemble) | chercheuse, via Gallup | S10 | (résumé) |
| 16 | S | interruption | 36 salariés de bureau observés 3 jours (pas des standardistes) ; environ 2 tâches intercalées avant la reprise | idem | S10 | (résumé) |

### (b) Longue liste de dossiers
| n° | axe | sujet | ce qui est dit (et limite) | qui parle | src | lu |
|---|---|---|---|---|---|---|
| 17 | S | tableaux | 4 tâches : trouver des lignes, comparer, voir/modifier/ajouter une ligne, agir sur des lignes (qualitatif) | NN/g | S11 | (résumé) |
| 18 | S | tableau contre cartes | le tableau permet de comparer des valeurs voisines sans mémoriser ; colonnes éloignées et défilement horizontal le gênent | NN/g | S11 | (résumé) |
| 19 | S | édition en ligne | acceptable seulement si le tableau est étroit | NN/g | S11 | (résumé) |
| 20 | S | liste + détail | un panneau latéral non modal permet de modifier en gardant la liste visible | NN/g | S11 | (résumé) |
| 21 | S | densité (mobile) | marges de cellule plus petites et en-têtes figés : tâches plus rapides ; chiffres et échantillon non lus | Adobe Research | S12 | (résumé) |
| 22 | B | zébrures, filets | pas plus rapide, mais préféré par les participants | Adobe Research | S12 | (résumé) |
| 23 | S | clavier | une commande au raccourci prend environ moitié moins de temps qu'à la souris ; les gens choisissent pourtant souvent la souris (résumé tiers, phrase tronquée) | résumé d'étude | S13 | (résumé) |
| 24 | S | clavier | une fois appris : menus moins efficaces que barres d'icônes, elles-mêmes moins que raccourcis | étude 2005 | S14, S13 | (résumé) |
| 25 | S | clavier | participants connaissant en moyenne 71 % des raccourcis sans forcément les utiliser (laboratoire) | résumé d'étude | S13 | (résumé) |
| 26 | S | états d'erreur de liste | message près de la source, dit ce qui est limité et qui peut aider | NN/g | S36 | (résumé) |

### (c) Téléphone sur le terrain
| n° | axe | sujet | ce qui est dit (et limite) | qui parle | src | lu |
|---|---|---|---|---|---|---|
| 27 | S | cible au pouce | 9,2 mm suffisent pour une action isolée d'une main (debout/assis, appareils de 2006) | étude MobileHCI 2006 | S15 | (résumé) |
| 28 | S | cible au pouce | 9,6 mm pour des appuis en série (saisie) | idem | S15 | (résumé) |
| 29 | S | erreurs | plus de différence d'erreur au-delà de 9,6 mm (isolé) et 7,7 mm (série) | idem | S15 | (résumé) |
| 30 | S | marche | 16 participants : marcher allonge la sélection, augmente erreurs et charge | étude MobileHCI 2010 | S16 | (résumé) |
| 31 | S | marche | cibles +20 % : gain net ; +40 % : compense presque la marche | idem | S16 | (résumé) |
| 32 | S | marche | erreurs : 23 % debout petites cibles, 29,8 % en marchant, 16,1 % en marchant avec grandes cibles (diapos de mémoire, chiffres à vérifier dans S16) | soutenance | S17 | (résumé) |
| 33 | S | cible Android | au moins 48×48 dp, séparées de 8 dp ; l'icône visible peut être plus petite | Google | S18 | (résumé) |
| 34 | S | cible Apple | au moins 44×44 points | Apple | S19 | (résumé) |
| 35 | S | voix | dictée 153 mots/min contre 52 au clavier en anglais (x2,93) | Stanford | S25 | (résumé) |
| 36 | S | voix | mandarin 123 contre 43 mots/min (x2,87) ; page projet dit x3,0 et x2,8 | Stanford | S25 | (résumé) |
| 37 | S | voix, erreurs | erreurs corrigées en cours : 5,30 % voix contre 11,22 % clavier | Stanford | S25 | (résumé) |
| 38 | S | voix, erreurs | erreurs restantes dans le texte final : 1,30 % voix contre 0,79 % clavier (la voix en laisse PLUS) | Stanford | S25 | (résumé) |
| 39 | S | voix, limite | 32 personnes de 19 à 32 ans, laboratoire, conditions idéales, anglais et mandarin ; rien sur le français, l'arabe, la darija, le bruit d'un toit | Stanford | S25 | (résumé) |
| 40 | S | saisie mobile/papier | Zanzibar (fièvres) : environ 1 % de données erronées en électronique contre 7 % papier, sans omissions | étude santé | S26 | (résumé) |
| 41 | S | saisie mobile/papier | même étude : plus rapide et 25 % moins cher | étude santé | S26 | (résumé) |
| 42 | S | saisie mobile/papier | Soudan : 83 % des erreurs venaient du papier, 17 % du smartphone ; surtout des sauts de questions | étude santé | S27 | (résumé) |
| 43 | S | saisie mobile/papier | Inde (tablette) : taux d'erreur quasi égal, environ 2,0 % chacun | étude santé | S28 | (résumé) |
| 44 | S | saisie mobile/papier | Chine rurale : même durée par entretien, coût par questionnaire plus élevé | étude santé | S29 | (résumé) |
| 45 | S | soleil | banc d'essai : contraste effectif d'écrans sous lumière simulée de 1,2 à 3,3 (matériel de 2012, sans participants) | GSMArena | S38 | (résumé) |

### (d) Temps de réponse et états
| n° | axe | sujet | ce qui est dit (et limite) | qui parle | src | lu |
|---|---|---|---|---|---|---|
| 46 | S | 0,1 s | limite pour que la réaction paraisse instantanée (synthèse NN/g de 1993, elle-même tirée de travaux de 1968 et 1983, pas une mesure nouvelle) | NN/g, via synthèse | S30, S31 | (résumé) |
| 47 | S | 10 s | limite pour garder l'attention sur le dialogue | idem | S30, S31 | (résumé) |
| 48 | S | origine | « Miller a dit 0,1/1/10 » est faux ; l'article de 1968 a des seuils plus détaillés ; un critique le juge sans base empirique | blog | S30 | (résumé) |
| 49 | S | squelettes | écrans squelettes pour des attentes de moins de 10 s | NN/g | S34 | (résumé) |
| 50 | S | squelettes | test mobile : attente perçue 2,82 s squelette, 2,41 s roue, 2,29 s écran blanc (n=39, 39, 58) : le squelette fait PIRE | Viget | S32 | (résumé) |
| 51 | S | squelettes | 134 participants : squelette + animation en boucle = attente perçue la plus courte | thèse Drexel | S33 | (résumé) |
| 52 | S | état vide | fréquent au démarrage d'une application complexe ; bien fait, il apprend le système et lance les tâches clés (qualitatif) | NN/g | S35 | (résumé) |
| 53 | S | état vide | décrire le problème et comment le résoudre, éviter « pas de données » | SAP Fiori | S37 | (résumé) |

### (e) WCAG 2.2 AA
| n° | axe | sujet | ce qui est dit | qui parle | src | lu |
|---|---|---|---|---|---|---|
| 54 | B | contraste texte 1.4.3 | au moins 4,5:1 (AA) | W3C | S21 | (résumé) |
| 55 | B | contraste, origine | ISO 9241-3 et ANSI/HFES 100-1988 recommandent 3:1 en vision standard ; la dérivation du 4,5:1 n'a pas été lue | W3C | S21 | (résumé) |
| 56 | B | non-texte 1.4.11 | 3:1, y compris pour l'indicateur de focus | W3C | S24 | (résumé) |
| 57 | S | focus visible 2.4.7 | niveau AA : tout élément au clavier a un indicateur visible | W3C | S22 | (résumé) |
| 58 | S | focus non masqué 2.4.11 | AA : l'élément qui a le focus reste au moins en partie visible | W3C | S23 | (résumé) |
| 59 | S | cible 2.5.8 | AA : au moins 24×24 px CSS, ou espacement de 24 px ; exception : lien dans une phrase (liste d'exceptions à relire) | W3C | S20 | (résumé) |
| 60 | S | cible 2.5.5 | 44×44 px : niveau AAA, plus ambitieux | W3C | S20 | (résumé) |

## Ce qui revient
| thème | points | sources distinctes | auteurs distincts (utilisateurs) | langue |
|---|---|---|---|---|
| Taille des cibles (24 px AA, 44 pt, 48 dp, 9,2-9,6 mm, plus grand en marchant) | 27-34, 59-60 | 7 | 0 | en |
| Moins de champs, une colonne, remplissage automatique | 1-8, 13-14 | 6 | 0 | en |
| Validation en ligne bien réglée | 9-12 | 3 | 0 | en |
| Saisie électronique contre papier (résultats mêlés) | 40-44 | 4 | 0 | en |
| Temps de réponse et chargement | 46-51 | 5 | 0 | en |
| Voix plus rapide, avec plus d'erreurs restantes | 35-39 | 1 | 0 | en |
| Tableau + panneau latéral + densité | 17-22 | 2 | 0 | en |
| Clavier | 23-25 | 2 | 0 | en |
Aucune voix d'utilisateur dans cette lane (elle porte sur les études).

## À garder / à éviter (petit installateur solaire)
Propositions de lecture des chiffres, à confirmer après relecture des pages.

À garder :
- Fiche de demande courte, une colonne, champs inutiles retirés. Problème résolu : tenir la saisie pendant que le client parle (1-7).
- Pré-remplir depuis le client connu (téléphone, adresse, installation). Problème : retaper ce que l'ERP sait déjà (13-14 ; le chiffre Chrome porte sur le navigateur, pas sur notre pré-remplissage).
- Erreurs affichées après la saisie du champ, retirées dès correction. Problème : découvrir l'erreur à l'envoi, client déjà raccroché (9-11, 26).
- Brouillon conservé. Problème : un autre appel coupe la saisie (15-16 : l'interruption coûte ; AUCUN chiffre trouvé sur l'enregistrement automatique lui-même).
- Liste en tableau avec détail en panneau latéral, en-tête figé. Problème : perdre sa place entre 50 dossiers (17-21).
- Raccourcis clavier en plus de la souris, jamais à la place. Problème : gestes répétés toute la journée (23-25).
- Terrain : actions principales à 48 px au moins (le 24 px AA est un plancher), espacées. Problème : doigt imprécis, marche, une main (27-34, 59).
- Photo et dictée en option, texte toujours relisible et corrigeable. Problème : taper un compte rendu debout (35-39).
- Réaction au toucher immédiate ; au-delà de 1 s un retour visible ; au-delà de 10 s une progression et la possibilité de continuer ailleurs (46-47, 49 ; le seuil 1 s et la règle de progression au-delà de 10 s ne sont PAS sortis de cette recherche : à vérifier).
- États vides qui disent quoi faire (52-53). Contraste 4,5:1, focus visible et non masqué (54-58).

À éviter :
- Édition en ligne dans un tableau large (19).
- Validation qui gronde avant la fin de la frappe (11).
- Promettre qu'un squelette « paraît plus rapide » (50-51, contradictoires).
- Compter sur la dictée sans relecture (38-39).
- Deux ou trois colonnes de champs sur l'écran d'appel (6-7).

## Contre-argument
- Une colonne : gain de temps mesuré sur un sondage public (6) ; un expert qui saisit 30 demandes par jour n'a pas été
  testé ; plusieurs colonnes raccourcissent la page (7).
- Validation en ligne : un article (https://uxmovement.com/?p=10881, résumé) soutient qu'elle peut faire ignorer les
  erreurs ; sa méthode de comptage est contestée dans ses commentaires.
- Saisie électronique : pas toujours plus juste ni plus rapide (43, 44).
- Squelettes : contredits (50 contre 51).
- Raccourcis : un article de presse rapporte des chronométrages où la souris gagnait
  (https://www.computerworld.com/article/2826902/7-days-using-only-keyboard-shortcuts--no-mouse--no-trackpad--no-problem-.html, résumé).

## Non couvert
Aucun chiffre d'origine trouvé pour : valeurs par défaut ; recherche assistée (autocomplétion de client ou d'adresse) ;
filtres et vues enregistrées ; édition en ligne ; liste+détail (seulement qualitatif) ; densité sur bureau ; hors
connexion (synchronisation, conflits, perte de données) ; photo contre texte ; gants ; lecture au soleil avec des
participants ; seuil de 1 s (la page de résumé n'a rendu que 0,1 s et 10 s) ; indicateurs de progression (étude de 1985) ;
saisie pendant un appel téléphonique (aucune étude directe).
Chiffres entendus mais non retenus : « 17 % abandonnent pour complexité », « 69 % d'abandon de panier, 15 champs »
(page commanditée par un marchand de paiement), « 30 % plus vite avec autofill » (non sourcé).

## Sources refusées
- `www.w3.org` : WebFetch refusé (hôte hors des domaines autorisés, ENOTFOUND). Aucun autre essai, aucun détour.
