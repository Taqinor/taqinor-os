# Garde d'avant fusion, mission B : un parcours client complet

Pile `chl5` (sert 5ed2daa95e), D = vendredi 25/12/2026. Joué par un vérificateur neuf.

## Verdict : PAS BON

Un seul bloquant, **B1** : le compte rendu que lit le client annonce comme « posé » et « réellement consommé » du matériel que personne n'a confirmé.
**Ce défaut existe déjà sur `origin/main`** : même pré-remplissage à l'ouverture de l'onglet, même absence de contrôle de validation (code comparé ; `main` n'a pas été joué en direct). Fusionner ne l'aggrave donc pas. Je le classe bloquant parce que la règle de la mission range « un document faux » dans les bloquants. Laisser passer en connaissance de cause est une décision du responsable, pas la mienne.

Tout le reste du parcours passe : aucune fuite de prix ni de donnée interne vers le client, aucune erreur 5xx.

| Étape | Résultat | Preuve |
|---|---|---|
| 1. Bureau | PASS | `G1-*`, `G2-interv-*` |
| 2. Page de suivi du client | PASS | `G2-public-*`, `G2-jeton-*` |
| 3. Même vérité au bureau et chez le client | PASS | `G1-fiche-*` contre `G2-public-*` |
| 4a. Compte rendu PDF | **FAIL** (B1, m1) | `G3-compte-rendu-4-*`, `G4-client-3-*` |
| 4b. PV de réception de 75 | PASS | `G3-pv-75*` |
| 5. Client opposé (81) | PASS (m3) | `G3-rapport-04-*` |

## Étape 1 : bureau, PASS
Fiches 70, 80, 73, 81 et « Ce que voit le client » ouvertes, sans 4xx, 5xx ni erreur de console. Lien de suivi obtenu à l'écran (Interventions, onglet Outils) pour 70 et 73 ; pour 80 et 75, par la route `lien-client` que ce bouton appelle.

## Étape 2 : page de suivi, 390×844, sans connexion, PASS
Quatre pages en 200, aucune erreur, aucun cookie. Ni montant, ni identifiant, ni e-mail interne, ni prix d'achat à l'écran ou dans le JSON. Aucune étape future cochée.

- **70** : « Votre pose est prévue dimanche 27 décembre. L'équipe de Hamza s'occupe de votre pose. Trois personnes, pendant deux jours. » Étape 3 sur 7. « Aucun document à consulter. »
- **73** : « Votre pose est en cours. Aujourd'hui, jour 2 sur 4. Pose commencée jeudi 24 décembre. Votre équipe revient samedi 26 décembre. Fin de la pose prévue dimanche 27 décembre. » Étape 4 sur 7. Deux photos chargées. « Garantie de pose : 2 ans · Garantie d'étanchéité : 1 an. »
- **80** : « Votre matériel est commandé. Votre pose est prévue mardi 29 décembre. Une personne, pendant deux jours. Date confirmée avec vous par téléphone. » Étape 2 sur 7.
- **75** : « Bonjour Omar. Votre installation : Mise en service. Étape suivante : Réception avec vous. Passage prévu dimanche 27 décembre. » Étape 5 sur 7.
- **Jetons faux, court, bizarre, altéré** : 404 avec une page propre, « Ce lien n'est plus valide ».

## Étape 3 : même vérité des deux côtés, PASS
- 70 : 27 déc., Équipe Hamza, étape 3. 73 : depuis le 24 déc., jour 2 sur 4, fin le 27, étape 4. 80 : 29 déc., Hamza, étape 2. 75 : pose du 17 déc., étape 5. Identique au bureau et chez le client.
- Photos de 73 : les deux images servies sont exactement les photos 149 et 150 (acceptées), par empreinte. La 155 (à relire) et les 145 à 148 ne sont pas servies. Jeton de photo altéré : 404. Route interne de photo sans compte : 401.

## Étape 4 : documents

### Compte rendu, intervention 4 (5 pages)
Texte **identique** en Technicien et en Directeur, aucun montant, aucun None, null ou undefined. La fuite signalée auparavant est corrigée : le PDF imprime « Location nacelle (hors devis) 0.00 1.00 ».
Texte utile : TAQINOR Démo ; client Usine Atlas Plast, Mohammedia ; Pose, Sur site, prévue 25/12/2026 ; équipe Hamza Chef, Anas Poseur, Mehdi Poseur ; 97 numéros de série (97 à l'écran) ; « Aucune réserve » (idem à l'écran) ; « Aucune photo enregistrée » (faux, voir m1) ; « Matériel réellement consommé » : Panneau 216.00 / 216.00 (voir B1) ; cases de signature vides.

### Compte rendu vu par le client, intervention 3 (terminée)
- **Avant** ouverture de l'onglet Consommé : « Pose, Réalisée le 24/12/2026, Équipe Hamza, Anas, Mehdi », aucun matériel (`G3-rapport-client-3`).
- **Après** simple ouverture de l'onglet au bureau, sans rien saisir ni valider : « Matériel posé : Panneau mono 550W 216, Onduleur 6, Kit 20, Crochets 60, Structures 216, Tableau 2, Installation et mise en service 1 » (`G4-client-3-apres-ouverture`, page et PDF).
- Ligne hors devis saisie « location nacelle 900 DH » : le client lit « location nacelle », sans montant, sur la page et dans le PDF (`G5-client-3-apres-ligne`).

### PV de réception de 75 (2 pages, REC-202612-0008), PASS
Filigrane « PROJET — DOCUMENT NON ÉMIS ». Omar Chraibi, Villa Chraibi, Souissi, Rabat ; 8,1 kWc ; 14 panneaux 550W, 1 onduleur hybride 5kW, 1 kit de fixation ; 25 décembre 2026. Les 3 réserves ouvertes sont celles de l'écran, les 2 retirées sont absentes. Acompte 24 300 réglé, livraison 48 600 dont reste 16 200, solde 8 100, à régler 24 300 DH : égal à l'écran. Rien n'a été signé.

## Étape 5 : client opposé (81), PASS
Les deux liens sont refusés (409, « Ce client a demandé à ne plus être contacté »), donc aucune page publique. Appeler et WhatsApp sont grisés avec le motif.

## Défauts, du plus grave au moins grave

**B1, BLOQUANT, antérieur au lot : des quantités prévues présentées au client comme posées.**
Rejouer : rev_responsable, Interventions, pose terminée du chantier 73, onglet « Consommé », ne rien toucher ; recharger la page publique du compte rendu. Le client lit 216 panneaux posés le 24/12, alors que la pose en est au jour 2 sur 4 et que 97 numéros de série sont relevés. L'écran du bureau dit pourtant que ces quantités sont « pré-remplies avec le prévu » et à corriger « avant de valider ».
Cause : `field_capture.py::ensure_consommation` crée les lignes sur un simple GET ; `intervention_pdf.py::_consommation_payload` les rend sans regarder `cons.valide` ; la page publique et le PDF s'en servent. Piste : ne rendre la consommation dans ces deux sorties que si elle est validée.

**m1, mineur : « Aucune photo enregistrée » alors qu'il y en a.** Intervention 4 : 7 photos « Hors créneau » à l'écran, dont deux montrées au client sur sa page de suivi ; le PDF affirme qu'il n'y en a aucune. `_photos_payload` ne parcourt que les créneaux de la liste de prises de vue. Constaté sur le PDF interne ; non prouvé sur un compte rendu lu par le client. La boucle existe sur `main` ; l'oubli de la photo « chantier nettoyé » est nouveau, ce créneau arrivant avec le lot.

**m2, mineur : lien de compte rendu mort.** Le bureau obtient un lien pour l'intervention 4 (non terminée) sans avertissement ; le client tombe sur « Ce lien n'est plus valide ».

**m3, mineur : boutons proposés puis refusés.** Sur 81, « Générer le lien de suivi » et « Générer le lien du compte-rendu » sont actifs puis refusés.

**m4, mineur : 80, dates internes divergentes.** Le chantier porte 30/12 comme date de pose prévue ; l'intervention, la fiche et le client disent 29/12. Origine non établie (semis ou acceptation).

**m5, mineur : mise en page du compte rendu.** Ville imprimée deux fois ; dernière page du PDF de l'intervention 3 presque vide lors de la première lecture ; « 216.00 » au point décimal.

Non retenu : « retour 02:37 » avant « arrivée 08:12 » sur l'intervention 4. C'est un effet du banc (horloge réelle du serveur contre heure d'arrivée semée).

## Non joué
- « Confirmer cette date » et « Proposer une autre date » : non cliqués, l'état étant partagé avec l'autre relecteur.
- Retrait d'une photo acceptée ; page du client en arabe ; page du client à 1440 px.
- Bouton « Compte-rendu PDF » : effet du clic non prouvé (ni téléchargement ni réponse captés). Les PDF ont été obtenus par la route du compte rendu, avec chaque profil.
- `origin/main` en direct : l'antériorité de B1 et m1 repose sur la lecture du code.

## Traces laissées sur la pile
- Liens de suivi pour les interventions 4, 8, 15, 16 ; liens de compte rendu pour 3 et 4.
- Intervention 3 : 7 lignes de consommation pré-remplies et une ligne d'essai « Essai de garde : location nacelle 900 DH », non supprimées.
- Rien signé, rien envoyé, aucun chantier supprimé, aucun fichier du produit modifié.
