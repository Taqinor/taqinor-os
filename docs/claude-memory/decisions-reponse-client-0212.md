---
name: decisions-reponse-client-0212
description: "Décisions fondateur du 02/12/2026 prises en répondant à un client résidentiel exigeant (lead 1768) : délai SAV, dossier 82-21, ATS externe, prise de terre, fixation tuiles, schéma du calepinage partout, barème 2027 reconduit"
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
- **Fixation sur tuiles** : 600 MAD HT par panneau (ligne « Kit de fixation toiture inclinée », prix saisi sur la
  ligne ; le produit n'a pas de prix au catalogue).
- **Onduleur** : dimensionné sur la borne de recharge du client (borne 20 kW → onduleur 20 kW) et pour pouvoir
  ajouter panneaux et batteries plus tard ; c'est le conseil de la société, qu'on défend. Le client qui demande un
  onduleur plus petit reçoit quand même le devis qu'il demande, avec ses conséquences dites.
- **Ton** : jamais « nous demanderons » ni « nous ferons confirmer » (« it shows we are starters not pro ») ; on
  énonce la position appliquée, sans inventer un fait.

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

## Faits vérifiés sur les textes (relecteur indépendant, 02/12/2026)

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
