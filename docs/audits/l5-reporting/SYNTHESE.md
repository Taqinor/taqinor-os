# L5 Reporting — synthèse de la recherche et de l'inventaire (01/01/2027)

> **Tableau des exigences REMPLACÉ (01/01/2027).** Le § 6 ci-dessous reposait sur des résumés de moteur de recherche.
> Fait foi : `recherche/SYNTHESE-RECHERCHE.md` § 7 (784 pages lues, 1 031 points rouverts, 57 exigences : 45 gardées,
> 2 différenciateurs, 10 rejetées). Ce fichier garde sa valeur pour le § 7 (écrans à refaire) et le § 8 (constats
> pour Ventes). Le § 9 (recoupement) est dépassé par `recherche/CONTRE-VERIFICATION.md`.

But : dire, pour le module Reporting (tableaux de bord, analyses, exports), ce que font les meilleurs, ce que nous
faisons, l'écart, et la liste fermée de ce qu'on propose de changer. Trois axes jugés à part : fonctions, facilité, beauté.

Abréviations des ancres de code : `R/` = `backend/django_core/apps/reporting/` · `V/` = `backend/django_core/apps/ventes/` ·
`P/` = `frontend/src/pages/` · `FR/` = `frontend/src/features/reporting/`. Un renvoi « Z2-7 » = le point 7 du fichier
`recherche/T2-Z2-…` ; « R4-13 » = le point 13 de `recherche/T1-R4-…`. « I1a » à « I4 » = les fichiers de `inventaire/`.

## 1. À lire avant tout

### 1.1 Les limites

1. **Aucune page web n'a été ouverte.** Les 573 points de recherche sont tous « résumé seul » : ce que dit le moteur de
   recherche d'une page, pas la page. Selon la méthode (`L5.md` § 3 bis), un résumé ne fonde aucune exigence. D'où trois niveaux :
   - **N1** : fondé sur notre propre code ou une décision déjà prise ;
   - **N2** : N1, et en plus au moins trois sources web distinctes qui vont dans le même sens (le web appuie, il ne fonde pas) ;
   - **N3** : piste web seule. Statut « à confirmer par lecture de page », jamais « gardée ».
2. **Rien n'a été vu à l'écran, aucun chiffre n'a été mesuré sur de vraies données, aucun test n'a été lancé.** L'inventaire
   est lu dans le code. La taille réelle des écarts de montants est inconnue.
3. **Zones vides, dites vides** :
   - voix d'utilisateurs du Maroc, d'Algérie, de Tunisie, d'Égypte : **0 auteur** (Z5, R5) ;
   - voix arabes : des anecdotes seulement, aucune plainte datée avec plusieurs auteurs (R6) ;
   - voix d'un comptable ou d'une fiduciaire marocaine : aucune ; le format attendu reste à demander au vrai comptable ;
   - beauté : les valeurs en pixels viennent des seuls éditeurs de systèmes de design (Z6) ; les seules voix d'utilisateurs
     sur la beauté critiquent des refontes ;
   - « combien d'indicateurs au maximum » : aucune expérience trouvée (R7-14, recherche sans résultat) ; « l'effet d'une comparaison avec la
     période précédente » : aucune étude trouvée (R7-18, idem) ;
   - les chiffres sur lesquels un dirigeant **agit** vraiment : non établi (R3) ;
   - aucun fil Reddit n'a pu être cité.
4. **À ne pas réutiliser** : « 60 à 80 % des tableaux de bord sont inutilisés » ne remonte à aucune mesure (R3-20).
5. Toutes les affirmations web citées ici, avec leur adresse exacte, sont listées dans `recherche/A-CONTRE-LIRE.md` pour
   qu'un agent neuf, avec un accès au web, les recontrôle.

### 1.2 Le décompte

Commande (depuis `recherche/`), qui compte les lignes numérotées des tableaux « Recherches », « Sources » et « Points » :

```
for f in T1-R*.md T2-Z*.md; do awk '/^## /{s=$0;sec="";if(s~/[Rr]echerches/)sec="R";else if(s~/^## Sources/)sec="S";
else if(s~/^## Points/)sec="P";next} sec!=""&&/^\| *[*`]*[RSP]?[0-9]+[*`]* *\|/{n[sec]++}
END{print FILENAME,n["R"],n["S"],n["P"]}' $f; done
```

| Tour 1 (large) | recherches | sources | points | | Tour 2 (zoom) | recherches | sources | points |
|---|---|---|---|---|---|---|---|---|
| R1 logiciels généralistes | 18 | 32 | 45 | | Z1 regard du matin | 20 | 26 | 32 |
| R2 solaire et terrain | 18 | 32 | 35 | | Z2 du chiffre à la liste, écarts | 20 | 34 | 34 |
| R3 chiffres des dirigeants | 18 | 20 | 21 | | Z3 comparaisons, objectifs | 20 | 43 | 43 |
| R4 voix en anglais | 18 | 32 | 43 | | Z4 téléphone | 20 | 32 | 34 |
| R5 voix en français | 18 | 36 | 36 | | Z5 voix Maghreb, Égypte | 20 | 14 | 13 |
| R6 voix en arabe | 18 | 16 | 18 | | Z6 beauté, valeurs | 20 | 30 | 31 |
| R7 preuves de conception | 18 | 31 | 31 | | Z7 exports et envois | 20 | 56 | 55 |
| R8 écrans de référence | 18 | 33 | 38 | | | | | |
| R9 chiffres du commercial | 18 | 28 | 34 | | | | | |
| R10 export comptable | 18 | 32 | 30 | | | | | |
| **Total tour 1** | **180** | **292** | **331** | | **Total tour 2** | **140** | **235** | **242** |

Ensemble : **320 recherches, 527 lignes de sources (525 adresses distinctes), 573 points**.

### 1.3 Tour par tour : cherché, sorti de neuf

- **Tour 1** : dix questions larges. Sont sortis les thèmes de base : clic sur un chiffre, filtres communs, comparaison,
  objectifs, tableur comme sortie de secours, chiffres qui ne concordent pas, refontes mal reçues, sens des couleurs.
- **Tour 2** : sept zooms sur les zones maigres ou contradictoires. Ce qui est neuf :
  - fonctions : nombres exportés en texte (Z7-1, Z7-2, Z7-7) ; période décalée dans les envois programmés (Z7-36, Z7-38) ; envois
    qui s'arrêtent sans bruit (Z7-34, Z7-42) ; accents et séparateurs illisibles (Z7-13, Z7-16) ; liste « à traiter » à côté des
    chiffres (Z1-1, Z1-10) ;
  - facilité : le clic garde les filtres (Z2-7) ; pourcentages trompeurs sur de petits nombres (Z3-18, Z3-19) ; tableaux larges au
    téléphone (Z4-10, Z4-26) ; période dans le nom du fichier (Z7-28) ; heure de fraîcheur (Z2-28) ; masquer les montants (Z1-3) ;
  - beauté : des valeurs chiffrées (nombre de séries, traits, gouttières), pas de nouveau thème.
- **Critère d'arrêt** (deux tours de suite à 5 % ou moins de thèmes nouveaux sur les trois axes) : **NON ATTEINT.** Le tour 2
  a encore apporté onze thèmes, bien plus de 5 %, sur deux axes sur trois. L'arrêt vient du **plafond** (budget écrit de
  recherches par agent, consommé en entier). Il reste donc des choses à trouver, surtout : pages lues, voix marocaines, comptable.

### 1.4 L'essentiel en six lignes

