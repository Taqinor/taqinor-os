# Garde d'avant fusion, lot 3 Chantiers : parcours client joué et documents lus

Tête servie 4f299fd2f4, écran de la pile 5261, soir du jeudi 24/12/2026, terminé avant minuit.
Horloge du navigateur fixée à 10 h 30 le 24/12 (après 23 h, Chromium croit encore le Maroc à UTC+1 et passe au 25).

## Verdict : BLOQUE (un seul blocage)

**B1. Le PDF « Compte-rendu » imprime une somme que l'écran masque, au Technicien et dans un document fait pour le client.**

- Geste exact : `rev_technicien`, `/interventions?installation=73`, carte du 24/12/2026 (intervention 4), onglet « Outils », bouton « Compte-rendu PDF ».
- Lu page 5 du PDF, tableau « Matériel réellement consommé » : `Location nacelle 900 DH (hors devis) | 0.00 | 1.00`.
- Même intervention, onglet « Consommé », même profil : `Location nacelle [montant réservé au bureau] hors devis`.
- Même texte dans le PDF de `rev_responsable`. Preuves : `pdf/compte-rendu-4-rev_technicien.pdf`, `.txt`, `-p5.png`, `9-intervention-4.mjs`, `10-pdf-compte-rendu.mjs`.
- Cause : `backend/django_core/apps/installations/intervention_pdf.py::_consommation_payload` rend `'designation': li.designation` brut. Dans la même ligne, `justification` passe par `core.texte_libre.pour_document`. Le lot 3 a corrigé justification, réserves et accès au site, pas la désignation (déjà brute sur origin/main).
- Portée côté client, LUE DANS LE CODE, non jouée : `selectors.py::intervention_rapport_public_payload` et `public_views.py::InterventionRapportPdfPublicView` appellent la même fonction. Un compte rendu terminé et partagé montrerait donc au client le coût d'une ligne hors devis.
- La ligne d'essai vient de l'autre relecteur ; le champ est un texte libre (« Ligne hors devis »), le cas est donc réel.
- Correction attendue : `pour_document(li.designation)` ; même contrôle sur `_serials_payload` (désignation libre) ; un test PDF et un test page publique avec une désignation chiffrée.

## Gestes joués

| # | Profil | Geste | Lu | Résultat |
|---|---|---|---|---|
| 1 | rev_responsable | fiche 78 El Amrani | 4,6 kWc, Hay Riad, Témara, aucune pose, « Prêt à poser ? » 1 sur 4 | OK ; sans intervention, donc chantier 80 retenu |
| 2 | rev_responsable | fiche 80 Ferme Aït Lahcen | 7 kWc, 13 panneaux, pose lundi 28 décembre, Solo Poseur, « Prêt à poser ? » 2 sur 5, 130 000 DH | OK |
| 3 | rev_responsable | « Ce que voit le client » (78, 80, 75) | 80 : « Votre pose est prévue lundi 28 décembre » ; aucun montant | OK |
| 4 | rev_responsable | intervention du 80, « Outils », « Générer le lien de suivi » | lien obtenu (jeton masqué), date prévue 28/12/2026 | OK |
| 5 | client, navigateur neuf, 0 cookie | page publique entière (390 px) | « Votre matériel est commandé », « Votre pose est prévue lundi 28 décembre. L'équipe de Solo s'occupe de votre pose. Une personne, pendant deux jours. », 7 étapes, « 22 déc. Votre matériel est commandé. », aucun document, WhatsApp, Appeler | OK : même date que le bureau ; aucun montant ni à l'écran ni dans le JSON ; prénom seul ; 0 image cassée |
| 6 | rev_technicien, 390 px | ma journée, sur le toit 4, fin de journée 4 | Usine Atlas Plast, jour 2 sur 4, sur site 08:12, 96 panneaux sur 222, 10 photos | OK, aucun montant |
| 7 | rev_technicien | fiche 73 | pas de carte « L'argent », « Acompte reçu » sans somme | OK, sauf le résidu connu R1 |
| 8 | rev_technicien | intervention 4, les 12 onglets | montants masqués partout (« avance de [montant réservé au bureau] au gardien ») | OK, sauf R1 |
| 9 | rev_technicien | « Compte-rendu PDF » de l'intervention 4 | « Location nacelle 900 DH » | **BLOQUE (B1)** |
| 10 | rev_responsable | chantier 75, aperçu des 5 actes et des documents (11 PDF) | voir ci-dessous | OK |
| 11 | rev_responsable | relecture finale des fiches 80, 75, 78 | aucune différence avec le début ; actes du 75 toujours « Brouillon » | OK |

