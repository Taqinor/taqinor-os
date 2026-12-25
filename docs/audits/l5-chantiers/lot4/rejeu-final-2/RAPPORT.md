# Rejeu final 2 du lot 4 : P1 à P7, cinq profils, six points, ajouts 7 à 15

Date du semis : 25/12/2026. Pile `chl5`. Commit servi : f5133b0378.
Horloge du navigateur figée à 09:30, celle du serveur est réelle.
Règle : PASS = joué de bout en bout, sans 4xx/5xx inattendu ni erreur de console inattendue. Un écran qui dit mal les choses est compté dans les défauts.

**Bilan : 7 parcours sur 7 en PASS, cinq profils en PASS. Sur les 15 points : 13 bons, 2 partiels (9 et 12). Un défaut majeur, nouveau pour ce rejeu : « Consommé » perd en silence une quantité tapée vite après une autre (R2-14).**

## Parcours

| Parcours | Verdict | Preuve |
|---|---|---|
| P1 Directeur, liste et fiche | PASS | 47 chantiers, filtres, 7 onglets, note posée sur 79, « Ce que voit le client » identique à la page du client, Échap ferme (`P1.json`, `AP-textes.json`) |
| P2 Cinq profils | PASS | Tableau suivant |
| P3 Mêmes chiffres partout | PASS | Dates, équipes, « jour 2 sur 4 », 96 / 222 concordent entre Aujourd'hui, Matériel et Planning (`P3-textes.json`) |
| P4 Journée du technicien | PASS | 29 gestes, aucun 4xx, aucune erreur de console, « Terminer la journée » compris : retour noté 16:33 (`P4.json`, `P4-bureau.json`). « Sur le toit » s'arrête à Sécurité : signature interdite |
| P5 Pages publiques | PASS | 69, 70, 73, 74, 75, 80 : 200, aucun prix ; faux jeton : « Ce lien n'est plus valide » (`P5.json`) |
| P6 Réception et réserves, tablette | PASS | 74 : réserve ajoutée, levée, retirée, état gardé après rechargement ; « Remis au client 0 sur 3 » en ambre (`P6b.json`, `P6g.json`) |
| P7 Passage d'étape | PASS | Responsable : saut refusé en clair, 409 au serveur. Directeur : passe-outre avec motif, tracé au fil (`P7-responsable.json`, `P7-directeur.json`) |

## Cinq profils (P2)

| Profil | Verdict | Vu |
|---|---|---|
| Responsable | PASS | Tous les écrans, montants de vente visibles (`P2-responsable.json`) |
| Technicien | PASS | 4 chantiers, « Lecture seule », aucun montant à l'écran ; contrat et quitus refusés en clair ; BL et PV sans prix (`P2-technicien.json`, `P2-tech-actes.json`) |
| Commercial | PASS | 2 chantiers en lecture : « Vous voyez l'état du chantier. Le détail est suivi par le bureau. » ; Aujourd'hui, Planning, Réception refusés en clair (`P2-commercial.json`, `COM.json`) |
| Admin Ventes | PASS | 47 chantiers, montants de vente, aucun geste d'édition (`P2-adminventes.json`) |
| Directeur | PASS | Tout. Lit seul « Coût prévu … (vous seul le voyez) » (`P2-directeur.json`) |

## Six points

| N° | Verdict | Ce que j'ai lu |
|---|---|---|
| 1 Pack de remise, Admin Ventes | CORRIGÉ | Aucun bouton sur 73 et 75, le serveur refuse (403). `PT1-adminventes.json` |
| 2 Après « Terminer la journée » | CORRIGÉ | Ma journée rouverte deux fois : aucune position envoyée, aucun 409, aucune erreur de console ; « Usine Atlas Plast : journée terminée ». Intervention « Rentrée au dépôt », colonne « Sur site 0 · 1 rentrée ». `P4-24` à `P4-29` |
| 3 Compte des numéros, 73 | CORRIGÉ, un écran non jouable | 96 sur 222 dans la fiche (Matériel), Ma journée, Fin de journée, Aujourd'hui, Matériel. Un numéro ajouté : 97 ; retiré : 96. « Sur le toit » : le compte est derrière la signature |
| 4 Corbeille photo | CORRIGÉ | « Supprimer cette photo ? … Garder / Supprimer », fenêtre de l'application ; Garder garde ; « Photo supprimée. ». Seule ma photo est partie. `P4-17` à `P4-19` |
| 5 Compte rendu client | CORRIGÉ | Intervention 12 : page et PDF identiques avant et après l'ouverture de « Consommé » ; après validation, seules les quantités validées (60, 3, 6, 64, 1). `PT5.json`, `VAL.json`. Réserve : R2-15 |
| 6 Montants | CORRIGÉ | Technicien : aucun, « [montant réservé au bureau] ». Commercial : aucun montant dans Chantiers ; dans Ventes et CRM il lit les prix de vente (devis 40 500 et 150 000 MAD, reste 105 000, payé 45 000). Aucun prix d'achat vu, sauf le « Coût prévu 544 560 DH » du Directeur : à trancher par vous, comme au rejeu précédent |