1. Le plus grave n'est pas la beauté : ce sont des **mots identiques pour des montants différents** (28 chiffres sur 41 comparés).
2. Le regard du matin demande 5 écrans dans 3 applications ; il devrait en demander un.
3. Les encaissements du mois ne sortent nulle part : le comptable, ou la personne qui prépare le mois, recopie.
4. La commerciale ne peut pas lire « le mois dernier », ni sa cible, ni rien d'elle au téléphone.
5. Neuf corrections se prouvent par les tests seuls (§ 6.4) ; les autres attendent l'écran du bureau, douze une décision du fondateur.
6. Le web appuie ces constats mais n'en fonde aucun : il reste à lire les pages.

## 2. Notre usage aujourd'hui

### 2.1 Les trois tâches, coût compté (lu dans le code, I3)

| Tâche | Coût aujourd'hui | Ce qui manque |
|---|---|---|
| **Le regard du matin** (fondateur, bureau) | 5 écrans dans 3 applications, environ 11 clics, 5 champs, au moins 28 appels au serveur | aucun écran ne réunit chiffre d'affaires, devis, encaissements, impayés, pipeline, chantiers ; « devis envoyés et signés ce mois, société » n'est sur aucune carte d'accueil |
| … au téléphone | 2 clics, 4 chiffres (`CockpitHome.jsx::CockpitHome`) | devis, montant impayé, encaissements, période, lien vers la liste |
| **Les chiffres de la commerciale** (mois en cours) | 1 écran, 2 clics, 2 champs, environ 11 appels | choisir une autre période : impossible ; l'objectif est un pourcentage seul, alors que cible et réalisé sont déjà calculés (`apps/crm/clients_selectors.py::compute_attainment`) |
| … au téléphone | accueil dédié (`CommercialHome.jsx`) | aucun chiffre à elle |
| **L'export comptable** (un mois) | journal des ventes : 6 à 7 clics, 1 champ (le mois proposé est le mois en cours, pas le mois clos) ; balance âgée : 3 clics | **aucun export des encaissements** : tout se recopie ; balance âgée sans date d'arrêté, sans détail par facture, sans ICE ; le tout dans 2 applications et 3 écrans |

À vérifier par le bureau : I3 a suivi le rôle système « Commercial ». La note `cockpit-controle-suivi.md` dit que la
commerciale réelle a le palier « responsable » : son menu Analyse est alors plus large que ce qui est décrit ici.

### 2.2 Les défauts, par gravité

**A. Un chiffre d'argent faux ou contradictoire (côté Reporting ; ceux de Ventes sont au § 8)**

1. **« Gagnés » (pipeline)** : pour un lead signé, l'écran prend le dernier devis créé, pas le devis signé. Exemple : 100 000
   signés, puis une nouvelle version à 120 000 en brouillon → l'écran dit 120 000 (`R/pipeline.py::_lead_value`, `R/commercial.py::commercial_dashboard` ; I4 n° 31).
2. **« CA encaissé » et « CA mensuel »** : l'argent reçu est rangé au mois d'**émission de la facture**, hors taxe, sous un nom que
   Ventes emploie pour l'argent reçu à la **date du paiement**, TTC. L'aide « Factures payées » est fausse, et le lien n'ouvre
   que les factures payées (`R/views.py::_ca_mensuel`, `R/metriques_ca.py::encaisse_ht`, `P/Reporting.jsx::Component` ; I4 n° 1, 3, 4, 6, 7).
3. **« En attente de paiement »** est hors taxe ; la table « Créances » du même écran est TTC (`R/views.py::_ca_attente_ht` ; I4 n° 2).
4. **Coût de revient par chantier trié comme du texte** : 90 000 passe devant 100 000 (`R/insights.py::profitability` ; I4 n° 21).
5. **Retards** : trois règles différentes (alerte « encours échu » = plus de 30 jours, sans le dire ; téléphone = statut
   enregistré ; créances = calcul local) (`R/kpi_alertes.py::_compute_encours_echu_total` ; I4 n° 12, 13, 16, 38).
6. **« CA signé »** TTC dans un tableau et hors taxe dans l'autre, sans le dire (`P/Rapports.jsx` ; I4 n° 33).
7. **« Devis créés »** compte toutes les versions d'un même devis (I4 n° 24) ; la notification d'impayés s'arrête à 20
   et annonce 20 (`R/search.py::notifications` ; I4 n° 39) ; « kWc installés » ne sont pas des kWc installés (I4 n° 34, 36).
8. **« 6 derniers mois »** écrit sur des chiffres sans filtre de date (`P/Dashboard.jsx::Component`, hors de notre périmètre).

Sur 41 chiffres comparés avec Ventes (I4) : 4 égaux par construction, 5 égaux par définition, **28 divergents**, 4 sans équivalent.

**B. Un droit trop large (lu dans le code, non reproduit ; I1b)**

- C1 : tout compte interne peut modifier ou supprimer un classeur partagé (`R/classeur.py::ClasseurViewSet`).
- C2, C3 : la cloche et le calendrier montrent à tout rôle les garanties, contrats et visites de tous les clients
  (`R/search.py::notifications`, `R/calendar.py::calendar_events`).
- C4 : trois rapports SAV et le contrôle d'intégrité ne demandent pas le droit de lecture du module (`R/sav_pivot.py`, `R/integrity_views.py::integrite_insight`).
- C6 : le partage d'un classeur avec un rôle vide le montrerait trop largement (aucune route ne le crée aujourd'hui).

**C. Un écran qui se tait ou qui trompe (I2)**

- Un appel échoué s'affiche comme **0** (Pilotage chantiers), comme une liste vide (« Mes rapports ») ou ne dit rien (exports de Reporting et de Rapports).
- « Sur cette période » est écrit sur trois écrans où aucune période n'existe (Tableau commercial, SLA SAV, terrain).
- Le bouton « Exporter » est proposé à qui n'a pas le droit, puis refusé (Balance âgée) ou muet (Rapports).
- L'écran de configuration des tableaux de bord n'a aucun effet (`P/reporting/DashboardConfigPage.jsx`) ; les envois du
  constructeur de rapports ne peuvent être créés nulle part (`R/rapport_abonnements.py::envoyer_rapports_planifies`).

**D. Un écran qui disperse (I2)** : une vingtaine de routes ; au moins 6 formes de carte de chiffre, 6 de tableau, 5 d'en-tête, 3
largeurs de page ; « DH » ici, « MAD » là ; 0 ou 2 décimales ; le même sujet à deux, trois ou quatre endroits (créances : quatre).

## 3. Par axe

### 3.1 FONCTIONS

| Ce que font les meilleurs (pistes) | Ce que nous faisons | L'écart | La proposition |
|---|---|---|---|
| Un accueil qui met côte à côte « ce qui demande l'attention » et quelques chiffres : QuickBooks, Xero, Jobber (Z1-1, Z1-10, Z1-23) | 5 écrans, 3 applications | grand | F1 |
| Un clic sur un chiffre ouvre les dossiers derrière lui : HubSpot, Zoho, Odoo, Salesforce (Z2-1, Z2-3, Z2-5, Z2-7) | des liens, parfois vers une autre liste que celle comptée | moyen | F2 |
| Une page d'aide pour expliquer pourquoi deux totaux diffèrent : ServiceTitan (Z2-19, R4-12) | 28 divergences, aucune explication | grand | F3 à F6 : supprimer l'écart, pas l'expliquer |
| Journaux ventes, achats, encaissements d'une période pour le comptable : Sellsy (R10-23) | journal des ventes seul, encaissements absents | grand | F7 |
| Export avec les filtres, de vrais nombres, la période dans le nom : peu y arrivent, c'est la plainte la plus nette (Z7-2, Z7-23, Z7-28) | résumé de 3-4 indicateurs, filtre d'écran ignoré | moyen | F8, F9 |
| Réalisé, cible et reste à faire, chacun les siens : Pipedrive, HubSpot, Gong (R9-4, R1-30, Z3-28) | pourcentage seul, mois en cours seul | grand | F10 |
| Rapports envoyés par courriel, avec un historique : Zoho Books, ServiceTitan, Looker (R1-15, R2-4, Z7-48) | le moteur et le journal existent ; le journal comptable n'est pas couvert | petit | F11 |

