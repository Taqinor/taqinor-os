# Module Ventes : usage réel en production

Lu le 01/01/2027 vers 14 h 50 à 15 h 00 UTC, en lecture seule (requêtes ORM directes, journal nginx). Serveur au commit `d95807cef1` (28/12/2026). Aucune écriture.
Fenêtre base : du 03/10/2026 au 01/01/2027 (90 jours). Société 1 (seule société ayant des devis). Agrégats seulement.

**Incident pendant la lecture.** La première version du second script a chargé tous les devis en mémoire et le système l'a tuée (manque de mémoire, plafond 1 Go du conteneur `celery_worker_interactive`, 912 Mo pour mon processus). Le conteneur n'a pas redémarré (0 redémarrage, aucune erreur worker dans les journaux des 15 minutes). Relancé en lecture par petits paquets. À noter : le serveur avait alors son fichier d'échange plein (2046 Mo sur 2047).

## En bref
- 329 devis créés en 90 jours (657 au total), 183 envois, 8 acceptés encore acceptés (2 %), 112 expirés (34 %), 145 brouillons (44 %).
- La préparation est rapide : médiane création → envoi de 5 minutes.
- 21 % des devis envoyés n'ont jamais été ouverts par le lien.
- La facturation est très peu utilisée (24 factures en tout, dont 15 annulées).
- Beaucoup de fonctions n'ont aucune ligne en base.

## A. Volumes