## Ajouts 7 à 15

| N° | Verdict | Ce que j'ai lu |
|---|---|---|
| 7 Visite prévue dans l'aperçu | CORRIGÉ | L'aperçu dit la visite comme la page du client. `AP-textes.json` |
| 8 « À charger demain » | CORRIGÉ | « Équipe Hamza, Usine Atlas Plast, Pose, jour 3 sur 4 · déjà sorti du stock » ; Technicien : « Rien, tout est déjà sorti ». `P4-bureau-02` |
| 9 Clôturé impayé, 102 | PARTIEL | Totaux concordants (1 916 650 DH = somme des colonnes), « Prochaine action : Chantier clôturé ». PAS CORRIGÉ pour l'alerte : fiche en vert « Clôturé », liste en vert, rien ne dit l'impayé (R2-07). `CLOT-directeur.json`, `CLOT2.json` |
| 10 Compteur « Documents » | CORRIGÉ | 73 : 2 (devis, facture) ; 79 : 1 (devis). Réserves R2-09 et R2-10. `DOC2.json` |
| 11 « Stock mis à jour » | CORRIGÉ | « Sortiront du stock : aucun article. », puis « Consommation validée — aucune sortie de stock. ». `VAL.json` |
| 12 Réception | PARTIEL | CORRIGÉ : aucun « n sur n » vert au-dessus d'un champ à renseigner. NON OBSERVABLE : date et auteur d'une pièce cochée. 12 pages Réception lues, aucune n'offre de case ; la seule pièce remplie, « Garantie de pose, 2 ans » (108, 109), n'a ni date ni auteur. `PH12.json`, `PIECES.json` |
| 13 Visite, « Retour terrain » | CORRIGÉ | Technicien : « Budget annoncé : [montant réservé au bureau]. », son texte tient ; le bureau relit « 45 000 DH » intact avec son retour. `V13b.json`, `V13c.json` |
| 14 Client opposé, 81 | CORRIGÉ | « Appeler » et « WhatsApp » grisés, « Contact refusé : la personne a demandé à ne plus être contactée ». Ma journée non observable : ni 81 ni 84 n'a d'intervention. `OPP2.json` |
| 15 Paramètres | JOUÉ | Textes ci-dessous. `REG-textes-*.json` |

Paramètres, mot pour mot :
- rev_technicien et rev_commercial, toutes les pages : « Accès refusé (403) — Votre rôle ne permet pas d'accéder à cette page. Contactez un administrateur si vous pensez que c'est une erreur. Retour à l'accueil ».
- Réponse du serveur sur les variantes : Technicien sans pourcentage ; Commercial et Admin Ventes reçoivent 20,00.
- rev_adminventes : « Lecture seule : votre rôle ne porte pas le droit « Modifier les paramètres ». »
  - « % de variation par défaut des variantes » : 20. « Seuil d'approbation de remise (%) » et « Limite de remise conseillée (%) » : vides.
  - « Prix cible /kWc par défaut (MAD) » et « Récompense de parrainage par défaut (DH) » : « réservé ».
  - Commission commerciale : « Réservé à l'administrateur. Contactez un administrateur pour configurer la commission commerciale. »
  - Plans de commission : « Accès refusé — les plans de commission sont réservés aux profils autorisés à voir les prix d'achat. »
  - Échéanciers en % et tarif ONEE lisibles ; butane et gasoil vides. Aucun texte « escompte » trouvé.

## Défauts, du plus grave au moins grave