**Produits étudiés, à garder / à éviter**

| Produit | À garder | À éviter | Problème résolu pour une petite équipe |
|---|---|---|---|
| QuickBooks | la liste « à traiter » à côté des chiffres (Z1-1) ; masquer les montants (Z1-3) | la refonte imposée sans retour (Z1-5, R4-19) ; le clic qui n'ouvre plus le détail (Z2-11) ; « ventes » qui ne dit pas la même chose ailleurs (Z2-13) | savoir quoi faire, pas seulement combien |
| Zoho (Books, CRM) | « à encaisser » coupé en deux, non échu et en retard, qui ouvre la balance âgée (R1-17, Z1-18) ; filtre unique pour toute la page (R1-14) | montants exportés en texte (Z7-2) ; envois arrivés vides (R4-29) | savoir qui relancer en un clic |
| ServiceTitan, Jobber | un envoi programmé qui garde ses filtres (R2-4) ; taux et montants par vendeur (R2-17) | trois formules pour le même taux, qui dépasse 100 % (R2-15, R2-16) | un chiffre que tout le monde lit pareil |
| Sellsy, Odoo | journaux d'une période pour le comptable (R10-23) ; lot de factures en un fichier (R10-20) | impayés différents selon l'écran (Z2-24) | clore le mois sans recopier |

### 3.2 FACILITÉ

| Ce que font les meilleurs (pistes) | Ce que nous faisons | L'écart | La proposition |
|---|---|---|---|
| Une seule période en haut, appliquée à toute la page : Odoo, Zoho CRM, ServiceTitan (R1-3, R1-14, R2-6) | aucune période sur Reporting, Quote-to-Cash, Tableau commercial, Cohortes, SLA, terrain | grand | S2 |
| La définition près du chiffre, et le type de date : ServiceTitan, NHS England (Z2-21, Z2-34) | HT, TTC et date de référence rarement écrits | grand | S1 |
| Un état vide par bloc, jamais un « rien » pendant le chargement : NN/g, Carbon, GitLab (R7-30, R8-23, R8-25) | états présents mais inégaux ; 0 sur un échec | moyen | S3, S4 |
| Au téléphone, une colonne et moins de blocs : Salesforce, Power BI (Z4-2, Z4-7) | 4 chiffres, sans lien ; tableaux à défilement latéral sans indice | moyen | S5 |
| Une hausse n'est pas toujours bonne : le sens se règle par indicateur : Odoo (Z3-17) | variation sans règle écrite | moyen | S9 |
| L'heure de la dernière mise à jour lisible : Power BI (Z2-28) | absente | petit | S10 |

À éviter : tout redemander à l'utilisateur (filtre à valider par un bouton, Daftra (R6-6)) ; déplacer ce que les gens
connaissent sans leur laisser l'ancien écran (Xero, QuickBooks (Z1-13, R4-18)).

