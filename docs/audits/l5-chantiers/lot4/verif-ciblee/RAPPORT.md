# Lot 4 : vérification ciblée avant fusion

Pile « chl5 », commit ac6e6096bd, semée le 25/12/2026. Relecteur neuf. Hôte très chargé : les lenteurs ne sont pas jugées.
Verdict : 7 points corrigés (A, C, D, E, F, G, H), I sans régression, 1 non jouable (B). Aucun défaut classé BLOQUANT par le relecteur ; D1 est à trancher par l'orchestrateur (voir ci-dessous).

| Point | Verdict | Ce qui a été lu |
|---|---|---|
| A (R2-14) | CORRIGÉ | Intervention 12, 5 séries de 2 à 5 champs, 100 à 350 ms entre les champs, plus une rafale suivie de la croix : toutes les valeurs sont là après rechargement, un enregistrement 200 par ligne, 0 erreur (A2-*, A2.json, A3-06). Saisie puis croix, clic hors panneau ou autre onglet : gardée. Reste D1. |
| B (R2-15) | NON JOUABLE | Aucune des 24 interventions n'a de consommation validée, et valider est interdit. Vu seulement : non validée, avec une justification saisie, le PDF client de 12 ne contient ni « Prévu » ni « Justification » ni le texte saisi (B-client-12-nonvalide.pdf). Le PDF du bureau n'a pas non plus la section : « le bureau les garde » n'est PAS prouvé. |
| C (R2-07) | CORRIGÉ | Fiche 102, ligne de liste et carte d'étape : « Clôturé, 4 800 DH dus » en ambre, aucun vert (CD-rev_responsable-01, F-rev_responsable-01 et 02). rev_technicien n'a pas accès à ce chantier (« Chantier introuvable ») : aucun montant lu, mais il n'a donc pas vu de chantier clôturé avec solde. |
| D (R2-03) | CORRIGÉ | ZC Raccordement (106) figure dans le filtre « Matériel manquant 3 » (3 affichés sur 47), dans « À commander maintenant », sur sa fiche et dans Aujourd'hui, toujours « 1 article manque » ; pastille du menu 3 (F-rev_responsable-07 à 10, CD-rev_responsable-09). |
| E (R2-09, R2-10) | CORRIGÉ | 79 : archive = le seul devis, 25/12/2026 ; pastille 1, liste de 1. 73 : pastille 3, liste de 3. 77 : pastille 2, liste de 2 ; archive de 6 pièces, dates françaises (EF-rev_responsable-01 à 06). Reste D2 sur l'aperçu. |
| F (R2-08, 11, 04, 05) | CORRIGÉ | « ZC Clôturé » : « 1 trouvé (clôturé) » en Liste, Par étape et Carte. Pack de remise : « Pack de remise généré : 6 pièces manquent encore… ». Paramètres de rev_adminventes : refus dit comme un droit, aucun formulaire (F-par-rev_adminventes-01 et 02). Reste D5. |
| G (documents) | CORRIGÉ | Reçu 73 : « Usine Atlas Plast », 294 000,00 DH, mentions légales, reste dû 686 000,00 DH. Comptes rendus 4 et 12 : mentions légales. 8 pages client sur 8 disent « Devis accepté ». PV 75 : 7,7 kWc = 14 × 550 W ; puissances des actes 73, 77 et 80 égales aux lignes vendues. |
| H (réception) | CORRIGÉ | 109, « Garantie de pose » : cochée, rechargée, « cochée le 25/12/2026 par Responsable » ; décochée, rechargée, décochée (H-02 à 05). |
| I (non-régression) | OK | rev_technicien : 0 montant en DH sur 16 écrans (montants.json). Aucune 5xx. Les seules 4xx : 403 et 404 décrits ici, dont D3 et D4. |

## Défauts restants, du plus grave au moins grave

