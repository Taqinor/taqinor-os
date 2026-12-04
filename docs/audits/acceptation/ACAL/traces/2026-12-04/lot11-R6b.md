# Lot 11 — R6b (écran du générateur, page publique) — 04/12/2026

Pile de revue, compte anon_admin. Leads de la pile 151 et 156 : NON agricoles (aucune entrée de pompage) ; leads d'essai créés par moi : 1299 (A : pompe neuve, 7,5 CV, gasoil, goutte, tri 380 V, 8 h, débit souhaité 20) et 1306 (B : pompe existante, 7,5 CV, tri 380 V, 8 h, débit actuel 20).

| ID | verdict | ce qui a été vu (≤ 25 mots) | parcours / preuve |
|---|---|---|---|
| ACAL1261 | PROUVEE | Liste des entrées reprises en français : « Type de pompe : Immergée », « Énergie actuelle : Gasoil », « Mode de pompe : Pompe neuve », « Irrigation : Goutte-à-goutte », « Plaque : phases : Triphasé » | /ventes/devis/nouveau?lead=1299 ; tmp/lot11/R6b/g3_a.png |
| ACAL1262 | PROUVEE | Bloc Besoin en eau : onglet « Débit souhaité » sélectionné (4e onglet), texte « calculé depuis le débit souhaité (20 m³/h) × les heures de pompage du site » | lead 1299 ; g3_a.png |
| ACAL1260 | DEFAUT | Lead 1306 (7,5 CV, tri 380 V, 8 h, mode existante) : heures actuelles = 8 et phases Triphasé remplies, mais « Plaque : puissance (kW) » VIDE et « Alimentation » (Mono/Tri) sans sélection. Le bandeau dit pourtant « puissance retenue 5,5 kW (7,5 CV) ». | lead 1306 -> /ventes/devis/nouveau ; `h7_s1.png`, `h7_s3.png`, `h7_s4.png` (rejoué 3 fois, chargement correct à la 3e) |
| ACAL1259 | NON-JOUEE | Aucun tableau de production rendu : le générateur affiche « Pompe existante sans courbe ni débit déclaré : production d'eau omise » alors que le champ « Débit de la pompe actuelle » vaut 20 et heures 8 ; le mode debit_declare n'est jamais servi, la mention n'a pu être vue. À creuser (possible défaut de transmission du débit). | lead 1306 ; `h7_s1.png`, `h7_s4.png` |
| ADEV155 | NON-JOUEE | Moitié niveau 14 vue sur devis auto 670 : regles_calcul=14, production PVGIS 20° « supposé », aucun « plan par défaut ». Moitié niveau 15 (production du plan par défaut, fiche = devis = Résultats) non jouable, niveau 15 non activé. | POST /ventes/devis/auto/ lead 1311 ; devisC.json |
| ACAL1240 | NON-JOUEE | Site public apps/web absent de la pile et aucun devis d'extension envoyé avec pan existant. | pas de donnée |
