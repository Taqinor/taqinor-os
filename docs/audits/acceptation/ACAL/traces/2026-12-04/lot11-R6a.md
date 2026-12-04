# Lot 11 — relecteur R6a (générateur de devis, /ventes/devis/nouveau)

Pile : front 5251, compte anon_admin. Note d'environnement : le CPU de l'hôte était à 100 % pendant le rejeu ; `POST ventes/conception/apercu/` met ~56 s (3 mesures : 56,5 / 56,4 / 67 s) alors que le front abandonne à ~20 s (ERR_ABORTED) ⇒ la carte « Aperçu de la Simulation » reste « Aperçu indisponible — Réessayer » dès qu'un lead a une facture. Scripts : C:/dev/taqinor-pile-revue/tmp/lot11/R6a/.

| ID | verdict | ce qui a été vu (≤ 25 mots) | parcours / preuve |
|---|---|---|---|
| ACAL1206 | PROUVEE | Lead sans facture, clic Auto-remplir : « Aucune taille : saisissez la facture hiver/été du lead (fiche du lead) ou un nombre de panneaux » | ?lead=1290, onglet Technique ; 1206_auto.png |
| ACAL1211 | NON-JOUEE | Lead sans facture : aperçu dit « renseignez la facture d'électricité d'hiver … du lead » sans lien ; la phrase « Renseignez la Facture Hiver/Été (MAD/mois) de la fiche du lead » + lien (branche graphique masqué) exige l'aperçu servi, jamais affiché (moteur 56 s). Lien « fiche du lead » du message Auto-remplir mène bien à /crm/leads/1290. | ?lead=1290 ; 1211_b_carte.png, 1211_c_fiche.png |
