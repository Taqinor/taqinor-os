# Rejeu à l'écran du lot 2 ventes

Pile de revue : écran `http://127.0.0.1:5251`, API `http://127.0.0.1:8041`, code `e778715c7` (tête de `origin/l5-ventes/lot2-defauts`), copie anonymisée. Santé de l'API : 200. Date du système : 01/01/2027. Les images sont dans `captures/`.

Bilan après deux passes : 15 tâches vues, 1 pas jouée (ATCH60, aucun écran), aucune fausse dans ce qui a été joué. La première passe s'est arrêtée avant ADNV2, ADNV6, ADNV37 et ADNV40 ; elles sont jouées dans la « Deuxième passe » en fin de fichier.

## Résultats par tâche

| Tâche | Résultat | Preuve |
|---|---|---|
| ADNV39 / 30 / 32 (capacité nominale) | vu, avec limites (voir dessous) | `captures/adnv39-9x5kwh-p3-fr-en-ar.png`, `captures/adnv32-depart-une-batterie-p2-fr-en-ar.png`, `captures/adnv39-dialogue-pdf-liste.png`, `captures/envoye-2812-p2-avant-apres.png`, `captures/deja-envoyes-inchanges.png` |
| ADNV1 | vu | `captures/adnv1-refus-ligne-a-la-main.png` ; API de DEV-202611-0081 avant et après chaque geste |
| ADNV31 | vu | réponses API (dessous) ; `captures/adnv31-35-proposal.png` |
| ADNV35 | vu | réponse API (dessous) ; `captures/adnv31-35-proposal.png` |
| ADNV3 | vu (API) | réponse API (dessous) |
| ADNV34 | vu | API `assistant-liste` = `captures/adnv34-ecran-devis-statuts.png` |
| ADNV36 | vu (API) | réponses API (dessous) |
| ADNV5 | vu (API) | réponses API (dessous) |
| ADNV33 | vu (API) | réponses API (dessous) |
| ADNV2 | vu (API) | deuxième passe, réponses de `devis/auto` (dessous) |
| ADNV6 | vu | `captures/adnv6-apercu-resynchro.png`, `captures/adnv6-devis-apres.png` |
| ADNV37 | vu (API) | deuxième passe, réponses API (dessous) |
| ADNV40 | vu | `captures/adnv40-passer-outre.png`, `captures/adnv40-apres-retour.png` |
| ATCH60 | pas joué | aucun écran (note du lot) |

## Détail des preuves

### ADNV39 / 30 / 32
- DEV-202611-0083 (industriel), ligne batterie portée par l'API à 9 × Dyness 5 kWh (5,12 nominal) : page 3 du PDF « batterie de 46,1 kWh » en fr, « 46.1 kWh battery » en en, « بطارية بسعة 46.1 » en ar. Aucune occurrence de « utiles », « usable » ou « مفيدة ». Totaux : sans 152 600 inchangé, avec 314 700 → 335 700 (suite de mon changement de quantité).
- Départ à une batterie : la phrase imprime la valeur nominale, « 1 batterie de 16,08 kWh » (fr, en, ar sur DEV-202611-0080). Sur un devis commercial envoyé ré-enregistré (DEV-202611-0087), « 15,27 kWh utiles » devient « 16,08 kWh ».
- Le PDF ouvert par le dialogue de la liste des devis a le même texte que `/proposal` en fr.
- Limites : « 1 batterie de 5,12 kWh » non reproduit (le calcul compose un module de 16 kWh). Le cas 9 × 5 kWh n'a été joué qu'en industriel ; le devis commercial ré-enregistré pour ce cas (DEV 2810) n'imprime aucune capacité.

