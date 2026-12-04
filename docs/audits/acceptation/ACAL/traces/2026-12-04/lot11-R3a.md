# Lot 11 — R3a (écran atelier) — preuves en direct, pile de revue

Scripts et captures : `C:/dev/taqinor-pile-revue/tmp/lot11/R3a/`. Conceptions d'essai créées : 54, 56, 58 (leads 1317-1321).

| ID | verdict | ce qui a été vu (≤ 25 mots) | parcours / preuve |
|---|---|---|---|
| ACAL1724 | PROUVEE | Calepinage enregistré sans simulation : carte Note de calcul « Conception enregistrée — il manque le calcul : lancez la simulation à l'étape Résultats. » (tronquée à l'écran, entière dans le DOM) | cal 58, étape Documents ; a5.json, a5_docs.png |
| ACAL1735 | DEFAUT | Après 2 pans, une seule carte « Confirmer » ; confirmée + enregistrée + rechargée, « Prêt à envoyer ? » dit encore « Pan « Zone 2 » : la pente (22°) n'a jamais été confirmée » | cal 58 : Toit > 2 pans > Confirmer > Enregistrer > recharger > Documents ; a6.json, a6_docs.png, a7.json (texte exact de l'aide) |
| ACAL1707 | PROUVEE | Toit plat à 6 panneaux recommandés (4,29 kWc) : « 2 pans » + Enregistrer + rechargement = 6 panneaux, carte « Couvrir la facture » Recommandé 6, ≈ 77 %. Réserves : tous les panneaux sur un seul pan ; % d'avant non vu | cal 58 ; a4.json, a4_reload_panneaux.png, a8.json |
| ACAL1676 | PROUVEE | Étape Résultats : cinq postes (Ombres proches, Poussière, Chaleur, Câbles et onduleur, Autres pertes) ; Ombres proches sans barre, « non compté — … non calculé : aucun obstacle saisi … ». Sous la ligne de flottaison à 1440×900 | cal 51 (lecture) ; d1_51.json, d1_51.png |
| ACAL1666 | DEFAUT | Corps posté en « Effacement de pointe » : appareils et durée à null, seuls les champs de la stratégie (moitié 1 vue). Mais revenir à « Secours » après enregistrement : appareils et durée vides, plus retrouvés | cal 58, onglet Batterie Expert : Secours + 1 appareil + 4 h > Enregistrer > Effacement de pointe 1,2 kW > Enregistrer et relancer > Secours ; e1.json (posts), e1_retour.png |
| ACAL1668 | NON-JOUEE | Vu : liste « Batterie du stock » à 4 batteries (cal 51, 58), choix posté `produit` 1073, relu après rechargement, simulation « Batterie Dyness 10 kWh · 9 kWh utiles ». Manque : moitié « avec un devis lié, sa ligne par défaut » (pas de devis à ligne batterie) | cal 58 ; e1.json, f1.json, f1_batterie.png ; 51 : b1.json |
| ACAL1667 | DEFAUT | Hors réseau, veille 30 %, groupe démarrant à 20 % : enregistrement 200, message « Déclaration enregistrée. » seul, aucun avertissement (ni à l'écran ni dans la réponse) | cal 58, onglet Batterie Expert ; g1.json (corps et réponse), g1_apres.png |
| ACAL1714 | PROUVEE | Expert, rail Documents amène le panneau Documents; « Créer les variantes et comparer » (POST 201) mène à ?onglet=variantes, tableau comparatif à l'écran, sans passer par Guidé. | cal 58 (substitut des cal 1974/1945 absents); h1_expert_docs.png, h3_apres_creation.png |
