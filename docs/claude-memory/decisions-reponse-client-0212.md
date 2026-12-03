---
name: decisions-reponse-client-0212
description: "Décisions fondateur du 02/12/2026 prises en répondant à un client résidentiel exigeant (lead 1768) : délai SAV, dossier 82-21, ATS externe, prise de terre, fixation tuiles, schéma du calepinage partout, barème 2027 reconduit, seuil de 11 kW lu sur la plus petite des deux puissances (panneaux, onduleur)"
metadata:
  type: project
---

Décisions de Reda le 02/12/2026, en répondant aux neuf demandes d'un client résidentiel (lead crm 1768, devis
DEV-202611-0126, DEV-202611-0129 et le brouillon DEV-202612-0006). À réutiliser quand un autre client pose les
mêmes questions.

## Ce qu'on écrit à un client

- **Visite technique** : gratuite et AVANT toute signature (le site le dit), même si le PDF du devis imprime encore
  « signature puis visite ». On laisse le client proposer le jour.
- **Délai de service après-vente** : diagnostic à distance sous 24 heures ouvrées, déplacement sous 72 heures
  ouvrées.
- **Dossier loi 82-21** : préparé et déposé par TAQINOR sans supplément ; l'étude du gestionnaire de réseau et le
  certificat de conformité sont payés par le client directement à ces organismes.
- **Assurance** : au 02/12/2026 la société n'a AUCUNE attestation (ni responsabilité civile professionnelle, ni
  décennale). Ne jamais écrire qu'il en existe une. Décision : promettre l'attestation de responsabilité civile
  professionnelle « avant le démarrage du chantier ». L'assurance décennale obligatoire (Code des assurances,
  art. 157-18 et 157-19) vise la construction de bâtiments et exclut les modifications de constructions existantes
  et les ouvrages de production d'énergie.
- **Prise de terre** : NON incluse ; elle doit exister chez le client ; sinon supplément chiffré après la visite. Le
  câble de terre du devis sert au raccordement à la terre existante.
- **Secours** : TAQINOR câble ses hybrides Deye par un ATS EXTERNE, inclus dans le tableau des configurations avec
  batterie. Ne jamais écrire que l'onduleur bascule seul et qu'aucun ATS n'est nécessaire.
- **Inclus sans supplément** : module Wi-Fi de suivi du Deye ; en option, contrat de deux ans (suivi journalier et
  visite annuelle) à 5 000 MAD TTC. NON confirmé, à ne pas écrire : section du câble de batterie et protection DC.
