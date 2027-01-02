# Lot 9 « Factures et encaissements » : tâches écrites dans les plans

Aucune tâche n'est cochée : le bureau coche après rejeu à l'écran ou sur le test nommé. Code : 72856131c1.
Numérotation : 9xx pour le lot 9, comme le lot 6 a pris 6xx (numéros libres sur toutes les branches `l5-ventes`). D1 à D10 donnent 911 à 920.
Une tâche dont les fichiers ont plusieurs propriétaires est dans le plan transverse (règle « propriété des fichiers »).

| Tâche | Plan | Titre | Numéro privé | État | Preuve |
|---|---|---|---|---|---|
| AFAC901 | `PLAN_AUDIT_TRANSVERSE.md` | Liste des factures : onglets comptés, total qui suit la vue, adresse gardée | lot 9 | construit, rejeu à l’écran dû | `FactureList.test.jsx` : les plus en retard d’abord, le reste à payer de la vue en tête, une annulée à part (+3) |
| AFAC902 | `PLAN_AUDIT_FACTURATION.md` | Fiche de la facture à côté de la liste | lot 9 | construit, rejeu à l’écran dû | `FactureList.test.jsx` : s’ouvre avec la liste encore là et dit les mêmes montants que la ligne (+3) |
| AFAC903 | `PLAN_AUDIT_TRANSVERSE.md` | Encaissements : retrouver un virement puis le noter | lot 9 | construit, rejeu à l’écran dû | `PaiementsPage.pagesCompletes.test.jsx` : un virement absent se cherche dans les factures, puis s’enregistre par le geste existant (+3) |
| AFAC904 | `PLAN_AUDIT_FACTURATION.md` | Un seul reste à payer, décomposé ligne par ligne | lot 9 | construit, rejeu à l’écran dû | `test_aprf11_montant_du_en_lot.py` : MontantsMemesPartoutTests::test_liste_fiche_et_encaissements (+3) |
| AFAC905 | `PLAN_AUDIT_TRANSVERSE.md` | Un paiement porte le client de sa facture | lot 9 | construit, rejeu à l’écran dû | `test_aprf11_montant_du_en_lot.py` : MontantsMemesPartoutTests::test_paiement_d_une_facture_porte_le_client_de_sa_facture (+2) |
| AFAC906 | `PLAN_AUDIT_TRANSVERSE.md` | Dernière relance, tri par date, file « à relancer » | lot 9 | construit, rejeu à l’écran dû | `test_aprf11_montant_du_en_lot.py` : FileDeRelanceSurLaListeTests::test_a_relancer_designe_exactement_la_file_de_la_page_a_faire (+3) |
| AFAC907 | `PLAN_AUDIT_TRANSVERSE.md` | Relances lisibles au téléphone | lot 9 | construit, rejeu à l’écran dû | `RelancesPage.test.jsx` : chaque facture devient une carte, et chaque valeur y porte son nom |
| AFAC911 | `PLAN_AUDIT_FACTURATION.md` | Facture émise : formulaire complet et retenue de nouveau atteignables | lot 9, D1 | construit, rejeu à l’écran dû | `FactureList.test.jsx` : la fiche d’une facture émise ouvre conditions, commande du client, note et pièces jointes (+3) |
| AFAC912 | `PLAN_AUDIT_TRANSVERSE.md` | Impression : client, titres et tableau gardés | lot 9, D2 | construit, rejeu à l’écran dû | `FactureList.test.jsx` : le nom du client et les titres de colonne restent sur le papier (+2) |
| ADEP913 | `PLAN_AUDIT_DEPLOY.md` | Impression de plus de 100 lignes : toutes sortent | lot 9, D3 | construit, rejeu à l’écran dû | `DataTable.test.jsx` : plus de 100 lignes : le papier les porte toutes |
| AFAC914 | `PLAN_AUDIT_FACTURATION.md` | Un geste groupé ne vise que les lignes à l’écran | lot 9, D4 | construit, rejeu à l’écran dû | `FactureList.test.jsx` : changer de %s décoche les factures sorties de l’écran, le dit, et le geste ne vise que les autres (+1) |
| AFAC915 | `PLAN_AUDIT_TRANSVERSE.md` | Excel : les lignes de l’écran, avec leurs montants | lot 9, D5 | construit, rejeu à l’écran dû | `tests.py` : ExportFacturesMontantsTests (+2) |
| AFAC916 | `PLAN_AUDIT_TRANSVERSE.md` | Une vue enregistrée rend recherche et tri | lot 9, D6 | construit, rejeu à l’écran dû | `FactureList.test.jsx` : une vue enregistrée garde et rend sa recherche et son tri (+1) |
| AFAC917 | `PLAN_AUDIT_FACTURATION.md` | Lien vers une facture : l’en-tête égale l’onglet | lot 9, D7 | construit, rejeu à l’écran dû | `FactureList.test.jsx` : %s : la facture du lien est montrée, l’en-tête compte comme l’onglet |
| AFAC918 | `PLAN_AUDIT_FACTURATION.md` | Chercher une facture annulée dans « Toutes » | lot 9, D8 | construit, rejeu à l’écran dû | `FactureList.test.jsx` : « Toutes » dit qu’une annulée répond à la recherche, et y mène |
| AFAC919 | `PLAN_AUDIT_TRANSVERSE.md` | Cibles de 44 px au téléphone | lot 9, D9 | construit, rejeu à l’écran dû | `FactureList.test.jsx` : au téléphone : recherche, menu, retour, suivante, échéance et croix font 44 px |
| AFAC920 | `PLAN_AUDIT_TRANSVERSE.md` | L’écart avec la balance âgée, montant par montant | lot 9, D10 | construit, rejeu à l’écran dû | `test_afac_retard_exigible.py` : EcartBalanceAgeeTests::test_ecart_egal_a_la_difference_des_deux_ecrans (+3) |
| ADEP921 | `PLAN_AUDIT_DEPLOY.md` | Specs de parcours remises sur les nouvelles listes | lot 9 | construit, specs à rejouer après la fusion de `main` | `vnt.spec.js` : étapes adaptées (+1) |
| AFAC931 | `PLAN_AUDIT_FACTURATION.md` | Adresse e-mail du client masquée sur les factures, selon le rôle | lot 9 | non construit | test prêt |
| AANA932 | `PLAN_AUDIT_ANALYSE.md` | Balance âgée : dire l’écart avec la liste des factures | lot 9, D10 | prêt en correctif, non appliqué | test prêt |
| ADEP933 | `PLAN_AUDIT_DEPLOY.md` | Deux images de référence de l’ancienne liste des factures | lot 9 | non construit | à écrire |
| ADEP934 | `PLAN_AUDIT_DEPLOY.md` | Spec d’import de relevé : 200 au second import | lot 9 | non construit | à écrire |
| ADEP935 | `PLAN_AUDIT_DEPLOY.md` | Spec des avoirs : poser du stock avant d’annuler l’avoir | lot 9 | non construit | à écrire |
| ADEP936 | `PLAN_AUDIT_DEPLOY.md` | Spec ASUP13 arrêtée avant l’écran | lot 9 | non construit | à écrire |
| ADEP937 | `PLAN_AUDIT_DEPLOY.md` | Spec ASEC : numéro de rôle écrit en dur | lot 9 | non construit | à écrire |
| ADEP938 | `PLAN_AUDIT_DEPLOY.md` | Test de la cloche : touche Z pressée en boucle | lot 9 | non construit | à écrire |
| AFAC939 | `PLAN_AUDIT_FACTURATION.md` | Avoir envoyé avec une liste de lignes vide | lot 9 | non construit | à écrire |
| AFAC940 | `PLAN_AUDIT_FACTURATION.md` | Facture : Échap rend la main au bon endroit | lot 9 | non construit | à écrire |
| AFAC941 | `PLAN_AUDIT_FACTURATION.md` | Droits du comptable sur une facture | lot 9 | non construit, décision de Reda due | à écrire |

## Ce qui reste rouge sur cette machine, et pourquoi

Trois empreintes de PDF de devis, mêmes échecs et même sortie sur `origin/main` sans ce lot, alors que la CI y est verte :
`test_full_format_three_pages`, `test_render_html_for_identique_au_golden`, `test_empreintes_html_identiques`. Le lot ne touche pas au PDF des devis.
Cause non établie.
