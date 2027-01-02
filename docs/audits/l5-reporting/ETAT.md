# ETAT — campagne L5 Reporting (session cloud du 01/01/2027)

## Reprendre ici

**Où en est-on.** Branche `l5-reporting/campagne`, poussée, lots 1 à 6 et lot 7 construits, SAUF les envois programmés (7e), finis mais
tenus sur leur branche `l5-reporting/lot7e-envois` : ils portent une migration qui attend l'accord de Reda. PR Taqinor/taqinor-os#1824
(https://github.com/Taqinor/taqinor-os/pull/1824) FERMÉE par le bureau, sans merge, branche gardée : une seule PR à la fois pour toute la
campagne L5. Ne pas la rouvrir, ne pas en ouvrir une autre : le bureau la rouvre à son tour (#1827, ventes lot 2, SAV, PUIS Reporting,
puis accueil). RIEN de ce code n'est sur `main`.

**Revue d'écran du bureau, 02/01/2027 (R1 à R13).** Chaque correction a un test rouge sur l'ancien code. R1, R7, R8 vivent sur
`l5-reporting/lot7e-envois` ; le reste est sur la campagne.
| # | Ce qui a changé |
|---|---|
| R1 | Supprimer un envoi suit la règle de « modifier » : créateur ou administrateur, sinon 403, rapport et historique intacts. Le serveur sert `peut_modifier` et `peut_envoyer` ; « Envoyer maintenant », « Renvoyer », « Modifier », « Supprimer » ne s'affichent qu'à qui peut. Même règle dans « Mes rapports ». Épingler reste ouvert |
| R2 | D'où venaient les taux : l'export des ventes lit `tva_par_taux` ; pour une facture à montants figés sans ventilation, `facturation/totaux.py` rend UN panier au taux mélangé de l'en-tête (TVA ÷ base). Le paquet (`paquet_tva.py`) n'écrit plus que des taux légaux (20/14/10/7/0) lus et cohérents ; sinon « Taux non ventilé, à vérifier (numéro) », et la pièce ne dit plus « Vérifié ». Totaux inchangés |
| R3 | Mesures ci-dessous |
| R4 | Listes et totaux au centime ; les cartes restent en dirhams entiers |
| R7 | L'avertissement nomme le canal choisi, e-mail ou WhatsApp, avec SON réglage |
| R8 | « Parti le … » seulement pour un envoi parti ; sinon « Essai du … » |
| R9 | « 9 PDF pour 10 factures ; … sans PDF » : le montant affiché est celui des PDF présents |
| R10 | « Qté » et « P.U. HT » du journal du paquet sont des nombres |
| R11 | Virgule décimale partout où la revue a vu un point (délais SAV, `/rapports`, texte des alertes) |
| R12 | `/rapports` : un onglet que le rôle ne lit pas le dit. La règle est celle du serveur : un commercial garde ses ventes, un technicien garde le stock |
| R13 | Le titre de l'objectif nomme la période de la cible. NON changé : quelle cible est choisie (mois, sinon trimestre, sinon année contenant la fin de la période) ; sur « année 2026 », c'est donc encore la cible de décembre si elle existe, et le titre le dit |

*R3, mesure sur les mêmes données* (base d'essai : 1 003 leads, 1 205 devis, 9 620 lignes, 402 factures ; cache vidé ; médiane de 5 appels, deux passes ; une autre machine que celle de la revue) :
| Adresse | `origin/main` (3ce938e915) | campagne avant | campagne après |
|---|---|---|---|
| `pipeline/` | 10 requêtes, 1,21 s | 12 requêtes, 1,22 s | 12 requêtes, 0,85 s |
| `reports/kpi-federes/` | 40 requêtes, 0,03 s | 40 requêtes, 0,03 s | inchangé |
| `dashboard/` | 31 requêtes, 0,23 s | 27 requêtes, 0,15 s | inchangé |
| `reports/sales/` | 614 requêtes, 0,24 s | 614 requêtes, 0,24 s | inchangé |
Les deux requêtes de plus de `pipeline/` lisent les devis signés en vigueur (D2), en lot, 1 ms chacune. Le temps est du calcul : chaque
devis était chargé et calculé deux fois ; il ne l'est plus (réponse identique à l'octet près). Un test existant a reçu un devis sans lead
dans sa base de départ, pour mesurer 1 → 201 au lieu de 0 → 200. Le 502/500 de `kpi-federes` N'EST PAS reproduit ici et sa vue n'a pas été
touchée : à lire dans le journal du serveur de revue. Trouvé en passant, présent sur `main`, non corrigé : `reports/sales/` relit la société une
fois par devis (600 requêtes ici).

*R5 : tranché le 02/01/2027, « Once per file, in the month first sent ». Correctif testé, PAS appliqué ici (il touche des fichiers de
Ventes et du CRM) : `patchs/devis-envoyes.patch`, tâche L5F962 (plan transverse). R6 : gardé pour Reda. Ce que chaque écran compte aujourd'hui.*
| Écran | Libellé | Population exacte |
|---|---|---|
| `/reporting/matin`, `/reporting/mes-chiffres`, paquet | Devis envoyés | Devis avec une date d'envoi dans la période ET (version active OU devis signé en vigueur). Une version envoyée puis remplacée sort du mois, même si la remplaçante est un brouillon jamais envoyé (R5) |
| `/reporting/matin` | Devis signés | Devis acceptés, derniers acceptés de leur chaîne de révision, date d'ACCEPTATION dans la période ; portée du rôle ; au compte du responsable du lead, sinon de l'auteur |
| `/reporting/mes-chiffres` | Devis signés | Les mêmes, pour une seule personne |
| `/rapports`, Ventes, « Gagnés » | par responsable | des LEADS, pas des devis : étape Signé, non perdus, non archivés, CRÉÉS dans la période, au responsable du lead. Un devis signé sans lead n'y est pas ; un lead à deux devis signés compte 1 |
| `/rapports`, attribution, « Signés » | par commercial, par canal | même sorte de LEADS, créés dans la période ; le CA à côté est celui de leurs devis signés, en TTC |
| `/rapports`, classement, « Devis signés » ; classement de `/reporting/commercial` | par commercial | Devis signés en vigueur à la date d'ACCEPTATION (population du regard du matin) |
| `/reporting/commercial`, « Leads signés », « Gagnés (Signés) » | total | LEADS créés dans la période, étape Signé, non perdus |
| `/ventes/dashboard/` (tableau des ventes) | Devis acceptés | Devis signés en vigueur CRÉÉS dans la période (date de création, jamais d'acceptation ; 12 derniers mois par défaut), dans la portée de ses devis (`dashboard_view.py`, `signes`, `_period_filter`) |
Trois causes d'écart donc : un lead n'est pas un devis ; créé dans la période n'est pas signé dans la période (un devis créé en octobre et signé en novembre change de mois d'un écran à l'autre) ; la personne est le responsable du
lead ou l'auteur du devis. Les nombres de la revue (12, 7, 17, 21 ; 74, 86) n'ont pas été rejoués ici : pas de copie des données.

*Vu en passant, non changé* : « Couper le lien public » d'un envoi WhatsApp reste ouvert à tout responsable qui peut exporter, pas seulement au créateur
(le geste ne fait que fermer un accès). L'export des ventes garde les taux mélangés et les quantités en texte : tâche L5F961 (plan facturation).

**Lot 7 (01/01/2027).**
| Morceau | État |
|---|---|
| Onglet « Classement » et écran de réglage sans effet retirés (D10, D11) | sur la campagne |
| 7a serveur du regard du matin et de « Mes chiffres » (D1 à D9) | sur la campagne |
| 7b chiffres déjà servis alignés (D1 à D6, D22) | sur la campagne |
| 7c paquet du comptable (D15), régime de TVA écrit « à confirmer » | sur la campagne |
| 7d les deux écrans (D8, D9, D13), ancien écran gardé avec son lien | sur la campagne |
| 7e envois, créances, « Mes rapports » (D12, D16, D23) | `l5-reporting/lot7e-envois` : à fusionner dans la campagne dès l'accord de Reda sur la migration `0030` (deux dates facultatives sur l'historique des envois, deux valeurs de listes de choix ; rien de supprimé) |

**Preuves du lot 7, jouées EN LOCAL.** Serveur, sur la tête de 7e (campagne comprise), tout `apps.reporting` et les tests des autres apps
qui s'en servent : 2 091 joués, 2 échecs : `semantic test_ca_net_d_avoirs` (aligné depuis, le 02/01/2027, voir
« Test d'un autre module aligné ») et `adsengine test_backlog_drop_asset` (exige MinIO, absent ici). Écrans : 200 tests
verts. Couches : 23 contrats tenus. Gardes : aucun rouge de plus que `main` ici. Regard du matin, « Mes chiffres » et paquet vus à 1440 et 390, clair et sombre,
sur l'échantillon du contrat : aucun débordement, aucun défaut d'accessibilité. Envoi programmé créé puis lancé dans le navigateur
sur une base de démonstration : période et motif justes ; aucun courrier réel (pas de clé d'envoi).

**Fusion de `origin/main` le 02/01/2027** (`e9e648d01f`) : conflits seulement dans deux fichiers générés (empreinte CODEMAP, compteur du
schéma d'API), régénérés. Rejoué ensuite sur la tête de 7e : 2 091 tests serveur, les deux mêmes échecs ; 241 tests d'écran verts ; couches et
gardes comme avant ; les huit écrans ouverts dans le navigateur sur la base de démonstration, aucune erreur de console ni réponse 4xx/5xx.

**Test d'un autre module aligné (02/01/2027, demande du bureau).** Fichier : `backend/django_core/apps/semantic/tests_ntdata11_seed.py`,
`test_ca_net_d_avoirs`. Valeur changée : `ca_attente` du tableau de bord, 8 000 → 9 600, plus une assertion « base TTC ». Pourquoi :
c'est « En attente », pas le CA. D3 en fait l'encours de la balance âgée, TTC : facture de 12 000 TTC moins avoir de 2 400 TTC =
9 600 ; l'ancien 8 000 était le même reste en HT. Le CA net d'avoirs HT (`ca_ht`) reste attendu à 8 000. Aucun code produit de
`apps.semantic` n'est touché. Reste à faire dans L5F953 : les libellés (cockpit mobile, manuel du copilote).

**Gestes à jouer à l'écran par le bureau** (ERP d'essai, 1440 et 390 px, clair et sombre ; une capture par point ; les points 10 à 14
exigent la branche 7e). « Joué ici » = vu sur la base de démonstration, presque vide : le bureau les rejoue sur la copie anonymisée.
| # | Compte | Geste | Ce qu'on doit voir | Joué ici |
|---|---|---|---|---|
| 1 | directeur | Ouvrir `/reporting/matin` | Sept chiffres puis « À traiter », une seule date, « comparé du 1er au … » sur les MÊMES jours du mois d'avant | oui |
| 2 | directeur | « Mois dernier », puis « Voir… » sous CHAQUE chiffre | La liste s'ouvre ; son total = le chiffre, au centime | « Encaissé » seulement |
| 3 | directeur | Cliquer chaque tranche de « Depuis quand attend-on l'argent ? » | Les factures de cette tranche ; puis « Voir la balance âgée » : mêmes montants | non (aucun impayé) |
| 4 | directeur | Comparer « Encaissé » et `/ventes/dashboard/` sur le même mois | Égalité au centime, sauf l'escompte des anciens paiements, que Ventes ajoute encore (L5F959) | par test |
| 5 | directeur | « Ancien écran » depuis le regard du matin et depuis « Mes chiffres » | L'ancien écran répond toujours (D13 : rien n'est retiré sans accord écrit) | matin seulement |
| 6 | commerciale | Ouvrir `/reporting/mes-chiffres` | Ses chiffres seulement, aucune commission ; cible absente : l'écran le dit ; cible posée : « saisi TTC, à ressaisir », réalisé HT égal à la carte « Devis signés » | compte directeur |
| 7 | commerciale, puis technicien | Ouvrir `/reporting/matin` | Seulement les chiffres permis par leurs droits | par test |
| 8 | directeur | `/reporting/paquet-comptable`, mois clos, « Préparer le paquet » | Une archive : journal, encaissements, TVA, balance, factures PDF, LISEZ-MOI ; « Régime de TVA … à confirmer » ; les montants ouverts dans Excel = ceux de l'écran | oui, sans facture |
| 8b | directeur | `/reporting/cohortes`, `/rapports` (Analytics), `/reporting/commercial` | « Devis envoyés », « Dont signés », taux sur les devis ; « premier contact → signature » et le nombre non mesuré ; kWc des chantiers pas finis « à part » | par test |
| 8c | directeur, puis commerciale | « Devis signés » sur `/reporting/matin` et `/reporting/mes-chiffres`, mêmes dates | La commerciale lit le MÊME montant HT aux deux endroits | par test |
| 8d | directeur | « CA facturé » du mois d'un avoir, puis du mois de sa facture | L'avoir est une ligne négative de SON mois ; le mois de la facture ne bouge pas ; total = HT du journal du paquet, sauf notes de débit et factures annulées | par test |
| 9 | directeur | `/reporting/commercial` et le menu Analyse | Plus d'onglet « Classement » ; plus de réglage des tableaux de bord au menu | onglet oui |
| 10 | directeur | `/reporting/envois-programmes`, « Programmer un envoi », mensuel | L'aperçu annonce la date et la période AVANT d'enregistrer | oui |
| 11 | directeur | « Envoyer maintenant », puis l'historique | Période et résultat écrits ; sans clé d'envoi : « Canal non configuré », jamais « envoyé » | oui |
| 12 | commercial au périmètre « soi » avec droit d'export | Modifier l'envoi du directeur | Refus : « Seuls la personne qui a créé ce rapport et un administrateur peuvent le modifier. » | par test |
| 13 | directeur | Destinataire qui consulte sans pouvoir exporter, puis envoyer | Aucun fichier pour lui, motif dans l'historique | par test |
| 14 | directeur | « Mes rapports » au menu ; `/reporting` | Une seule entrée, deux onglets ; la table « Créances clients » toujours sur l'ancien écran | par test |
| 15 | directeur | Modifier un envoi qui a une adresse sans compte | L'adresse est nommée « sera retirée » ; aucune saisie libre d'adresse | par test |

**Relecture adverse du lot 7** (agent neuf, constats exécutés) : 10 constats. Corrigés avec test : vente signée absente de la
prévision ; chantiers annulés comptés dans les kWc installés ; avance répartie dite « sans facture » ; et sur 7e : rapport d'un
directeur modifiable par un compte borné, qui s'en envoyait les chiffres de la société ; ancien abonnement d'un propriétaire
sans droit d'export ; double envoi d'une même adresse ; envoi repris le lendemain sur le mauvais mois ; premier envoi annoncé
à une heure sans passage ; lien WhatsApp sans sa période. Non corrigé, à trancher par le bureau : les deux points qui suivent.

**Critique indépendante du 02/01/2027 (11 points, transmise par le bureau) — chaque point relu dans le code.** `campagne` NE DOIT PAS
être fusionnée sans 7e : les points 7 et 11 n'existent que là.
| # | Verdict | Ce qui est fait |
|---|---|---|
| 1 Délai de signature | juste | Un seul calcul, `services.py::delai_contact_signature` : premier contact noté → signature. Cohortes, analytics (`/rapports`) et Tableau commercial le lisent. Sans premier contact noté, le devis n'est pas mesuré ; analytics et Tableau commercial disent combien |
| 2 kWc et marge du mois | juste | Mois de FIN du chantier (réception, sinon clôture) ; un chantier pas fini n'est dans aucun mois : `kwc_en_cours` (affiché), `en_cours` (marge ; la marge par mois n'a pas d'écran, seulement l'API) |
| 3 Taux des cohortes | juste | Devis signés ÷ devis envoyés des leads de la cohorte (10 leads, 5 envoyés, 2 signés : 40 %) ; sans envoi, aucun taux. Colonnes « Devis envoyés », « Dont signés » |
| 4 « Mes chiffres » | juste | Cartes et regard du matin : une seule population (`services.py::q_au_compte_de`, responsable du lead, sinon auteur), HT, parts additives. Objectif : réponse A ci-dessous |
| 5 Lead signé sans devis signé | juste | Aucune valeur, ni dernier devis ni estimation ; « dont N sans devis signé, comptés sans valeur » à l'écran. Le CRM lit la même valeur : ses totaux de pipeline suivent |
| 6 Contrôle des encaissements | juste | Affirmation retirée (aucun second calcul n'est exposé à Reporting, voir 9). Le rapprochement journal / TVA reste |
| 7 Envois | juste | (a) D23 n'existe que sur 7e : ordre de fusion à respecter. (b) Un ancien abonnement écrit « Situation au … », l'heure du calcul, et prévient son auteur d'un échec. Il reste une seconde chaîne (pas de filtre de période) : les convertir écrirait des données, non fait. (c) Seul un compte interne actif de la société reçoit, avec ses droits : adresse refusée à l'enregistrement (404 à la création, 409 ensuite) et de nouveau à l'envoi, dans les deux chaînes, motif à l'historique. Conséquence : un cabinet comptable sans compte ne reçoit plus rien par envoi programmé ; il reste le paquet à télécharger |
| 8 Avoir d'un mois passé | juste | Réponse B, construite |
| 9 « Encaissé » recalculé | juste, pas déplaçable ici | `ventes/selectors.py` n'expose aucun encaissé par période, l'import du module interne est interdit (VNT9) et ce fichier est hors périmètre : tâche L5F956, plan devis. La règle écrite dans `CLAUDE.md` exempte `reporting` ; les imports de modèles de Reporting ne sont donc pas une faute de garde (23 contrats tenus) |
| 10 Escompte dans « Encaissé » | juste | Réponse C, construite |
| 11 Table « Créances » | juste | Remise telle quelle sur l'ancien écran `/reporting` |

Un test par chiffre, rouge sur l'ancien code (7 échecs sur `ca7e9f2bb1`), vert ici. « Taux de victoire » du Tableau commercial (leads signés ÷ leads non
perdus) garde son nom et sa définition : il ne s'appelle pas « taux de signature ».