- **Fixation sur tuiles** : 720 MAD HT par panneau depuis le 03/12/2026 (600 la veille ; ligne « Kit de fixation
  toiture inclinée », prix saisi sur la ligne ; le produit n'a pas de prix au catalogue). Reda, 03/12 : « for tuiles
  we generally use external partners for the fixing on the roof that offer 10 years warranty. and this will be
  mentionned in the final quote after visit » — on écrit « nous la confions en général à un partenaire spécialisé,
  qui la garantit 10 ans ; le devis définitif, établi après la visite, le précisera ».
- **Onduleur** : dimensionné sur la borne de recharge du client (borne 20 kW → onduleur 20 kW) et pour pouvoir
  ajouter panneaux et batteries plus tard ; c'est le conseil de la société, qu'on défend. Le client qui demande un
  onduleur plus petit reçoit quand même le devis qu'il demande, avec ses conséquences dites.
- **Seuil de 11 kW = la plus petite des deux puissances, panneaux ou onduleur** (Reda, 02/12/2026 au soir : « the
  inverter will make it be 10kw max ! even if we have 29 pannels ! », puis, sur une phrase qui disait « toujours
  celle de l'onduleur » : « who said the instalation is always worth its inverter ? it is worth the smallest among
  the inverter and the pannels »). C'est la puissance qu'on déclare. On l'écrit fermement, sans phrase sur une
  autre lecture du distributeur, et on ne lui repose pas la question. À savoir : un hybride avec batterie peut
  délivrer la puissance de son onduleur depuis la batterie même avec moins de panneaux ; dit à Reda, règle gardée.
- **Une option sous 11 kW** (même soir) : l'option intermédiaire est chiffrée avec un hybride de 10 kW (simple
  déclaration au lieu de l'accord de raccordement, cinq à six mois) et la réponse dit au client pourquoi 10 kW ; les
  devis à 20 kW restent l'autre voie (borne de recharge servie à 20 kW, extension). Il a gardé 17 panneaux
  (12,07 kWc).
- **Hypothèses d'économie** : expliquer, pas affirmer — d'où vient la consommation (factures converties en kWh par
  le barème), comment elle est répartie heure par heure (profil de présence de la fiche, équipements déclarés) et
  comment un kWh est valorisé (facture recalculée par tranches, sans puis avec le solaire). Reda a relevé deux fois
  une phrase posée sans son « pourquoi ».
- **Ton** : jamais « nous demanderons » ni « nous ferons confirmer » (« it shows we are starters not pro ») ; on
  énonce la position appliquée, sans inventer un fait.

- **Un seul texte fini** (Reda, 03/12/2026, après six corrections de suite : « i should not keep saying this to
  you ? reread it carefully with the highest effort and make sure it is perfect ») : chaque remarque devient une
  règle appliquée à TOUT le texte ; relecture en client contre chacune de ses demandes ; chaque chiffre relu dans
  l'ERP (« the prices, dont search them in the net, find the values we use in our ERP today ») ; un relecteur neuf ;
  réponse courte, facile à lire. Rien à demander au client (pas de photos) : on propose la visite ; ses douze
  factures affinent une estimation « qui restera toujours une estimation ».
- **Batteries de l'option demandée** (Reda, 03/12/2026) : « 4 batteries 5kwh as he asked for » — le brouillon
  DEV-202612-0006 porte 4 × Dyness 5 kWh (137 200 MAD TTC), plus la PowerBrick 16 kWh.
- **Inclinaison** : l'étude rapide du devis suppose 30° plein sud (réglage fixe) ; une autre pente n'est prise que
  par le calepinage, une fois le toit tracé.

## Ce qui change dans le produit (PR #1572)

- **Schéma électrique** : Reda veut « exactement celui du calepinage » (dessin en blocs avec pictogrammes) partout
  où un client le voit : page `/proposition` et annexe technique du PDF. Le lot 6 du 26/11 n'avait partagé que les
  données ; la page publique avait son propre dessin, plus pauvre.
- **Trois corrections pour tous les futurs devis** (`COUPURE_SCHEMA_ATS_SRM = (2026, 12, 2)`) : ATS dessiné sur les
  options avec batterie, « Compteur SRM » au lieu de « Compteur ONEE », batterie du schéma = batterie des lignes du
  devis.
- **Barème basse tension 2027** : reconduit de 2026 (aucune décision tarifaire publiée), valable jusqu'au
  28/02/2027 parce que l'ANRE annonce une réforme tarifaire au 1er mars 2027 ; la garde
  `check_echeances_reglementaires` redevient rouge fin janvier 2027.
- **Déploiement** : Reda a demandé, pour cette fois, que Claude lance le déploiement après la fusion et vérifie
  (exception ponctuelle à la règle « Claude s'arrête à la fusion »).

- **Régime 82-21 de l'ERP** (« Yes, change it », 02/12/2026 au soir) : le noyau
  `core/reglementaire/regime_8221.py` retient la PLUS PETITE des deux puissances, panneaux ou onduleurs (plus le
  maximum) ; quand une seule est connue, c'est elle ; l'écran dit laquelle. 12,07 kWc sur un onduleur de 10 kW =
  déclaration ; 8 kWc sur un onduleur de 12 kW aussi. Vaut pour tous les marchés, chantier résidentiel compris.

- **Visite avant signature sur les devis** (Reda, 03/12/2026 : « change the acompte before visit in the erp
  quotes ») : le bloc « Prochaines étapes » des devis résidentiels (PDF, page en ligne) annonce la visite
  technique, « gratuite, sans engagement », AVANT la signature et l'acompte ; nouveaux rendus seulement
  (`COUPURE_VISITE_AVANT_SIGNATURE = (2026, 12, 2)`, les devis envoyés le 02/12 en profitent). Les devis commerce,
  industrie et pompage annonçaient déjà la visite d'abord.

- **Inclinaison supposée : 20° au lieu de 30°** (Reda, 03/12/2026 : « change all my ERP default tilt to 20 degrees
  instead of 30 now ») : partout où l'ERP SUPPOSE une inclinaison (aucune déclarée ni mesurée), 20° plein sud, sur
  des tables PVGIS relevées à 20° (`apps/parametres/pvgis_reference_20.py`) ; réglage société
  `inclinaison_defaut_deg` à 20. Mesuré le jour même : −1,6 % de production annuelle en moyenne sur les 32 villes
  (Casablanca −1,7 %), davantage l'été, moins l'hiver. Le site public garde ses propres hypothèses (10 à 15°).
- **L'angle RANGÉ avec l'étude décide, jamais la date d'envoi** (relecture indépendante du 03/12/2026) : chaque
  production rangée porte l'angle qui l'a calculée ; un bloc sans angle date d'avant et vaut 30° ; tout ce qui
  s'affiche à côté d'une étude (page en ligne, courbes, cartes de tailles) lit cet angle, brouillons compris ;
  seul un calcul NEUF prend la règle du jour. Un devis sorti du brouillon ne relit jamais la fiche. Le C&I suit
  l'angle de sa production figée, le pompage celui de son étude rangée.
- **La pente de la fiche est lue par l'étude résidentielle** (Reda, 03/12/2026 : « recalculate his quote with 10
  degrees tilt », puis « Yes, add it ») : « Inclinaison / pente (°) » saisie sur la fiche du lead (0 < pente ≤ 90,
  hors terrasse béton où les panneaux sont sur châssis) ⇒ l'étude rapide résidentielle demande à PVGIS la
  production à cette pente ; vide ⇒ 20°. PVGIS muet ⇒ 20° et l'alerte du devis le dit. Remplace, pour la PENTE
  seulement, la décision D7 du 29/08/2026 (« CRM seulement ») : aucun coefficient inventé. Orientation et ombrage
  restent hors du calcul rapide. Lead 1768 à 10° : production −5,5 %, économies −1,9 % (18 190 kWh, 26 405 MAD/an,
  5,3 ans au lieu de 19 243 kWh, 26 910 MAD, 5,2 ans).
- **Assurance dans une réponse client** (Reda, 03/12/2026) : citer la garantie décennale du partenaire pour la
  fixation des structures des panneaux sur le toit ; ne pas parler d'une attestation de responsabilité civile à
  nous.
- **Dernières décisions sur cette réponse** (Reda, 03/12/2026 après-midi) : les quatre batteries de 5 kWh sont des
  Dyness DL5.0C (« c'est la DLC 5.0C ») ; la pente de 10° s'explique au client par « les tuiles ont généralement
  10 degrés » ; le contrat de maintenance de 2 ans s'annonce à 6 000 MAD HT (« met la maintenance à 6000dh HT » ;
  le produit SUIVI-2A de l'ERP a été mis à 6 000,00 MAD HT en production le même jour, aucune ligne de devis ne
  le portait) ; aucune comparaison de prix entre l'option du client et
  un autre de nos devis (« enlève la comparaison entre son option et notre devis ») : une dernière relecture
  corrige, elle n'ajoute pas d'argument commercial.
- **Nom du panneau** (Reda, 03/12/2026 : « Oui, corrige ») : la marque s'écrit « Canadian Solar » et le module
  CS7N-710TB-AG est un TOPBiHiKu7. Fiche PAN-CS-710 corrigée en production (marque, description) et ligne du
  brouillon DEV-202612-0006. Le NOM du produit ne se renomme qu'après le déploiement du départage aux deux graphies
  (`domain/catalogue._est_panneau_prioritaire`) : avant, le renommer rendait le choix automatique du panneau
  ambigu face au Jinko 710 W. Une fiche produit ne se modifie qu'avec un compte Directeur : avec l'accord de Reda,
  sous son compte. Les devis envoyés gardent la graphie reçue (fiche figée à l'envoi).
- **Schéma électrique à envoyer au client** (Reda, 03/12/2026 : « give me and meriem the possibility to
  download the schema electric if someone does not find it so we can send it directly ») : sur la page web du
  devis, le schéma est replié presque tout en bas, sous le bloc de signature (ligne « Voir le schéma électrique
  de l'installation ») ; une réponse au client dit où il est SUR LA PAGE, jamais par le PDF. Dans l'ERP, Ventes →
  Devis → menu de la ligne → Conception électrique → « Schéma pour le client (PDF) » télécharge ce même schéma
  (mêmes options, même niveau de détail que le lien du client, une planche par option, aucun montant) :
  `GET /ventes/devis/<id>/schema-unifilaire/?destinataire=client&format=pdf`. Ce n'est pas un PDF de devis.

## Faits vérifiés sur les textes (relecteur indépendant, 02/12/2026)

- Régime de déclaration (décret art. 6 à 10, lu sur le texte arabe, aucune édition française trouvée) : le déclarant
  dépose auprès du gestionnaire du réseau de distribution ; capacité vérifiée et réservée sous 15 jours, récépissé
  sous 30 jours ; **les travaux ne commencent qu'après la signature de la convention de raccordement, ici aussi**
  (art. 8 al. 3) ; à la fin, déclaration d'exploitation sous un mois avec le certificat d'un organisme agréé ; ni
  étude technique payante ni attestation d'assurance dans ce régime.

- Décret 2-25-100 : déclaration pour une capacité strictement inférieure à 11 kW (récépissé sous 30 jours après
  15 jours de vérification de capacité) ; accord de raccordement de 11 kW à 5 MW ; ni la loi ni le décret ne disent
  si c'est la puissance des panneaux ou de l'onduleur ; aucun cas « zéro injection ».
- Accord : étude du gestionnaire à la charge du demandeur (3 mois à compter du paiement, + 30 jours), accord sous
  30 jours après dossier complet, **travaux seulement après la signature de la convention de raccordement**,
  amendes de 100 000 à 1 000 000 DH pour une réalisation sans accord (loi, art. 29).
- Décision ANRE 04/26 : 0,18 et 0,21 MAD/kWh hors taxes, moyenne et haute tension seulement, jusqu'au 28/02/2027 ;
  aucun tarif de rachat en basse tension.

Related: [[residentiel-decisions-2710]], [[devis-envoyes-nouveaux-rendus]], [[deploy-manuel-1711]],
[[maquettes-comparer-avant-de-dire-construit]].