### ADNV1
DEV-202611-0081 : panneaux à 950 HT, « Transport » 3 000 HT ajouté, enregistré, « Batteries au départ » = 1 : total sans batterie inchangé (146 600), prix 950 gardé, une seule ligne panneaux par option (35 sans, 50 avec), Transport gardé. Retour à la version précédente : Transport présent, total 146 600. Batterie « avec » remplacée à la main par 3 × Dyness 5 kWh, puis 2 batteries demandées : refus 409 qui nomme la ligne (« La ligne « Batterie Dyness 5 kWh » (quantité 3) a été posée à la main... Rien n'est changé »), lignes identiques avant et après.

### ADNV31 et ADNV35 (devis DEV-202701-0001, créé pour le rejeu)
- `remplacer` une ligne commune par une batterie sans variante : 409 `produit_hors_option`, « ne va que dans l'option avec batterie : rien n'est changé », totaux inchangés (197 100 / 286 100).
- `ajouter` une batterie sans variante : 200, ajoutée à « avec » seulement (sans 197 100 inchangé, avec 286 100 → 300 100).
- `supprimer` la ligne commune « Transport » de l'option « sans » : 200, ligne 19812 rendue `retiree`, quantité 1, alerte « La ligne « Transport » reste dans l'option avec batterie. » ; sans 197 100 → 195 300, avec inchangé.
- PDF `/proposal` : sans 195 300, avec 300 100, « batterie de 37,3 kWh », aucune batterie dans l'option 1. Mêmes chiffres qu'à l'écran d'édition (195 300 ; 3,5 et 4,1 ans ; 47 753 et 63 054 HT).

### ADNV3
`GET ventes/assistant/catalogue/?genre=batterie&kwh=5` : `nombre` 1, `prix_ttc_total` 14000.00. `kwh=10` : `nombre` 2, 28000.00. Aucun champ d'achat, de marge ou de coût.

### ADNV34
`assistant-liste` par statut : brouillon 100, envoyé 1, accepté 16, refusé 4, expiré 569. Tuiles de l'écran Devis : identiques (690 devis).

### ADNV36
`limite=²` : 400 sur `catalogue`, `impayes`, `factures` et `devis/assistant-liste`. `client=²` et `kwh=²` : 400.

### ADNV5
Lead monophasé : `devis/auto {nb_panneaux: 14, onduleur_kw: 10}` → 201, « Onduleur réseau 10kW » monophasé. `onduleur_kw: 12` → 409 « Aucun onduleur réseau monophasé de 12 kW au catalogue. Tailles les plus proches : 5 kW, 10 kW. » (le catalogue ayant un 10 kW mono, le cas « sans mono » a été joué à 12 kW).

### ADNV33
Lead moyenne tension sans visite, drapeau envoyé dans `etude_params` : `replace-lines`, `devis/atomic`, `devis/auto` et `PATCH etude-params` répondent tous 409 « Devis final impossible : ce site demande une visite technique avant le devis final (...) ». Devis témoin inchangé (869 000, 39 lignes, même date de modification), `devis_final` absent, aucun devis créé.

## Devis déjà envoyés

| Devis | Comparaison | Constat |
|---|---|---|
| 2823, 2884 | PDF stocké contre `/proposal` de ce code | identiques au pixel (3 pages) |
| 2885 | idem | seule différence : la ligne « Devis préliminaire » en page 1 (le stocké était un devis final ; `devis_final=1` répond maintenant 409, refus déjà présent sur `main`) |
| 2812 (avant ré-enregistrement), 2811, 2885 | texte rendu | gardent « 15,27 kWh utiles » / « 45,8 kWh utiles » (attendu) |
| 2812 (DEV-202611-0087) ré-enregistré à l'écran | avant / après | voir ci-dessous |

2812 après ré-enregistrement (`captures/envoye-2812-p1-avant-apres.png`, `captures/envoye-2812-p2-avant-apres.png`) :
- « 15,27 kWh utiles » → « 16,08 kWh » (attendu par le lot).
- Nouvelle date de validité (20/12/2026 → 15/02/2027, saisie par moi) et mention « Document mis à jour le 01/01/2027 ».
- Totaux TTC inchangés (145 000 et 337 100, départ 197 100).
- Mais l'option avec batterie bouge : production 54 819 → 54 818 kWh/an, économie 66 137 → 66 144 MAD HT (79 363 → 79 371 TTC), cumul sur 25 ans 1 234 253 → 1 234 427 MAD. La note du lot annonce des montants en dirhams identiques. Cause non établie : peut-être le recalcul de l'étude avec la fiche actuelle (utile 15,28 contre 15,27 enregistré) ; non comparé avec `main`, donc pas attribué au lot.

## Erreurs console, 4xx et 5xx

- Aucun 5xx rencontré.
- Console (18 journaux d'écran) : une seule erreur, le 409 attendu du refus ADNV1.
- Refus attendus : `recomposer-batteries` 409 (ADNV1) ; `assistant-lignes/remplacer` 409 ; entiers « ² » en 400 ; `devis/auto` 409 (onduleur, jours d'ouverture, consommation, choix d'onduleur) ; devis final 409 (`proposal`, `replace-lines`, `atomic`, `etude-params`).
- `telecharger-pdf` 409 : pas de PDF stocké.
- `recomposer-batteries` 400 « Au plus 3 batterie(s) » sur 2808 (observation 3).
- Dus à mes propres appels : `PATCH devis-lignes` 400 (quantité envoyée en entier) ; `devis/3010/atomic/` 404 (mauvaise adresse) ; `stock/produits/<id>/` 404.
- Préparation d'ADNV6 : `calepinages` 409 (lead déjà pourvu) ; `PATCH calepinages` 400 (`devis` en lecture seule) ; `layout` 428 (jeton de version manquant) ; `generer-devis`, `sync-devis`, `publier-devis/apercu` 409 (couple panneau/onduleur incompatible, verdict électrique bloquant, simulation en cours, aucun devis rattaché, brouillon non rattachable).

## Pas joué, et pourquoi

- **ATCH60** : aucun écran.
- **Assistant** (ADNV31, 34, 35, 36, 37) : le service IA est éteint sur cette pile ; les points d'accès ont été appelés directement.
- **Phrase de départ « 5,12 kWh » et commercial à 9 × 5 kWh** : voir les limites d'ADNV39.

## FACULTATIF : autres choses remarquées (hors des 16 tâches)

1. **Écran vendeur, banque mélangée** : l'éditeur affiche « 3 × Batterie Dyness PowerBrick SC 16 kWh, 35,2 kWh utiles » alors que les lignes sont 2 × PowerBrick 16 et 1 × Dyness 5 (`captures/optionnel-ecran-3x16kwh.png`). Le PDF, lui, liste les deux articles et imprime 37,3 kWh.
2. **PDF client, page 2** : les sous-lignes du « Tableau de protection AC/DC » s'écrivent « 1 · — × Disjoncteur... » et « — · 1 × Disjoncteur... », notation illisible pour un client (`captures/envoye-2812-p2-avant-apres.png`, présente avant comme après). Non comparé avec `main`.
3. **Refus du départ sur une banque modifiée à la main** (2808, 9 batteries) : « Au plus 3 batterie(s) : c'est la banque calculée... », qui ne dit pas que les lignes ont été changées à la main.
4. **Titre en modification** : l'en-tête dit « Nouveau devis solaire » alors qu'on édite un devis existant (`captures/optionnel-ecran-3x16kwh.png`).
5. **Assistant** : `ajouter` accepte une batterie 5 kWh dans une banque de 16 kWh sans avertissement de compatibilité (API ; la compatibilité réelle des deux articles n'est pas vérifiée).

À vérifier (vu une fois, non prouvé) :
- `recomposer-batteries` à 1 sur DEV-202701-0001 juste créé a répondu 200 avec `nb_batteries` 1, mais les lignes sont restées à 2 batteries.
- Après « Revenir à cette version », l'écran montrait encore « Enregistrement... » et « Modifications non enregistrées » 18 s plus tard, données pourtant enregistrées.
- Au rattachement du devis imposé à un calepinage sans batterie, la réponse annonce « Batterie retirée : « Batterie Dyness 5 kWh » » ; les lignes n'ont pas été relues ensuite.

## Données modifiées sur la copie de revue

- 2809, 2810 : validité au 15/02/2027 et ré-enregistrement. 2812 (envoyé) : idem.
- 2808 : ligne batterie à 9 × 5 kWh, case de départ cochée. 2805 : case de départ cochée, recomposé à 3 (avec batterie 330 300).
- 2806 : panneaux à 950, ligne Transport 3 000, recomposé à 1 puis version restaurée, batterie « avec » remplacée par 3 × 5 kWh.
- Devis créés : 3007 à 3010 et 3012 à 3014 (DEV-202701-0001 à 0007). Leads créés : 4085, 4086.
- Calepinage 2395 créé et rattaché à 3014 avec une dérogation électrique (motif « Rejeu ADNV6 »). Tentatives refusées sur 2385 et 2386 (une simulation a pu être lancée sur 2385, non vérifié).

## Deuxième passe (02/01/2027)

Même pile, code `0f9fc1a32`. Seules les quatre tâches restantes ont été jouées.

| Tâche | Résultat | Preuve |
|---|---|---|
| ADNV2 | vu (API) | Article de rôle « rack_batterie_ht » sans rôle : `devis/auto` les_deux → 201, DEV-202701-0009, une seule option (onduleurs réseau, 1 243 500 TTC), alerte interne `OPTION_BATTERIE_PRIX_A_RENSEIGNER` « Option « avec batterie » non proposée — prix à renseigner : Rack et câblage de puissance... ». Rôle rétabli, nouveau lead : DEV-202701-0010, sans 1 243 500 et avec 2 461 000, avec boîtier × 2 et rack × 2. |
| ADNV6 | vu | DEV-202701-0007 (composition imposée hybride 10 kW, 2 × 5 kWh ; ligne batterie déjà absente au départ) : hybride remplacé à l'écran par « Onduleur réseau 10kW », enregistré, puis « Resynchroniser le devis ». L'aperçu propose un hybride 5 kW et 1 × Dyness 5 kWh (48 500 → 54 800), donc la composition imposée n'est plus suivie. Après confirmation : mêmes lignes, total 54 800. `captures/adnv6-apercu-resynchro.png`, `captures/adnv6-devis-apres.png`. La confirmation a d'abord été refusée (409, terre à justifier) puis passée outre avec motif. |
| ADNV37 | vu (API) | Compte limité à l'entité A (droits ventes), factures FAC-202611-0006 sur A et FAC-202611-0005 sur B. `assistant/factures/?q=` : celle de B → `total` 0, celle de A → `total` 1. `relance-whatsapp` sur la facture B → 404 « Facture introuvable. » ; sur la facture A → 200 avec le texte. |
| ADNV40 | vu | Devis 0007 accepté, compte Directeur : « Revenir à cette version » → `replace-lines` 409 → « Passer outre en tant que directeur ? » → `replace-lines` 200 avec l'en-tête `x-taqinor-passe-outre`. Le devis reste accepté, 54 800 → 48 500, lignes réseau sans batterie. `captures/adnv40-passer-outre.png`, `captures/adnv40-apres-retour.png`. |

Préparation d'ADNV2 : la copie n'avait ni boîtier ni rack haute tension au catalogue, et les fiches 2800 (batterie) et 2876 (hybride 30 kW) n'avaient pas les champs de série et de parallèle. Les prix du boîtier et du rack sont inventés pour le rejeu. La preuve est la réponse de l'API : l'alerte n'est pas montrée par une capture.

Données modifiées pendant cette passe :
- DEV-202701-0007 : onduleur remplacé, resynchronisé, accepté, puis version restaurée (48 500). Calepinage 2395 : scénario « avec batterie ».
- Fiches techniques 2800 et 2876 complétées ; produits 23215 et 23216 créés (restent en place).
- Leads 4087 à 4089 ; devis 3015 à 3017 (DEV-202701-0008 à 0010). DEV-202701-0009 a ensuite été mis à jour tout seul au catalogue (historique : « panneaux 371 → avec 455 / sans 371 (champ modifié : Catalogue) ») : il porte maintenant les deux options.
- Entités 1 et 2 et rôle 3368 créés. Rôle du compte `anon_tech` et entité des factures 122 et 127 remis à leur état antérieur (entité vide supposée, non lue avant).

Autres remarques (hors des quatre tâches) :
- Après « Revenir à cette version » sur le devis accepté, l'écran affiche encore « Calepinage de ce devis à jour » et « Option avec batterie » alors que le devis restauré n'a plus de batterie, et que l'option acceptée était « avec batterie ».
- L'historique des versions ne montre pas de ligne nouvelle pour l'état restauré (48 500) ; la plus récente (54 800) est l'état d'avant le retour.
- Cette pile a répondu lentement en fin de passe (connexion 12 à 23 s, message « Le serveur met plus de temps que prévu à répondre » dans l'éditeur). Non attribué au lot.
