# ACAL1551 reprise — Coupure d'urgence DC, AVEC norme
Pile 3, 1440x900, calepinage 16 (objet du 1er joueur). Gestes : Réglages société (/calepinage/reglages#norme) norme = « NF C 15-100 / UTE C 15-712-1 / IEC 62548 », Enregistrer -> « Norme électrique enregistrée. » ; arrêt rapide = Oui déjà enregistré (1er joueur) ; mode Guidé, Électrique > carte « Schéma électrique » > Voir ; « Télécharger (PDF) ».
Scripts : zzPU-norme, zzPU-schema, zzPU-maq ; JSON : ACAL1551r_norme.json, ACAL1551r_schema.json.
## VU
1. ACAL1551r_4_schema_guide.png (ouverte) : dans « Coffret côté panneaux », « Sectionneur 1000 V DC, 19 A » puis « Coupure d'urgence DC (arrêt rapide) » avec sous-titre « décision société » : bloc présent, après le sectionneur. Plus de défaut d'absence.
2. Pas de bandeau « non dessiné(s) … SOC1 » dans le texte de l'écran Guidé (ACAL1551r_schema.json) ; aucun bandeau du tout à cet écran.
3. Planche ACAL1551r_6_planche.png (maquette gauche / réel droite, ouverte) : même structure ; le réel n'a pas les sections mm²/m des câbles (ni libellés de légende mm²) car aucun câble calculé.
4. PDF ACAL1551r_schema.pdf : 1 page A3, rendue ACAL1551r_pdfH-1.png (ouverte) : le coffret DC liste « Sectionneur DC » et « Coupure d'urgence DC (arrêt rapide) ».
## Écarts
- E1 (mineur) « relié » : à l'écran les deux appareils sont empilés dans le coffret, aucun trait entre sectionneur et coupure (comme les autres appareils du coffret, y compris la maquette) ; la liaison visible est coffret -> onduleur.
- E2 (mineur) le PDF n'a pas le sous-titre « décision société » sous la coupure (écran oui, PDF non), ni sous-titres sous le sectionneur.
- E3 le PDF n'a ni bandeau ni nomenclature ni cartouche détaillé : seulement « Client / Référence / Date ». Client = « P6-res mxp2m5qc1 » alors que Référence = « …zv2 » (nom du lead vs titre du calepinage ; non vérifié au shell).
- Grande zone vide en haut et en bas de la page PDF.