1. **R2-14, majeur. « Consommé » perd une quantité tapée.** Intervention 12, Responsable. Geste : taper une quantité, puis une autre dans le champ d'une autre ligne environ une demi-seconde après. Attendu : les deux sont gardées. Vu : la seconde revient à l'ancienne valeur, sans envoi ni message. Deux fois sur deux lignes différentes (3 onduleurs revenus à 0, 5 kits revenus à 6). En tapant lentement, tout est gardé. La validation est définitive et ces quantités partent chez le client. `VAL.json`, `PT5v.json`
2. **R2-07, moyen (point 9). Un chantier clôturé et impayé paraît réglé.** Fiche 102 et liste, Responsable et Directeur. Attendu : une alerte. Vu : badge vert « Clôturé », ligne verte. `CLOT2.json`
3. **R2-15, moyen. La justification interne d'un écart part chez le client.** Intervention 12. Attendu : le PDF dit la même chose que la page, ou l'écran prévient. Vu : le PDF du client imprime « JUSTIFICATION DE L'ÉCART : Rejeu 4g : 4 panneaux gardés au dépôt » ; la page ne la montre pas, la saisie n'avertit pas. `VAL-client.pdf`
4. **R2-03, moyen. Un manque oublié par Matériel.** ZC Raccordement, Responsable. Attendu : compté comme les autres. Vu : « 1 article manque » dans Aujourd'hui, mais absent du filtre « Matériel manquant 3 » ; ses 30 m de câble absents de « À commander maintenant », alors qu'ils sont à charger demain. `MAT.json`, `P4-bureau-02`
5. **R2-09, moyen. « Archive documentaire » affiche des documents de fin de chantier pour un chantier seulement signé.** Fiche 79, Responsable. Vu : PV de réception, bon de livraison, dossier de remise et attestation listés, dates brutes. `DOC2.json`
6. **Mineurs**, détail et traces dans `constats.md` :
   - R2-01 : « 6 lignes » sorties au fil du 73, « 7 lignes » dans l'historique.
   - R2-02 : « 19 à régler » et « À régler maintenant 30 » sur le même écran.
   - R2-04 : Plans de commission refusés à l'Admin Ventes, mais formulaire « Créer le plan » actif.
   - R2-05 : Sécurité & terrain dit « indisponibles (serveur ?) » pour un simple refus de droit.
   - R2-06 : Matériel affiche « Ven 25 ! manque » quand le chantier du jour est « Complet 8/8 ».
   - R2-08 : une recherche affiche la ligne trouvée et « Aucun chantier en cours ne correspond ».
   - R2-10 : « Documents 2 » mène à un onglet qui ne liste aucun des deux.
   - R2-11 : « Générer le pack de remise » réussit, puis le lien disparaît sans un mot.
   - R2-12 : une réserve « Levée » n'a ni date ni auteur.
   - R2-13 : « Planifier une visite » remplace sans le dire la visite existante du même client.
   - R2-16 : « Sur le toit » interdit la photo avant signature, « Ma journée » l'accepte.
   - R2-17 : « Terminer la journée ? » ne signale pas les consignes de sécurité non signées.

À vérifier (vu une fois, non prouvé) :
- « Appliquer » (Suggéré : Accord de raccordement) affiché au Technicien et à l'Admin Ventes en lecture seule ; non cliqué.
- La demande « Il me manque » apparaît dans Matériel (« demande à décider ») ; je ne l'ai pas trouvée dans Aujourd'hui.
- « Boulangerie Nour » et « Lahcen » introuvables dans la recherche client de « Planifier une visite ».
- « commercial · 5,5 kWc », valeur brute, sur ZK Financée.

## Défauts du rejeu précédent (rapport lu après avoir joué)

| Défaut | Verdict |
|---|---|
| 1 Visite omise de l'aperçu, 70 | CORRIGÉ |
| 2 Liste de chargement de 216 panneaux | CORRIGÉ : « déjà sorti du stock » |
| 3 Clôture d'un impayé | PARTIEL : le total garde le dû ; pas d'alerte après clôture (R2-07). La fenêtre de clôture : non jouée, interdite |
| 4 « Consommé » prérempli | CORRIGÉ sur l'intervention 12 : panneaux et onduleurs à saisir, consigne en tête |
| 5 « Documents 0 », 73 | CORRIGÉ : 2 |
| 6 « stock mis à jour » | CORRIGÉ |
| 7 Clôturé « À renseigner » | CORRIGÉ : « Chantier clôturé » |

## Bon, à ne pas casser

- L'aperçu client, mot pour mot celui de la page.
- 96 / 222 et les heures (arrivée 08:12, retour 16:33) identiques sur les écrans lus.
- Le passe-outre du Directeur, tracé ; les refus en clair, sans geste offert puis refusé dans les parcours joués.
- Les montants masqués au Technicien, sans perte pour le bureau.
- La corbeille photo, le message de client opposé, la validation du consommé qui dit vrai sur le stock.

## Non joué, et pourquoi

- Signatures (consignes, client, PV), clôture, envoi externe : interdits. Donc « Sur le toit » après Sécurité et la fenêtre de clôture.
- Pièce cochée en Réception (12) : aucune case offerte sur les 12 chantiers lus.
- Client opposé dans Ma journée (14) : aucune intervention au semis.

## Écritures laissées en base

- 73, intervention 4 : journée terminée (16:33), mot pour demain, photo `rejeu4g-nettoye.jpg`, demande de matériel 30 (serre-câbles × 10), positions, « Repérage du toit » décochée puis recochée. Ajoutés puis retirés : numéro REJEU-LOT4G-0001, photo `rejeu4g-essai.jpg`.
- 72, intervention 12 : consommation validée, définitive ; aucune sortie de stock.
- 79 : note du Directeur ; passé à Matériel commandé puis ramené à Signé ; dates de signature et de commande du 25/12 restées.
- 74 : une réserve retirée, une levée, « Aucune autre réserve » cliqué, pack de remise généré.
- Visite n° 49 (Sara El Amrani) : 30/12 à 15:00, Hamza Chef, texte de retour. Ma planification a remplacé la date et le technicien d'une visite existante (R2-13).
- Liens client obtenus sur des interventions de 68, 69, 70, 72, 73, 74, 75, 80 ; aucun envoyé. Ouvrir « Consommé » a pu créer des brouillons non validés sur les interventions 2 à 14.
