# Mission B — garde d'avant fusion (2e passage), pile chl5, commit f5133b0378, 25/12/2026

## Verdict : BON POUR FUSION

Aucun défaut bloquant vu : aucune fuite de prix ou de donnée interne, aucune page client cassée, aucune erreur serveur,
aucun document dont un montant ou un état de paiement soit faux. Quatre réserves de lecture :
1. **aucun acte n'est émis** sur la pile (48 dossiers lus, 5 actes chacun, tous « brouillon ») : la page publique d'un acte émis n'est PAS jouée ;
2. **aucune photo n'est acceptée** pour le client : seul le cas « aucune photo interne ne sort » est prouvé ;
3. le client changé (D-CHL5-66) n'est pas joué ;
4. la puissance imprimée sur les actes de 75 et 73 diffère de leur devis (mineur M1 : écart posé par le semis, à arbitrer).

## Étapes

| # | Étape | Verdict | Preuve |
|---|---|---|---|
| 1 | Bureau : fiche, « Ce que voit le client », lien public (70, 80, 73) | PASS | `G1-bureau-01` à `06`, `G1-apercu-*.txt`, `G2-ecran-lien-70/73.png` (lien masqué). 0 HTTP 4xx/5xx, 0 erreur de console. Lien obtenu À L'ÉCRAN sur 70 et 73, par lecture d'API sur 80, 75, 77, 72 |
| 2 | Client anonyme, 390 px | PASS | `G2-public-{70,72,73,75,77,80}.{txt,json,png}` : HTTP 200, 0 montant (écran et JSON), aucun identifiant, courriel ni note interne, 0 étape future cochée, largeur 390/390. Jetons faux ou altérés : 404 et phrase française propre (`G2-jeton-*.png`) |
| 3 | Page client contre fiche du bureau | PASS (photos : partiel) | 70 : pose dimanche 27, Hamza, étape 3. 73 : jour 2 sur 4, commencée le 24, Hamza, étape 4. 80 : mardi 29, Solo, étape 2. Identiques des deux côtés. 73 a 6 photos internes, aucune ne sort |
| 4 | Compte rendu de l'intervention 4 (Technicien et Directeur), aperçu du PV de 75 | PASS | `G3-compte-rendu-4-*.pdf` : textes identiques, 0 montant, 96 numéros de série = 96/216 à l'écran, arrivée 08:12 = écran. PV de 75 par le bouton « Voir le procès-verbal » : même texte que la route du dossier |
| 5 | Client opposé (81) | PASS | `G4-81-*.txt` : fiche, 7 onglets, écran Réception. « Appeler » et « WhatsApp » éteints partout, 0 téléphone et 0 courriel à l'écran, « Contact refusé : la personne a demandé à ne plus être contactée ». « Faire signer la réception » éteint |
| 6 | PV de 75 et 73, tranche par tranche | PASS | tableau ci-dessous |
| 7 | Mentions de la société | PASS, écarts mineurs | tableau ci-dessous ; aucun « None », « À renseigner » ni vide |
| 8 | Client changé (D-CHL5-66) | NON JOUÉ | chantiers 68 à 115 : client du chantier = client du devis partout ; aucun exemple à lire |
| 9 | Acte émis vu du client (DEV-ZK) | NON JOUÉ | 0 acte émis ou signé (`G4`, ligne NON BROUILLONS vide) ; l'émettre est interdit ici. À la place : brouillons de 89, 90, 92, 95, 96, 97 lus par la route du bureau |

## Tranches (D-CHL5-63)

| Acte | Tranche 1 | Tranche 2 | Tranche 3 | Somme |
|---|---|---|---|---|
| PV réception 75 | Acompte 24 300,00, réglé le 5/12 | Livraison **32 400,00** (convenu 48 600), réglé le 16/12 | Solde **24 300,00**, à régler | 81 000,00 = prix |
| PV réception 73 | Acompte 294 000,00, réglé le 11/12 | Livraison 588 000,00, à régler | Solde 98 000,00, à régler | 980 000,00 = prix |

