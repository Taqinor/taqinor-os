# Preuves P27 (en cours d'écriture au fil de l'eau)

Pile 127.0.0.1:5251, commit 2a28c75b2, compte anon_admin. Scripts et captures : `C:/dev/taqinor-pile-revue/tmp/preuves/P27/`.
Les ids 1952 et 2039 cités par le plan n'existent pas sur la pile (404) : calepinages simulés de la pile utilisés à la place (289, 294, 312, 250, 304).

## Notes de lecture (brutes)

- 304, Documents (doc304.png, relue) : carte « Rapport d'étude » grisée, « Il manque : Simulation à jour de la conception enregistrée » + motif « simulation périmée : le document ou un … » (tronqué par « … »). Carte « Note de calcul » : badge « Sans objet pour ce projet » + « Note de calcul : simulation périmée : le … ». Même motif, mais badges différents, et « Sans objet » pour une simulation périmée est faux de sens.
- 289, Documents (doc289.png, relue) : carte « Rapport d'étude » « Prêt · PDF », Note de calcul « Prêt · PDF ».
- Inventaire API 289/294/312/250 : rapport_etude disponible=true ; 304 disponible=false « simulation périmée : le document ou un réglage de la société a changé depuis le calcul du 05/12/2026 ».
- Aperçu HTML rapport 289 fr (ap289fr.html/.txt) : sommaire « Synthèse 3 » juste après la garde ; Synthèse = 12 lignes (Puissance crête 10,725 kWc, Modules posés 15, Onduleurs ..., Production annuelle P50 14 310,4 kWh, P90, ..., « Écart avec PVGIS | non calculée » SANS motif).
- Aperçu 289 : « Modèle d'incidence (IAM) », « Température des cellules », « Transposition vers le plan des modules » présents avec nom + référence.
- Aperçu 289 : section « Consommation et hypothèses » avec origine « saisie du calepinage », total, « Aucune charge ajoutée. », 12 mois. Annexe « Limites connues de la simulation » + 4 lignes.

## Objets créés
- lead 1594 « Preuve-P27 … », calepinage 325 (copie de 304).
