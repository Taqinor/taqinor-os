# ACHT1434 — relu sur une base semée à neuf (24/12/2026, orchestrateur)

Pile de revue `chl5` rebâtie sur `origin/main` `e6a334a07`, base `chl5` supprimée puis recréée, `seed_demo` puis
`semer_chantiers.py` (« PROBLEMES 0 »). Lecture de `GET /api/django/installations/chantiers/<id>/argent/` pour les
13 chantiers de la société de démonstration (client de test Django dans `chl5-django`, profil directeur) :

| Chantier | Étape | `prochaine_echeance` servie |
|---|---|---|
| 68 CHT-202612-0001 | signe | Acompte 33 120,00 |
| 69 | planifie | Livraison du matériel 37 200,00 |
| 70 | planifie | Acompte 16 200,00 |
| 71 | planifie | Livraison du matériel 28 800,00 |
| 72 | en_cours | Livraison du matériel 186 000,00 |
| 73 | en_cours | Livraison du matériel 588 000,00 |
| 74 | installe | Livraison du matériel 90 000,00 |
| 75 | installe | Solde 24 300,00 |
| 76 | receptionne | Solde 21 000,00 |
| 77 | receptionne | Livraison du matériel 114 000,00 |
| 78 | signe | Acompte 11 700,00 |
| 79 | signe | Acompte 37 500,00 |
| 80 | materiel_commande | Acompte 39 000,00 |

Aucune échéance à 96,00. La facture `FAC-DEMO-0001` (33 024,00, émise) n'est plus rattachée à un devis
(`devis_id` vide) : elle ne fabrique plus d'échéance sur le chantier 68, dont la prochaine échéance est l'acompte de
son échéancier. Le « fini quand » de la tâche est tenu.