Lecture par les heuristiques de Nielsen (sur le code, pas sur l'écran) :

| Heuristique | Ce qui la heurte chez nous | Exigence |
|---|---|---|
| Visibilité de l'état du système | 0 affiché sur un échec ; export raté muet ; fraîcheur absente | S3, S4, S10 |
| Langage de l'utilisateur | codes bruts « Chantiers par statut », noms de champs du constructeur | S8 |
| Cohérence | même mot, formules différentes ; 6 formes de carte | F3, B1, B5 |
| Prévention de l'erreur | bouton montré puis refusé ; suppression d'un rapport croisé sans confirmation | S12, S8 |
| Reconnaître plutôt que se rappeler | chiffres à retenir d'un écran à l'autre ; destinataires saisis par numéro | F1, S8 |
| Sobriété | doublons, icônes de menu presque toutes identiques | S7 |

Clavier, mise au point visible et contrastes : **non établis** (il faut l'écran).

### 3.3 BEAUTÉ

| Ce que font les meilleurs (pistes) | Ce que nous faisons | L'écart | La proposition |
|---|---|---|---|
| La valeur au-dessus du graphique, trois graphiques par rangée au plus : Stripe (règle écrite pour Stripe Apps) (R8-2) | au moins 6 formes de carte de chiffre | grand | B1 |
| Moins de couleur dans l'habillage, la couleur réservée à l'état : Linear (R8-5, R8-8) | jetons respectés dans le code, sauf l'anneau dont la couleur vient du serveur | petit | B3 |
| Chaque graphique répond à une seule question : Shopify Polaris (R8-11) | titres par nom de donnée | moyen | B4 |
| Chiffres de même largeur, alignés à droite : Shopify, gouvernement de l'Alberta (Z6-27, Z6-26) | partiel ; « DH » et « MAD » mêlés | moyen | B2 |
| Un tableau unique sans menu, peu de mesures : Plausible (R8-12) | une vingtaine de routes | grand | F1, S7 |

À garder : la sobriété (Linear, Notion (R8-22)), la discipline des nombres. À éviter : les cartes « modernes » sans
hiérarchie et les grands vides (critiques de Xero (R8-29, R4-38)), la jauge (R7-10), le rouge partout (R8-31).
Écrans de référence nommés pour la comparaison par paires : accueil Stripe, tableaux Linear, Plausible (aucun n'a été vu ici).

## 4. Voix d'utilisateurs

On compte des **fils ou pages distincts** et des **sites distincts** : sans ouvrir les pages, le nombre d'auteurs n'est pas
comptable. Sous 3 fils, le thème est une « anecdote » et ne fonde rien.

| Thème (le problème, pas la fonction demandée) | Comptage | Langues | Statut |
|---|---|---|---|
| Mes chiffres ne sont pas les mêmes d'un écran à l'autre | 9 fils, 7 sites (Z2-15, Z2-17, Z2-24, Z2-25, Z2-30, Z2-31, R4-13, R5-6, R5-10) | EN, FR | thème |
| Les montants exportés sont du texte, je ne peux pas faire la somme | 8 fils, 5 sites (Z7-1, Z7-2, Z7-3, Z7-4, Z7-5, Z7-7, Z7-8, Z7-9) | EN, FR | thème |
| Je finis mes rapports dans un tableur, l'outil ne me donne pas ma vue | 8 fils, 5 sites (R4-7, R4-9, R4-10, R4-14, R4-15, R5-3, R5-12) | EN, FR (arabe : 3 annonces de travail sur Excel, lien non établi) | thème |
| On a changé mon écran sans me demander ; c'est plus lent ou plus vide | 5 fils, 3 sites (Z1-5, Z1-6, Z1-13, Z1-25, R4-18, R4-39) | EN | thème |
| L'export ignore le filtre que j'ai posé | 4 fils, 4 sites (Z7-23, Z7-24, Z7-25, Z7-26) | EN | thème |
| Le rapport programmé ne part plus, ou part vide | 7 fils, 3 sites (Z7-34, Z7-42, Z7-43, Z7-44, R4-29) | EN | thème |
| Le rapport reçu ne couvre pas les jours affichés à l'écran | 4 fils, 4 sites (Z7-36, Z7-38, Z7-39, R1-26) | EN | thème |
| Un mois entamé comparé à un mois entier fait croire à une chute | 4 fils, 4 sites (Z3-1, Z3-5, Z3-9, Z3-13) | EN | thème |
| Je ne sais pas quelle période couvre ce fichier | 4 fils, 4 sites (Z7-28, Z7-29, Z7-30, Z7-31) | EN | thème |
| Une hausse de coûts ou d'incidents s'affiche en vert | 3 fils, 3 sites (Z3-35, Z3-36, Z3-37) | EN | thème |
| Je vois un total et je ne peux pas l'ouvrir | 3 fils, 3 sites (Z2-4, Z2-10, Z2-11) | EN | thème |
| Au téléphone, les tableaux sont coupés | 4 fils, 2 sites (Z4-10, Z4-11, Z4-24) | EN | thème |
| Je veux le résultat de chaque vendeur sans bricoler | 5 fils, 1 site (R5-1, R5-4, R5-5) | FR (Dolibarr seul) | thème, un seul produit |
| Sortir les ventes du mois en HT, TVA, TTC pour le comptable | 4 fils, 2 sites (R10-16, R10-17, R10-18, Z7-10) | FR (surtout Sage) | thème, mince |
| Comparer à l'an dernier, en français | 1 fil, 1 site (R5-11) | FR | anecdote |
| Savoir d'où vient un rapport | 1 fil, 1 site (R6-5) | AR | anecdote |
| Trop de montants sensibles affichés en permanence | 1 fil, 1 site (Z1-14) | EN | anecdote |
| Voix marocaines, algériennes, tunisiennes, égyptiennes | 0 | — | **vide** |

## 5. Contre-arguments trouvés

- **Deux chiffres différents peuvent être justes tous les deux** : ventes signées et revenu réalisé n'ont pas la même date
  (Z2-21, Z2-22). Donc on ne force pas l'égalité partout : soit même formule, soit **un autre nom**. Repris dans F3.
- **Chacun son accueil** : plusieurs produits servent un accueil par rôle (Z1-23, R9-11). Chez nous la décision du 30/09/2026
  (même page, même ordre pour tous) l'emporte ; seul le périmètre des chiffres suit le rôle (D-ALEC-2).
- **Le classement des vendeurs** : une étude trouve le classement nominatif meilleur pour le quota (R9-24) ; une autre
  mesure environ 11 % de ventes en plus quand on retire le rang (R9-27). Rien pour une équipe de 2 à 5. La décision « pas de classement » tient.
- **Réagir à chaque variation fait perdre du temps** (Z3-21, Z3-24, Z3-25) : la comparaison (F12) reste discrète et n'allume aucune alerte.
- **Les chiffres qu'on regarde ne sont pas ceux sur lesquels on agit** : selon un sondage, 18 % regardent la trésorerie plusieurs
  fois par jour, 32 % une fois par mois (R3-1) ; rien ne prouve qu'un « regard du matin » change les décisions.
- **Le camembert n'est pas toujours mauvais** : pour une part d'un tout, il fait aussi bien ou mieux que des barres empilées (R7-8).
- **La densité n'est pas un défaut** : bien hiérarchisée, elle aide (R8-33, R8-30) ; un écran « aéré » a fait perdre de l'information aux clients de Xero.
- **L'envoi automatique peut nuire** : Xero a suspendu un courriel d'analyse parti sans relecture du comptable (Z1-17).
- **Un avis favorable aux refontes existe**, minoritaire (Z1-16, R8-32).

## 6. Le tableau des exigences

44 lignes : 34 gardées (19 en facilité et beauté, 15 en fonctions dont un différenciateur), 4 à confirmer, 6 rejetées. Niveaux :
14 en N1, 23 en N2, 7 en N3. Par axe : fonctions 22, facilité 13, beauté 9.

Lecture : **niveau** N1 / N2 / N3 (§ 1.1). **F** = attend une décision du fondateur. **E** = change un écran ou la définition d'un
chiffre servi (donc preuve à l'écran par le bureau avant le merge). **CI** = constructible et prouvable par les tests seuls. « Référence » =
la page à lire, **non lue**. Les tests cités sont des fichiers existants à étendre. « Gardée » reste soumise à la décision quand F = oui.

### 6.1 Fonctions

| id | axe | preuve | niveau | référence nommée | exigence observable | fini quand | décision proposée | F | E | CI |
|---|---|---|---|---|---|---|---|---|---|---|
| RPT-F1 | F | I3 tâche 1 ; `P/Reporting.jsx::Component` ; web Z1-1, Z1-10, Z1-18, Z1-20, Z1-23, R3-9 (6 pages, 5 sites) EN | N2 | Xero, accueil : https://blog.xero.com/product-updates/new-xero-homepage/ | Une page répond à « où en est l'affaire ? » : encaissé du mois, à encaisser dont en retard, CA facturé, devis envoyés et signés de la société, pipeline, chantiers en cours, puis la liste « à traiter ». Même page et même ordre pour tous, chiffres bornés à la portée du rôle. Le verdict du suivi commercial est repris du cockpit, jamais recalculé | Spec e2e : depuis l'accueil, les 7 chiffres lisibles sur 1 écran en 1 clic (5 écrans et environ 11 clics aujourd'hui), 3 appels au plus | gardée | oui | oui | non |
| RPT-F2 | F | I2 § 2 ; I4 n° 2, 3 ; `P/Reporting.jsx::ClickableStat` ; web Z2-1, Z2-3, Z2-5, Z2-7, Z2-4, Z2-10, Z2-11 (8 pages, 6 sites) EN | N2 | Salesforce, clic qui garde les filtres : https://help.salesforce.com/s/articleView?language=en_US&id=dashboards_view_filtered_report.htm&type=5 | Chaque chiffre ouvre la liste de SES dossiers, avec la même période et les mêmes filtres | Pour chaque chiffre de F1, un test compare le chiffre servi et le total de la liste ouverte : égaux au centime | gardée | non | oui | non |
| RPT-F3 | F | I4 R3, R4, R5, R6, R8, R10, R11, R12 ; D-ASOC-5, D-ADEV-1, D-AANA-VER-1 et 2 ; web Z2-13, Z2-15, Z2-19, Z2-24, R4-13, R5-6, R2-16 (9 pages, 6 sites) EN, FR | N2 | ServiceTitan, « pourquoi mes totaux diffèrent » : https://help.servicetitan.com/docs/why-don-t-my-report-totals-match | Un même mot = une même formule que Ventes ; si la formule doit différer, le nom diffère | Un test d'égalité avec le sélecteur de Ventes par chiffre (`tests_aana_ca_dashboard`, `tests_kpi_alertes`, `tests_commercial`) ; sur les 28 divergences d'I4, 0 côté Reporting sans test ou sans nom distinct | différenciateur | non | oui | non |
| RPT-F4 | F | I4 R1, R3 ; I3 ; `P/Reporting.jsx::Component` (aide « Factures payées ») | N1 | sans objet (erreur de libellé) | En attendant F5, les libellés disent vrai : « Encaissé HT, factures émises le mois X », « En attente, HT » ; l'aide « Factures payées » disparaît ; le lien ouvre les factures comptées | `P/Dashboard.cockpit.test.jsx` : libellés exacts présents, « Factures payées » absent | gardée | non | oui (libellé seul) | oui |
| RPT-F5 | F | I4 R1 ; `R/metriques_ca.py::encaisse_ht` ; V6 (§ 8) | N1 | sans objet | « Encaissé du mois » = argent reçu dans le mois, à la date du paiement, servi par le sélecteur de Ventes | Test : facture de décembre payée en janvier → 0 en décembre, tout en janvier ; égal à l'écran Encaissements | gardée | oui | oui | non |
| RPT-F6 | F | I4 R2 (n° 31) ; D-ADEV-1 ; `R/pipeline.py::_lead_value` | N1 | sans objet | La valeur d'un lead signé est celle du devis signé en vigueur ; pour les autres étapes, le devis en jeu | `tests_commercial` : signé 100 000 puis version 120 000 en brouillon → 100 000 | gardée | non | oui | non |
| RPT-F7 | F | I3 tâche 3 ; `V/journal_view.py::journal_ventes` ; web R10-23, R10-17, R10-16, R10-3, Z5-1, R5-22 (8 pages, 5 sites) FR | N2 | Sellsy, journaux par période : https://help.sellsy.com/fr/collections/18845958-suivi-financier | Un seul geste « paquet du mois » : journal des ventes, encaissements (date, montant, mode, facture, client, ICE), balance âgée arrêtée au dernier jour ; mois proposé = mois clos ; TVA selon le régime réel | 1 écran et 3 clics au plus ; total des encaissements du fichier = écran Encaissements ; total du journal = résumé TVA ; le vrai comptable dit « rien à ressaisir » sur un mois d'essai | gardée | oui | oui | non |
| RPT-F8 | F | I2 § 2 ; `R/views.py::dashboard`, `R/reports.py::sales_report` ; web Z7-1, Z7-2, Z7-7, Z7-9, Z7-23, Z7-25, Z7-28, Z7-31, Z7-17 (9 pages, 8 sites) EN, FR | N2 | Salesforce, export « lignes seules » : https://graphed.com/blog/how-to-export-salesforce-report-to-excel | Tout export de Reporting : montants en nombres, dates en dates, ICE en texte, filtres de l'écran appliqués, période dans le nom et en tête, coupure annoncée (« 5 000 lignes sur 7 200 ») | Test qui ouvre le fichier : types des cellules, `somme(colonne) = total affiché`, nom contenant la période (`tests_reports`) | gardée | non | non | oui |
| RPT-F9 | F | I3 3c ; `R/balance_export.py::balance_agee_export`, `::balance_agee_rows` ; web Z2-20, R1-17, Z1-18 (3 pages, 2 sites) EN, trop mince pour N2 | N1 | Zoho Books, créances : https://www.zoho.com/books/help/dashboard/ | La balance âgée exportée porte sa date d'arrêté, suit la tranche choisie, a une feuille « détail par facture » et l'ICE | `tests_balance_export` : date d'arrêté en tête et dans le nom ; filtre 31-60 → seules ces lignes ; total du détail = total du résumé | gardée | non | non | oui |
| RPT-F10 | F | I3 tâche 2 ; `CrmInsightsPanel.jsx::MesChiffresCard` ; `apps/crm/clients_selectors.py::compute_attainment` ; web R9-1, R9-4, R9-11, R1-30, Z3-28, Z3-31, R2-17 (6 pages, 5 sites) EN | N2 | Pipedrive, objectifs : https://support.pipedrive.com/en/article/insights-goals | « Mes chiffres » : période au choix (ce mois, mois dernier, trimestre, libre), devis envoyés, signés, CA signé HT à la date de signature, objectif avec cible, réalisé et reste ; la liste derrière ; jamais les montants d'un collègue hors portée | « Mois dernier » en 2 clics (impossible aujourd'hui) ; test : devis créé en décembre, signé en janvier → compté en janvier ; compte à portée « soi » → aucun montant d'un autre | gardée | oui (commission affichée ou non) | oui | non |
| RPT-F11 | F | I1b C5, § 5 ; `R/rapport_abonnements.py::envoyer_rapports_planifies`, `R/saved_reports_api.py::EnvoiRapportViewSet` ; web R1-15, R2-4, Z7-34, Z7-42, Z7-36, Z7-47, Z7-48 (9 pages, 7 sites) EN | N2 | Looker, historique des envois : https://docs.cloud.google.com/looker/docs/best-practices/flows/email-delivery-failures-troubleshooting | Un envoi programmé écrit la période couverte (heure du Maroc), signale l'échec à son propriétaire, n'envoie pas un rapport vide, et se crée depuis l'écran | Tests : « mois dernier » lancé le 1er à 0 h 30, heure de Casablanca → du 1er au dernier jour du mois clos ; échec → notification ; rapport vide → statut « rien à envoyer » | gardée | oui (retirer ou brancher les envois du constructeur) | oui | non |
| RPT-F12 | F | I4 n° 41 ; `R/views.py::_prior_period` (`comparison` servi, pas affiché) ; web Z3-1, Z3-9, Z3-13, Z3-7, Z3-12, Z3-15, R1-24 (7 pages, 6 sites) EN | N2 | Metabase, période incomplète : https://www.metabase.com/learn/grow-your-data-skills/business-analysis-methods/how-to-read-trends | Un mois entamé se compare aux **mêmes jours** du mois précédent, et au choix de l'an dernier ; les dates comparées sont écrites | Test au 10 du mois : comparaison du 1er au 10, pas au mois entier ; texte « du 1 au 10 déc. » présent | gardée, discrète (aucune étude ne mesure l'effet) | non | oui | non |
| RPT-F13 | F | I4 R7, R9 ; `R/insights.py::profitability`, `R/search.py::notifications` | N1 | sans objet (défaut) | Les montants se trient comme des nombres ; la notification d'impayés compte avant de couper | `tests_insights` : 100 000 avant 90 000 ; `tests_search` : 25 impayés → « 25 » | gardée | non | oui (défaut corrigé) | oui |
| RPT-F14 | F | I1b C1, C4, C6 | N1 | sans objet (droits) | Un classeur partagé en lecture ne se modifie pas ; les rapports SAV et d'intégrité exigent le droit de lecture du module ; un partage sans rôle ne montre rien | `tests_classeur`, `tests_sav_pivot`, `tests_integrity` : 403 attendu pour un compte sans droit, rouge avant correction | gardée | non | non | oui |
| RPT-F15 | F | I1b C2, C3 | N1 | sans objet (droits) | La cloche et le calendrier ne montrent garanties, contrats et visites qu'à qui peut lire ces modules, dans sa portée | `tests_search`, `tests_calendar` : compte sans droit SAV → 0 nom de client ; le bureau vérifie que personne ne perd une information utile | gardée | non | oui | non |
| RPT-F16 | F | `R/insights.py::profitability` (chantiers annulés comptés, I1a) ; web R2-13, R2-22, R2-27, R2-30, R2-33 (7 pages, 5 sites) EN | N2 | ServiceTitan, coûts par chantier : https://help.servicetitan.com/docs/job-costing-summary-report-1.md | La marge par chantier écrit quand un coût manque et exclut les chantiers annulés ; jamais visible d'un client ni de qui n'a pas le droit | Savoir d'abord si nos coûts sont saisis (lecture par le bureau) | à confirmer | oui | oui | non |
| RPT-F17 | F | I4 R11 ; web R2-3, R2-18 (3 pages, 2 sites) EN | N3 | OpenSolar : https://www.opensolar.com/product-updates/release-3-10/ | « kWc signés » et « délai signature → pose » : chiffres du métier, à définir chez nous (aucun produit étudié n'en publie une définition) | Définition écrite et validée | à confirmer par lecture de page | oui | oui | non |
| RPT-F18 | F | décisions du 30/09/2026 et D-ALEC-2 ; web R9-24, R9-27 (4 pages, 4 sites) EN | N1 | sans objet | Note unique ou nouveau classement de personnes | — | **rejetée** : contraire à la décision ; études contradictoires. L'onglet « Classement » existant (`P/reporting/CommercialDashboard.jsx`) est à soumettre au fondateur | oui | oui | non |
| RPT-F19 | F | décision du 30/09/2026 ; web Z1-23, R9-11 (2 pages, 2 sites) EN | N1 | sans objet | Un accueil différent par rôle | — | **rejetée** : « même page, même ordre pour tous » | non | oui | non |
| RPT-F20 | F | I2 § 4 ; web R4-14, R4-15, R1-20 (3 pages, 2 sites) EN | N3 | sans objet | Un constructeur de rapports plus riche | — | **rejetée** : deux outils libres existent déjà et sont peu praticables ; la sortie tableur propre (F8) répond au besoin | non | oui | non |
| RPT-F21 | F | web R10-8, R10-23, Z5-3 (5 pages, 3 sites) FR, EN | N3 | sans objet | Fichier de déclaration de TVA (SIMPL-TVA) ou FEC produit par l'ERP | — | **rejetée** ici : travail du logiciel comptable ; calendrier marocain non vérifié | non | non | non |
| RPT-F22 | F | web Z7-54, Z7-55 (2 pages, 2 sites) EN | N3 | sans objet | Résumé quotidien par WhatsApp | — | **rejetée** : seules des offres commerciales l'appuient ; un envoi de trop se désactive | non | non | non |

### 6.2 Facilité

| id | axe | preuve | niveau | référence nommée | exigence observable | fini quand | décision proposée | F | E | CI |
|---|---|---|---|---|---|---|---|---|---|---|
| RPT-S1 | S | I3 « définitions qui obligent à recouper » ; I4 ; web Z2-21, Z2-34, R1-18, Z2-14, R5-6 (6 pages, 6 sites) EN, FR | N2 | NHS England, icône d'information : https://nhsengland.github.io/data-viz-community-of-practice/dashboard_design/information | Chaque chiffre d'argent porte « HT » ou « TTC », sa période, et une définition d'une phrase au toucher | Test : 0 carte d'argent sans « HT »/« TTC » ni période sur les écrans du § 7 | gardée | non | oui | non |
| RPT-S2 | S | I2 § 2 (six écrans sans période, trois « sur cette période » sans période) ; web R1-3, R1-14, R2-6, R6-6 (4 pages, 4 sites) EN, AR | N2 | Odoo, filtres globaux : https://www.odoo.com/documentation/18.0/applications/productivity/spreadsheet/global_filters.html | Une seule période par page, en haut, réglée sur le mois en cours, gardée dans l'adresse, appliquée à tous les blocs sans bouton « valider » | Test : changer la période change tous les appels ; « sur cette période » introuvable sans dates à côté | gardée | non | oui | non |
| RPT-S3 | S | I2 § 2 (0 sur un échec, liste vide sur une erreur) ; web R7-30, R7-31, R8-24, R8-25 (4 pages, 4 sites) EN | N2 | NN/g, états vides : https://nngroup.com/articles/empty-state-interface-design | Quatre états par bloc : chargement, vide expliqué, erreur avec « Réessayer », rempli. Jamais 0 pour un échec | Dans chaque `P/reporting/<Nom>.test.jsx` : réponse 500 → « Réessayer » visible et aucun « 0 » | gardée | non | oui (défaut corrigé) | oui |
| RPT-S4 | S | I2 § 2 (exports muets, `P/Reporting.jsx`, `P/Rapports.jsx`) | N1 | sans objet (défaut) | Un export raté le dit | `P/rapports-droits.test.jsx` : export en échec → « L'export n'a pas pu être fait. Réessayez. » | gardée | non | oui (défaut corrigé) | oui |
| RPT-S5 | S | I3 (téléphone) ; I2 (téléphone) ; web Z4-2, Z4-7, Z4-10, Z4-24, Z4-26, Z4-31 (10 pages, 6 sites) EN | N2 | NN/g, tableaux sur mobile : https://www.nngroup.com/articles/mobile-tables/ | Au téléphone : une colonne, les chiffres de F1 (et les siens pour la commerciale), cibles d'au moins 24 × 24 px, tableaux lisibles sans deviner qu'il reste des colonnes | Spec e2e à 390 × 844 : aucune page plus large que l'écran ; 0 cible sous 24 px ; montant impayé lisible en 2 clics | gardée | non (l'accueil mobile est hors des deux dossiers Reporting : à coordonner) | oui | non |
| RPT-S6 | S | I2 ; `P/reporting/DashboardConfigPage.jsx` (réglage sans effet) | N1 | sans objet | L'écran « Configuration des tableaux de bord » agit, ou disparaît du menu | Un réglage enregistré change l'écran visé, ou la route n'existe plus | gardée (recommandation : retirer) | oui | oui | non |
| RPT-S7 | S | I2 § 4 (doublons, noms proches, icônes) ; web R4-18, R4-39, R8-12 (4 pages, 3 sites) EN | N2 | Plausible, un seul tableau : https://docs.plausible.io/guided-tour | Un sujet = un endroit ; noms, titres d'onglet et icônes distincts | Créances à 1 endroit (4 aujourd'hui) ; 0 page sans titre ; 0 icône partagée par deux entrées du menu | gardée | oui (liste des écrans à fondre) | oui | non |
| RPT-S8 | S | I2 (codes bruts, suppression sans confirmation, destinataires par numéro) | N1 | sans objet (défaut) | Libellés français, confirmation avant suppression, destinataires choisis par nom | `FR/RapportBuilderPage.test.jsx`, `FR/module.config.test.jsx` : aucun code brut, confirmation demandée, nom proposé | gardée | non | oui (défaut corrigé) | oui |
| RPT-S9 | S | `R/views.py::dashboard` (`comparison`) ; tokens `Stat` ; web Z3-17, Z3-35, Z3-36, Z3-37, Z3-18, Z3-19, R8-36 (8 pages, 8 sites) EN | N2 | Odoo, « une hausse est-elle bonne ? » : https://www.odoo.com/documentation/15.0/fr/applications/finance/accounting/reporting/customize.html | Chaque variation montre l'écart en dirhams ou en nombre à côté du pourcentage, avec un sens bon ou mauvais propre au chiffre ; pas de pourcentage si la base est nulle ou très petite | Tests : impayés en hausse → ton négatif ; base 0 → pas de « % » | gardée | non (seuil de départ : base sous 5) | oui | non |
| RPT-S10 | S | I1b (chiffres mis en cache ou envoyés) ; web Z2-28, Z2-29, Z2-31, Z2-33, R4-26 (5 pages, 4 sites) EN | N2 | Power BI, heure d'actualisation : https://learn.microsoft.com/power-bi/consumer/end-user-fresh | « À jour au JJ/MM à HH:MM » sur tout chiffre gardé en mémoire, exporté ou envoyé | Test : la réponse porte l'heure du calcul et l'écran l'affiche | gardée | non | oui | non |
| RPT-S11 | S | web Z1-3, Z1-14 (2 pages, 2 sites) EN | N3 | QuickBooks, mode confidentialité : https://quickbooks.intuit.com/learn-support/en-us/help-article/product-setup/customize-home-page-quickbooks-online/L0ryPsyjD_US_en_US | Un bouton masque les montants quand un client regarde l'écran | — | à confirmer par lecture de page | oui | oui | non |
| RPT-S12 | S | I3 tâche 2 ; `P/reporting/BalanceAgeePage.jsx::BalanceAgeePage` ; D-ADRG-15 | N1 | sans objet (défaut) | Le bouton d'export n'apparaît qu'à qui a le droit, ou grisé avec la raison | `P/reporting/BalanceAgeePage.test.jsx` : sans `reporting_export` → pas de bouton actif | gardée | non | oui (défaut corrigé) | oui |
| RPT-S13 | S | méthode « neuf à côté de l'ancien » (`ETAT.md`) ; web Z1-5, Z1-13, Z1-25, R4-18, R4-19, R4-41, R8-31 (6 pages, 3 sites) EN | N2 | Xero, demandes de garder l'ancien accueil : https://productideas.xero.com/forums/966063-new-homepage/suggestions/50098983-homepage-simplify-layout | Un écran refait vit à côté de l'ancien, avec un retour en un clic, jusqu'à l'accord du fondateur | Lien « Ancien écran » présent ; retrait seulement après un oui écrit | gardée | oui | oui | non |

### 6.3 Beauté

| id | axe | preuve | niveau | référence nommée | exigence observable | fini quand | décision proposée | F | E | CI |
|---|---|---|---|---|---|---|---|---|---|---|
| RPT-B1 | B | I2 § 3 (6 formes) ; `docs/ui-redesign/tokens.md` (`Stat`) ; web R8-2, R8-36, Z6-3, R8-37 (4 pages, 4 sites) EN | N2 | Stripe, graphiques : https://docs.stripe.com/stripe-apps/patterns/chart-layout | Une seule carte de chiffre, bâtie sur `Stat` : libellé, valeur, unité, variation, définition | 1 composant de carte dans `P/reporting` et `FR` (6 formes aujourd'hui), compté par test de source | gardée | non | oui | non |
| RPT-B2 | B | I2 § 3 (DH / MAD, 0 ou 2 décimales) ; tokens (chiffres de même largeur) ; web Z6-26, Z6-27, R8-17 (4 pages, 4 sites) EN | N2 | Alberta, tableaux : https://design.alberta.ca/examples/display-numbers-in-a-table-so-they-can-be-scanned-easily | Montants à droite, chiffres de même largeur, une seule étiquette de monnaie (MAD, celle de `lib/format.js::formatMAD`), une règle de décimales | Test de source : 0 « DH » et 0 formatage local dans le périmètre | gardée | non | oui | non |
| RPT-B3 | B | `P/Reporting.jsx::Component` (`entry.color` du serveur) ; tokens (`StatusPill`) ; web R8-5, R8-8, R8-11, R7-21, R7-22, Z6-8 (6 pages, 5 sites) EN | N2 | Linear, refonte 2024 : https://linear.app/now/how-we-redesigned-the-linear-ui | Fond neutre, un accent ; la couleur ne sert qu'au sens et n'est jamais seule (mot ou signe à côté) | 0 couleur venue du serveur ; captures en niveaux de gris encore lisibles | gardée | non | oui | non |
| RPT-B4 | B | I2 (anneau, `ui/charts`) ; web R8-11, R8-22, R7-2, R7-10, Z6-5, Z6-7, Z6-13, R8-27 (11 pages, 9 sites) EN | N2 | Shopify Polaris, graphiques : https://polaris.shopify.com/design/data-visualizations | Un graphique = une question, écrite en titre ; barres pour comparer (départ à zéro), courbe pour une évolution ; quadrillage horizontal léger ; 5 séries au plus, même couleur pour la même chose partout | Chaque graphique des écrans du § 7 a un titre en question ou en phrase et 5 séries au plus | gardée | non | oui | non |
| RPT-B5 | B | I2 § 3 (3 largeurs, 5 en-têtes, 6 tableaux) ; web R8-4, R8-30, R8-33, R4-38 (4 pages, 3 sites) EN | N2 | Linear, densité : https://linear.app/now/how-we-redesigned-the-linear-ui | Une largeur, un en-tête, une forme de tableau ; autant de lignes utiles visibles qu'avant | 1 en-tête et 1 tableau par test de source ; nombre de lignes visibles à 1440 × 900 au moins égal à l'ancien écran | gardée | non | oui | non |
| RPT-B6 | B | I2 § 3 (6 tailles de texte) ; `L5.md` § 3 bis (3 au plus) | N1 | sans objet (règle maison) | Trois tailles de texte au plus par écran (hors mode TV) | Script de mesure : 3 tailles calculées au plus par écran du § 7 | gardée | non | oui | non |
| RPT-B7 | B | I2 (contrastes non établis) ; tokens (clair et sombre) ; web R7-24, R8-26, Z6-28, Z6-29 (5 pages, 4 sites) EN | N2 | W3C, contraste non textuel : https://www.w3.org/WAI/WCAG21/Understanding/non-text-contrast | Texte à 4,5:1 au moins, traits et zones de graphique à 3:1 au moins, en clair et en sombre | Contrôle automatique d'accessibilité : 0 violation ; couleurs de graphique mesurées sur les deux fonds | gardée | non | oui | non |
| RPT-B8 | B | web Z6-1, Z6-10, Z6-17, Z6-22, Z6-25 (6 pages, 3 sites) EN | N3 | Carbon, hauteurs de ligne : https://carbondesignsystem.com/components/data-table/style | Valeurs exactes : chiffre 24 px, libellé 14 px, axes 12 ou 14 px (sources en désaccord), lignes de tableau 40 ou 48 px | — | à confirmer par lecture de page ; le bureau tranche sur maquette | non | oui | non |
| RPT-B9 | B | web R7-10, R7-4 (2 pages, 2 sites) EN | N3 | NN/g : https://www.nngroup.com/articles/dashboards-preattentive/ | Jauges et cadrans | — | **rejetée** : lecture imprécise, place perdue | non | oui | non |

### 6.4 Ce que la CI peut prouver seule (à construire d'abord)

F4, F8, F9, F13, F14, S3, S4, S8, S12. Tout le reste se construit sur la branche et attend la preuve à l'écran du bureau.

## 7. Écrans à refaire (liste fermée, dans l'ordre)

| n° | Écran | Exigences portées | Pourquoi dans cet ordre |
|---|---|---|---|
| 1 | **Le regard du matin** (`/reporting`) | F1, F2, F3, F5, F6, F12, S1, S2, S3, S5, S7, S9, S10, B1 à B7 | la tâche la plus fréquente et la plus dispersée |
| 2 | **Mes chiffres** (aujourd'hui `/reporting/commercial` et Quote-to-Cash) | F10, F2, F6, S1, S2, S5, S9, B1, B4 | la commerciale n'a ni période, ni cible, ni téléphone |
| 3 | **Rapports et paquet comptable** (`/rapports`) | F7, F8, S2, S4, S8, B2, B5 | supprime une recopie mensuelle |
| 4 | **Balance âgée** | F9, F3, S5, S12, B2, B5 | l'argent à relancer ; destination du clic « en retard » |
| 5 | **Envois programmés et « Mes rapports »** | F11, S3, S8, S10, B5 | deux écrans pour les mêmes objets |

Les autres écrans (Cohortes, SLA SAV, terrain, scorecard, pilotage, TV, partage, classeurs) ne sont **pas** refaits : seuls
S3, S8, B2 et les droits (F14, F15) s'y appliquent. Le bloc « Achats → paiement » et l'écran « Envois programmés », que le
fondateur a fait brancher (D-AANA-036-BRANCHER), sont conservés.

**Mots d'ambiance proposés** (à valider sur maquette) : **calme, net, compact, fiable, sobre**.
- calme : fond neutre, un accent, aucune alerte pour une variation ordinaire ;
- net : une valeur, une unité, une définition ;
- compact : pas moins d'information visible qu'aujourd'hui ;
- fiable : le chiffre ouvre sa liste, l'heure est écrite ;
- sobre : ni jauge, ni dégradé, ni illustration répétée.

## 8. Constats à remettre à la session Ventes (on ne touche pas à ses fichiers)

Argent et droits d'abord. Lus dans le code, non mesurés.

| n° | Ce qui ne va pas | Pour qui, effet | Ancre | Source |
|---|---|---|---|---|
| V1 | « Reste dû » et « Montant payé » des rapports croisés ignorent avoirs, retenues, abandons, notes de débit, escompte, avances | le comptable : une facture de 12 000 avec un avoir de 3 000 sort à 12 000 dus au lieu de 9 000 | `V/bi_datasets.py::factures_queryset` | I4 n° 17, 18 |
| V2 | les paiements rejetés sont additionnés | un chèque rejeté de 15 000 compte comme encaissé | `V/bi_datasets.py::paiements_queryset` | I4 n° 20 |
| V3 | « Analyse de facturation » montre **toute la société** à un rôle limité à ses affaires (D-ALEC-2), brouillons compris, sans retirer les avoirs (D-ASOC-5) | une commerciale lit la facturation de tous les clients | `V/selectors_facturation.py::analyse_facturation`, `V/insights_view.py::analyse_facturation_view` | I3, I4 n° 10 |
| V4 | « Facturé » de Quote-to-Cash sans retirer les avoirs ; le délai moyen de paiement en hérite | 11 000 facturés et un avoir de 3 000 s'affichent 11 000, pas 8 000 (D-ASOC-5) | `V/selectors_facturation.py::kpis_q2c_periode` | I4 n° 5, 8, 9 |
| V5 | une avance sans facture comptée d'un côté, pas de l'autre | deux « Encaissé » pour le même mois ; bloque RPT-F5 | `V/selectors_facturation.py::kpis_factures`, `::kpis_q2c_periode` | I4 n° 9 |
| V6 | la carte « Acceptés » perd une vente signée en cours de révision (D-ADEV-1) | ventes signées sous-comptées | `V/selectors_listes.py::synthese_liste_devis` | I4 n° 26 |
| V7 | le pipeline compte des devis expirés | valeur trop haute | `V/dashboard_view.py::dashboard_quote_to_cash` (règle prête : `V/utils/expiry.py::q_expire_a_la_volee`) | I4 n° 29, 30 |
| V8 | brouillons, annulées et versions remplacées dans les totaux par défaut | totaux de rapports croisés gonflés | `V/bi_datasets.py` | I4 n° 19, 37 |
| V9 | aucun export des encaissements | recopie ligne à ligne chaque mois ; bloque RPT-F7 | `V/exports.py`, `P/ventes/PaiementsPage.jsx` | I3 3b |
| V10 | le journal comptable propose le mois en cours, pas le mois clos ; le grand-livre existe au serveur mais pas à l'écran | un champ à corriger chaque mois | `useFactureCompta.js`, `V/journal_view.py::export_comptable` | I3 3a |
| V11 | le taux de conversion des devis conçus peut dépasser 100 % (mesuré : 200 %) | tuile fausse au menu d'accueil | `V/reports.py::kpi_ventes` | `parite-executee.md` |
| V12 | le jeu de données des factures plante s'il est lu objet par objet (annotation `total_ht`) | aucun effet à l'écran trouvé ; piège pour un futur export | `V/bi_datasets.py::factures_queryset` | `parite-executee.md` |

À transmettre aussi, hors Ventes et hors Reporting :
- **Import / export** : l'Excel des factures n'a aucun montant et ignore les filtres (`apps/dataimport/exports_view.py::_factures_rows`).
- **Accueil** (`P/Dashboard.jsx`) : « 6 derniers mois » sans filtre ; encours recalculé à l'écran avec d'autres tranches ; « CA signé » daté de
  la création du devis ; tous les devis chargés pour compter (`ventesSlice.js::fetchDevis`).
- **Accueils mobiles** (`features/offlinesync/mobile/`) : aucun chiffre pour la commerciale, ni impayés ni encaissements pour le fondateur (S5).

Correspondance avec I4 : V1, V2 = V1, V2 ; V3 et V4 = V3 ; V5 = V6 ; V6 = V5 ; V7 = V4 ; V8 = V7 ; V9 et V10 viennent d'I3.

## 9. Contre-lecture (01/01/2027, trois agents neufs)

Méthode réelle : recoupement par recherches indépendantes (170 recherches), AUCUNE page ouverte — la session ne peut
pas lire le web. Ce n'est donc pas la contre-lecture « page lue » de `L5.md` § 3 bis ; elle reste due (décision D20).
Détail : `recherche/CONTRE-LECTURE-1.md`, `-2.md`, `-3.md`.

| Tranche | Affirmations | Recoupées | Recoupées ailleurs | Déformées | Adresse douteuse | Non recoupées |
|---|---|---|---|---|---|---|
| 1 (n° 1-45) | 45 | 31 | 9 | 4 | 0 | 1 |
| 2 (n° 46-90) | 45 | 31 | 5 | 3 | 0 | 6 |
| 3 (n° 91-129 + 20 % du reste) | 54 | 39 | 10 | 1 | 0 | 4 |
| Total | 144 | 101 | 24 | 8 | 0 | 11 |

Déformées, et ce que cela change :
- n° 9 (Jobber : un nombre de rendez-vous, pas un montant) — retirée de l'appui de F1 et F19 ; F1 garde 5 sites.
- n° 17 (QuickBooks : fil sur les rapports de la version bureau) — retirée de l'appui de F2 ; F2 reste N2.
- n° 19 (« TTC » non retrouvé) — S1 : l'appui web porte sur « le chiffre dit ce qu'il contient », pas sur HT/TTC ;
  la mention HT/TTC repose sur notre inventaire (N1).
- n° 39 et n° 124 (Pipedrive : la visibilité des objectifs dépend des droits) — F10 : ne rien affirmer sur « chacun
  voit son objectif par défaut » ; la règle de portée vient de nos décisions (D-ALEC-2).
- n° 70 (barre de filtres : Odoo 19, pas 18) — S2 : référence à citer en version 19.
- n° 64 (thème sombre : une source dit d'inverser toutes les couleurs, l'autre non) — B7 : sources en désaccord ;
  seule la règle de contraste (W3C) est retenue.
- n° 63 (liseré « 1 px », optionnel) — détail de B3, sans effet sur l'exigence.
Non recoupées notables : n° 53 (« 5 à 6 couleurs au plus ») et n° 57, 99 (B4) ; n° 127 (Sage 100, F7) ; n° 125
(pages par rôle, F19 déjà rejetée). B4 garde ses autres sites ; aucune exigence ne change de statut.