## Texte des documents du chantier 75

Fiche : Omar Chraibi, Villa Chraibi, Souissi, Rabat, 8,1 kWc, 14 panneaux, pose le 16 décembre, 81 000 / 56 700 / 24 300 DH, 2 réserves.

- Livraison (LIV) : « Pose le 16 décembre 2026 » ; acompte 24 300,00 DH réglé, livraison 48 600,00 DH reste 16 200,00 DH, solde 8 100,00 DH ; déjà réglé 56 700,00 DH. Exact.
- Réception (REC) : 8,1 kWc ; solde à régler 24 300,00 DH (« Vingt-quatre-mille-trois-cents dirhams ») ; les 2 réserves (goulotte, étiquetage) avec leurs dates. Exact.
- Bon de livraison : « Chraibi Omar », 16/12/2026, 8.10 kWc, 6 lignes. PV : même identité, 6 lignes.
- Fiche de remise, attestations, dossier de remise, contrat, quitus : identité et puissance identiques.
- Recherche de None, undefined, NaN, marge, achat dans les textes : rien. Pages regardées en image (LIV, REC, BL, PV, fiche de remise, compte rendu p1 et p5) : aucun texte coupé ni chevauché.
- Les actes en brouillon portent « PROJET, document non émis ».

## Critères

| Critère | Résultat |
|---|---|
| 1. Aucun prix d'achat ni marge | aucun champ d'achat ni marge trouvé ; mais B1 imprime le coût d'une location dans un document client |
| 2. Aucun montant Technicien / page publique | page de suivi OK ; Technicien : ÉCHEC (B1), plus R1 |
| 3. Documents cohérents | OK sur le chantier 75, remarques ci-dessous |
| 4. Même date de pose client et bureau | OK (lundi 28 décembre) |
| 5. Aucune 4xx/5xx ni erreur console | OK : 0 réponse >= 400, 0 erreur console, 0 pageerror dans `reseau.log` |

## Connus, relevés sans compter

- R1. « Il manque 1 800 » (texte d'essai sans devise) reste lisible au Technicien, à l'écran et dans le PDF du compte rendu ; déjà jugé partiel non bloquant dans les rejeux P46-03.
- Pied des PDF une heure d'avance (« 25/12/2026 à 00:39 »). Entre 23 h et minuit, la même cause change aussi la DATE dans le corps de la fiche de remise : « Remis au client le 25/12/2026 » au lieu du 24.
- Le lien client commence par l'adresse du serveur de la pile ; le chemin a été ouvert sur l'écran 5261.

## Optionnel

- Le PV de réception après-vente (résidentiel) ne liste pas les 2 réserves ouvertes, le REC oui. Code voulu (`builders.py::_pv_ci_fragment`, industriel seulement), non modifié par le lot.
- Ville doublée « Villa Chraibi, Souissi, Rabat, Rabat » ; « 8.10 kWc » et « 14.00 » ; « Chraibi Omar » contre « Omar Chraibi ».
- « Installation et mise en service » reçoit une « garantie constructeur » sur la fiche de remise.
- Le retrait d'un montant laisse une phrase bancale au PDF : « On a au gardien Il manque 1 800 ».
- Fiche d'intervention du 80 (bureau) : le technicien s'affiche « rev_solo », identifiant de connexion.
- Avertissement console `PdfCanvas.run ... o.destroy is not a function` à la fermeture des aperçus, sans effet visible.

## État laissé

Un seul changement possible : le lien de suivi de l'intervention du chantier 80 a été généré et reste en base (je ne sais pas s'il existait déjà). Aucun acte émis ni signé, aucun message envoyé, rien supprimé.

## Non couvert

Page publique du compte rendu terminé (seulement lue dans le code) ; boutons « Confirmer cette date » et « Proposer une autre date » (non cliqués) ; page client en 1440 px ; actes en arabe ; planification d'une nouvelle pose (la pose existante a été lue).