Preuves du 02/01/2027, sur la tête de 7e (campagne comprise), EN LOCAL : 2 096 tests serveur, 1 échec (`adsengine test_backlog_drop_asset`, exige MinIO,
absent ici) ; 2 041 tests d'écran verts ; `eslint`, construction, 23 contrats de couches ; gardes : aucun rouge de plus que `main`. Les tests d'envoi
neufs échouent sur `4fad065280`. Dans le navigateur, base de démonstration, compte administrateur : cohortes 40 % et 9 j, « 1 devis, non mesurés »,
« dont 1 sans devis signé », même « 20 000 MAD HT » au regard du matin et dans « Mes chiffres », adresse sans compte nommée ; aucune erreur de console ni
réponse 4xx/5xx. La table « Créances » n'y a pas été vue (aucun impayé de démonstration) : par test. NON vérifié : CI GitHub, scénarios
`e2e/acceptation`, courrier réel, données réelles, comptes restreints à l'écran.

**Décisions de Reda, répondues via le bureau le 02/01/2027** (dialogue du bureau ; pas tapées dans cette session).
| # | Réponse | Construit | Test rouge sur `f98bde68be` |
|---|---|---|---|
| A. Objectif | « Oui, hors taxe » : cible, réalisé et carte des devis signés en HT ; il ressaisit les cibles une fois, aucune conversion silencieuse | « Mes chiffres » : réalisé = le signé HT de la carte, sur la période de la cible. Toute cible est marquée « saisi TTC, à ressaisir », sans reste ni pourcentage. **Remplacé plus tard le même jour par « Yes, convert existing » (D25)** : rien à ressaisir, L5F958 convertit, `patchs/objectifs-hors-taxe.patch` | `test_objectif_en_ht_et_cible_ttc_a_ressaisir` |
| B. Avoir | « Son propre mois », comme le journal du comptable ; un mois clos ne change jamais | `metriques_ca.py::documents_ca` : une ligne par facture, une ligne négative par avoir, chacune à sa date. Une facture annulée par avoir reste dans son mois. Regard du matin, assistant, métriques `ca_ht` et `ca_ttc`, résumé de démonstration. « Panier moyen » reste une moyenne par facture nette de ses avoirs ; la marge par affaire aussi | `test_un_avoir_baisse_son_mois_jamais_celui_de_sa_facture`, `test_facture_net_d_avoirs_hors_brouillon_dans_la_fenetre` |
| C. Escompte | « Seulement l'argent reçu », anciens paiements compris | Regard du matin, tableau de bord, assistant, paquet du comptable (colonne à part, hors total), métrique `encaisse_ht` | `test_argent_recu_sans_escompte_rejet_et_avance`, `test_encaisse_est_celui_du_tableau_de_bord`, deux tests du paquet |
| D. Envois | « Oui, comptes internes seulement » | Branche 7e : e-mail et WhatsApp, même règle | quatre tests `test_whatsapp_*` de `tests_envois_periodes.py`, rouges sur `d788abc60e` |

