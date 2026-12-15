# ACAL1987 — reprise : simulation automatique à l'enregistrement
> Simulation sur faux PVGIS : chiffres sans valeur
Pile 1, 1440x900. Objets fabriqués à l'écran : cal 71 (lead 70, 18 panneaux 12,78 kWc, Deye 15 kW), cal 70 (66 panneaux, Deye 20 kW). Script zzPW-1987.spec.js ; JSON PW1987.json (relevé toutes les 2 s, 30 lectures = 60 s).
Geste : Panneaux > Déplacer > Panneau 1 > « + » x2 > Enregistrer.
## Protocole 1 (Résultats ouvert APRÈS « Enregistré à 20:03 », cal 71)
VU : à 2 s « Simulation en cours… » (bouton grisé « Simulation en cours… », phrase « la production simulée de la pose enregistrée s'affichera ici à sa fin ») avec en dessous « Simulation périmée » et « Production non calculée » ; à 12,1 s « PRODUCTION ANNUELLE (P50) 11 757 kWh », bouton « Recalculer » ; stable jusqu'à 60 s. Aucun clic. Capture ACAL1987r_1_p1_t2s.png (ouverte). => clause tenue dans ce sens ; écart du 1er joueur = course (Résultats ouvert pendant la sauvegarde).
## Protocole 2 (Résultats ouvert AVANT d'enregistrer, Enregistrer depuis l'en-tête, cal 70)
VU : 0 s « Modifications non enregistrées » + production 31 090 kWh (ancienne) ; 7,4 s « Enregistré à 20:05 » + ligne « simulation périmée » + « relancer la simulation » ; 13,4 s plus de « périmée », « PRODUCTION ANNUELLE (P50) 31 090 kWh » ; stable jusqu'à 60 s. Jamais « Simulation en cours » affiché (aucune des 30 lectures), l'ancienne production reste affichée pendant tout le calcul. Captures ACAL1987r_3_p2_t2s.png, ACAL1987r_4_p2_fin.png (ouvertes). L'écran se met à jour seul (la ligne périmée disparaît) ; si la production a réellement changé : non vérifiable (31 090 avant et après, déplacement de 2 pas d'un panneau).
## Écart
- Étape Résultats ouverte pendant l'enregistrement : pas d'indicateur « en cours », un message « périmée » apparaît ~5 s puis disparaît sans explication, ancienne production visible entre-temps.
Requêtes d'écriture : POST layout, POST roof-image (~5 s après), DELETE brouillon. Rien d'envoyé.
