# Lot 11 — relecteur R6a (générateur de devis, /ventes/devis/nouveau)

Pile : front 5251, compte anon_admin. Note d'environnement : le CPU de l'hôte était à 100 % pendant le rejeu ; `POST ventes/conception/apercu/` met ~56 s (3 mesures : 56,5 / 56,4 / 67 s) alors que le front abandonne à ~20 s (ERR_ABORTED) ⇒ la carte « Aperçu de la Simulation » reste « Aperçu indisponible — Réessayer » dès qu'un lead a une facture. Scripts : C:/dev/taqinor-pile-revue/tmp/lot11/R6a/.

| ID | verdict | ce qui a été vu (≤ 25 mots) | parcours / preuve |
|---|---|---|---|
| ACAL1206 | PROUVEE | Lead sans facture, clic Auto-remplir : « Aucune taille : saisissez la facture hiver/été du lead (fiche du lead) ou un nombre de panneaux » | ?lead=1290, onglet Technique ; 1206_auto.png |
| ACAL1211 | NON-JOUEE | Lead sans facture : aperçu dit « renseignez la facture d'électricité d'hiver … du lead » sans lien ; la phrase « Renseignez la Facture Hiver/Été (MAD/mois) de la fiche du lead » + lien (branche graphique masqué) exige l'aperçu servi, jamais affiché (moteur 56 s). Lien « fiche du lead » du message Auto-remplir mène bien à /crm/leads/1290. | ?lead=1290 ; 1211_b_carte.png, 1211_c_fiche.png |
| ACAL1208 | PROUVEE | Devis 72 en édition : sous-titre « Édition — DEV-202606-0012 », fil d'Ariane « Édition — DEV-20… », champ N° de Devis rempli, badge Brouillon | /ventes/devis/nouveau?edit=72 ; 1208_edit72.png |
| ACAL1210 | PROUVEE | Chrome en-US (navigator.language en-US), « 12,5 » tapé dans Puissance cible : reste « 12,5 », 18 panneaux, 12,87 kWp (cohérent 12,5 kWc, ni 12 ni 125) | /ventes/devis/nouveau ; 1210_cible.png |
| ACAL1212 | NON-JOUEE | Clic à froid sur lead 119 : « Lead en cours de chargement — réessayez » sans message résidentiel. Après chargement : « Le moteur C&I n'a retenu aucune taille », lignes C&I non composées (prix C&I absents). | `t1212.mjs`, `t1212b.mjs`, `1212_a_clic.png`, `1212_b_apres.png` |
| ACAL1204 | NON-JOUEE | Aperçu serveur ~56 s (hôte saturé) contre abandon front ~20 s : « Aperçu indisponible — Réessayer », retour avec 6 panneaux non affichable. | `t1204.mjs`, `1204_a_defaut.png`, `1204_b_6panneaux.png` |
| ACAL1205 | NON-JOUEE | Non rejoué : le total comparé dépend de l'aperçu (indisponible) et chaque ouverture du générateur dépasse 1 minute sur l'hôte saturé. | aucun |
| ACAL1228 | NON-JOUEE | Pas de brouillon C&I constructible : devis auto C&I du lead d'essai 1315 refusé (409, prix C&I absents) ; devis 89 est résidentiel. | `t1228.mjs` |
| ACAL1256 | NON-JOUEE | Non jouée faute de temps et de lead agricole avec HMT/débit du cas pré-dimensionné ; lead 156 est résidentiel sur cette pile. | aucun |