Preuves du 02/01/2027 après ces réponses, EN LOCAL, sur la tête de 7e (campagne comprise) : 2 102 tests serveur, 1 échec (`adsengine
test_backlog_drop_asset`, exige MinIO, absent ici) ; 202 tests d'écran Reporting et Rapports verts ; 23 contrats de couches ; gardes : aucun rouge de plus que
`main` ; construction réussie. Vu dans le navigateur sur la base de démonstration : cible « saisi TTC, à ressaisir », réalisé 20 000 HT égal à la carte ; l'avoir en ligne
négative. NON vérifié : CI GitHub, `e2e/acceptation`, WhatsApp et courrier réels, données réelles, combien d'anciens paiements portent un escompte.

La question de la fusion des envois programmés (migration `0030`) attend encore sa réponse ICI.

**Écarts à connaître.**
- WhatsApp d'un envoi programmé : seul le numéro d'un compte interne actif de la société reçoit un lien (cases à cocher ; numéro inconnu
  refusé à l'enregistrement et de nouveau à l'envoi, motif à l'historique). Depuis le 02/01/2027 (D26, « Require login »), le lien ne porte
  plus de jeton : il ouvre `/reporting/rapport-recu/<id>`, donc la page de connexion puis le rapport, rendu avec les droits du compte connecté. Seuls
  l'ouvrent ses destinataires actuels, la personne qui l'a créé et un administrateur ; tout autre compte reçoit le même 404 qu'un rapport inconnu, sans
  le droit d'exporter c'est un refus 403, sans connexion un 401. Un ancien lien répond 404. Le délai de 7 jours n'a plus d'objet ; « Couper le lien » reste.
- « Encaissé » n'est PAS lu dans un sélecteur de Ventes (point 9) : tâche L5F956. En attendant, la parité est gardée par
  `apps.reporting.tests_regard_matin.EncaisseTests.test_argent_recu_sans_escompte_rejet_et_avance` : pour deux comptes, il lit `/ventes/dashboard/` et
  le regard du matin sur le même mois (paiement rejeté, avance sans facture, escompte) et n'admet qu'un écart, l'escompte. Un paiement compté d'un seul côté le rougit.
- Ventes ajoute encore l'escompte à son « Encaissé » (Quote-to-Cash, écran Factures) : les deux « Encaissé » diffèrent de ce montant dès qu'un
  ancien paiement en porte un. Et le journal des ventes perd une facture annulée par avoir, l'avoir y compte seul. Fichiers de Ventes : L5F959.
- Notes de débit : dans le journal du comptable, pas dans « CA facturé ». Rien n'a été décidé ; l'avoir qui annule une note de débit est donc hors du CA.
- « Mes équipes » (CRM) lit encore cible et réalisé en TTC jusqu'à L5F958.
- Un rapport croisé quotidien ou hebdomadaire ne se filtre pas au jour : l'e-mail le dit (« situation au … »).
- Tâches ouvertes chez leurs propriétaires : L5F953 (analyse), L5F954 (deploy), L5F957 (deploy, écrite sur la branche de 7e), L5F955 (paramètres), L5F956 (devis), L5F958 (lead), L5F959 (facturation), L5F960 (deploy).

**Revenu récurrent des contrats (02/01/2027, constat de la campagne SAV, transmis par le bureau) : REPRODUIT, puis corrigé.**
- Avant : `GET /reporting/insights/recurring-revenue/` répondait 200 au Technicien et au Technicien responsable livrés, avec le client et le prix de chaque
  contrat ; `?export=xlsx` répondait aussi 200 au Technicien responsable. La route exigeait la lecture du SAV, jamais `prix_vente_voir` (D-ACAL-165). `main` porte la même garde.
- Après : 403 (`gardes_lecture.VoitPrixVente`) en JSON et en classeur, même avec `reporting_export` ; filtre société inchangé. La carte de `/rapports` n'est ni
  demandée ni rendue sans ce droit. Un compte hérité sans rôle fin garde l'accès, comme partout.
- Test : `tests_insights.TestRecurringRevenue.test_sans_droit_aux_prix_de_vente_refuse`, rouge sur l'ancien code. `ADRG71` (`tests_reports_field`) attendait 200 pour le Technicien responsable : corrigé.
- Autres sorties des mêmes prix, sondées avec les deux rôles : métrique `mrr`, explorateur `sav_contrats`, recherche, calendrier — aucun prix servi. Aucun envoi programmé
  n'a ce rapport pour cible ; un tableau ou une requête bâtis sur `sav_contrats` passent par le masque du moteur (lu dans le code, pas rejoué).

### TÂCHE POUR LE BUREAU — adresse e-mail du client dans le journal d'activité (02/01/2027)
**Après le merge du lot 7 de Ventes, appeler `apps.ventes.serializers_apercu.note_sans_adresse` dans le journal d'activité et son export.** Rien n'est
corrigé ici : la fonction n'est pas sur cette branche, et Reporting n'a aucune règle équivalente (son journal ne masque que les montants).
- **Décision de Reda, rapportée par le bureau** : « Hide it, keep a yes/no » — un rôle qui ne lit pas les fiches clients ne reçoit jamais l'adresse. Rien n'est réécrit en base.
- **Constat reproduit** : `GET /reporting/insights/audit-log/?type=devis` sert « Email du devis … — envoyé (à client.secret@exemple.ma). » à un rôle qui a `journal_activite_voir`
  sans `client_pii_voir`, et à un rôle sans `crm_voir`, `sav_voir` ni `installation_voir`. Même texte pour « Réponse email reçue de … », pour une adresse tapée dans une note, et dans `?export=xlsx` (exécuté).
- **Où appeler, tout dans `backend/django_core/apps/reporting/insights.py`** : `_activity_summary` (corps d'une note, AVANT `sans_montant`) ; `_avant_apres` (ancienne et nouvelle valeur) ;
  `audit_log`, source « devis » : `select_related('user', 'devis__client')`, sinon une requête par ligne. L'écran et le classeur lisent le même `summary` : rien à faire dans l'export.
  La condition de lecture est `adresse_client_lisible(user)`, même fichier que `note_sans_adresse`.
- **Essayé** avec les trois fichiers du lot 7 (`05f43dba78`) posés le temps de l'essai puis retirés : le test ci-dessous, rouge sans le correctif (4 échecs), est vert avec ; les 57 tests de `tests_insights` aussi.

Correctif essayé :
```diff
diff --git a/backend/django_core/apps/reporting/insights.py b/backend/django_core/apps/reporting/insights.py
index daac79f50e..6e79456241 100644
--- a/backend/django_core/apps/reporting/insights.py
+++ b/backend/django_core/apps/reporting/insights.py
@@ -214,12 +214,27 @@ def _field_change(label, old_value, new_value):
     return f'{label} : {old} → {new}'


+def _sans_adresse(act, texte, user):
+    """Décision du 02/01/2027 — la ligne d'un devis sans l'adresse du client
+    pour qui ne lit pas sa fiche. Lecture seule."""
+    devis = getattr(act, 'devis', None)
+    if not texte or devis is None:
+        return texte
+    from apps.ventes.serializers_apercu import (
+        adresse_client_lisible, note_sans_adresse,
+    )
+    if user is None or adresse_client_lisible(user):
+        return texte
+    return note_sans_adresse(texte, devis.client)
+
+
 def _avant_apres(ligne, user):
     """Avant / après d'une ligne de journal, montants réservés au bureau ; une
     ligne de COÛT est retirée sans le droit (c'est un prix, pas un texte)."""
     if getattr(ligne, 'field', None) == 'cout' and masque(user):
         return '', ''
-    avant, apres = ligne.old_value, ligne.new_value
+    avant = _sans_adresse(ligne, ligne.old_value, user)
+    apres = _sans_adresse(ligne, ligne.new_value, user)
     if hasattr(ligne, 'lead_id'):  # CRX19 — coordonnées : règle de la fiche lead
         from apps.crm.serializers_journal import masquer_valeurs_chatter
         avant, apres = masquer_valeurs_chatter(ligne.field, avant, apres, user)
@@ -233,7 +248,8 @@ def _activity_summary(act, user=None):
     kind = getattr(act, 'kind', '')
     if kind == 'note':
         from apps.installations.activity import corps_lu
-        return (sans_montant(corps_lu(act, user), user, act, 'body') or 'Note').strip()
+        corps = _sans_adresse(act, corps_lu(act, user), user)
+        return (sans_montant(corps, user, act, 'body') or 'Note').strip()
     if kind == 'creation':
         return 'Création'
     return _field_change(
@@ -365,7 +381,7 @@ def audit_log(request):
     _collect('devis',
              DevisActivity.objects.filter(**co)
              .exclude(devis__reference__startswith=PREFIXE_EXEMPLE)
-             .select_related('user', 'devis'),
+             .select_related('user', 'devis__client'),
              lambda a: a.devis.reference if a.devis_id else '—',
              lambda a: a.devis_id)
     _collect('chantier',
```
Test prêt, à poser dans `apps/reporting/tests_insights.py`, classe `TestAuditLog` :
```python
    def test_adresse_du_client_absente_sans_lecture_des_fiches(self):
        """Décision du 02/01/2027 — la note écrite après l'envoi d'un devis par
        e-mail perd l'adresse du client, à l'écran et au classeur, pour un rôle
        qui ne lit pas les fiches clients ; rien n'est réécrit en base."""
        from io import BytesIO
        from unittest.mock import patch

        from openpyxl import load_workbook

        from apps.roles.models import Role
        from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
        from apps.ventes.inbound_email import _notify_devis_reply
        from apps.ventes.models import DevisActivity

        adresse = 'client.secret@exemple.ma'
        client = Client.objects.create(
            company=self.company, nom='Adresse', email=adresse)
        devis = Devis.objects.create(
            company=self.company, client=client, reference='DEV-ADR-1',
            created_by=self.user)
        with patch('apps.ventes.views.devis_envoi._envoi_atomique',
                   return_value='devis.pdf'):
            envoi = self.api.post(
                f'/api/django/ventes/devis/{devis.pk}/envoyer-email/', {},
                format='json')
        self.assertEqual(envoi.status_code, 200, envoi.content)
        _notify_devis_reply(devis, adresse, 'Votre offre')
        DevisActivity.objects.create(
            company=self.company, devis=devis, kind=DevisActivity.Kind.NOTE,
            body=f'Rappeler, il écrit depuis {adresse.upper()}.')
        en_base = list(devis.activites.order_by('pk').values_list('body', flat=True))
        self.assertEqual(
            sum(adresse in (b or '').lower() for b in en_base), 3, en_base)

        fiches = {'crm_voir', 'sav_voir', 'installation_voir'}
        for nom, retires, lisible in (
                ('Tout voir', set(), True),
                ('Sans coordonnées', {'client_pii_voir'}, False),
                ('Sans fiches', fiches, False)):
            role = Role.objects.create(
                company=self.company, nom=nom,
                permissions=[c for c in DIRECTEUR_PERMISSIONS if c not in retires])
            lecteur = User.objects.create_user(
                username=f'adr-{role.pk}', password='x', company=self.company,
                role=role)
            api = APIClient()
            api.force_authenticate(lecteur)
            with self.subTest(role=nom, sortie='écran'):
                resp = api.get(f'{BASE}/audit-log/?type=devis')
                self.assertEqual(resp.status_code, 200, resp.content)
                resumes = ' | '.join(i['summary'] for i in resp.data['items'])
                self.assertEqual(adresse in resumes.lower(), lisible, resumes)
                self.assertIn('Email du devis DEV-ADR-1 — envoyé', resumes)
                self.assertIn('Votre offre', resumes)
            with self.subTest(role=nom, sortie='classeur'):
                x = api.get(f'{BASE}/audit-log/?type=devis&export=xlsx')
                self.assertEqual(x.status_code, 200)
                brut = b''.join(x.streaming_content) if x.streaming else x.content
                texte = ' | '.join(
                    str(c) for f in load_workbook(BytesIO(brut))
                    for ligne in f.iter_rows(values_only=True) for c in ligne)
                self.assertEqual(adresse in texte.lower(), lisible, texte)
        self.assertEqual(
            list(devis.activites.order_by('pk').values_list('body', flat=True)),
            en_base)
```

**Coordonnées d'un LEAD dans le même journal (02/01/2027, à la demande du bureau) : CORRIGÉ.**
- Avant : « Téléphone : 0612345678 → 0698765432 » (et e-mail, WhatsApp, adresse) servi en clair, écran et classeur, à un rôle sans `client_pii_voir`, alors que l'historique de la fiche rend « ••• ».
- Après : `_avant_apres` appelle la fonction de cet historique, `apps.crm.serializers_journal.masquer_valeurs_chatter`, pour les lignes de lead seulement (l'e-mail de la société, dans les réglages, reste lu).
  Rien n'est réécrit en base. Le texte libre d'une note de lead n'est pas filtré : l'historique de la fiche ne le filtre pas non plus.
- Test : `tests_insights.TestAuditLog.test_coordonnees_du_lead_masquees_comme_dans_sa_fiche`, quatre rôles, écran et classeur ; 4 échecs sur l'ancien code.
- Le correctif de la tâche ci-dessus a été refait et rejoué par-dessus ce code.

### Le dossier (tout sous `docs/audits/l5-reporting/`)
| Fichier | Contenu |
|---|---|
| `inventaire.md` + `inventaire/I1a…I4` | carte du module, 3 tâches analysées dans le code, parité avec Ventes (41 chiffres) |
| `tri.md`, `verdicts.jsonl` | 8 tâches ouvertes triées : A 2, B 0, C 0, D 1, E 0, F 0, G 0, H 2, I 3, J 0 |
| `recherche/T1-*`, `T2-*` | 17 lanes, 320 recherches, 573 points — TOUS « résumé seul » |
| `recherche/CONTRE-LECTURE-1..3.md` | 144 affirmations recoupées par 3 agents neufs : 8 déformées, 11 non recoupées |
| `recherche/SYNTHESE-RECHERCHE.md` | **fait foi** : 57 exigences sur pages lues (45 gardées, 2 différenciateurs, 10 rejetées) |
| `SYNTHESE.md` | ancien tableau (remplacé) ; § 7 écrans à refaire ; § 8 constats pour Ventes |
| `contrat-de-sortie.md` | K1 à K19 ; état mesuré de K10, K11, K13, K15, K19 au journal |
| `maquettes/01…05-*.html`, `LANGAGE.md`, `captures/` | les 5 écrans à refaire, fichiers autonomes, clair et sombre, 1440 et 390 |
| `maquettes/06-choix.html` | chaque décision ouverte DESSINÉE avec ses options |
| `parite-executee.md` | parité avec Ventes EXÉCUTÉE sur données de test |
| `decisions-a-poser.md` | D1 à D23 (D14 et D20 sans objet), recommandation en premier ; réponses du 01/01/2027 écrites sous chaque question |
| `critique-diff-serveur.md` | critiques adverses : lots 1 et 2, puis lots 3 à 6 |

### Ce qui est construit sur la branche (code)
Lot 1 — droits et calculs (serveur) : classeur partagé en lecture non modifiable ; rapports SAV et d'intégrité
réservés à qui lit le module ; visites, contrats et garanties du calendrier, de l'ICS et de la cloche réservés à qui
lit le SAV ; tri numérique de la rentabilité ; `comparison` nul sans `from` ; total des impayés compté avant la coupe.
Lot 2 — exports (serveur) : cellules numériques et dates, ICE en texte, période dans le nom et l'en-tête, coupure
annoncée ; balance âgée exportée avec date d'arrêté, tranche, feuille de détail. Écrans (défauts seulement) : export
raté annoncé, erreur avec « Réessayer », bouton d'export selon le droit, libellés vrais de « Encaissé » et « En
attente », libellés français et confirmation de suppression.
Aucune définition de chiffre servi n'a changé, sauf les trois corrections nommées au contrat (K11).
Lots 3 à 6 — envois : chaque compte interne reçoit un rendu borné par SES droits et ceux du propriétaire, refus avec motif,
compte désactivé écarté (F25) ; abonnement suspendu si son propriétaire est désactivé, comme le rapport sauvegardé ; un envoi interrompu reprend aux adresses suivantes, sans oubli ni double. Exports : deux
sorties, « à lire » et « données » sans ligne au-dessus des en-têtes (F27 : l'écart du lot 2 est fermé) ; chiffre et sa
définition, sa base HT/TTC et sa période écrits (F24). Écrans : période unique en haut, quatre états par bloc, tableau
derrière chaque graphique, une seule carte de chiffre, un seul en-tête, nombres à la française, « MAD » (S1 à S4, S7, S8, S16) ;
classeur en lecture seule sans « Enregistrer » ni « Supprimer » ; réponse d'une ancienne période jetée sur `/rapports`.
Un classeur partagé par nom n'est plus visible que de son destinataire.
Le lot 7 a construit ce qui attendait une décision (voir en haut).

### Preuves des lots 1 à 6, jouées EN LOCAL (Postgres, Redis, Chromium)
| Quoi | Commande | Résultat |
|---|---|---|
| Serveur : tout `apps.reporting` + les tests des autres apps qui s'en servent | `manage.py test --parallel 3` | 2 009 joués, 1 échec : `adsengine test_backlog_drop_asset`, qui exige MinIO, absent ici |
| Écrans Reporting + Rapports | `npx vitest run src/pages/reporting src/features/reporting src/pages/rapports` | 172 verts |
| Construction de production | `npx vite build` | réussie |
| Style, couches | `eslint`, `flake8 --select F,E9`, `lint-imports` | propres ; 23 contrats tenus |
| Gardes `scripts/check_*.py` | les 110, comparées à `origin/main` | aucun rouge nouveau ; `forme_code`, `test_placement`, `cve_severite`, `lighthouse`, `mutation_score` sont rouges ici sur `origin/main` aussi (clone superficiel, outils ou réseau absents) |
| Accessibilité (axe, WCAG 2.2 AA) | 15 écrans × 2 largeurs × clair et sombre | 9 défauts trouvés, 8 corrigés ; reste `button-name` du bouton d'export partagé (L5F950). Les 5 petites cibles de `/reporting/cohortes` sont les en-têtes triables de cette même liste (16 px de haut) |
| Parcours e2e | `reporting`, `receivables`, `avoirs`, `fumee-ecrans-1` | 12 verts, 1 non écrit (`test.fixme` d'origine) |
| Écrans réels, données de démonstration, 1440 et 390 px | 17 routes | aucun défilement horizontal, aucune erreur d'API |

NON vérifié : la CI GitHub sur cette tête ; les autres specs e2e, dont `e2e/acceptation/` ; le fuzz d'API ; l'isolation RLS ; un envoi par un
vrai serveur de courrier ; le PDF réel des tableaux envoyés ; toute donnée réelle ; les relecteurs L5 sur le produit (K1 à K9).

### Constats non corrigés (à décider ou hors périmètre)
- Filtres globaux des tableaux de bord : sans effet (l'écran écrit `layout.globalFilters`, le serveur lit
  `layout.global_filters`). Les brancher change des chiffres : l'écran dit seulement qu'ils n'agissent pas encore.
- `core/dashboard_partage.py:266-298` : même motif que le classeur corrigé (partage nominatif, rôle vide) — tâche L5F951 (plan sécurité). Bouton d'export sans nom sur téléphone — L5F950 (plan deploy).
  Numéros pris loin de la série L5F pour éviter une collision : le bureau peut les renuméroter.
- Facturé de Quote-to-Cash brut d'avoirs (V3) ; taux à 200 % possible (V11) ; `factures_queryset` lève sur `total_ht` (V12).
- Balance âgée : la tranche 0-30 j mêle les factures non échues ; pas de téléphone client (propriétaire : facturation).
- Portée de rôle non appliquée à l'écran pour `crm.pipeline_pondere` et `reporting.taux_gain`.
- Coupes silencieuses antérieures : widgets des tableaux envoyés par e-mail ; stock bas à 200 lignes.
- Le taux d'attache SAV juge le contrat du client, pas celui du chantier. Base HT/TTC de la valeur du stock et du coût SAV non établie.

### Ce qui attend le BUREAU
1. **Rouvrir la PR #1824 à son tour**, puis lire la CI. Claims `app:reporting` et `PLAN_AUDIT_ANALYSE.md` : tenus par
   le bureau.
2. **Preuve sur écran avant ou après merge** : le lot 1 change ce que voient Magasinier, Commercial terrain et
   Admin RH (plus de visites / contrats / garanties dans la cloche et le calendrier) — décision D17.
3. **Mesure de la parité sur données réelles** (lecture seule) : les 28 divergences de `inventaire/I4` sont lues dans
   le code, pas mesurées.
4. **Constats pour la session Ventes** (non touchés, `SYNTHESE.md` § 8, V1 à V12) : reste dû et montant payé des jeux de
   données sans avoirs ni retenues ; paiements rejetés sommés ; facturation brute d'avoirs et sans portée de rôle
   dans Quote-to-Cash ; devis expirés gardés dans le pipeline ; vente en révision perdue de la synthèse ; deux
   « Encaissé » ; brouillons dans les jeux de données ; aucun export des paiements ; export Excel des factures sans
   montants ; accueil « 6 derniers mois ».
5. **Hors périmètre, à écrire dans le plan du propriétaire** : cloche `NotificationBell.jsx` onglet « Financier » et
   `AFaireAujourdhui.jsx` comptent encore la liste coupée à 20 (le serveur sert maintenant `total`) ;
   `apps/records/xlsx.coerce_cell` met les dates en texte ; ADNV38 (copilote : `ventes.devis.accepter` encore dans
   `ACTIONS_DIRECTES`).
6. **Cases à cocher proposées** (catégorie A, code présent, jamais cochées par cette session) : ADEV46, ADEV116.
7. **Écrans de référence** : les pages ont été lues (branche `l5-reporting/recherche`, fusionnée ici), mais aucune image
   n'a été vue. Ouvrir à l'œil les adresses de `recherche/SYNTHESE-RECHERCHE.md` § 4.3, et trancher son § 8.
8. **Tours de relecture L5** (relecteurs sur le produit réel, K1 à K9) : pas commencés.
9. **Maquettes** : à montrer à Reda avec les décisions D8 à D14 ; le verdict exigence par exigence est dans
   `maquettes/VERDICT.md` s'il existe, sinon il reste à faire par un agent qui n'a pas écrit les maquettes.

### Ce qui attend le FONDATEUR
Trois questions de définition (A, B, C, plus haut), son accord sur la migration additive `0030` de 7e, son régime
de TVA (le paquet écrit « à confirmer »), et son accord ÉCRIT avant de retirer un ancien écran (D13).

### Limites de cette session (voulues, non contournées)
Pas de claims posés d'ici ; pas de pile de revue du bureau (écrans vus sur une pile locale de démonstration) ; `check_forme_code.py` et
`check_test_placement.py` inopérants en local (clone superficiel) — la CI les joue.

### État de la PR
Voir la dernière ligne du journal ci-dessous.

## Journal
- 01/01/2027 — tour 0, tri, recherche, lot 1 poussés ; PR #1824 ouverte en brouillon.
- 01/01/2027 — contre-lecture, contrat, décisions, maquettes, lot 2 ajoutés ; critique du diff serveur : 3 bloquants corrigés
  (dont `scripts/check_exports_bornes.py`, seul fichier touché hors périmètre : la garde exige que le propriétaire des
  exports retire ses exceptions mortes). Un export de plus de 5 000 lignes répond maintenant 413.
- 01/01/2027 — CI : sur `4e17a313`, 1 contrôle rouge (`stage-names` : paramètre `bucket` absent du schéma OpenAPI),
  corrigé dans `bd05e1a1` ; les tests serveur des lots 1 + 2 n'avaient pas encore tourné. Le lot 2 n'a donc AUCUNE
  preuve de CI complète ; le lot 1 seul avait tout vert sauf le shard 3, jamais fini (run annulé par la poussée).
- 01/01/2027 — PR #1824 fermée par le bureau (une seule PR à la fois).
- 01/01/2027 — branche `l5-reporting/recherche` fusionnée (57 exigences sur pages lues) ; contrat, décisions et maquettes
  alignés.
- 01/01/2027 — tests joués en local, tous verts : 1 386 côté serveur (lots 1 et 2), 151 côté écran ; gardes des exports et du
  schéma OpenAPI vertes. La CI complète reste due à la réouverture de la PR.
- 01/01/2027 — lots 3 à 6 construits sans décision du fondateur ; parité exécutée ; choix dessinés (`06-choix.html`).
- 01/01/2027 — relecture adverse des lots 3 à 6 : 3 bloquants et 5 corrections, TOUS corrigés, avec tests (voir
  `critique-diff-serveur.md`). Écrans vus en vrai et finis. Carte CODEMAP : empreinte à jour.
- 01/01/2027 — décisions D1 à D23 reçues par le bureau ; lot 7 construit, relu par un agent neuf, corrigé ; 7e tenu sur sa branche.
- 02/01/2027 — `origin/main` fusionné dans la campagne et dans 7e, tests rejoués ; gestes d'écran écrits pour le bureau. Le bureau rapporte l'accord de Reda
  sur la migration `0030` ; la fusion de 7e attend encore sa confirmation dans cette session.
- 02/01/2027 — critique indépendante : 11 points relus dans le code, tous justes ; corrigés avec tests, trois questions écrites pour Reda.
- 02/01/2027 — test `semantic test_ca_net_d_avoirs` aligné sur D3 (encours TTC).
- 02/01/2027 — revenu récurrent : refus 403 sans `prix_vente_voir`, constat SAV reproduit puis corrigé.
- 02/01/2027 — journal d'activité : adresse e-mail du client reproduite à l'écran et au classeur ; tâche, correctif essayé et test écrits pour le bureau, aucun code changé.
- 02/01/2027 — journal d'activité : coordonnées d'un lead masquées par la règle de sa fiche ; correctif du lot 7 refait par-dessus.
- 02/01/2027 — revue d'écran du bureau : R1, R2, R4 et R7 à R13 corrigés avec tests, R3 mesuré (pipeline 30 % plus rapide que `main`), R5 et R6 décrits pour Reda.
- 02/01/2027 — `origin/main` (`fc02e14ae5`) fusionné dans la campagne et dans 7e ; seuls `CODEMAP.md` et `openapi-schema.yml` en conflit, régénérés (plus la carte
  de l'assistant et l'audit `on_delete`). Serveur (`apps.reporting`, `apps.semantic`) : 1 074 verts sur la campagne, 1 102 sur 7e ; écrans : 265 et 278 ;
  `backend-lint-fast` : 59 gardes vertes sur les deux ; aucune migration manquante. `stage-names` : UN rouge à lever par le BUREAU, `check_test_placement.py`
  (20 fichiers de test neufs) : il n'accepte que des fichiers cités par une tâche COCHÉE. L5F952 les cite déjà tous ; essai local avec la case cochée : vert.
  Sans cette case, la PR sera rouge. Deux autres rouges propres à cette machine : `test_nightly_qa_scripts` (`pwsh` absent), `test_ci_guards` (mêmes
  2 échecs ici sur `origin/main`). Avec l'historique git complet, `check_forme_code.py` et `check_test_placement.py` tournent maintenant en local.
- 02/01/2027 — première CI de la PR 1824 (`26f005396f`). Corrigé ici : `saved-reports/destinataires/` et `saved-reports/anciens/` rendent une liste simple et le
  contrat le dit enfin. Trois tests HORS périmètre lisent l'ancien comportement : correctif prêt pour le BUREAU dans `tests-hors-perimetre.patch` (à appliquer avec
  `git apply` puis à supprimer) — en-tête de la balance âgée (en-tête unique de l'app), `test_adev9_devis_en_jeu` (D3 : délai depuis le premier contact),
  `apps/roles/tests.py` (le revenu récurrent exige `prix_vente_voir`). Sans ce correctif, `frontend-static` et deux lots de tests serveur restent rouges.
- 02/01/2027 — dernières remarques du bureau, corrigées avec tests. Droits : `envois-rapports/` (liste et détail) et `saved-reports/anciens/` ne montrent que
  les envois de la personne, tous à un administrateur ; `dernier_envoi` suit la même règle, et l'écran retire « Historique » à qui ne gère pas l'envoi.
  CONSTAT non élargi : `saved-reports/` rend à tout compte admis TOUS les rapports enregistrés de la société (nom, rythme, destinataires) ; c'est déjà le
  cas sur `main`. R7 : la phrase nomme le canal choisi. N1 : colonnes « Remise HT » et « Arrondi HT » au journal du paquet ; chaque ligne se refait, et une
  facture qui ne retombe pas sur ses lignes est dite « À vérifier ». N3 : le titre de la courbe suit la période. R2 : état du paquet entier en tête de
  l'écran et du LISEZ-MOI ; le rapprochement dit « Totaux égaux ». N2 (en-tête de l'application coupé à 390 px : bouton du menu sur son voisin, compte hors
  écran à droite) appartient à la coque de l'application, pas au Reporting : noté ici, rien changé.