| Par mois | oct. | nov. | déc. | Total 90 j |
|---|---|---|---|---|
| Devis créés | 118 | 129 | 82 | 329 |
| Envois (date d'envoi) | 38 | 81 | 64 | 183 |
| Acceptations (date d'acceptation, versions remplacées comprises) | 8 | 1 | 1 | 10 |
| Factures (date d'émission) | 10 | 5 | 2 | 17 |
| Paiements | 7 | 1 | 1 | 9 |
| Avoirs | 2 | 4 | 0 | 6 |
| Liens de partage créés (devis et factures) | 251 | 124 | 83 | 458 |

Statut actuel des devis créés sur 90 j, par mois de création :

| Statut | oct. | nov. | déc. | Total | Tout l'historique |
|---|---|---|---|---|---|
| Brouillon | 77 | 48 | 20 | 145 | 389 |
| Envoyé | 0 | 2 | 61 | 63 | 63 |
| Expiré | 34 | 78 | 0 | 112 | 191 |
| Accepté | 6 | 1 | 1 | 8 | 9 |
| Refusé | 1 | 0 | 0 | 1 | 5 |

Marché (90 j) : résidentiel 290 (88 %), commercial 22, industriel 15, agricole 2. Sur tout l'historique : 495 / 25 / 20 / 25, et 92 sans marché. Les 8 acceptés sont tous résidentiels.

Lignes par devis : médiane 20, quart bas 14, maximum 39, aucun devis vide (6 028 lignes sur 90 j ; 10 094 au total).

Factures : 15 annulées, 3 en retard, 3 brouillons, 3 payées. Type : 14 acomptes, 7 complètes, 2 intermédiaires, 1 solde. Paiements : 9, dont 8 virements. Avoirs : 6 (tous « correction », 2 annulés). Bons de commande : 3 en tout, aucun sur 90 j (2 annulés). Liens de paiement : 3, tous en attente. Abandon de créance : 1. Notes de débit : 0.

Autres (90 j) : journal devis 2 309 lignes ; instantanés de configuration 1 130 ; signatures 15 ; journal de relance devis 103 ; relances facture 4 ; e-mails 9 (21 au total, dont 11 en échec : 10 sans adresse destinataire, 1 « e-mail non opérationnel ») ; conceptions par lead 846 (659 complètes, 187 en refus) ; contrôles de cohérence 676, dont 332 encore ouverts (259 sont des avertissements CRM « lead froid sans raison »).

### Tables vides (0 ligne, tout l'historique)
Lots de devis, avenants, modèles de devis (`DevisPreset`), fiches techniques ventes, dossiers réglementaires (et check-list, échanges, subventions, régularisation 82-21), import de relevés, mise en service (essais, courbes IV, dossier tel que construit, attestations, test de performance), listes de prix (et lignes, règles), paliers de remise volume, plans de commission, proformas, sources de facture, affectations de paiement, notes de débit, retenues subies, promesses de paiement, paramétrage de relance client, remises d'encaissement, mandats et débits, livraisons de BC, pénalités de facture.

Presque vides : gammes (1 ligne de réglage), signature archivée (1), abandon de créance (1), BC (3), liens de paiement (3).

## B. Par utilisateur (90 j, devis créés sur la période)

| Utilisateur | Rôle | Créés | Envoyés | Acceptés | Refusés | Brouillons |
|---|---|---|---|---|---|---|
| 4 | Commercial resp. | 164 | 140 | 3 | 0 | 24 |
| 7 | Directeur | 83 | 34 | 5 | 1 | 47 |
| 11 | Commercial | 66 | 4 | 0 | 0 | 62 |
| 12 | Commercial | 16 | 4 | 0 | 0 | 12 |

Les noms de rôle en base portent tous la mention « Démo ». L'utilisateur 11 a créé 60 de ses 66 devis en octobre. Il y a eu au moins un devis sur 72 jours ; la création se fait surtout entre 9 h et 18 h.

Factures : 17 sur 24 créées par l'utilisateur 7. Les 9 paiements ont tous été saisis par l'utilisateur 7.

## C. Délais et ouvertures

- Création → envoi (182 devis) : médiane 0,08 h (5 min) ; 92 en 5 minutes ou moins, 155 en 1 h, 172 en 24 h ; 90e centile 5 h ; maximum 160 h.
- Envoi → acceptation (9 devis acceptés) : médiane 0 jour, 75e centile 5, maximum 21, minimum -2 (date d'acceptation saisie avant la date d'envoi).
- Envoi → refus : non mesurable (aucun refus daté sur 90 j).
- Envoi → fin de validité des expirés (157 devis) : médiane 16 jours (quart bas 14, quart haut 30).
- Devis encore « envoyé » (63) : âge médian 16 jours, maximum 49 ; 1 a dépassé sa validité.
- Brouillons (145) : âge médian 63 jours ; 143 ont plus de 14 jours.

**Ouverture par le client** (183 devis envoyés sur 90 j, tous avec un lien) : 145 ouverts, **38 jamais ouverts (21 %)**. Par mois d'envoi, non ouverts : oct. 8 sur 38, nov. 16 sur 81, déc. 14 sur 64. Vues par devis : médiane 2, 90e centile 4, maximum 13. Une ouverture par l'équipe avec le lien public compterait aussi.
Parmi les expirés, 94 avaient été ouverts et 17 non.

Liens de devis créés sur 90 j (447) : 303 à 0 vue (les brouillons en font partie), 43 à 1, 48 à 2, 45 à 3-5, 7 à 6-10, 1 à 11 et plus. Liens de facture : 11, tous à 0 vue. Niveau « standard » 431, « confiance » 16 ; code OTP jamais activé ; 24 liens révoqués. Suivi de lecture présent sur 141 liens : accroche 141, économies 111, options 95, tailles 74, signature 56, schéma électrique 51, graphiques 4, calepinage 2.

**Versions** : 322 devis en version 1, 6 en version 2, 1 en version 3 ; 7 avec une version parente ; 0 variante d'une autre gamme ; 0 renouvellement. La vraie façon de réviser est la correction sur place : **102 corrections après envoi sur 64 devis** en 90 j (48 de ces devis sont aujourd'hui expirés, 14 envoyés, 2 acceptés).

**Devis par lead** (203 leads) : 146 en ont 1, 36 en ont 2, 21 en ont 3 ou plus (jusqu'à 13).

## D. Champs remplis et jamais remplis

### Devis (329 créés sur 90 j)
- **Toujours ou presque** : client, lead (99 %), marché, paramètres d'étude, créateur, prix au kWc (99 %), instantané de marge (99 %), total affiché (98 %), conception électrique (93 %), plan de toiture (86 %).
- **Partiels** : date de validité 65 % (vide sur 104 brouillons), date d'envoi 55 %, clauses 53 %, échéancier personnalisé 36 % (surtout 30/60/10 : 105 devis), source de conception 24 %, remise globale non nulle 13 % (43 devis, surtout 5 %).
- **Rares** : PDF enregistré 4 %, option acceptée 3 %, image de toiture 2 %, version parente 2 %, réglage des tailles d'offre 1 %.
- **Jamais (0, ou 1 seul devis)** : tiers payeur, retenue de garantie, pénalités de retard, caution, référence de commande du client, note interne (1), motif et date de refus (1 motif, 0 date), accepté par (1), prix cible au kWc, approbation de remise, champs personnalisés, variante de gamme, renouvellement, surcharges (`overrides`), entité. Devise et TVA d'entête : jamais changées.

Lignes : jamais de base légale de TVA, de groupe, de lot, de ligne optionnelle ni de remise par ligne ; quantité ou prix forcé à la main sur 2 % des lignes.

Paramètres d'étude les plus fréquents : provenance (327), puissance et ville (325), scénario (322), dimensionnement (289), étude horaire (284), comparatifs de profils (282). Scénario : « les deux » 205, avec batterie 95, sans batterie 22. Origine « conception rapide » 112.

### Factures (24, tout l'historique)
Remplis : devis lié 83 %, lead 58 %, tranche 62 %, montant propre à la tranche 71 %, PDF 38 %, échéance 42 %, identité vendeur 33 %. **Jamais** : note, conditions de paiement, retenue de garantie, référence de commande client, exclusion temporaire de relance, contestation, escompte, référence et motif DGI, période de service, modifié par, entité. Une seule facture : date de livraison, identité acheteur, objet de la vente, garanties, fichier UBL.

## E. Routes (journal nginx)

**Limite forte : le journal ne couvre que 5 jours** (27/12 15 h 30 → 01/01 15 h 00 UTC), le conteneur nginx ayant été recréé. 30 jours et 14 jours impossibles à mesurer.

1 183 requêtes ventes (966 navigateur de bureau, 102 mobile, 115 automates), 25 routes distinctes. Des sessions de vérification peuvent se trouver parmi les navigateurs, je ne peux pas les séparer. **0 erreur 5xx**, 60 réponses 4xx.

| N | Route (`/api/django/ventes/…`) | 4xx | médiane s | p95 s |
|---|---|---|---|---|
| 492 | GET conception/id | 0 | 0,17 | 0,83 |
| 145 | GET proposal/jeton | 2 (499) | 3,65 | 5,00 |
| 108 | POST conception/apercu | 40 (499) | 5,62 | 19,78 |
| 77 | GET devis/id | 0 | 0,38 | 0,83 |
| 52 | GET prix-applicable | 0 | 0,08 | 0,53 |
| 44 | GET devis/id/offres-tailles | 0 | 0,65 | 1,46 |
| 39 | POST proposal/jeton/vu | 0 | 1,50 | 2,31 |
| 34 | GET devis/id/historique-configuration | 0 | 0,28 | 0,55 |
| 31 | GET devis/id/proposal | 0 | 10,86 | 13,61 |
| 21 | POST devis/id/replace-lines | 3 (409) | 11,41 | **41,16** |
| 19 | PATCH devis/id/etude-params | 0 | 0,78 | 2,24 |
| 18 | POST etude-ci/preview | 0 | 0,96 | 2,08 |
| 17 | GET proposal/jeton/pdf | 2 (499) | 12,11 | 16,71 |
| 17 | POST economie-ci/preview | 4 (499) | 0,54 | 1,01 |
| 16 | GET devis/id/overrides | 0 | 0,51 | 0,88 |
| 12 | POST devis/auto | 0 | 5,43 | 14,74 |
| 11 | POST devis/id/share-link | 0 | 1,16 | 2,19 |
| 9 | POST devis/composition | 0 | 0,45 | 0,59 |
| 7 | GET devis (liste) | 7 (6 × 401, 1 × 499) | 0,03 | 0,03 |
| 4 | GET proposal/jeton/roof-image | 0 | 0,15 | 0,78 |
| 3 | POST etude-ci/recomposer-batteries | 0 | 4,12 | 4,40 |
| 2 | GET numerotation-preview | 0 | 0,22 | 0,23 |
| 2 | GET niveaux-relance | 0 | 0,32 | 0,36 |
| 2 | GET proposal/tok | 2 (404) | 0,12 | 0,13 |
| 1 | GET factures | 0 | 0,99 | 0,99 |

499 = le navigateur a abandonné avant la réponse.

**Pages d'où partent les appels** (référent, hors automates) : `/crm/leads` 964, `/parametres` 4, `/ventes/cockpit` 2. Sur ces 5 jours, on travaille les devis depuis la fiche lead, pas depuis les écrans Ventes.

## F. Contournements (ma lecture, comptes à l'appui)

1. **Brouillons laissés derrière** : 145, dont 143 de plus de 14 jours ; 61 sont sur un lead qui a par ailleurs un devis envoyé ; 8 seulement n'ont jamais été retouchés. Lecture : essais et doublons qu'on ne supprime pas.
2. **Devis refaits** : 85 devis créés moins de 24 h après le précédent sur le même lead (30 en moins de 10 min) ; 44 créés après un devis déjà envoyé au même lead. Les variantes voulues peuvent en faire partie.
3. **Corrections après envoi** : 102 sur 64 devis. Lecture : on corrige le même document plutôt que de créer une version.
4. **Suppressions** : 9 numéros internes manquants sur 338 ; aucune ligne de suppression de devis au journal d'audit. Je ne peux pas dire si ce sont des suppressions ou des créations abandonnées.
5. **Acceptations annulées** : 24 notes « Acceptation annulée » en 90 j. Les 15 signatures n'ont aucun navigateur enregistré, 2 seulement ont une adresse IP, et 5 des 15 devis ont été ouverts par le lien. Lecture : l'acceptation est saisie par l'équipe, pas signée en ligne par le client.
6. **Bruit dans l'historique** : 895 notes « accepté sans facture, à facturer » sur seulement 13 devis (68 à 79 par devis, une par jour). 12 de ces devis sont aujourd'hui expirés après annulation de l'acceptation, 1 est accepté.
7. **Factures annulées** : 15 sur 24 ; jusqu'à 4 factures sur un même devis.
8. **Changements de masse** : 389 notes « référence modifiée » sur 367 devis (365 brouillons), surtout en décembre ; 147 devis expirés ont reçu une trace de règles de calcul.
9. **Relances** : 103 relances devis préparées en brouillon WhatsApp (38 / 36 / 29 aux trois niveaux) ; le journal ne dit pas si elles ont été envoyées.

## Non mesuré
- Routes au-delà de 5 jours.
- Envoi réel des messages WhatsApp, et temps passé à l'écran.
- Refus (quasi jamais saisis) et motifs de refus.
- Suppressions réelles de devis.
- Montants : volontairement non relevés.
