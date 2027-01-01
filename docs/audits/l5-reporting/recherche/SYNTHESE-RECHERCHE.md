# Synthèse de la recherche — L5 Reporting (01/01/2027)

## 1. À lire d'abord

- **Ce que c'est.** Ce que la recherche établit pour refaire le module Reporting (tableaux de bord, analyses, exports), sur des
  pages réellement ouvertes, puis rouvertes par des agents neufs.
- **Ce qui a changé.** L'ancienne synthèse (`../SYNTHESE.md`) ne reposait que sur des extraits de moteur de recherche. Ici, une
  exigence ne tient que sur un point relu. Ce fichier remplace son tableau des exigences (§ 6).
- **Volume.** 25 fichiers de recherche. Pages essayées / lues, additionnées depuis l'en-tête de chaque fichier : tour 1 bis
  732 / 541 ; tour 2 326 / 243 ; **total 1 058 essayées, 784 lues**. Une même adresse peut être comptée dans deux fichiers.
- **Contre-vérification** (`CONTRE-VERIFICATION.md`, § 1) : 1 031 points rouverts : 865 CONFIRME, 143 PARTIEL, 16 FAUX,
  2 ILLISIBLE, 5 SANS-SOURCE.
- **Cinq constats qui comptent le plus**
  1. Ce que les patrons regardent le plus souvent : ventes, trésorerie, compte en banque ; la rentabilité moins souvent
     (Q3-D1 C, Q3-D2 C : sondage de l'éditeur Xero, 427 répondants, Afrique du Sud, début 2026 ; pas des patrons marocains). Regarder ne suffit pas à agir (Q3-D6 C).
  2. Deux totaux qui ne concordent pas : au moins 10 plaignants en anglais et plus de 10 demandeurs, surtout en français. La cause est
     souvent une définition différente, pas une erreur (Z2-P19 C).
  3. La plainte la plus forte vise la refonte imposée : plus de 30 comptes, 3 fils, 2 produits (R4-P17 C, R8-31 C).
  4. Aucun texte marocain lu n'impose un format d'export. Deux cabinets marocains demandent surtout des pièces
     (R10-32 C, R10-33 C). Le besoin de notre comptable reste à lui demander.
  5. Aucune étude lue ne fixe un nombre maximal de chiffres par écran, et aucune ne mesure l'effet d'une comparaison.
- **Limites.** L'outil de lecture résume les pages avec un petit modèle. **Aucune image n'a été vue** : l'aspect des écrans reste à
  juger à l'œil. Aucune voix d'utilisateur marocaine, algérienne ou tunisienne sur les rapports. Le Code général des impôts a été lu
  sur une copie, pas sur le site des impôts ; la loi de finances 2027 n'a pas été lue.
- **Règle de lecture.** « Z2-P19 C » = fichier T2-Z2, point P19, CONFIRME. « P » = PARTIEL, réserve écrite. R = tour 1,
  Z = zoom du tour 1, Q = tour 2.

## 2. Notre usage aujourd'hui

Lu dans le code (`../inventaire.md`, `../inventaire/I3-trois-taches.md`). Aucun écran ouvert, aucun temps chronométré.

| tâche | coût compté | ce qui manque |
|---|---|---|
| Le matin : « où en est l'affaire ? » | 5 écrans dans 3 applications, environ 11 clics, 3 dates à saisir, au moins 28 appels au serveur | une seule page ; « devis envoyés et signés du mois » pour la société ; les mêmes mots avec le même sens |
| Une commerciale vérifie ses chiffres | mois courant : 1 écran, 2 clics | le mois dernier, une période au choix, la cible en clair ; aucun chiffre à elle sur son accueil au téléphone |
| L'export pour le comptable | 6 à 7 clics pour le journal, 3 pour la balance âgée | aucun export des encaissements ; « Exporter Excel » des factures sans aucun montant ; balance âgée sans date d'arrêté |

Défauts de sens déjà trouvés chez nous : l'encaissé est rangé au mois d'émission de la facture, et non au mois du paiement ; la valeur
d'un lead gagné prend le dernier devis, même brouillon ; les montants se trient comme du texte ; un échec peut s'afficher « 0 ».
Sur 41 chiffres comparés à Ventes : 4 égaux par construction, 5 par définition, 28 divergents, 4 sans équivalent.
**Notre code passe avant le web** : une exigence fondée sur un défaut constaté chez nous tient même sans preuve extérieure.

## 3. Tour par tour

### Tour 1 bis : 17 fichiers relus à la source

Il a transformé des extraits en pages lues, et corrigé beaucoup de phrases. Ce qui est apparu de NEUF :

- **Fonctions** : un même tableau pour tous, borné aux droits de chacun (Frappe, R9-N1 C) ; une tuile « Ventes » et un compte de
  résultat qui ne comptent pas les mêmes pièces (Z2-P13 C) ; l'envoi calculé avec les droits d'une autre personne (Z7-P63 P).
- **Facilité** : la disposition qui change avec la largeur de la fenêtre (R4-P46 C) ; la variation affichée à 0 % quand il n'y a pas
  de base (Z3-N2 C).
- **Beauté** : des valeurs exactes de conception (Z6) et leurs désaccords ; une page de référence retirée (Shopify Polaris).

### Tour 2 : 8 zooms, chacun sur une zone maigre ou contradictoire

| zoom | zone attaquée | ce qui est neuf |
|---|---|---|
| Q1 Odoo et Pipedrive | fonctions survolées | le courriel Odoo calculé avec les droits du destinataire ; les filtres par défaut de Pipedrive, différents d'un rapport à l'autre |
| Q2 Jobber et logiciels solaires | métier absent | kW vendus par mois ; durées entre deux étapes ; page vide chaque 1er janvier (JobNimbus) |
| Q3 chiffres regardés | études sans contexte marocain | 184 PME marocaines : chiffre d'affaires, production, trésorerie |
| Q4 preuves mesurées | consignes sans mesure | tableau contre graphique mesuré ; plusieurs phrases du tour 1 ramenées à ce que les études testent |
| Q5 téléphone et formats | formats marocains inconnus | dates, décimales et monnaie pour le Maroc ; désaccord sur le séparateur de milliers |
| Q6 écrans à voir | beauté presque vide | 15 écrans nommés avec adresse ; mode sombre ; tailles de carte |
| Q7 voix de ceux qui reçoivent | comptables et vendeurs muets | le fichier à retravailler à la main ; le total des ventes au téléphone ; vendeurs : toujours rien |
| Q8 textes marocains | règles lues chez des vendeurs | Code de commerce et décret lus sur un site officiel ; retenue à la source de TVA ; le reste sur copies |

### Qu'est-ce qui a arrêté la recherche ?

La méthode (L5, § 3 bis) arrête quand il y a 5 % ou moins de thèmes nouveaux sur les trois axes, deux tours de suite, ou au plafond
écrit. **C'est le plafond écrit qui a arrêté (deux tours, budget de recherches par fichier), pas l'épuisement du sujet.** Aucun
fichier n'a calculé le pourcentage de thèmes nouveaux ; il n'est donc pas donné.

- **Fonctions** : pas épuisé. Le tour 2 apporte encore des thèmes (durées par étape, kW vendus, retenue de TVA).
- **Facilité** : proche de l'épuisement. Le tour 2 précise ou corrige surtout des thèmes connus.
- **Beauté** : pas épuisé. Le tour 2 apporte le mode sombre, les tailles de carte et les hauteurs, et rien n'a été vu en image.

## 4. Par axe

### 4.1 Fonctions

#### Ce que font les meilleurs

**Odoo** (documentation 19.0 : https://www.odoo.com/documentation/19.0/applications/productivity/dashboards.html)
- À garder : cliquer un chiffre ou un point ouvre le détail (Q1-O3 C) ; dans les rapports comptables, une ligne se déplie jusqu'à la
  facture ou au paiement (Q1-O9 C) ; tout lecteur peut filtrer, seul un éditeur règle les filtres (Q1-O6 C) ; chaque courriel
  d'indicateurs est calculé avec les droits du destinataire (Q1-O23 C).
- À éviter : comparer deux périodes en dupliquant la liste (Q1-O7 C) ; perdre ses réglages à chaque montée de version (Q1-O2 C) ; un
  tableau personnel dont les filtres ne se modifient plus (Q1-O19 C).

**Pipedrive** (https://support.pipedrive.com/en/article/insights-dashboards)
- À garder : la liste des affaires sous le graphique (Q1-P10 C) ; cliquer un objectif montre les affaires comptées (Q1-P12 C) ;
  seulement deux filtres par tableau, période et utilisateur (Q1-P13 C) ; au téléphone on filtre et on touche pour le détail (Q1-P27 C).
- À éviter : une période par défaut posée sur l'année de CRÉATION (Q1-P5 C, Q1-P6 C) : une affaire créée avant l'année en cours disparaît ; une
  période par défaut différente selon le rapport (Q1-P9 C) ; un filtre de tableau qui n'agit que sur certains rapports (Q1-P14 C) ;
  un lien public lisible sans compte (Q1-P24 C).

**Jobber** (artisans et équipes de terrain : https://help.getjobber.com/en/articles/insights-dashboard)
- À garder : définitions écrites (Q2-7 C, Q2-9 C) ; les 3 plus gros débiteurs et les factures échéant dans les 7 jours (Q2-8 C) ;
  créances échues par tranche avec le téléphone du client (R2-N2 C) ; exporter « toutes les colonnes » ou « celles à l'écran »
  (Q2-3 C) ; un droit « coût des chantiers » séparé du droit « voir les prix » (Q2-27 C).
- À éviter : des fenêtres de 7, 30 et 90 jours sur la même page (Q2-11 P : l'écart est réel, la liste complète des fenêtres est à
  relire) ; des totaux du haut qui ne suivent pas la date choisie (Q2-17 C).

**Logiciels d'installateurs solaires**
- Solo (https://help.gosolo.io/administration-how-to-build-a-report). À garder : kWc vendus = somme de la puissance des projets
  vendus (Q2-30 C) ; deux durées distinctes (Q2-31 C) ; chantiers d'essai exclus des rapports (Q2-34 C). À éviter : « vendu »
  n'est pas défini sur la page (Q2-30 C).
- JobNimbus (https://support.jobnimbus.com/how-do-i-understand-the-insights-business-overview). À garder : jours moyens par étape, le
  chiffre ouvre les chantiers concernés (Q2-45 C) ; marge prévue contre marge réelle (Q2-48 C). À éviter : vue bloquée sur l'année
  civile, vide chaque 1er janvier (Q2-43 C) ; durée reconstituée quand une étape est sautée (Q2-46 C).
- Enerflo (https://help.enerflo.io/en/articles/12718307-report-is-not-exporting). À garder : une vue enregistrée et partagée (Q2-35 C). À éviter :
  export coupé vers 1 300 à 1 500 lignes (Q2-36 C).
- Sunvoy (éditeur intéressé : https://sunvoy.com/blog/solar-crm-reports) : « rendez-vous pris » serait le rapport le plus regardé, mais c'est
  l'habitude d'un seul installateur racontée par l'éditeur (Q2-39 P). Anecdote.

#### Quels chiffres les patrons regardent, et s'ils agissent

| étude | échantillon | ce qu'elle dit | à savoir |
|---|---|---|---|
| Xero et KLA (Q3-D1 C, Q3-D2 C) | 427 petites entreprises, Afrique du Sud, 01-02/2026 | chaque jour ou semaine : 67 % les ventes, 66 % la trésorerie, 63 % le compte en banque, 52 % la rentabilité | éditeur intéressé ; panel en ligne ; jusqu'à 200 salariés |
| Revue CCA (Q3-D7 C, Q3-D9 C, Q3-D12 C) | 184 PME marocaines, 3 régions, publié en 2023 | tableaux utilisés chaque mois par 68 %, seulement 10 % chaque jour ; dans l'ordre : chiffre d'affaires, production, trésorerie ; plus de 90 % ne veulent pas d'information trop détaillée | échantillon de commodité |
| Même étude (Q3-D13 P) | les mêmes | 62,5 % disent recourir souvent à l'intuition | le reste : de temps en temps |
| Banque de France (Q3-D6 C, R3-Q2 C) | 1 300 très petites entreprises, 07/02/2025 | compte regardé presque chaque jour, sans action corrective systématique ; cause dite : outils inadaptés, comptabilité externalisée | premiers enseignements |
| DGE, France (R3-Q5 C) | 888 questionnaires, publié en 03/2020 | 80 % ont au moins un outil de suivi, le plus souvent fait maison sous Excel | étude ancienne |
| QuickBooks (R3-P9 C) | 2 487 petites entreprises, 2025 | 56 % ont des factures impayées, 17,5 K$ en moyenne | éditeur intéressé |
| Inforisk, presse (Q3-D16 C) | 25 392 entreprises marocaines, 85 % de TPE, 2024 | délais des TPE passés de 199 à 167 jours | la nature du délai n'est pas dite |

**Inconnu** : quel chiffre déclenche quelle action ; ce que regarde un installateur solaire marocain. Aucune étude lue ne le mesure.

#### Maroc : ce qui a été lu, et où

- **Sur un site officiel du ministère de la Justice** (adala.justice.gov.ma), CONFIRME : facture émise au plus tard
  le dernier jour du mois de la livraison ou des travaux (Q8-45 C) ; conservation des correspondances 10 ans (Q8-17 C) ; déclaration trimestrielle des délais de
  paiement (Q8-47 C) ; ces règles de délai ne visent pas une entreprise à 2 MDH de chiffre d'affaires hors taxe ou moins (Q8-43 C). Le détail joint ne liste que les factures hors délai (Q8-48 P).
- **Sur une copie du Code général des impôts 2026** hébergée par casainvest.ma (organisme public régional), donc **à confirmer par un
  professionnel** : mode et références du paiement sur la facture (Q8-5 P) ; TVA due à l'encaissement, sauf option (Q8-23 P, Q8-24 P) ;
  retenue de TVA par certains clients (Q8-38 P, Q8-39 P). Selon ces textes, l'argent reçu peut être inférieur au TTC (notre
  déduction) : l'export des encaissements doit pouvoir le montrer.
- Loi 9-88 lue sur une copie non officielle : **à confirmer par un professionnel**.
- **Loi de finances 2027 : non lue.** La presse annonce une attestation fiscale ramenée à 90 jours et la facture électronique
  d'abord volontaire (Q8-38 P, Q8-35 P). À vérifier au Bulletin officiel.

#### Ce que nous faisons, l'écart, la proposition

| sujet | nous | écart | proposition |
|---|---|---|---|
| Le matin | 5 écrans, environ 11 clics | QuickBooks, Xero et Jobber ont un accueil qui mêle chiffres et choses à traiter (Z1-1 C, Z1-10 P, Z1-23 C) | RPT-F1, F24 |
| Du chiffre à la liste | presque jamais, ou liste d'un autre ensemble | 6 documentations d'éditeurs le font | RPT-F2 |
| Même mot, même calcul | 28 divergences sur 41 | les éditeurs expliquent leurs écarts par une page d'aide (Z2-P19 C) ; nous pouvons les supprimer | RPT-F3 à F6 |
| Comptable | pas d'encaissements exportés | Axonaut exporte ventes et paiements avec justificatifs en ZIP (R1-52 C) | RPT-F7, F8, F9, F27 |
| Ses chiffres | mois courant seulement | objectif par personne, clic sur les affaires comptées | RPT-F10 |
| Métier solaire | ni kWc signés ni délai de pose | un seul éditeur définit kW vendus et durées | RPT-F17 |

### 4.2 Facilité

#### Ce qui est MESURÉ

| question | étude | résultat | limite |
|---|---|---|---|
| Tableau ou graphique ? | bilan de 24 études, 1988 (Q4-Q17 C) | barres légèrement meilleures que le tableau | résumé seul |
| idem | Speier et autres, 2003 (Q4-Q11 C, Q4-Q12 C) | sans interruption : tableau plus juste pour un classement avec calculs, graphique plus juste pour une lecture d'ensemble | l'écart de chaque case prise seule n'est pas testé |
| idem | 180 personnes (Q4-Q13 C) | barres, tableau et camembert nettement plus justes que la courbe ; le tableau est préféré | 5 à 34 points ; tâche de lecture de valeurs |
| idem | Frontiers 2013 (Q4-Q16 C, R7-P13 C) | le tableau fait aussi bien ou mieux en justesse ; le graphique est plus rapide mais moins souple | une seule étude |
| Combien d'éléments ? | 141 puis 360 personnes, États-Unis (Q4-Q1 C, Q4-Q2 C) | la justesse baisse régulièrement de 2 à 70 petites courbes, sans seuil d'effondrement | courbes d'un réseau électrique, pas des cartes de chiffres |
| Grouper ? | 183 étudiants (Q4-Q4 C) | le rangement change les notes données | mesure l'indulgence, pas la justesse |
| Attention des dirigeants | 3 225 dirigeants (R3-P19 C) | la majorité : deux ou trois indicateurs, ou les 20 % du haut, prennent l'essentiel de l'attention | une seule source ; toutes tailles d'entreprise |
| Tableau au téléphone | 590 participants, plus de 14 000 essais (Z4-27 C) | en-têtes figés et marges réduites accélèrent ; rayures non, mais préférées | étude de l'éditeur Adobe |
| idem | 11 participants (Z4-28 C) | première colonne figée nettement mieux | très petit échantillon |
| Téléphone ou ordinateur ? | 276 participants (Z4-35 C) | pas de différence pratique de compréhension | texte, pas des chiffres |
| Attente | 134 personnes, 2024 (Q4-Q28 C) | une silhouette animée de la page raccourcit l'attente ressentie | mémoire de master |

#### Ce qui est CONSIGNE ou NORME, sans mesure propre

- **Norme** : texte à 4,5:1 (R7-P24a C), éléments graphiques à 3:1 (R7-P24b C), cible tactile d'au moins 24 × 24 px (Z4-31 C),
  information jamais portée par la couleur seule (R7-P24c C).
- **Consigne** : zone tactile de 48 × 48 dp, écart de 8 dp (Android, Q5-A1 C) ; 1 cm (NN/g, Q5-A2 C) ; mesure d'origine : 9,2 et
  9,6 mm (Q5-A3 C) ; visuels importants en haut, pas côte à côte sauf les cartes (Power BI, Z4-36 C, Z4-37 C) ; défilement
  horizontal plutôt acceptable pour un grand tableau si l'on voit qu'il reste du contenu (Z4-26 C).
- **Avis** : un état vide muet fait douter que le système marche (R7-P30 C).

#### Ce que nous faisons, l'écart, la proposition

| sujet | nous | écart | proposition |
|---|---|---|---|
| Période | absente de six écrans ; « sur cette période » sans dates | Odoo : un filtre en haut, utilisable par tout lecteur (R1-3 C) | RPT-S2, S15 |
| Échec de chargement | « 0 » ou liste vide | GitLab : un message clair au lieu d'un graphique blanc (R8-25 C) | RPT-S3, S4 |
| Comparaison | calculée, pas affichée, et fausse sur un mois entamé | Google et Looker Studio laissent le choix de la référence (Z3-P10 C, Z3-P11 C) | RPT-F12, S9 |
| Téléphone | pas d'impayé ni de chiffres personnels | des utilisateurs veulent le total dès l'ouverture (Q7-C1 C) | RPT-S5, F23 |
| Refonte | à venir | le risque le mieux prouvé de tout le dossier | RPT-S13, S14 |

### 4.3 Beauté

**Aucune de ces images n'a été vue.** Un humain doit ouvrir ces adresses avant de s'en inspirer.

| produit | écran | adresse | ce que dit le texte de la page | statut |
|---|---|---|---|---|
| Mercury (société de technologie financière, pas une banque assurée) | Insights | https://mercury.com/insights ; démo https://demo.mercury.com/dashboard | graphique et tableau filtrés ensemble | Q6-R1 C ; la démo ne rend que son titre |
| Mercury | accueil, image chez un tiers | https://www.saasframe.io/examples/mercury-dashboard-2 | cartes blanches à filets fins, courbe sur 30 jours | R8-16 C |
| Plausible | tableau unique | https://plausible.io/plausible.io | pas de sous-menus (R8-12 C) | Q6-R2 P : la démo n'a rendu aucun tableau |
| shadcn (bibliothèque) | 4 cartes | https://ui.shadcn.com/examples/dashboard | titre, valeur, variation, phrase, pied | Q6-R3 C |
| Tremor (bibliothèque) | cartes de chiffre | https://blocks.tremor.so/blocks/kpi-cards | 1, 2 puis 3 colonnes | Q6-R4 C |
| Qonto | tableau de bord | https://qonto.com/fr/accounting/dashboard | solde disponible ; mode sombre | Q6-R5 C, dans la légende cachée de l'image |
| Pennylane | tableaux de gestion | https://www.pennylane.com/fr/blog/produit/tableaux-de-bord-gestion | trésorerie, chiffre d'affaires, encours clients | Q6-R6 C |
| Ramp | budgets | https://support.ramp.com/budgets-overview-and-setup | budget, réel, engagé, utilisation du mois | Q6-R7 C |
| Xero | accueil | https://www.xero.com/my/accounting-software/dashboard/ | entrées et sorties projetées à 30 et 90 jours | Q6-R8 C |
| Vercel | statistiques | https://vercel.com/docs/analytics | export jusqu'à 250 lignes | Q6-R9 C |
| Linear | Insights | https://linear.app/docs/insights | le graphique met en valeur la ligne du tableau dessous | Q6-R10 C |
| PostHog | tableaux de bord | https://posthog.com/docs/product-analytics/dashboards | les blocs s'empilent en une colonne sur petit écran | Q6-R11 C |
| GitHub | trafic d'un dépôt | https://docs.github.com/en/repositories/viewing-activity-and-data-for-your-repository/viewing-traffic-to-a-repository | survol d'un jour, mise à jour chaque heure | Q6-R12 C |
| cal.com | chiffres publics | https://cal.com/open | mis à jour chaque heure | Q6-R13 C ; aucune valeur rendue |
| Metabase | galerie | https://www.metabase.com/examples | exemples d'utilisateurs réels | Q6-R14 C |
| Stripe | relevé de solde | https://docs.stripe.com/reports/balance.md | solde, mouvements, virements ; export de chaque section | Q6-R15 C : documentation, pas l'écran |
| Shopify | vue d'ensemble | https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports/overview-dashboard | cartes groupées en sections nommées | R8-50 C |
| **Contre-exemple** : Xero | nouvel accueil | https://productideas.xero.com/forums/966063-new-homepage/suggestions/50098983-homepage-simplify-layout | « far too busy », graphiques trop grands | R8-28 C ; 808 votes affichés |

#### Valeurs lues, désaccords côte à côte (non tranchés)

| sujet | valeurs |
|---|---|
| Séries au plus par graphique | 4, comme objectif (Analysis Function, Z6-L83 P) ; 5 couleurs (ONS, Z6-L81 C) ; 5-6 (Atlassian, Z6-L82 C) ; 6 courbes (PatternFly, Z6-L85 C) ; 7 (Perforce, Z6-L86 C) ; 14 couleurs prévues (Carbon, Z6-L87 C) |
| Texte des axes | 12 px (PatternFly, Z6-L68 C ; Perforce, Z6-L69 C) contre 14 px au moins (ONS, Z6-L64 C) |
| Légende | à éviter (Analysis Function, Z6-P21 C) ; en haut à gauche (ONS, Z6-L122 C) ; en bas (Carbon, Z6-L123 C) ; à droite ou dessous (PatternFly, Z6-L124 C) |
| Lignes rayées | aident (Carbon) contre à éviter (Analysis Function) (Z6-L147 C) ; l'étude Adobe : pas de gain de vitesse, mais préférées (Z4-27 C) |
| Lignes de repère | 6 à 10 au bureau (Z6-L116 C), 3 à 6 au téléphone (Z6-L117 C), 10 au plus (Z6-L118 C) |
| Chiffre d'une carte | 24, titre 14 (Ant, Q6-13 P : la marge de carte n'est pas donnée) contre 1,875 rem (Tremor, Q6-14 C) |
| Hauteur de ligne d'un tableau | 24, 32, 40 par défaut, 48, 64 px (Carbon, Z6-L137 C) |
| Hauteur d'un graphique | 180 px en carte d'accueil, 320 px en détail (Stripe Apps, R8-39 C). Une seule source |
| Écart entre colonnes | 32 px par défaut, 16 en étroit (Carbon, Z6-L132 C) ; 24 px (Genesys, tableau de bord, Z6-L135 C) ; 16 px (CMS, Z6-L136 C) |
| Milliers au Maroc | point (norme de formats CLDR, Q5-B1 C ; Office des changes « 895.635 MDH », Q5-B15 C) contre espace (HCP « 1 720,2 milliards », Q5-B14 C) |
| Monnaie | « MAD » est le code officiel, 2 décimales (Q5-B8 C). « DH » seul n'a été lu sur aucune page |

**Voix sur l'aspect** : en anglais seulement, dans deux fils de plainte. Xero : au moins 7 auteurs (04 à 06/2026), pages chargées, graphiques trop
grands (Q6-V2 P). QuickBooks : 5 auteurs sur l'aspect, tri de l'agent, parmi 10 (Q6-V1 C), graphique inutile à un seul point. Aucun éloge
lu de la beauté d'un tableau de bord. Rien en français ni en arabe.

**Nous** : au moins 6 formes de carte, 3 largeurs, 5 en-têtes, 6 tableaux, « DH » et « MAD » mélangés. **Écart** : l'unité, pas
l'ornement. **Proposition** : une seule carte, un seul tableau, des chiffres alignés, moins de surface perdue (RPT-B1 à B11).

## 5. Voix d'utilisateurs

Seuil : au moins 3 auteurs distincts. Dessous, c'est une **anecdote**, elle ne fonde rien. Comptes repris après contre-vérification.
Un même compte présent dans deux fils n'est pas détectable. Les votes ne sont pas des auteurs.
Presque toutes ces voix viennent de forums d'éditeurs et de boîtes à idées : elles montrent des problèmes, pas une moyenne.

| problème derrière la demande | auteurs distincts | fils distincts | langues | type de source | période | verdict |
|---|---|---|---|---|---|---|
| « Vous avez changé mon écran et je ne retrouve plus mon travail » (QuickBooks, Xero) | plus de 30 | 3 | EN | forum et boîte à idées d'éditeur | 2025-2026 | **fondé**, le plus fort |
| « Mes blocs changent de place selon la fenêtre » (Xero) | au moins 5 | 3, recoupés avec le précédent | EN | boîte à idées | 2025-2026 | **fondé**, un seul produit |
| « Deux écrans donnent deux totaux, lequel croire ? » (QuickBooks, HubSpot, Xero, Odoo, Dolibarr) | au moins 10 | 12 fils ou rapports de défaut | EN | forums d'éditeurs | 2013-2026, souvent sans date | **fondé** |
| « Ce chiffre ne se comprend pas » : acompte, HT ou TTC, paiement groupé (Dolibarr surtout) | plus de 10 | 6 | FR, EN | forums | 2012-2026 | **fondé** |
| « Mes montants exportés sont du texte, je ne peux pas les additionner » (6 produits) | au moins 8 | 8 | EN, FR | forums | 2005-2020 ou sans date | **fondé**, mais ancien |
| « Je dois nettoyer le fichier avant de m'en servir » (Xero surtout) | 14 comptes, plus 1 | 5 fils Xero, plus 1 Compta Online | EN, FR | boîte à idées ; forum de comptables | 2013-2026 | **fondé** |
| « L'export ou l'envoi ne rend pas ce que je vois » (HubSpot, QuickBooks, Zoho) | 6 à 7 | 6 | EN | forums | 2025-2026, Zoho sans date | **fondé** |
| « Il me faut Excel pour avoir mon chiffre » (Dolibarr, Sage, Odoo) | au moins 6 (recompte dans `CV-R4-R5.md`) | 7, dont 3 Odoo | FR, EN | forums | 2013-2026 | **fondé** : l'export manque, est vide, mal formé ou échoue |
| « Mon envoi programmé s'est arrêté sans me le dire » (3 produits) | au moins 7 | 6 | EN | forums | en partie sans date | **fondé** |
| « Je ne sais pas de quelle période est ce fichier » (Toggl, Sisense, Matomo) | au moins 5 | 3 | EN | forums | 2015-2026, un fil sans date | **fondé** |
| « Chaque vendeur voit les chiffres de tous » (HubSpot, Zoho) : ce sont des **responsables** qui parlent | 4 | 4 | EN | forums | 2021-2023, 2 fils sans date | **fondé** |
| « Au téléphone, mon total de ventes n'est pas à l'ouverture » (Xero, QuickBooks) | au moins 7 | 4 | EN, PT | boîtes à idées, forum | 2020-2026 | **fondé**, peu de votes (1 et 8) |
| « Il manque quelque chose au téléphone » (QuickBooks, Wrike, Odoo) | 7 | 4 fils et une page d'avis | EN | forums, App Store | 2017-2026 | **fondé** en général, anecdote par sous-sujet |
| « Une bonne nouvelle s'affiche en rouge » (HubSpot) | 5 | 1 | EN | forum | 2022-2025 | **fondé**, un seul fil |
| « Trop aéré, trop chargé, graphiques trop grands » (Xero, QuickBooks) | au moins 7, et 5 | 2 | EN | boîte à idées, forum | 2025-2026 | **fondé** sur deux produits |
| « Voir mes résultats par commercial » (Dolibarr) | 5 | 4 | FR | forum | 2013-2015 | fondé mais ancien |
| « Le cabinet ne peut rien faire d'un PDF de présentation » | 3 comptables et 1 client | 1 | FR | forum de comptables | 2015 | fondé, mais règle **française**, non transposable |
| « Voir la trésorerie nette sans calcul » (Xero) | au moins 3 | 2 | EN | boîte à idées | 01 à 04/2026 | fondé, peu de votes (7 et 4) |
| « Cumul de l'année et années d'avant » (Dolibarr) | 3 | 1 | FR | forum | 2018 | au seuil |
| « Même période l'an dernier » | 2 | 2 | EN | forums | 2025 pour l'un | anecdote |
| « Montrer au vendeur son avancée » | 2 nettes | 2 | EN | forum | non datée | anecdote |
| « Un rapport sur plusieurs objets à la fois » (Odoo) | 2 au plus | 2 | EN | forum | non datée | anecdote |
| « Vérifier ma commission » | 2 | 2 | EN, FR | forums | non datée | anecdote |
| « Masquer les montants à l'écran » | 1 | 1 | EN | boîte à idées | 2025-2026 | anecdote |
| « De quand datent ces chiffres ? » | 1 | 1 | EN | forum | 07/2026 | anecdote |
| « L'export ignore mes filtres » | 1 | 1 | EN | forum | 2022-2023 | anecdote |
| « Ne m'envoyez pas un rapport vide » | 1 | 1 | EN | forum | sans date | anecdote |
| « Savoir qui relancer » (Xero, 195 votes, refusé par l'éditeur ; Z2-P10 C) | non compté | 1 | EN | boîte à idées | sans date | anecdote côté auteurs ; 195 votes notés |
| « Le tableau de bord du matin m'est utile » | 0 | 0 | — | — | — | **zone vide** |
| Un vendeur parlant de SES propres chiffres | 0 | 0 | — | — | — | **zone vide** |

**Avis payants ou intéressés, mis de côté.** Les sites d'avis à classement payant (Capterra, GetApp, Software Advice) ont refusé
la lecture ou n'ont rien fondé. Les comparatifs affiliés (impli, codeur, appvizer) et les pages d'éditeurs sont cités comme tels.

**Zones vides, sans détour**
- **Maroc, Algérie, Tunisie : 0 auteur** sur les rapports ou tableaux de bord.
- **Arabe** : 0 comptable, 0 vendeur. Un seul avis en arabe parle de rapports : il demande le bénéfice sur une période choisie
  (vitrine égyptienne, Z5-N7 C). Anecdote.
- **Comptables** : un fil français de 2015 et un autre du 28/01/2013. Aucun comptable marocain.
- **Patrons de petites équipes solaires** : aucun.

## 6. Contre-arguments

- **Page du matin** : 68 % des PME marocaines sondées ouvrent leurs tableaux chaque mois, 10 % chaque jour (Q3-D7 C) ; regarder ne
  fait pas agir (Q3-D6 C).
- **Du chiffre à la liste** : chez HubSpot, 3 personnes disent que la liste ouverte ne colle pas au chiffre (Z2-P16 P : une seule
  parle de doublons). Une liste fausse est pire que pas de liste.
- **Même mot, même calcul** : deux totaux différents peuvent être justes tous les deux (Z2-P21 C). Il faut parfois deux noms.
- **Plus d'outils de rapport** : 53 % des utilisateurs de CRM exportent ailleurs (102 personnes, États-Unis, 05/2021, R4-P1 C).
- **Classement** : une étude de plus de 27 000 vendeurs lui trouve un effet positif (R9-24 C) ; une expérience sur 1 754 vendeurs
  trouve +11 % de ventes en RETIRANT le rang (R9-27 C).
- **Accueil par rôle** : Jobber le fait (Z1-23 C).
- **Export du comptable** : les cabinets marocains lus demandent des pièces, pas un fichier (R10-32 C, R10-33 C).
- **Refonte** : Xero annonce que 70 % de 1 191 clients suivent mieux leur activité avec le nouvel accueil (R8-53 C, éditeur intéressé).
- **Comparaisons** : réagir à chaque variation crée du gaspillage et de la peur (Z3-P25 C, avis d'auteur).
- **Téléphone** : 276 participants comprennent aussi bien au téléphone qu'à l'ordinateur (Z4-35 C, sur du texte).
- **Moins de chiffres** : des dirigeants français interrogés demandent des indicateurs « exhaustifs » (R3-Q11 C).
- **Barres plutôt que camembert** : sur montre, l'anneau va aussi vite que les barres (R7-P27 C) ; le classement des formes ne
  tient pas toujours, même à deux marques (R7-N5 C).
- **Graphiques** : un tableau suffit souvent pour lire une valeur (Q4-Q16 C) ; un graphique mal fait nuit plus qu'un tableau (R7-N8 C).
- **Écran aéré** : Linear veut plus de densité pour un usage quotidien (R8-43 C) ; les utilisateurs de Xero aussi (R4-P47 C).
- **Carte de chiffre unique** : Appian admet plusieurs chiffres dans une carte (R8-38 C).
- **Envois programmés** : sur les outils lus, on ne peut pas prouver qu'ils sont ouverts (Z7-P50 C).

## 7. Tableau des exigences

Ce tableau remplace celui de `../SYNTHESE.md` (§ 6). Chaque point cité porte son verdict : C = CONFIRME, P = PARTIEL avec sa réserve.
« Sans objet » dans « fini quand » : rien à construire. Les exigences nouvelles sont F23 à F28, S14 à S18, B10 et B11.
Une décision « gardée » reste soumise au fondateur là où l'ancien tableau le demandait.

### 7.1 Fonctions

| id | axe | preuve qui a survécu | référence nommée | exigence observable | fini quand | décision et raison |
|---|---|---|---|---|---|---|
| RPT-F1 | F | notre code ; Z1-1 C, Z1-10 P (le bloc banque montre l'état du rapprochement), Z1-23 C, Q3-D1 C, Q3-D6 C, Q3-D9 C | Xero, accueil : https://blog.xero.com/product-updates/new-xero-homepage/ | Une page répond à « où en est l'affaire ? », dans cet ordre : ventes (signé, facturé), argent reçu, argent dû dont en retard, devis envoyés, pipeline, chantiers en cours, puis « à traiter ». Même page pour tous, bornée aux droits. Le verdict du suivi commercial est repris du cockpit | 7 chiffres lisibles sur 1 écran en 1 clic ; 3 appels au plus | **GARDÉE, renforcée.** Évite 5 écrans à recouper à une petite équipe. Réserve sérieuse : aucune preuve qu'un écran fasse agir, d'où la liste « à traiter » |
| RPT-F2 | F | notre code ; Q1-O3 C, Q1-O9 C, Q1-P12 C, Z2-P1 C, Z2-P5 C, Z2-P40 C, Q2-45 C, R1-13 C | Odoo : https://www.odoo.com/documentation/19.0/applications/productivity/dashboards.html | Chaque chiffre ouvre la liste de SES dossiers, même période, mêmes filtres | Pour chaque chiffre de F1 : chiffre servi = total de la liste, au centime | **GARDÉE, renforcée.** Évite de refiltrer à la main. Contre : une liste qui ne colle pas détruit la confiance (Z2-P16 P), donc égalité testée |
| RPT-F3 | F | notre code (28 divergences) ; Z2-P13 C, Z2-P17 C, Z2-P18 C, Z2-P19 C, Z2-P22 C, R4-P48 C, R5-6 C, R5-10 C | ServiceTitan : https://help.servicetitan.com/docs/why-don-t-my-report-totals-match | Un même mot = le même calcul que Ventes ; si le calcul doit différer, le nom diffère | Un test d'égalité avec Ventes par chiffre ; 0 divergence sans test ou sans nom distinct | **DIFFÉRENCIATEUR, renforcé.** Les produits lus expliquent leurs écarts ; nous pouvons les supprimer car tout est dans un seul logiciel |
| RPT-F4 | F | notre code ; Z2-P22 C (facturé n'est pas encaissé) | sans objet (défaut constaté chez nous) | En attendant F5, les libellés disent vrai : « Encaissé HT, factures émises le mois X » ; l'aide « Factures payées » disparaît | Libellés exacts présents, « Factures payées » absent | **GARDÉE, inchangée.** Tient par notre code |
| RPT-F5 | F | notre code ; Q2-15 P (deux bases offertes : facturé ou reçu ; la page ne parle pas du comptable) | sans objet (défaut constaté chez nous) | « Encaissé du mois » = argent reçu dans le mois, à la date du paiement | Facture de décembre payée en janvier : 0 en décembre, tout en janvier ; égal à l'écran Encaissements | **GARDÉE, inchangée.** Tient par notre code |
| RPT-F6 | F | notre code | sans objet (défaut constaté chez nous) | La valeur d'un lead signé est celle du devis signé en vigueur | Signé 100 000 puis version 120 000 en brouillon : 100 000 | **GARDÉE, inchangée.** Sans preuve web : tient par notre code seul |
| RPT-F7 | F | notre code (aucun export des encaissements) ; R10-20 C, R10-23 C, R10-25 C, R10-31 C, R10-32 C, R10-33 C, R1-52 C, Z5-N3 C (éditeur) ; Maroc, à confirmer par un professionnel : Q8-5 P, Q8-23 P, Q8-38 P (textes lus sur copie) | Sellsy : https://help.sellsy.com/fr/articles/5875031-exporter-mes-ecritures-comptables-format-csv-fec-json-parquet | Un geste « paquet du mois » : journal des ventes, encaissements (date, montant reçu, retenue éventuelle, mode, référence, facture, client, ICE), balance âgée au dernier jour, et **les factures PDF en ZIP**. Mois proposé = mois clos | 1 écran, 3 clics au plus ; total des encaissements = écran Encaissements ; notre comptable dit « rien à ressaisir » sur un mois d'essai | **GARDÉE, renforcée sur le besoin, format non établi.** Contre : les cabinets marocains lus demandent des pièces, d'où le ZIP |
| RPT-F8 | F | Z7-P1 C, Z7-P3 C, Z7-P5 C, Z7-P9 C, Z7-P13 C, Z7-P14 C, Z7-P17 C, Z7-P31 C, Z7-P58 C, Q5-C6 C, Q5-C9 C, Q5-K4 C | Microsoft : https://support.microsoft.com/en-us/office/keep-leading-zeros-and-large-numbers-1bf7b935-36e1-4985-842f-5dfa51f85fe7 | Montants en nombres, dates en dates, ICE en texte, filtres appliqués, période dans le nom (AAAA-MM-JJ) et en tête, coupure annoncée. Fichier Excel par défaut | Test qui ouvre le fichier : types des cellules, somme = total affiché, période dans le nom | **GARDÉE, renforcée.** Au moins 8 auteurs pour les nombres en texte, 5 pour la période. Le choix d'Excel plutôt que CSV est notre déduction |
| RPT-F9 | F | notre code ; R2-N2 C, Q2-49 P (limite aux pièces de fiches créées avant 2023), Z2-P20 C, Z5-N4 C | Jobber : https://help.getjobber.com/en/articles/report-scheduler-app/ | La balance âgée porte sa date d'arrêté, suit la tranche choisie, a le détail par facture et l'ICE | Date d'arrêté en tête et dans le nom ; filtre 31-60 : seules ces lignes ; total du détail = résumé | **GARDÉE, renforcée.** Sans date d'arrêté, deux balances ne se comparent pas |
| RPT-F10 | F | notre code ; Q1-P12 C, Q1-P19 C, Q1-P20 C, Q1-P5 C, Q1-P7 C, R9-4 C, R9-N1 C | Pipedrive : https://support.pipedrive.com/en/article/insights-goals | « Mes chiffres » : période au choix, devis envoyés, signés, signé HT à la date de signature, objectif avec cible, réalisé, reste ; liste derrière ; jamais les montants d'un collègue hors droits | « Mois dernier » en 2 clics ; devis créé en décembre, signé en janvier : compté en janvier ; compte limité à soi : aucun montant d'un autre | **GARDÉE, renforcée.** 4 auteurs, mais ce sont des responsables : aucune voix de vendeur |
| RPT-F11 | F | Z7-P32 C, Z7-P43 C, Z7-P44 C, Z7-P48 C, Z7-P59 C, Z7-P60 C, Z7-P61 C, Z7-P64 C, R1-27 C | Looker : https://docs.cloud.google.com/looker/docs/best-practices/flows/email-delivery-failures-troubleshooting | Un envoi programmé écrit sa période (heure du Maroc), signale l'échec à son propriétaire, n'envoie rien de vide, a un bouton « envoyer maintenant », se crée à l'écran | « Mois dernier » lancé le 1er à 0 h 30 : du 1er au dernier jour du mois clos ; échec : notification ; vide : « rien à envoyer » | **GARDÉE, renforcée.** Au moins 7 auteurs, 6 fils : l'arrêt silencieux est le vrai problème |
| RPT-F12 | F | notre code (comparaison fausse) ; Z3-P2 C, Z3-P7 C, Z3-P10 C, Z3-P11 C, Z3-N1 C | Metabase : https://www.metabase.com/learn/grow-your-data-skills/business-analysis-methods/how-to-read-trends | Un mois entamé se compare aux mêmes jours du mois d'avant, ou au choix de l'an dernier ; dates écrites | Au 10 du mois : comparaison du 1er au 10 ; dates visibles | **GARDÉE, discrète, inchangée.** Nous calculons déjà faux. Aucune étude ne mesure l'effet ; voix : 1 et 2 auteurs, anecdotes |
| RPT-F13 | F | notre code | sans objet (défaut constaté chez nous) | Les montants se trient comme des nombres ; la notification d'impayés compte avant de couper | 100 000 avant 90 000 ; 25 impayés : « 25 » | **GARDÉE, inchangée.** Sans preuve web : tient par notre code seul |
| RPT-F14 | F | notre code | sans objet (défaut constaté chez nous) | Un classeur partagé en lecture ne se modifie pas ; les rapports SAV et d'intégrité exigent le droit du module | Refus attendu pour un compte sans droit | **GARDÉE, inchangée.** Sans preuve web : tient par notre code seul |
| RPT-F15 | F | notre code | sans objet (défaut constaté chez nous) | La cloche et le calendrier ne montrent garanties, contrats et visites qu'à qui peut les lire | Compte sans droit SAV : 0 nom de client | **GARDÉE, inchangée.** Sans preuve web : tient par notre code seul |
| RPT-F16 | F | notre code (chantiers annulés comptés) ; Q2-25 C, Q2-26 C, Q2-48 C, R2-P13 C, R2-P30 C, R2-P27 P (un taux modifié ne recalcule pas les chantiers ayant du temps saisi) | ServiceTitan : https://help.servicetitan.com/docs/job-costing-summary-report-1.md | La marge par chantier écrit quel coût manque, exclut les annulés, reste réservée au droit, jamais visible d'un client | Un coût manquant : « coût manquant » au lieu d'une marge ; annulé : absent | **GARDÉE sous condition** (était « à confirmer »), renforcée : seulement si nos coûts sont saisis, ce qui n'est pas vérifié |
| RPT-F17 | F | Q2-30 C, Q2-31 C, Q2-45 C, Q2-46 C, Q2-29 P (exemples de rapports, pas des modèles livrés) | Solo : https://help.gosolo.io/administration-how-to-build-a-report | « kWc signés du mois » et « délai signature → pose terminée », avec leur définition écrite ; une étape sautée n'a pas de durée inventée | Définition validée par le fondateur ; clic : liste des chantiers ; chantier sans date de pose exclu et compté à part | **DIFFÉRENCIATEUR, renforcé** (était « à confirmer »). Un seul éditeur solaire définit ces chiffres ; aucun ne nomme signature → pose |
| RPT-F18 | F | R9-24 C, R9-25 C, R9-26 C, R9-27 C, R9-N4 C, R9-N6 C, R9-N9 C, R9-30 P (laboratoire : ni ventes ni performance mesurées) | Barankay : https://bellarmine.lmu.edu/media/bcla/departments/economics/documents/Rank%20Incentives.pdf | Note unique ou nouveau classement de personnes | sans objet | **REJETÉE** (décision du fondateur). Rejet plutôt renforcé : preuves contradictoires, aucune sur 1 à 5 vendeurs |
| RPT-F19 | F | R9-N1 C pour le rejet ; Z1-23 C contre | Frappe : https://docs.frappe.io/crm/dashboard | Un accueil différent par rôle | sans objet | **REJETÉE** (décision du fondateur). Inchangée : Frappe sert la même page bornée aux droits ; Jobber fait l'inverse, sans mesure |
| RPT-F20 | F | Q1-O2 C, Q1-O7 C, Q1-O19 C, R4-P1 C | Odoo : https://www.odoo.com/documentation/19.0/applications/productivity/dashboards/my_dashboard.html | Un constructeur de rapports plus riche | sans objet | **REJETÉE, renforcée** : réglages perdus, filtres figés ; une sortie tableur propre (F8, F27) répond au besoin |
| RPT-F21 | F | Q8-31 P et Q8-34 P (textes lus sur copie, à confirmer par un professionnel) | Code général des impôts, page officielle à ouvrir à la main : https://www.tax.gov.ma | Fichier de déclaration de TVA ou fichier fiscal produit par l'ERP | sans objet | **REJETÉE, inchangée** : travail du logiciel comptable ; le relevé lu porte sur les achats. À surveiller : les critères techniques du système de facturation |
| RPT-F22 | F | Z7-P54 C, Z7-P55 C (offres commerciales) | https://apps.shopify.com/bizowhatsapp | Résumé quotidien par WhatsApp | sans objet | **REJETÉE, inchangée** : seuls des vendeurs l'appuient, 0 avis |
| RPT-F23 | F | Q7-C1 C, Q7-C2 C, Q7-C3 C, Q7-C4 C, Q7-C5 C | Xero, demande d'utilisateurs : https://productideas.xero.com/forums/967133-reports-tax/suggestions/49332467-xero-accounting-app-sales-report-table-by-month | À l'ouverture au téléphone, le total du jour, de la semaine et du mois, avec le mot « facturé » ou « encaissé » | À 390 × 844 : total du mois lisible sans défiler ni toucher, avec son mot | **GARDÉE, nouvelle.** Le patron est hors du bureau. Au moins 7 comptes, mais peu de votes |
| RPT-F24 | F | Q2-8 C, R2-N2 C, R2-N3 C, Z2-P10 C, Q3-D6 C | Jobber : https://help.getjobber.com/en/articles/insights-dashboard | « Qui relancer » : les plus gros débiteurs, montant, jours de retard, téléphone, à côté du total dû | Depuis le total dû : nom, montant, retard et téléphone visibles en 1 clic ; ordre = montant en retard | **GARDÉE, nouvelle.** Relie le chiffre à l'action, ce que regarder seul ne fait pas |
| RPT-F25 | F | Q1-O23 C, R2-P5 C, Z7-P63 P (avertissement écrit pour les rapports à droits par ligne) | Odoo, code : https://github.com/odoo/odoo/blob/19.0/addons/digest/models/digest.py | Tout envoi est calculé avec les droits de la personne qui le reçoit | Même rapport envoyé à deux comptes : le compte limité à soi ne reçoit aucun montant d'un collègue | **GARDÉE, nouvelle.** Un envoi ne doit pas contourner les droits de l'écran |
| RPT-F26 | F | Q1-O22 C, Q1-O24 C, Z1-21 C, Z1-17 P (courriel de Xero parti à ceux qui avaient ouvert l'analyse, suspendu en Australie) | Odoo : https://www.odoo.com/documentation/19.0/applications/general/companies/digest_emails.html | Un courriel de chiffres envoyé chaque jour par défaut | sans objet | **REJETÉE, nouvelle.** Aucune voix lue ne le dit utile ; un envoi se choisit (F11) |
| RPT-F27 | F | Z7-P19 C, Z7-P20 C, Z7-P21 C, Z7-P27 C, Q7-A6 C, Q7-A7 C, Q7-A8 C | Salesforce, page d'un tiers : https://graphed.com/blog/how-to-export-salesforce-report-to-excel | Deux sorties : « à lire » (présentée) et « données » (une ligne par pièce, sans titre ni sous-total ni ligne vide) | La sortie « données » s'ouvre et se filtre sans retouche ; une seule ligne d'en-têtes ; période dans le nom | **GARDÉE, nouvelle.** 14 comptes Xero retouchent leurs fichiers. La période passe dans le nom pour ne pas salir la feuille |
| RPT-F28 | F | Q1-P24 C, R1-31 C | Pipedrive : https://support.pipedrive.com/en/article/shareable-insights | Un lien public de tableau de bord, lisible sans compte | sans objet | **REJETÉE, nouvelle** : nos chiffres d'argent ne doivent pas s'ouvrir sans compte |

### 7.2 Facilité

| id | axe | preuve qui a survécu | référence nommée | exigence observable | fini quand | décision et raison |
|---|---|---|---|---|---|---|
| RPT-S1 | S | Z2-P21 C, Z2-P22 C, Z2-P34 C, R2-N6 C, R2-N8 C, Q2-7 C, Q2-9 C, R5-6 C | Housecall Pro : https://help.housecallpro.com/en/articles/5946763-how-are-metrics-calculated-on-the-reporting-tab | Chaque chiffre d'argent porte HT ou TTC, sa période, et une définition d'une phrase au toucher | 0 carte d'argent sans HT/TTC ni période | **GARDÉE, renforcée** chez les produits. Aucun utilisateur ne demande la définition : elle sert surtout à trancher les écarts |
| RPT-S2 | S | notre code ; Q1-O6 C, Q1-P5 C, Q1-P9 C, Q1-P13 C, Q2-17 C, Q2-11 P (fenêtres mélangées), R1-3 C | Odoo : https://www.odoo.com/documentation/19.0/applications/productivity/spreadsheet/work_with_data/global_filters.html | Une seule période par page, en haut, mois en cours, gardée dans l'adresse, appliquée à tous les blocs, totaux compris | Changer la période change tous les appels ; jamais « sur cette période » sans dates | **GARDÉE, renforcée.** Le piège lu : des totaux qui ne suivent pas le filtre |
| RPT-S3 | S | notre code ; R7-P30 C, R7-P31 C, R8-24 C, R8-25 C, R8-40 C, Q4-Q27 C | Stripe : https://docs.stripe.com/stripe-apps/patterns/chart-layout | Quatre états par bloc, même hauteur : chargement, vide expliqué, erreur avec « Réessayer », rempli. Jamais 0 pour un échec | Réponse en erreur : « Réessayer » visible et aucun « 0 » | **GARDÉE, renforcée.** Ce sont des consignes, pas des mesures ; le défaut est prouvé chez nous |
| RPT-S4 | S | notre code ; R5-17 C, R5-37 C | sans objet (défaut constaté chez nous) | Un export raté le dit | Export en échec : « L'export n'a pas pu être fait. Réessayez. » | **GARDÉE, inchangée.** Tient par notre code |
| RPT-S5 | S | notre code ; Z4-27 C, Z4-28 C, Z4-31 C, Z4-36 C, Z4-40 C, Q5-A1 C, Q5-A3 C | NN/g : https://www.nngroup.com/articles/mobile-tables/ | Au téléphone : une colonne, les chiffres de F1 (et les siens pour la commerciale), cibles d'au moins 24 px et visée de 48, en-têtes et première colonne figés | À 390 × 844 : aucune page plus large que l'écran ; 0 cible sous 24 px ; impayé lisible en 2 clics | **GARDÉE, renforcée** (figer les repères est mesuré). Contre : on comprend aussi bien au téléphone (Z4-35 C), donc mêmes chiffres, pas une version pauvre |
| RPT-S6 | S | notre code | sans objet (défaut constaté chez nous) | L'écran « Configuration des tableaux de bord » agit, ou disparaît | Un réglage change l'écran visé, ou la page n'existe plus | **GARDÉE, inchangée.** Sans preuve web : tient par notre code seul |
| RPT-S7 | S | notre code (créances à 4 endroits) ; R8-9 C, R8-12 C | Linear : https://linear.app/now/dashboards-best-practices | Un sujet = un endroit ; noms, titres et icônes distincts | Créances à 1 endroit ; 0 page sans titre ; 0 icône partagée | **GARDÉE, inchangée.** Appuis web : deux avis d'éditeurs |
| RPT-S8 | S | notre code | sans objet (défaut constaté chez nous) | Libellés français, confirmation avant suppression, destinataires choisis par nom | Aucun code brut ; confirmation demandée ; nom proposé | **GARDÉE, inchangée.** Sans preuve web : tient par notre code seul |
| RPT-S9 | S | Z3-P17 C, Z3-P18 C, Z3-P36 C, Z3-N5 C, Z3-N6 C, Z3-N10 P (les icônes suivent la hausse), Z3-N14 P (montrer les deux est une proposition d'auteur) | Odoo : https://www.odoo.com/documentation/15.0/fr/applications/finance/accounting/reporting/customize.html | Chaque variation montre l'écart en dirhams ou en nombre à côté du %, avec un sens bon ou mauvais propre au chiffre ; pas de % sur une base nulle ou très petite | Impayés en hausse : ton négatif ; base 0 : pas de % | **GARDÉE, renforcée.** 5 comptes, 4 produits le règlent. Le seuil « base sous 5 » est notre choix |
| RPT-S10 | S | Z2-P28 C, Z2-P33 C, Z2-P35 C, Z2-P38 C | Salesforce, fiche : https://resources.docs.salesforce.com/206/latest/en-us/sfdc/pdf/salesforce_dashboard_filters_cheatsheet.pdf | « À jour au JJ/MM à HH:MM » sur tout chiffre gardé en mémoire, exporté ou envoyé | L'écran affiche l'heure du calcul | **GARDÉE, affaiblie** : 1 seul plaignant. Peu coûteuse ; réservée aux chiffres qui ne sont pas en direct |
| RPT-S11 | S | Z1-3 P (certaines sections ne se déplacent pas), Z1-14 C | QuickBooks : https://quickbooks.intuit.com/learn-support/en-us/help-article/product-setup/customize-home-page-quickbooks-online/L0ryPsyjD_US_en_US | Un bouton masque les montants | sans objet | **REJETÉE pour l'instant** (était « à confirmer ») : 1 auteur, anecdote. À rouvrir si le fondateur montre l'écran à des clients |
| RPT-S12 | S | notre code | sans objet (défaut constaté chez nous) | Le bouton d'export n'apparaît qu'à qui a le droit, ou grisé avec la raison | Sans le droit : pas de bouton actif | **GARDÉE, inchangée.** Sans preuve web : tient par notre code seul |
| RPT-S13 | S | R4-P17 C, R4-P18 C, R4-P39 C, R4-P46 C, Z1-5 C, Z1-6 C, Z1-13 C, R8-31 C | Xero, fil : https://productideas.xero.com/forums/966063-new-homepage/suggestions/50098983-homepage-simplify-layout | Un écran refait vit à côté de l'ancien, retour en un clic, jusqu'à l'accord du fondateur | Lien « Ancien écran » présent ; retrait après un oui écrit | **GARDÉE, renforcée** : thème le plus fort. Contre : 70 % des clients sondés par Xero sont satisfaits (R8-53 C, éditeur) |
| RPT-S14 | S | R4-P46 C, Z1-34 C, Z1-35 C, R8-30 C | Xero, fil : https://productideas.xero.com/forums/966063-new-homepage/suggestions/50789081-homepage-narrow-mode-option-for-business-overv | Les blocs gardent leur ordre quelle que soit la largeur ; seul le passage à une colonne au téléphone est permis | Même ordre de lecture à 1280, 1440, 1920 et 390 px | **GARDÉE, nouvelle.** Qui ouvre la page chaque jour lit de mémoire ; un seul produit, mais 17 comptes sur la page lue |
| RPT-S15 | S | Q2-43 C, Z3-N2 C, Q1-P5 C | Contre-exemple JobNimbus : https://support.jobnimbus.com/how-do-i-understand-the-insights-business-overview | Le 1er du mois ou de l'année, la page dit « mois commencé, rien encore » et propose le mois clos en un clic ; sans base, pas de « 0 % » | Horloge de test au 1er janvier : phrase visible, lien vers décembre, 0 « 0 % » | **GARDÉE, nouvelle.** C'est le jour où l'on veut lire le mois fini |
| RPT-S16 | S | Q4-Q12 C, Q4-Q13 C, Q4-Q16 C, Q4-Q17 C, Q4-Q10 P (écart non testé), R7-P13 C, Q1-P10 C | Linear : https://linear.app/docs/insights | Tout graphique a son tableau de valeurs à portée, dessous ou en un toucher | Chaque graphique : valeurs exactes lisibles en 1 clic au plus, mêmes totaux | **GARDÉE, nouvelle.** Le tableau pour la valeur, le graphique pour la vue d'ensemble. Contre : les études se contredisent sur le meilleur des deux, d'où les deux |
| RPT-S17 | S | Q4-Q4 C, R8-50 C, R3-P19 C, Q4-Q1 C | Shopify : https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports/overview-dashboard | Les chiffres sont rangés en familles nommées (Ventes, Argent, Chantiers), les plus importants en tête | Chaque chiffre de F1 est sous un titre de famille ; l'ordre ne change pas | **GARDÉE, nouvelle, preuve mince** : l'étude mesure l'indulgence des notes ; aucune ne fixe un nombre maximal |
| RPT-S18 | S | Z3-N7 C, Z3-N8 C, Z3-N9 C, Z3-P42 C | HubSpot : https://knowledge.hubspot.com/goals/report-on-goals | Un repère « attendu à ce jour » sur les objectifs | sans objet | **REJETÉE, nouvelle** : quatre éditeurs, aucune étude d'effet ; avec quelques signatures par mois, le repère serait souvent trompeur (notre jugement) |

### 7.3 Beauté

| id | axe | preuve qui a survécu | référence nommée | exigence observable | fini quand | décision et raison |
|---|---|---|---|---|---|---|
| RPT-B1 | B | notre code (6 formes) ; R8-2 C, R8-37 C, R8-38 C, R8-36 P (règle de couleur venue d'un seul vendeur), Q6-R3 C, Q6-16 C | shadcn : https://ui.shadcn.com/examples/dashboard | Une seule carte de chiffre : libellé, valeur, unité, variation si elle a du sens, définition | 1 composant de carte dans Reporting (6 aujourd'hui) | **GARDÉE, renforcée.** Lire une carte doit s'apprendre une fois |
| RPT-B2 | B | notre code (DH et MAD) ; Z6-L141 C, Z6-L142 C, Z6-L143 C, Z6-L145 C, Q5-B1 C, Q5-B8 C, Q5-B14 C, Q5-B15 C | GOV.UK : https://design-system.service.gov.uk/components/table/ | Montants à droite, chiffres de même largeur, une seule étiquette de monnaie (MAD), une seule règle de décimales et de milliers | 0 « DH » et 0 format local dans Reporting | **GARDÉE, renforcée.** Point ou espace pour les milliers : les sources marocaines se contredisent, choix du fondateur |
| RPT-B3 | B | R7-P24c C, R8-5 C, R8-8 C, R8-15 C, Q4-Q31 P (76,9 contre 72,9 %, sans test direct, sur des nuages de points) | Linear : https://linear.app/now/behind-the-latest-design-refresh | Fond neutre, un accent ; la couleur porte un sens et n'est jamais seule | 0 couleur venue du serveur ; captures en gris encore lisibles | **GARDÉE, inchangée.** La norme suffit ; aucune étude lue n'a testé un mot à côté de la couleur |
| RPT-B4 | B | R7-P1 C, R7-P6 C, Z6-L82 C, Z6-L85 C, Z6-L86 C, Z6-L90 C, Z6-L120 C, R8-27 C | Stripe (remplace Polaris, page retirée) : https://docs.stripe.com/stripe-apps/patterns/chart-layout | Un graphique = une question en titre ; barres depuis zéro pour comparer, courbe pour une évolution ; 5 séries au plus ; même couleur pour la même chose | Chaque graphique : un titre en phrase, 5 séries au plus, barres à zéro | **GARDÉE, inchangée.** 5 est un choix au milieu de consignes allant de 4 à 7. Contre : le classement des formes ne tient pas toujours (R7-N5 C) |
| RPT-B5 | B | notre code ; R8-4 C, R8-43 C, R8-45 C, R4-P38 C, R4-P47 C, Z6-L137 C | Linear : https://linear.app/now/how-we-redesigned-the-linear-ui | Une largeur, un en-tête, une forme de tableau ; autant de lignes utiles visibles qu'avant | Lignes visibles à 1440 × 900 au moins égales à l'ancien écran | **GARDÉE, renforcée.** Un outil ouvert toute la journée se lit mieux dense |
| RPT-B6 | B | règle maison ; aucune preuve web | sans objet | Trois tailles de texte au plus par écran | 3 tailles mesurées au plus | **GARDÉE, inchangée.** Sans preuve web : règle maison seule |
| RPT-B7 | B | R7-P24a C, R7-P24b C, R7-N7 C, Z6-L97 C, Z6-L99 C | W3C : https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html | Texte à 4,5:1, traits et zones de graphique à 3:1, en clair et en sombre | Contrôle automatique : 0 violation ; couleurs mesurées sur les deux fonds | **GARDÉE, renforcée.** C'est une norme |
| RPT-B8 | B | Q6-13 P (marge de carte non donnée), Q6-14 C, Z6-L64 C, Z6-L68 C, Z6-L137 C, R8-39 C | Carbon : https://carbondesignsystem.com/components/data-table/style | Valeurs de départ à essayer sur maquette : chiffre 24 px, libellé 14, axes 12 ou 14, lignes de tableau 40, graphique 180 px en carte et 320 en détail | Valeurs écrites une fois, à un seul endroit ; accord du fondateur sur maquette | **GARDÉE** (était « à confirmer »), comme point de départ : ce sont des choix de systèmes, pas des mesures |
| RPT-B9 | B | R7-P10 C, Q6-25 C | NN/g : https://www.nngroup.com/articles/dashboards-preattentive/ | Jauges et cadrans | sans objet | **REJETÉE, renforcée.** Contre : l'anneau se lit vite sur une montre (R7-P27 C), ce qui n'est pas notre usage |
| RPT-B10 | B | Q6-2 C, Q6-3 C, Q6-4 C, Q6-5 C, Q6-6 C, Q6-8 C, Q6-10 C | Carbon : https://carbondesignsystem.com/data-visualization/color-palettes/ | En mode sombre : couleurs de graphique revérifiées, surfaces posées plus claires que le fond | Chaque couleur de série à 3:1 au moins sur le fond sombre ; capture sombre de chaque écran | **GARDÉE, nouvelle.** Une palette claire ne passe pas telle quelle. Le 3:1 en sombre n'est écrit que par GitLab |
| RPT-B11 | B | R4-P22 C, R4-P40 C, R4-P47 C, Z1-12 C, Z1-33 C, Q6-V2 P (au moins 7 auteurs sur l'aspect, une page de commentaires sur 22) | Contre-exemple Xero : https://productideas.xero.com/forums/966063-new-homepage/suggestions/50098983-homepage-simplify-layout | Les chiffres passent avant les graphiques ; aucun graphique ne les pousse hors de l'écran ; pas de graphique à un seul point | À 1440 × 900 : tous les chiffres de F1 visibles sans défiler ; un seul point : le chiffre, pas le graphique | **GARDÉE, nouvelle.** Plainte lue sur deux produits. La partie « un seul point » ne vient que de 2 auteurs (anecdote) : c'est notre choix, pas une preuve |

### 7.4 Décompte (lignes ci-dessus)

| axe | GARDÉE | DIFFÉRENCIATEUR | REJETÉE | total |
|---|---|---|---|---|
| Fonctions | 19 | 2 | 7 | 28 |
| Facilité | 16 | 0 | 2 | 18 |
| Beauté | 10 | 0 | 1 | 11 |
| **Total** | **45** | **2** | **10** | **57** |

**Ce qui bouge le plus face à l'ancien tableau** (44 lignes : 34 gardées, 4 à confirmer, 6 rejetées)
- Plus aucune ligne « à confirmer » : F16 gardée sous condition, F17 devient un différenciateur, B8 gardée comme point de départ, S11 rejetée.
- 13 lignes nouvelles : 10 gardées (F23, F24, F25, F27, S14 à S17, B10, B11) et 3 rejetées (F26, F28, S18).
- Affaiblie : S10 (un seul plaignant). Gagne le plus : S13, F3, F7 (avec les factures PDF).

## 8. Ce qui n'est pas établi, et l'action qui tranche

| question ouverte | qui | l'action |
|---|---|---|
| Ce que notre comptable veut recevoir chaque mois, et sous quelle forme | le fondateur et le comptable | lui donner l'export réel d'un mois clos et noter tout ce qu'il ressaisit |
| Nos règles de TVA : encaissement ou débits, mensuelle ou trimestrielle, retenue à la source, seuils qui nous visent | le comptable | répondre par écrit, texte à l'appui |
| Le Code général des impôts au texte officiel et la loi de finances 2027 (n° 60-26) | un humain avec un navigateur, puis le comptable | ouvrir https://www.tax.gov.ma et le Bulletin officiel à la main |
| Quel chiffre déclenche quelle action ; ce que le fondateur ouvre le matin et au téléphone | le fondateur | 5 matins de suite, noter les écrans ouverts et la décision prise |
| Ce que les commerciales veulent voir de leurs chiffres | la session du module | demander à chacune, puis la regarder faire une fois |
| Combien de chiffres sur un écran | la session du module | maquettes à 4, 8 et 12 chiffres, mêmes questions, temps et erreurs notés avec le fondateur et une commerciale |
| L'utilité d'une comparaison avec le mois d'avant | la même session | même essai, avec et sans comparaison |
| Le temps réel de nos trois tâches | la session de bureau | les chronométrer sur le vrai logiciel, au bureau et au téléphone |
| Le poids du tableau de bord actuel | la session de bureau | mesurer la page en service, en lecture seule |
| L'aspect des écrans de référence | le fondateur et la session de bureau | ouvrir les adresses du § 4.3 et garder 3 captures |
| « Vendu », « signé », « pose terminée » : quelle date exacte | le fondateur | valider une phrase par mot, avant F17 |
| Point ou espace pour les milliers ; « MAD » partout | le fondateur | choisir sur une maquette avec ses vrais montants |
| Nos coûts de chantier sont-ils saisis ? | la session de bureau | compter les chantiers sans coût, en lecture seule ; si beaucoup manquent, F16 attend |
| L'ouverture d'un fichier sur le poste du comptable (accents, séparateur, zéros) | le comptable | ouvrir un fichier d'essai et dire ce qu'il voit |
| La longueur officielle de l'ICE | le comptable | la donner avec son texte ; en attendant, ICE en texte |
| L'arabe dans nos exports | la session de bureau | exporter un client au nom arabe, en Excel et en PDF, et regarder |
| La taille tactile d'Apple (44 points) | la session du module | lire la page à la main ; la norme de 24 px s'applique déjà |
| La place du repère « attendu à ce jour » | le fondateur | y revenir seulement si des objectifs mensuels sont suivis |

## 9. Sources refusées

Aucun refus n'a été contourné. Une adresse refusée ne fonde rien.

- **Jamais ouvertes, par règle** : Reddit, Quora, Facebook, Instagram, TikTok, commentaires YouTube.
- **Refus d'un lecteur automatique (403, 429 ou 401)**
  - Avis et comparatifs : Capterra (.com, .fr, .co.uk), GetApp, Software Advice, SoftwareFinder, lafabriquedunet.fr, App Store d'Apple (deux pages).
  - Forums : community.getjobber.com, community.hubspot.com (une partie), community.fabric.microsoft.com, community.pennylane.com,
    community.shopify.com, news.ycombinator.com (une page), AccountingWEB, mostaql, khamsat, io.hsoub.com.
  - Éditeurs : help.aurorasolar.com, support.opensolar.com, solargraf.com, simprogroup.com, helpcenter.buildertrend.net,
    support.mercury.com, sage.com/fr-ma, Tally, help.wafeq.com, tableau.com, sap.com, gitlab.com, design.gitlab.com (connexion demandée),
    help.jobvite.com, zoho.com/books/help/dashboard, admin et developer.salesforce.com, upsilon-consulting.com.
  - Presse et blogs : eweek, medium.com, uxdesign.cc, viget.com, fintechtakes, uschamber.com, telquel.ma, ledesk.ma.
  - Recherche : journals.sagepub.com, pubsonline.informs.org, CACM, core.ac.uk, diglib.eg.org, hbswk.hbs.edu, dash.harvard.edu,
    repository.upenn.edu, nber.org, openknowledge.worldbank.org, sapientia.ualg.pt, harvardsites, data.europa.eu, api.census.gov (clé demandée).
  - Droit et institutions : legifrance, faolex, chambredesrepresentants.ma, bkam.ma.
  - Hôtes non autorisés par notre réseau : papers.sioe.org, insiders.stripe.dev.
- **Sites officiels marocains en panne à la lecture** : tax.gov.ma, portail.tax.gov.ma et sgg.gov.ma ont répondu par une erreur de
  serveur (503) ; finances.gov.ma n'a pas répondu ; adala.justice.gov.ma a servi des textes, mais certains étaient absents ou trop lourds.
- **Textes adressés aux agents, vus et ignorés** : docs.stripe.com, vercel.com/docs, linear.app, help.servicetitan.com, owox.com,
  developer.android.com. Ils invitaient à lire un index pour agents, à installer un outil ou à se connecter à un serveur.