Factures lues : FAC-202612-0006 24 300 payée, FAC-202612-0007 32 400 payée, FAC-202612-0004 294 000 payée.
**Aucun « Réglé » en face d'un montant supérieur au payé** sur les PV de réception. La règle est tenue : l'écart de 16 200 est passé au solde de 75.
Contrôle étendu : 89 (300 000 + 400 000 + 200 000 réglés, 100 000 à venir = 1 000 000), 90 (60 000 réglés, 140 000 par l'organisme financeur, « le Client ne doit plus rien »),
92, 95, 96, 97 : sommes = prix, états conformes aux encaissements.
Cas voulu : la variante « 90 % réglés » du PV de LIVRAISON de 73 dit 588 000 « Réglé » alors que 294 000 seulement sont payés ;
c'est un brouillon filigrané, l'écran avertit (« Elle ne pourra être émise qu'une fois ces paiements enregistrés »).

## Mentions de la société

Fiche lue : TAQINOR Démo, SARL (essai), capital 100 000,00 DH, ICE 000000000000001, IF ESSAI-IF-0001, RC ESSAI-RC-0001, patente ESSAI-PAT-0001, 12 Boulevard Zerktouni.

| Document | Porte | Ne porte pas |
|---|---|---|
| Contrat, PV de livraison, PV de réception, quitus (fr et ar) | tout | rien |
| Devis de 80 (une page) | tout | rien |
| Devis de 70, 72, 73, 75, 77 | forme, capital, RC, ICE | IF, patente et siège : non trouvés dans le texte extrait |
| Reçus d'acompte | nom, adresse, ICE, IF, RC | forme, capital, patente |
| Compte rendu d'intervention | nom, adresse, téléphone, courriel | forme, capital, ICE, IF, RC, patente |

## Texte utile des documents lus

- **Page client 70** : « Bonjour Riad. Votre pose est prévue dimanche 27 décembre. L'équipe de Hamza s'occupe de votre pose. Trois personnes, pendant une journée. Passage prévu lundi 28 décembre. étape 3 sur 7. »
- **Page client 73** : « Votre pose est en cours. Aujourd'hui, jour 2 sur 4. Pose commencée jeudi 24 décembre. Votre équipe revient samedi 26 décembre. Fin de la pose prévue dimanche 27 décembre. étape 4 sur 7. »
- **Page client 75** : « Votre installation : Mise en service. Étape suivante : Réception avec vous. Passage prévu dimanche 27 décembre. étape 5 sur 7. »
- **Compte rendu 4** : « Usine Atlas Plast, Pose, Sur site, prévue 25/12/2026, arrivée 25/12/2026 08:12, retour —. Hamza Chef, Anas Poseur, Mehdi Poseur. 6 photos non reproduites dans ce document. SN-ATLAS-0001 à 0096. Aucune réserve. » Cadres de signature vides.
- **PV réception 75** : « 8,1 kWc, 14 × Panneau mono 550W, 1 × Onduleur hybride 5kW. Mise en service : Date à porter. Réserves : Goulotte du garage à refixer (à lever avant le 29/12/2026, Équipe Karim) ; Étiquetage du tableau AC à compléter (avant le 31/12/2026, Équipe Hamza). Solde à régler à la réception : 24 300,00 DH. » Réserves identiques à l'écran Réception. Filigrane « PROJET — DOCUMENT NON ÉMIS ». Version arabe : mêmes montants, dates et états.
- **PV réception 73, Technicien** : aucun montant ; le contrat et le quitus lui sont refusés (403, « Ce document porte des montants : il n'est pas visible avec votre profil »). Le PV de 75, hors de son affectation, lui répond 404.
- **Quitus 75** : « Il reste aujourd'hui 24 300,00 DH à régler. Total réglé 56 700,00 DH. » **97** : total réglé 60 000,00 DH.
- **Reçu REC-0001** : « REÇU DE Atlas Plast Usine, 294000.00 MAD, 11/12/2026, Virement, reste dû sur la vente : 686000.00 MAD. »
- **Devis** : 70 54 000,00 ; 73 980 000,00 ; 75 81 000,00 ; 80 130 000,00 TTC = fiches.

## Défauts, du plus grave au moins grave (tous MINEURS)

- **M1. Puissance des actes différente du devis.** Contrat, PV et quitus de 75 impriment « 8,1 kWc » à côté de « 14 × Panneau mono 550W » (7,7 kWc, ce que dit le devis) ; ceux de 73 « 120 kWc » contre 118,8. Les actes lisent `installation.puissance_installee_kwc` (`apps/documents/contrats/contenu.py::_bloc_systeme`) sans le comparer aux panneaux. Ici l'écart est POSÉ par le semis (`semer_chantiers.py` ligne 259, `kwc='8.1'`), donc je ne le classe pas « document faux ». Mais à la vraie création, `apps/installations/services.py::_puissance_from` prend l'étude du devis, sinon la **taille souhaitée du prospect** : un devis sans puissance d'étude pourrait donc mettre au contrat une puissance non vendue. Lu dans le code, pas joué. À arbitrer avant le premier contrat réel.
- **M2. Nom retourné sur les reçus** : « Atlas Plast Usine », « Chraibi Omar », « Al Manar École », « Al Kasbah Hôtel », alors que devis, actes et page disent l'inverse.
- **M3. Reçus** : « 294000.00 MAD » (point, pas de séparateur, MAD) alors que tous les actes écrivent « 294 000,00 DH ».
- **M4. « Devis signé » sans signature** : le PDF servi sous ce nom a le cadre « Bon pour accord » vide, dit « Validez votre devis en quelques clics », et porte « Document mis à jour le 25/12/2026 » alors que l'acompte est du 11/12 (date : effet probable du semis).
- **M5. Devis d'un industriel** : « Bonjour Usine, » et catégorie « Résidentielle » pour Usine Atlas Plast.
- **M6. PV de livraison de 75** : « ÉTAPE SUIVANTE : Pose le 17 décembre 2026 » sur un acte daté du 25/12 ; et « À RÉGLER À LA LIVRAISON 0,00 DH » quand la tranche est déjà réglée.
- **M7. Mentions légales** absentes du compte rendu, partielles sur le reçu (tableau ci-dessus).
- **M8. Contrat d'une société** : « CIN : …… » pour Usine Atlas Plast. Une société marquée comme telle (92) porte bien ICE et représentant : la cause est la fiche client du semis.
- **M9. Contrat de 75 contre son devis** : 30/40/30 au contrat, 30/60/10 au devis « qui fait partie du contrat ». C'est l'application de D-CHL5-63, signalé pour information.
- **M10. PV arabe** : les réserves restent en français ; l'écran du bureau en avertit déjà.

## Non joué, et pourquoi

- Page publique d'un acte émis ou signé : aucun acte émis ; obtenir le lien passe par un POST « whatsapp » qui écrit à l'historique. Seule la page d'un jeton d'acte faux est jouée (404, français et arabe).
- Photo acceptée visible du client : aucune photo relue ; l'accepter serait une écriture.
- D-CHL5-66 ; signature, émission, clôture, envoi : interdits ou hors mission.
- Bouton « Compte-rendu PDF » : vu dans l'onglet Outils, mais mon script ne l'a pas cliqué ; le PDF vient de la même route.
- 81, 76, 96, 97 : aucune intervention, donc aucun lien de suivi à lire.

## Trace laissée sur la pile

Ouvrir un dossier contractuel CRÉE ses cinq brouillons (comportement du produit). Mon balayage de lecture a donc fait naître les brouillons des chantiers 68 à 115 (actes 11 à 240 environ). Aucun n'est émis, signé ni envoyé.
