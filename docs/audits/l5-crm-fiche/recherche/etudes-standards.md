# Lane « etudes-standards » — études et standards d'écran (fiche du lead + liste des leads)

## Round 1 — 27/12/2026

**Cherché** : (A) études sur la saisie, le suivi, le rappel, les tentatives, l'adoption, les formulaires ; (B) standards
d'écran pour une fiche dense et une liste de travail.
**Volume** : 22 recherches web ; 44 pages dont le contenu a été obtenu (liste en fin de fichier) ; 1 round.
**Neuf** : tout (premier round) — 30 constats.

**Comment lire la solidité** (toutes les sources lues le 27/12/2026) :
- **D** = contenu du document lu directement (PDF MIT, article CHI 2014, rapport Salesforce).
- **R** = page ouverte par l'outil de lecture, qui rend un **résumé produit par un petit modèle**, pas le texte brut.
  Les chiffres et citations marqués R sont donc à recontrôler avant de changer l'écran (la synthèse le prévoit).
- **S** = extrait de recherche seulement : ne fonde aucune exigence.
- **Intéressé** = éditeur ou vendeur d'outil commercial.

---

## Partie A — Ce que disent les études

### Temps de saisie

**ETU-1 [U]** Le chiffre courant « les commerciaux ne vendent que 28 % du temps » vient de l'édition 2023 de Salesforce
(enquête août-septembre 2022) — S seulement. L'édition suivante (7e, enquête août-septembre 2025, 4 050 personnes,
22 pays, répondants de panels) donne **40 % de vente, 60 % hors vente, dont 13 % de saisie manuelle de données**
(les autres parts : rendez-vous clients 22, prospection 18, devis 17, préparation 16, formation 11, autre 3).
[Rapport PDF p. 3, 8, 36](https://www.salesforce.com/en-us/wp-content/uploads/sites/4/documents/reports/sales/salesforce-state-of-sales-report-2026.pdf) (D).
Solidité : faible à moyenne. Intéressé (vendeur de CRM et d'agents IA), temps **déclaré** et non mesuré, grandes et
moyennes entreprises (aucune sous 21 salariés d'après la p. 36).

### Champs, champs obligatoires, qualité

**ETU-2 [U]** Des paiements en ligne demandent en moyenne 11,3 champs (2024) alors que 8 suffisent ; le nombre de
champs pèse plus que le nombre d'étapes. [Baymard](https://baymard.com/blog/checkout-flow-average-form-fields) (R).
Solidité : moyenne ; c'est du commerce en ligne, des clients occasionnels, pas une équipe qui remplit la même fiche
tous les jours.

**ETU-3 [U]** Expérience contrôlée CHI 2014 (N = 65, financement public suisse pour un auteur, un co-auteur chez
Google) : appliquer 20 règles de formulaire à 3 formulaires réels réduit le temps de saisie de **18 à 33 %** (non
significatif pour l'un des trois) et le nombre d'envois ratés. Les effets les plus nets : annoncer le format attendu,
placer et formuler les erreurs, distinguer obligatoire / facultatif.
[Seckler et al.](https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/42513.pdf) (D).
Limites dites par les auteurs : laboratoire, inscriptions à des journaux. La règle « peu de champs » n'a **pas** été
testée. Solidité : bonne pour ce qu'elle mesure.

**ETU-4 [U]** Même étude : les experts classaient comme peu importants les deux défauts que les utilisateurs citaient
le plus (format non annoncé, obligatoire / facultatif confus). (D) Conséquence : un avis d'expert sur la fiche ne
remplace pas un essai avec les deux commerciales.

**ETU-5 [U]** Forcer la réponse abîme la donnée : expérience en ligne où l'obligation augmente l'irritation et
l'abandon et raccourcit les réponses libres
([Sischka, Décieux et al. 2022, Social Science Computer Review 40(2)](https://www.bib.bund.de/Publikation/2022/The-Impact-of-Forced-Answering-and-Reactance-on-Answering-Behavior-in-Online-Surveys.html?nn=1219558), R ;
taille d'échantillon non donnée sur la page). Solidité : bonne pour des **enquêtes**, transposition au CRM non
démontrée. Une étude 2015 des mêmes auteurs va dans le même sens (S seulement, certificat refusé à la lecture).

**ETU-6 [U]** Sur les champs obligatoires dans un CRM : **aucune étude empirique trouvée**. Les billets disant que les
commerciaux saisissent des valeurs bidon pour passer la validation sont des avis d'éditeurs (S). À traiter comme une
hypothèse, pas comme un fait.

**ETU-7 [F]** Avant de garder un champ, le « protocole de question » (C. Jarrett) demande : qui utilise la réponse,
pour quoi, obligatoire ou non, et que se passe-t-il si on tape n'importe quoi.
[UXmatters 2010](https://www.uxmatters.com/mt/archives/2010/06/the-question-protocol-how-to-make-sure-every-form-field-is-necessary.php) (R),
repris par [GOV.UK](https://design-system.service.gov.uk/patterns/question-pages/) (R). Méthode de praticien, pas une
mesure. Elle s'applique directement aux ≈ 145 champs remplis à moins de 1 % (prod-usage §1), où « lu par un moteur »
est une réponse valable.

**ETU-8 [U]** Contradiction non résolue sur le marquage : [NN/g](https://www.nngroup.com/articles/required-fields/) (R)
dit de marquer chaque champ obligatoire d'un astérisque ; [GOV.UK](https://design-system.service.gov.uk/patterns/question-pages/) (R)
dit d'écrire « (facultatif) » et jamais d'astérisque ; [Baymard](https://baymard.com/blog/required-optional-form-fields) (R)
dit de marquer les deux (32 % d'erreurs quand seuls les facultatifs sont marqués). Pour une fiche où presque tout est
facultatif : marquer seulement le peu qui est requis, et dire **pour quoi** (« requis pour le devis »).

**ETU-9 [U]** Un champ texte libre et un champ structuré ne s'opposent pas simplement : en dossier médical électronique,
le structuré ajoute des clics et les soignants le contournent, le libre porte plus d'erreurs (revue et études, S
seulement : ne fonde rien). Piste à approfondir au round 2, proche de notre constat « la note est le premier geste ».

### Vitesse de rappel

**ETU-10 [F]** « 100 fois plus de chances de joindre en 5 minutes qu'en 30 » (et 21 fois pour qualifier) : le document
d'origine existe. [Résumé MIT / InsideSales.com 2007](https://www.mortech.com/hs-fs/hub/25649/file-13535879-pdf/docs/mit_study.pdf) (D) :
3 ans de données, **6 entreprises**, > 15 000 prospects web, > 100 000 appels ; co-signé et détenu par le vendeur de
l'outil (mention de droits InsideSales.com). Ce qu'il **ne** mesure **pas** : la vente (« did not address close
ratios »). Observationnel, téléphone seul, pré-WhatsApp, clients surtout assurance / crédit ; « contact » et
« qualifié » définis différemment par entreprise ; les unités des graphiques ne sont pas expliquées. Solidité : faible
pour la grandeur, plausible pour le sens.

**ETU-11 [F]** « 7 fois plus de chances » (HBR 2011, Oldroyd, McElheran, Elkington) : contacter **dans l'heure** contre
**une heure plus tard**, pour **qualifier**, pas pour vendre ; 60 fois contre 24 h et plus. Deux corpus distincts
souvent mélangés : audit de 2 241 entreprises (37 % répondent en moins d'une heure, 23 % jamais) et 1,25 million de
prospects de 42 entreprises.
[Presse SmartCompany](https://www.smartcompany.com.au/marketing/20110704-are-you-letting-online-leads-go-cold/) (R, secondaire ;
[hbr.org](https://hbr.org/2011/03/the-short-life-of-online-sales-leads) en panne ; [notice BYU](https://scholarsarchive.byu.edu/facpub/9711) lue). Elkington est le
dirigeant d'InsideSales : intéressé. Aucune étude causale (tirage au sort) trouvée.

### Nombre de tentatives

**ETU-12 [F]** « 80 % des ventes demandent 5 relances / 44 % abandonnent après une » : **aucune étude**. Origine tracée à
une enquête de 1942 de moins de 40 personnes et à une chronique de 2009 sans source
([Ainora](https://ainora.lt/blog/sales-follow-up-80-percent-5-contacts-study-2026), R, blog d'éditeur) ; la variante
attribuée à une « National Sales Executive Association » introuvable est dénoncée par
[VentureBeat, 2014](https://venturebeat.com/business/these-incredible-sales-stats-everyone-cites-are-actually-completely-false) (R).
Ne pas l'écrire dans l'ERP ni dans une maquette.

**ETU-13 [F]** Ce qui est mesuré est plus modeste : d'après Leads360/Velocify 2012 (~3,5 M prospects), 93 % des
prospects convertis avaient été joints au 6e appel (R, via Ainora ; intéressé, non lu à la source). Le document MIT
ajoute qu'après 20 heures chaque appel de plus nuisait à la qualification (D), sans savoir pourquoi. Le suivi est hors
sujet ici ; pour la fiche et la liste : montrer le **nombre de tentatives** et l'**âge** du prospect suffit.

### Adoption

**ETU-14 [U]** Speier & Venkatesh, Journal of Marketing 66 (2002) : outil bien accueilli à la formation puis largement
rejeté six mois après, avec hausse de l'absentéisme et des départs ; l'échantillon de 454 vendeurs de deux entreprises
vient d'un résumé. **S seulement** (article non ouvert) : à lire au round 2 avant tout usage.

**ETU-15 [U]** Ahearne, Srinivasan & Weinstein (2004, 131 vendeurs) : l'usage du CRM aide jusqu'à un point puis nuit.
**S seulement** ; l'article de revue lié (PMC) a répondu par un reCAPTCHA (bloqué).

**ETU-16 [U]** « 30 à 70 % des projets CRM échouent » : aucune mesure actuelle. La fourchette remonte à des chiffres
d'analystes de 2001-2002, mêlant « n'a pas répondu aux attentes » et « échec » (**S seulement**). Ne rien bâtir dessus.

---

## Partie B — Les standards d'écran

### Accessibilité (la barre minimale, WCAG 2.2)

Source : [WCAG 2.2](https://www.w3.org/TR/WCAG22/) (R).

**ETU-17 [B]** Contraste : texte 4,5:1 (grand texte 3:1, critère 1.4.3) ; contours de champs, icônes porteuses de sens et
états 3:1 (1.4.11). La couleur ne porte jamais seule une information : étape, priorité, retard = couleur **et** texte ou
forme ([1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html), R).

**ETU-18 [U]** Cibles : 24 × 24 px minimum (2.5.8, AA), 44 × 44 en niveau AAA (2.5.5). Apple : 28 pt par défaut sur Mac,
44 pt sur iPhone (minimum 28)
([HIG accessibilité](https://developer.apple.com/tutorials/data/design/human-interface-guidelines/accessibility.json), R).

**ETU-19 [U]** Raccourcis à une seule lettre : permis seulement si on peut les couper, les remapper avec une touche de
modification, ou s'ils n'agissent que quand le composant a le focus
([2.1.4](https://www.w3.org/WAI/WCAG22/Understanding/character-key-shortcuts.html), R). Recoupe l'incident maison du lead
archivé par « a » (02/10).

**ETU-20 [U]** Focus visible (2.4.7) et pas entièrement masqué par une barre collante (2.4.11) ; redisposition à 320 px
sans défilement dans deux sens (1.4.10, les vrais tableaux de données font exception — à vérifier dans le texte brut) ;
message « enregistré » annoncé sans déplacer le focus (4.1.3) ; erreur identifiée en texte avec correction proposée
(3.3.1, 3.3.3) ; ne pas faire ressaisir ce qui est déjà connu (3.3.7) ; tout glisser a une alternative en un clic
(2.5.7, donc pour un kanban d'étapes : menu « changer d'étape »).

### Liste de travail

**ETU-21 [F]** Quatre tâches d'un tableau : trouver, comparer, voir / modifier une ligne, agir sur des lignes. Première
colonne = identifiant lisible, colonnes par importance, filtres actifs visibles, en-tête figé, actions groupées par
cases à cocher ; pour modifier une ligne large, préférer un **panneau latéral non modal** à la fenêtre modale.
[NN/g, data tables](https://www.nngroup.com/articles/data-tables/) (R). Expertise, pas une mesure.

**ETU-22 [F]** Références nommées, même squelette : [Shopify IndexTable](https://unpkg.com/@shopify/polaris@9.14.0/src/components/IndexTable/README.md)
(ligne entière cliquable, pagination au-delà de 50, squelette au chargement, libellés d'actions groupées « verbe +
nom ») et sa [composition actuelle](https://shopify.dev/docs/api/app-home/latest/patterns/compositions/index-table.md)
(la barre d'actions groupées **remplace** recherche et tri) ; [IBM Carbon data table](https://carbondesignsystem.com/components/data-table/usage/)
(barre d'actions groupées en haut, 5 actions au plus dans la barre d'outils) ; [GitHub Primer DataTable](https://primer.style/product/components/data-table/)
(une colonne triée par défaut, actions de ligne en dernière colonne, **une seule** action sortie du menu) (tous R).

**ETU-23 [B]** Densité : Carbon propose des lignes de 24 / 32 / **40 (défaut)** / 48 / 64 px, en-tête à la même
hauteur ; Primer trois densités (condensée, normale, aérée) ; texte à gauche, nombres à droite (Primer). Apple : texte
13 pt par défaut sur Mac, 17 pt sur iPhone. **Aucune étude contrôlée** hauteur de ligne / vitesse de lecture trouvée ;
un travail sur tableaux mobiles (marges réduites et en-têtes figés plus rapides, zébrures préférées sans être plus
rapides) reste **S** (site injoignable).

**ETU-24 [U]** Clavier : un tableau où l'on modifie des cellules se construit en `grid` (un seul arrêt de tabulation,
flèches, Entrée / F2 pour éditer, Échap pour sortir) ; une simple liste de liens reste un `table`
([APG grid](https://www.w3.org/WAI/ARIA/apg/patterns/grid/), R). Sélecteur de ville ou de responsable :
[APG combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) (R).

**ETU-25 [U]** Filtres : application immédiate si la réponse tombe en environ 1 seconde (exploration) ; par lot avec
« Appliquer » sur téléphone ([NN/g](https://www.nngroup.com/articles/applying-filters/), R). États : vide = dire pourquoi
et donner le geste suivant ([NN/g](https://www.nngroup.com/articles/empty-state-interface-design/),
[Carbon](https://carbondesignsystem.com/patterns/empty-states-pattern/) : distinguer « aucune donnée », « recherche sans
résultat », « erreur ») ; chargement : rien sous 1 s, squelette pour une page entière sous 10 s
([NN/g](https://www.nngroup.com/articles/skeleton-screens/)) (R).

**ETU-26 [U]** Téléphone : un tableau se **repense** ; colonne d'identité verrouillée si défilement latéral, défilement
rendu visible, rotation en dernier recours ([NN/g mobile tables](https://www.nngroup.com/articles/mobile-tables/), R).
Shopify bascule le tableau en liste avec un rôle par colonne (titre, secondaire, sur-titre, en ligne, libellé)
([s-table](https://shopify.dev/docs/api/app-home/latest/web-components/layout-and-structure/table.md), R). C'est le
meilleur modèle nommé trouvé.

### Fiche dense

**ETU-27 [U]** Enregistrement : [Primer « saving »](https://primer.style/product/ui-patterns/saving/) (R) : enregistrement
explicite pour les champs texte et groupes de cases, automatique pour interrupteurs, segments et menus à choix unique
non natifs ; en cas d'échec la saisie reste.
[Cloudscape inline edit](https://cloudscape.design/patterns/resource-management/edit/inline-edit/) (R) : icônes
confirmer / annuler dans la cellule ; la ligne modifiée ne disparaît pas sous le tri ou le filtre jusqu'au
rafraîchissement. **Contre-argument** : un bouton par champ ajoute un geste à chaque saisie au téléphone ;
l'automatique + « Annuler » est l'autre voie défendable.

**ETU-28 [U]** Erreurs : message à côté du champ, qui dit quoi faire, sans vider la saisie, jamais avant que la personne
ait eu le temps de taper ([NN/g](https://www.nngroup.com/articles/error-message-guidelines/),
[Baymard](https://baymard.com/blog/inline-form-validation)) ; en cas d'envoi, récapitulatif en haut avec liens vers les
champs, même libellé ([GOV.UK résumé](https://design-system.service.gov.uk/components/error-summary/),
[GOV.UK message](https://design-system.service.gov.uk/components/error-message/)) (R). Conforme à la règle maison du
08/09.

**ETU-29 [U]** Saisie : pas de texte d'exemple en guise de libellé, une colonne
([NN/g](https://www.nngroup.com/articles/web-form-design/)) ; pas de menu déroulant quand taper est plus rapide
([NN/g](https://www.nngroup.com/articles/drop-down-menus/)) ; accepter tout format non ambigu et annoncer un format
imposé (règles 2 et 13, Seckler, D). Onglets : activation manuelle si le panneau tarde
([APG tabs](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/)) ; fenêtre modale : focus piégé, Échap ferme, retour à
l'élément d'origine ([APG dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)) (R). **Contre-argument à la
colonne unique** : la règle vaut pour un formulaire rempli de haut en bas ; une fiche consultée par une équipe experte
peut aligner des paires courtes (NN/g l'admet pour des champs liés). Aucune étude trouvée sur les fiches denses
d'experts.

**ETU-30 [B]** Les 10 heuristiques ([NN/g](https://www.nngroup.com/articles/ten-usability-heuristics/), R) servent de
grille de relecture ; pour notre fiche, les trois qui mordent : n'afficher que l'utile (n° 8), reconnaître plutôt que se
souvenir (n° 6), raccourcis pour les habitués (n° 7). [Apple listes et tables](https://developer.apple.com/tutorials/data/design/human-interface-guidelines/lists-and-tables.json)
(R) : texte court par cellule, ligne sélectionnée mise en évidence durablement, tri au clic d'en-tête, alternance de
teinte pour les tables larges.

---

## Ce que cela implique pour la fiche puis la liste

**Fiche** — ordre : identité et gestes en un clic (appeler, WhatsApp), étape, responsable ; puis journal et note ; puis
les dix champs d'énergie ; le reste replié selon le type d'installation (ETU-2, 7 ; prod-usage §3). Étape et choix
courts enregistrés seuls avec « Annuler » ; texte libre explicite ou à la sortie du champ, jamais perdu (ETU-27). Aucun
champ bloquant à l'enregistrement courant (ETU-5, 6). Téléphone : une colonne, cibles 44 px (ETU-18, 29).

**Liste** — vue par défaut hors Froid et archivées, filtres actifs visibles, une colonne triée, ligne cliquable ouvrant
un panneau latéral, une seule action rapide par ligne, actions groupées dans une barre qui remplace la recherche, âge et
tentatives visibles, téléphone = liste à rôles (ETU-11, 13, 21, 22, 25, 26).

## Ce que TAQINOR devrait en retenir

| # | Proposition | Point | Constats | Contre-argument |
|---|---|---|---|---|
| 1 | Aucun nouveau champ obligatoire à la saisie courante ; les requis du devis sont réclamés au moment du devis, nommés | U | 5, 6, 8 | Des vides restent ; un moteur de devis peut en avoir besoin plus tôt. Preuve venant d'enquêtes, pas de CRM |
| 2 | Passer chaque champ au protocole de question avant de le montrer par défaut | F | 7 | Temps passé ; NN/g et l'auteur disent qu'un petit outil modifiable peut s'en tenir à des essais |
| 3 | Format libre pour téléphone, factures, surfaces (normaliser, ne pas refuser) | U | 3, 29 | Un nombre ambigu (mensuel ou bimestriel) exige au contraire une unité explicite |
| 4 | Liste : nouveaux prospects en tête avec leur âge en heures | F | 10, 11 | Grandeurs peu solides, jamais mesurées sur la vente ; aucun gain à promettre |
| 5 | Panneau latéral depuis la liste plutôt que modale ou aller-retour de page | U | 21 | Sur petit écran le panneau devient une page ; aucune étude chiffrée |
| 6 | Densité 40 px environ par défaut sur ordinateur, lignes plus hautes sur téléphone | B | 18, 23 | Une équipe experte peut préférer 32 px ; aucune mesure ne tranche |
| 7 | Couleur d'étape toujours accompagnée du libellé ; contraste 4,5:1 / 3:1 | B | 17 | Aucun trouvé (exigence normative) |
| 8 | Raccourcis : aucun à lettre seule pour un geste qui modifie ou masque | U | 19 | Les habitués gagnent avec des lettres seules ; 2.1.4 les permet si désactivables ou limités au focus |
| 9 | Quatre états dessinés : vide, sans résultat, chargement, erreur | U | 25 | Aucun trouvé (requêtes : empty states NN/g, Carbon) |
| 10 | Changer d'étape par menu en un clic, le glisser n'étant qu'un bonus | U | 20 | Aucun trouvé (exigence normative 2.5.7) |
| 11 | Ne citer dans l'ERP ni dans la maquette les chiffres « 80 % / 5 relances », « 100 fois », « 28 % » comme des faits | F | 1, 10, 12 | Aucun trouvé |

## Non lu, bloqué, à zoomer

- Bloqués ou injoignables : hbr.org (panne), PMC (reCAPTCHA), developer.salesforce.com (403), Décieux 2015 (certificat),
  atlassian.design, lukew.com, research.adobe.com, synapsesocial.com, une page NN/g « visual hierarchy » (DNS).
- Pages rendues vides (titre seul), sans valeur : Material 3 listes, Material 2 tables, Lightning Design System (2 pages),
  Cloudscape table. Ivey Business Journal fermé.
- **Sans source** : règle de hiérarchie typographique (« 3 tailles ») ; mouvement ; effet mesuré de la densité ; champs
  obligatoires en CRM ; fiches denses pour experts ; Expedia « 12 M$ » et HubSpot 40 000 pages (S).
- **Aucune capture d'écran regardée** : les références B sont des composants décrits en texte ; la comparaison visuelle
  par paires reste à faire.
- Round 2 utile : Speier & Venkatesh et Ahearne à la source ; recherche HCI / santé sur note libre contre champs ;
  captures des composants nommés.

## Pages dont le contenu a été obtenu (44)

D (3) : résumé MIT 2007, article CHI 2014, rapport Salesforce 7e (pages choisies). R (41) : W3C ×8 (WCAG 2.2, deux
pages « Understanding », APG grid, combobox, tabs, dialog, listbox) ; NN/g ×10 ; Baymard ×3 ; GOV.UK ×3 ; Carbon ×2 ;
Primer ×2 ; Shopify ×3 ; Apple ×2 ; Cloudscape ×1 ; UXmatters ; BIB ; BYU ; SmartCompany ; VentureBeat ; Ainora ;
annonce Salesforce.

## Compte par point

- F : 7 (ETU-7, 10, 11, 12, 13, 21, 22).
- U : 20 (ETU-1 à 6, 8, 9, 14, 15, 16, 18, 19, 20, 24 à 29).
- B : 3 (ETU-17, 23, 30). **La beauté est la zone mince.**

---

## Round 2 — 27/12/2026 (zoom)

**Cherché** : (1) beauté : esthétique-utilisabilité, première impression, hiérarchie, espacement, densité en px, états,
mouvement ; (2) relecture directe des chiffres du round 1 qui changent un écran ; (3) chargement, vide, hors-ligne,
enregistrement, annulation, conflits ; (4) tableaux et fiches sur téléphone ; (5) sources non vendeuses sur le rappel
et la saisie.

**Volume** : 18 recherches web (résumés d'outil : ils ne fondent rien seuls). Environ 60 pages **lues directement** :
texte brut téléchargé puis passages ciblés (pas toujours la page entière), plus quelques écrans **regardés** au
navigateur. 1 seul résumé WebFetch (WCAG), refait ensuite sur le texte brut.

**Sorti** : 20 constats ajoutés (ETU-31 à 50), une table de recontrôle, des corrections au round 1 (ETU-36, 42, 47 et
la table). **Thèmes nouveaux : environ 43 %** (compte maison : 9 nouveaux sur 21 traités — esthétique-utilisabilité,
mouvement, échelle typographique, espacement, couleurs d'état, annuler/confirmer, hors-ligne et perte de saisie,
conflits d'édition, rayures de tableau ; les 12 autres confirment ou précisent). La règle d'arrêt (≤ 5 %) n'est pas
atteinte.

Solidité : **D** = lu directement ; **V** = écran regardé ; **S** = extrait de recherche seulement ; **H** = hypothèse.

### Beauté

**ETU-31 [B] (D)** Effet esthétique-utilisabilité : ce qui a été mesuré est surtout une **perception avant usage**.
Kurosu et Kashimura (1995) : 26 variantes d'écran de distributeur, 252 participants
([NN/g](https://www.nngroup.com/articles/aesthetic-usability-effect/)), corrélation 0,59 entre beauté et facilité
perçue. Tractinsky l'a répliqué en Israël avec des corrélations très fortes
([CHI 1997](https://static.aminer.org/pdf/PDF/000/090/567/aesthetics_and_apparent_usability_empirically_assessing_cultural_and_methodological_issues.pdf),
[reprise des trois répliques](https://ceur-ws.org/Vol-976/tpaper2.pdf)). Limite donnée par NN/g : une belle interface
fait pardonner les petits défauts, pas les gros, et fausse les essais (les gens complimentent les couleurs).
Conséquence : un « c'est beau » devant la maquette ne valide pas l'écran ; faire exécuter des tâches.

**ETU-32 [B] (D)** Sur la performance réelle, les résultats divergent. Plus rapide avec le bel appareil chez 60
adolescents sur un téléphone simulé
([Sonderegger et Sauer 2010](https://sonar.ch/documents/302271/files/Sonderegger_Sauer2010.pdf)) ; le même article
rapporte deux études où le beau faisait **moins** bien et deux sans effet. Boutique en ligne, 80 participants : la
beauté n'a pas changé la facilité perçue, une mauvaise facilité a fait baisser la beauté perçue
([Google Research 2012](https://research.google/blog/is-beautiful-usable-what-is-the-influence-of-beauty-and-usability-on-reactions-to-a-product/)).
Sur deux semaines (60 utilisateurs de mobile), l'avantage du beau sur la facilité perçue **s'estompait**
([notice FOLIA 2012](https://folia.unifr.ch/unifr/documents/303010), résumé seul lu). Pour un outil ouvert toute la
journée : ne pas compter sur la beauté pour compenser un geste de trop. Aucune étude trouvée sur un logiciel de travail.

**ETU-33 [B] (D, passages)** Première impression : la complexité visuelle et la conformité à la mise en page attendue
pèsent sur le jugement dès 17 à 50 ms
([Tuch et al.](https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/38315.pdf)). Captures de
sites web, pas d'outils métier. L'article de Lindgaard 2006 lui-même n'a pas été lu (Nature en erreur 503) ; son
chiffre « 50 ms » n'est vu ici qu'à travers Tuch et NN/g.

**ETU-34 [B] (D)** La règle « 3 tailles », sans source au round 1, en a une :
[NN/g, hiérarchie visuelle](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/) conseille au plus 3
tailles (corps 14-16 px, sous-titre 18-22, titre jusqu'à 32), 2 couleurs principales et 2 secondaires, 3 niveaux de
contraste. [Ant Design](https://ant.design/docs/spec/font/) : base 14 px, interligne 22, 3 à 5 tailles par système.
[Apple](https://developer.apple.com/design/human-interface-guidelines/typography) : peu de polices, pas de graisses
fines ; Mac 13 pt par défaut (10 minimum), iPhone 17 pt (11 minimum). Conseils d'experts, aucune mesure.
*Contre-argument* : une fiche dense peut vouloir une 4e taille pour les libellés (12 px chez Primer, ci-dessous).

**ETU-35 [B] (D)** Espacement : [Carbon](https://carbondesignsystem.com/elements/spacing/overview/) publie une échelle
2, 4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96, 160 px (multiples de 2, 4, 8).

**ETU-36 [B]** Densité publiée. (Round 1 donnait 40 px « défaut » chez Carbon : la mention « défaut » n'a pas été
revue.)

| Système | Hauteurs / marges | Solidité |
|---|---|---|
| [Carbon](https://carbondesignsystem.com/components/data-table/style/) | lignes 24 / 32 / 40 / 48 / 64 px, en-tête à la même hauteur ; 64 pour deux lignes de texte | D + V |
| [Ant Design](https://ant.design/components/table/) | marge verticale de cellule 16 / 12 / 8 px (grand / moyen / petit), texte 14 px | D (jetons) |
| [Primer](https://primer.style/product/components/data-table/) | condensé / normal (défaut) / aéré ; exemple par défaut mesuré au navigateur : ligne ≈ 37 px, texte 12 px, marge 8 × 12 | D + V |
| Material | 52 px, en-tête 56 | S |
| Salesforce Lightning | modes « comfy » et « compact », aucun px trouvé | S |
| Fluent 2 | non lu (nom de domaine essayé introuvable) | — |

**ETU-37 [B] (D + V)** États de ligne : Carbon donne des jetons distincts au repos (texte secondaire), au survol (fond
et texte plein), au focus (contour), à la sélection (fond et icône pleine), à sélection + survol et à la rayure.
Lightning définit aussi survol et sélection
([page](https://www.lightningdesignsystem.com/2e1ef8501/p/86f13a-data-table), texte lu, écran non vu).

**ETU-38 [B] (V)** Écrans NOMMÉS réellement regardés le 27/12 :

| Écran | Ce qu'on y voit | Ambiance |
|---|---|---|
| [Primer DataTable, exemple « Default »](https://primer.style/product/components/data-table/) | carte à bord fin arrondi ; en-tête gris très clair, petit et semi-gras ; traits horizontaux, pas de rayures ; identifiant en gras, le reste normal ; dates relatives ; cellules vides laissées vides | calme, plat, lisible |
| [Carbon, tailles de ligne](https://cdn.carbondesignsystem.com/cxp-prod-payload-cms/datatable-usage-size.png) | cinq densités l'une sous l'autre ; en-tête plus sombre et gras ; à 24 px c'est serré mais lisible | dense, technique |
| [Carbon, sélection multiple](https://cdn.carbondesignsystem.com/cxp-prod-payload-cms/datatable-multi-select-1.png) | lignes cochées sur fond plus gris, case d'en-tête « partielle », un seul bouton plein bleu d'ajout | sobre, hiérarchisé |
| [Shopify IndexTable en largeur étroite](https://shopify.dev/docs/api/app-home/latest/patterns/compositions/index-table) | chaque ligne devient un bloc : case, vignette, nom en lien, pastille d'état en haut à droite, paires libellé / valeur ; recherche et bouton de tri au-dessus | aéré, tactile |
| [Shopify, modèle « Details »](https://shopify.dev/docs/api/app-home/latest/patterns/templates/details) | deux colonnes : formulaire (libellé au-dessus, aide dessous) et résumé + notes à droite avec crayon ; actions en haut à droite, suppression en rouge | structuré, aéré |
| [Primer Blankslate](https://primer.style/product/components/blankslate/) | icône, titre, une phrase, un seul bouton principal, centré | accueillant |

Non vus : Material (rendu sans script vide), Lightning (capture grisée), tableaux Ant (non rendus), Fluent.
*Contre-argument pour la fiche* : le modèle Shopify est aéré (4 champs à l'écran) ; avec une vingtaine de champs utiles
il faut des paires ou une densité plus forte.

**ETU-39 [B] (D)** Mouvement, sans source au round 1 :
[Carbon](https://carbondesignsystem.com/elements/motion/overview/) : 70, 110, 150, 240, 400, 700 ms, et un style
« productif » discret pour les tâches. [NN/g](https://www.nngroup.com/articles/animation-duration/) : environ 100 ms
pour un retour simple, 200-300 pour un panneau ou une fenêtre, sortie plus courte que l'entrée, 500 ms devient pénible.
[Apple](https://developer.apple.com/design/human-interface-guidelines/motion) : éviter d'animer les gestes fréquents,
rendre le mouvement facultatif. WCAG [2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)
(niveau AAA) : l'animation déclenchée par un geste doit pouvoir être coupée (en CSS : `prefers-reduced-motion`).

### États, enregistrement, annulation

**ETU-40 [U] (D)** Les seuils 0,1 / 1 / 10 s : [NN/g](https://www.nngroup.com/articles/response-times-3-important-limits/)
les rattache à Miller 1968 et Card et al. 1991. Originaux non lus. Utile : sélection ou tri rendu sous 0,1 s.

**ETU-41 [U] (D)** Chargement : [NN/g](https://www.nngroup.com/articles/skeleton-screens/) : rien sous 1 s ; 2-10 s,
squelette pour une page entière, indicateur pour un seul module ; au-delà de 10 s, barre de progression.
[Primer](https://primer.style/product/ui-patterns/loading/) : rien sous 1 s, indéterminé 1-3 s, déterminé si possible
3-10 s, tâche de fond au-delà. Les deux concordent sur l'essentiel.

**ETU-42 [U] (D)** [Primer, enregistrement](https://primer.style/product/ui-patterns/saving/) : **explicite** pour texte,
groupes de cases, **boutons radio, listes `select` natives** et multi-choix ; automatique pour les interrupteurs ; ne pas
mélanger les deux dans un même formulaire ; en cas d'échec la saisie reste. Motif donné : au clavier, parcourir les
options appliquerait un choix non voulu. **Cela contredit en partie la proposition de fiche du round 1** (étape et
choix courts enregistrés seuls) : le faire avec un menu d'actions ou des boutons, pas un `select` natif, et avec
« Annuler ». *Contre-argument* : un bouton par champ coûte un geste à chaque appel.

**ETU-43 [U] (D)** Annuler plutôt que confirmer : [NN/g](https://www.nngroup.com/articles/confirmation-dialog/) :
pas de dialogue pour un geste courant ; le réserver à l'irréversible, en nommant ce qui est touché ; offrir
l'annulation ([heuristique 3](https://www.nngroup.com/articles/user-control-and-freedom/)).
[Apple](https://developer.apple.com/design/human-interface-guidelines/undo-and-redo) : dire ce qui sera annulé et
montrer le résultat. Produit observé : Gmail propose 5, 10, 20 ou 30 s
([aide](https://support.google.com/mail/answer/2819488?hl=en)). Aucune durée idéale sourcée.

**ETU-44 [U] (D)** Saisie non enregistrée : prévenir en quittant, **seulement** s'il y a des changements
([Cloudscape](https://cloudscape.design/patterns/general/unsaved-changes/)).

**ETU-45 [U] (D)** Hors-ligne : [web.dev, 2016](https://web.dev/articles/offline-ux-design-guidelines) : décider
combien de temps attendre, ce qu'on peut faire pendant et après l'échec, le dire en clair, ne désactiver que ce qui
exige le réseau. Source ancienne.

**ETU-46 [U] (H)** Conflit d'édition entre deux personnes : **aucune recommandation de système de design trouvée**
(requête « autosave edit conflict … optimistic locking UX guideline design system ») ; des billets techniques seulement
(S : refuser, prévenir, garder la saisie). Hypothèse à décider : deux commerciales peuvent ouvrir la même fiche.

### Téléphone

**ETU-47 [U] (D)** [NN/g, tableaux mobiles](https://www.nngroup.com/articles/mobile-tables/) : colonnes lisibles sans
zoom, en-tête et colonne de gauche figés, défilement latéral signalé, rotation en dernier recours, laisser choisir les
données, accordéons par groupe. Feuille basse : non modale pour consulter en gardant le contexte, fermeture par Retour
et bouton visible ([NN/g](https://www.nngroup.com/articles/bottom-sheet/),
[Apple](https://developer.apple.com/design/human-interface-guidelines/sheets)). Le motif « ligne devient bloc » est vu
chez Shopify (ETU-38). *Contre-argument* : le bloc montre environ 3 fiches par écran ; pour chercher, une ligne sur
deux niveaux en montre plus. Aucune étude trouvée qui tranche.

**ETU-48 [B] (D, résumé et articles)** Densité et rayures : 590 participants, plus de 14 000 essais : marges plus
petites et en-têtes figés = plus rapide ; rayures et traits pas plus rapides mais préférés
([Adobe Research](https://research.adobe.com/publication/web-table-formatting-affects-readability-on-mobile-devices/)).
**Attention** : ce site figurait au round 1 parmi les « bloqués ou injoignables » ; redemandé ici une fois, sans aucun
contournement, il a répondu 200 — à l'orchestrateur de dire si la source compte. A List Apart : première étude sans
différence significative ([2008](https://alistapart.com/article/zebrastripingdoesithelp/)), seconde (2 276 sessions
retenues) meilleure exactitude sur 3 questions sur 8
([suite](https://alistapart.com/article/zebrastripingmoredataforthecase/)).

### Sources non vendeuses et fiches d'experts

**ETU-49 [F]** Vitesse de rappel : **aucune étude académique causale trouvée** ; les deux études connues (ETU-10, 11)
sont liées à InsideSales. Requêtes : « lead response time speed study peer-reviewed journal … » ; « journal article
response time to internet sales inquiries field experiment … » ; « SSRN OR arXiv callback speed lead conversion …
causal ». Aucune requête dédiée aux associations professionnelles.

**ETU-50 [U]** Temps de saisie CRM mesuré par des universitaires : **rien trouvé** (« academic study data entry mobile
CRM sales representatives … »). Fiches denses contre aérées pour des experts : **aucune étude contrôlée** trouvée
(« study expert users dense information display versus sparse … ») ; opinions de praticiens seulement (S).

### Recontrôle par lecture directe

| Point du round 1 | Verdict |
|---|---|
| Règles de formulaire, gain 18-33 %, N = 65 | **Confirmé** ([PDF](https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/42513.pdf)) : 113→85 s, 105→70 s, 104→85 s ; le troisième (−18 %) non significatif (p < 0,111). Âge moyen 27,5 ans |
| 2.5.8 : 24 × 24 px AA | **Confirmé, complété** : exceptions (espacement : des cercles de 24 px qui ne se touchent pas ; équivalent sur la page ; cible dans une phrase ; contrôle du navigateur ; essentiel). 2.5.5 : 44 × 44 AAA confirmé |
| Apple 28 pt Mac / 44 pt iPhone | **Confirmé** ; minimum Mac 20 × 20 (ajout), iPhone 28 |
| Material | **Ajouté** : 48 × 48 dp, 8 dp d'écart ([aide Android](https://support.google.com/accessibility/android/answer/7101858?hl=en)) |
| 2.1.4 raccourcis à un caractère (niveau A) | **Confirmé** : désactivable, ou remappable avec une touche comme Ctrl/Alt, ou actif seulement au focus |
| Contraste 4,5:1 / 3:1 (grand) / 3:1 (1.4.11) | **Confirmé** |
| 1.4.10, exception des tableaux « à vérifier » | **Confirmé** : la note 2 cite les tableaux de données, pas les cellules une à une |
| 2.4.11 focus pas masqué | **Confirmé** (« pas entièrement » masqué) |
| NN/g tableaux | **Confirmé** : identifiant lisible en 1re colonne, filtres actifs visibles, en-tête et 1re colonne figés, panneau non modal ; **précision** : édition dans la ligne seulement si le tableau est étroit ; 1 ou 2 actions dans la ligne |
| NN/g article « edit in place » séparé | **Non relisible** (404 à l'adresse essayée) |
| Filtres NN/g | **Confirmé** : immédiat si le résultat tombe sous 1 s et en exploration ; par lot sur téléphone |
| États vides | **Confirmé** : NN/g (dire l'état, apprendre, proposer le geste) ; Carbon (pas de donnée, action de l'utilisateur, erreur) |
| Champs obligatoires | Voir ci-dessous |
| Baymard 11,3 champs contre 8 | **Confirmé** (paiement en ligne) |

**Contradiction sur les champs obligatoires, textes relus** (reformulés) :
- [NN/g 2019](https://www.nngroup.com/articles/required-fields/) : marquer **chaque** champ requis (astérisque de
  préférence) ; une consigne « tous requis » en tête n'est pas lue ; marquer le facultatif est un plus.
- [GOV.UK](https://design-system.service.gov.uk/patterns/question-pages/) : « Never mark mandatory fields with
  asterisks » ; écrire « (optional) » sur le facultatif.
- [Baymard 2018](https://baymard.com/blog/required-optional-form-fields) : marquer les deux ; 32 % des testeurs ont
  eu une erreur quand seuls les facultatifs étaient marqués. **Portée que le round 1 omettait** : paiements en ligne et
  longues créations de compte ; les formulaires courts sont bien moins touchés.
- Les trois conseils visent des formulaires à remplir puis envoyer ; aucun une fiche rouverte chaque jour.

### Ce que ce round ajoute aux propositions (ou corrige)

| # | Proposition | Point | Constats | Contre-argument |
|---|---|---|---|---|
| 12 | Liste : une densité normale (≈ 40 px) et une compacte (≈ 32 px), en-tête figé | B | 36, 48 | Un réglage de plus pour deux personnes ; aucune mesure du gain d'un choix |
| 13 | Au plus 3 tailles de texte, une seule échelle d'espacement, identifiant seul en gras | B | 34, 35, 38 | Une 4e taille peut aider les libellés |
| 14 | États repos / survol / focus / sélection dessinés séparément | B | 37 | Aucun trouvé (pages d'états Carbon et Lightning lues) |
| 15 | Mouvement : 100-240 ms, rien sur les gestes répétés, coupé si `prefers-reduced-motion` | B | 39 | Aucun trouvé (Carbon, NN/g, Apple concordent) |
| 16 | Étape par menu ou boutons (pas un `select` natif) si enregistrée seule, avec « Annuler » | U | 42, 43 | Tout explicite est plus simple à expliquer |
| 17 | Pas de « Êtes-vous sûr ? » sur un geste réversible | U | 43 | Un geste qui envoie un message au client n'est pas réversible |
| 18 | Garder la saisie en cas d'échec réseau et le dire | U | 42, 45 | Une file hors-ligne complète est un chantier à part |
| 19 | Juger la maquette par tâches chronométrées, pas par préférence | U | 31, 32 | Deux utilisatrices : mesure faible mais directe |

### Non lu, bloqué
- Refus rencontrés ce round, laissés tels quels : core.ac.uk (403, étude longitudinale complète),
  dspace.library.uvic.ca (403), nature.com (503). Introuvables ou injoignables : uxpajournal (404), sap.com (404),
  prior.sigchi.org, docs.mendix.com, fluent2.microsoft.design. Des sites refusés au round 1, seul Adobe a été redemandé
  (voir ETU-48).
- Non revu : APG (grid, combobox, tabs, dialog), récapitulatif d'erreurs GOV.UK, listes Shopify / Primer du round 1,
  Speier & Venkatesh, Ahearne.

### Compte du round 2
- F : 1 (ETU-49). U : 9 (ETU-40 à 47, 50). B : 10 (ETU-31 à 39, 48).
- Total des deux rounds : F 8, U 29, B 13.