**D1, moyen : une quantité saisie sans quitter le champ se perd sans un mot.** Intervention 12 > Consommé, « Kit fixation toiture » : taper 9, puis Échap (2 fois sur 2), ou Entrée puis Échap, ou Entrée + 5 s + F5, ou F5 4 s après la frappe, ou retour du navigateur : la valeur d'avant revient, aucune requête, aucun avertissement (A2-12, A2-13, A3-avant-echap, A3-05, A4-apres-entree, A4-01 à 03). Attendu : Entrée enregistre, et fermer enregistre ou prévient. Au sens strict c'est une perte de saisie, mais seulement sur un geste d'abandon et sur le seul dernier champ ; la croix, le clic dehors et le changement d'onglet gardent tout. Je ne la classe pas bloquante. Origine (ancienne ou de ce lot) non établie.

**D2, moyen : l'aperçu de l'archive est illisible.** rev_responsable, archive de 77 ou 79, « Aperçu » : le document s'ouvre dans une bande de 24 px de haut, on n'en voit que le bord blanc, 7 documents sur 7 (W-79-0-9s.png, W-77-0 à 5-9s.png) ; Échap ne ferme pas la fenêtre (2 sur 2), la croix oui. Attendu : lire la page. « Télécharger » est offert (non essayé). Les documents ouverts depuis la fiche 73 s'ouvrent dans un onglet : non touchés. Ancien : dans ce lot, seule la date de cet écran a changé.

**D3, moyen : l'archive refuse au technicien un chantier qui est dans sa liste.** rev_technicien, fiche 70 (ou 68) > Archive documentaire : « Archive indisponible. Archive indisponible. » (réponse 404 « Chantier introuvable », aussi pour 69), alors que la fiche s'ouvre et que rev_responsable y voit le devis (U-rev_technicien-02 et 03, U-rev_responsable-02 et 03). Attendu : la liste, ou pas de bouton.

**D4, mineur : « Aperçu » offert puis refusé au technicien.** Fiche 73 > Archive, Devis et Facture : 403, « Document indisponible. » sous le bouton et une bulle « Vous n'avez pas la permission… » (U-tech-apercu-facture.png). Aucun prix n'apparaît. Attendu : pas de bouton.

**D5, mineur : le pack de remise se contredit.** Fiche 74 : le message compte 6 pièces manquantes « marquées dans la liste ci-dessus », la liste dit « 0 sur 3 · 3 manquent » et ne marque « manque » que 3 lignes ; rien ne dit où ouvrir le pack (EF-rev_responsable-07).

**Remarques** : la page client garde l'étape « Devis signé » à côté du document « Devis accepté » ; la pastille Documents et l'archive comptent différemment (73 : 3 et 2 ; 77 : 2 et 6). **À vérifier** : en Carte, la recherche « ZC Clôturé » montre une carte vide sans dire que le chantier n'a pas de position (les fonds de carte ne se chargent pas sur la pile).

## Non joué et pourquoi
- B : voir le tableau ; il faut une intervention déjà validée dans le semis.
- Actes 89 et 92 sans ligne d'équipement : ils impriment « Installation solaire » sans puissance ; le « à renseigner » demandé n'a pas été vu.
- C côté technicien : aucun chantier clôturé avec solde ne lui est accessible.
- PDF client de l'intervention 4 : refusé 409 « Terminez d'abord l'intervention… » (normal).
- « Tout exporter » et « Télécharger » de l'archive ; téléphone : non essayés.

## Écritures laissées sur la pile
- Intervention 12 : quantités et une justification changées puis remises (0, 0, 6, 64, 1, 1 ; justifications vides ; non validée). Des lignes de journal peuvent rester.
- 109 : « Garantie de pose » cochée puis décochée.
- 74 : pack de remise généré.
- Brouillons d'actes créés en ouvrant les dossiers 75, 73, 77, 80, 92, 89, et PV de 75. Rien de validé, clôturé, signé, émis ni envoyé.
