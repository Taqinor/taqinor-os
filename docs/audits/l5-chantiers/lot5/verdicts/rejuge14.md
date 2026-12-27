# Rejuge 14 — pile chl5, commit servi 02a683f4e2
Captures : `cap/`. Mesures : `cap/<parcours>-o.json`. Horloge du navigateur 26/12/2026, jour du serveur 27/12/2026.

## A. Défauts dits corrigés
| # | Point | Verdict | Attendu / lu (preuve) |
|---|---|---|---|
| 1 | rejuge11 D1, ACHT2004 | PASS | Devis 160 000 → 200 000, brouillon 48 000 contre 60 000. Premier enregistrement : 409, les deux montants affichés, rien d'écrit. « Prendre celui du devis » : 60 000, échéancier 30/60/10, somme = TTC. Prix rechangé (180 000 puis 160 000) : pas d'impasse pour le Directeur. « Garder » : 60 000, 30/60/10. Plan 60 000 + 96 000 + 4 000 = 160 000. À 390 (Administratrice des ventes) : 27 000 → 30 000, 30/60/10. `d1-*`, `d1m-*`, `d1s-o.json`. Clause « sans droit aux montants » : NON JOUABLE, aucun compte ne modifie une facture sans voir les montants. |
| 2 | rejuge11 D5 | PASS | Devis 90 000 → 910 000, brouillon 27 000 : « Prochaine échéance : 30 % d'acompte, à facturer (brouillon à mettre à jour). » ; la mention disparaît après mise à jour. `d5-a121.png`, `d1m-a120.png` |
| 3 | rejuge11 D3 | PASS | Croix « Fermer » : seul l'avis se ferme, la page (et le dialogue de facture ouvert) reste. 1440 et 390. `d3-*`, `d3m-*`, `d3b-facture-ferme.png` |
| 4 | rejuge11 D4 | PASS | Refus dans la vue, « Motif de la réouverture (Directeur) » visible et focalisé, aucun nom technique. Réouverture réellement jouée. 1440 et 390. `d4-refus.png`, `d4m-refus.png`, `d4o-*`. Réserve ZB-4. |
| 5 | rejuge11 D2 | PASS | Réponse perdue : un seul message, 1440 et 390 ; relecture ratée : un seul message aussi. `d2-perdu.png`, `d2m-perdu.png` |
| 6 | rejuge12 D1 et D4 | PASS | « Ajouter » : une seule écriture (POST étape, 201), pas de « Profil enregistré ». Doublon : 409, pas de succès affiché. Administrateur et Responsable : ni champ ni bouton, API 403. `e6d-*`, `e6a-onglet.png`. Réserve ZB-1. |
| 7 | rejuge12 D2, ACHT1924 | PASS sur les lectures jouées | Fini en retard sans jour connu : aucune date de réalisation, page et PDF. Daté du 21/12 : PDF « RÉALISÉE LE 21/12/2026 » = page = tableau Interventions. Mise en service saisie en retard : page client « 21 déc. ». `v2-cr-lundi.pdf`, `v2-rapport-lundi.png`, `v3-client.png`. Portail connecté « Mes chantiers » : NON JOUABLE. Réserve ZB-2. |
| 8 | rejuge12 D3 | PASS | 64 jalons lus par API : 63 sans date (« à renseigner »), un seul daté, 16/12. Relu à l'écran sur 70 lignes : la seule date est 16/12/2026. Mes jalons cliqués le 27/12 : tous « à renseigner ». `v1-jalons.png`, `f1-o.json` |

## B. Tâches partielles
| # | Tâche | Verdict | Détail |
|---|---|---|---|
| 9 | ACHT2025 | PARTIEL | Compte créé à l'écran sans envoi ; six onglets ouverts, aucun « #numéro » ; Comptes et Jalons nomment client et chantier. Acceptations, Paiements, Documents et Demandes sont vides : noms de devis/factures et tiret d'un dossier disparu NON JOUABLES. Il manque une session de portail client : « Provisionner l'accès » envoie le mot de passe par e-mail (interdit), le lien copié mène à la connexion de l'équipe (ZB-3), et l'outil de session n'a pas de profil `demo_portail` (« profil inconnu »). |
| 10 | APOD5 | PASS pour l'Administrateur | Facture émise : pas de « Supprimer », 409. Devis accepté : « Éditer » grisé avec raison, 409. Chantier clôturé : aucune autre étape offerte, réouverture 403 même avec l'en-tête de passe-outre. Client gelé : 400. `/admin/impersonation` s'ouvre, vide. `a5-*`, `a6-options.png`. Acte signé : aucun sur les chantiers 66 à 121, NON JOUABLE. `sonde.py` : non joué, à l'orchestrateur. |
| 11 | ACHT1932 | PARTIEL | Onglet du suivi « Suivi de votre installation · TAQINOR Démo » et compte rendu corrects, sans « ERP ». Aperçu du lien partagé : HTML brut encore « TAQINOR — ERP Agentique » ; le correctif vit dans nginx, absent ici : NON JOUABLE. |
| 11 | ACHT1921 | NON JOUABLE | Masquage des jetons dans les journaux de nginx : pas de nginx sur la pile, journaux interdits. Il faut une ligne de journal citée. |
| 12 | ACHT1940 | NON JOUABLE | Aucune donnée météo sur la pile (`meteo: null`, « Prévision pas encore disponible »). |

## Défauts nouveaux
1. **ZB-3 (moyen)** Portail client admin : « Créer un compte » puis « Copier le lien » annonce « Lien d'accès copié » et l'écran dit que le lien porte le jeton ; le lien copié est `/portail/client` nu. Ouvert dans un navigateur neuf : « Connectez-vous à votre espace de gestion ». Attendu : un lien qui ouvre le portail du client. `p2-lien.png`
2. **ZB-2 (mineur, vu du client, à arbitrer)** Mise en service seule saisie (21/12), checklist 0 %, PV non signé : le client lit « Réception avec vous : lundi 21 décembre. ». Le dialogue du bureau annonce pourtant que la mise en service réceptionne le chantier. `v1-apres-mes.png`, `v3-client.png`
3. **ZB-1 (mineur)** Étape en doublon : « Cle : Cette clé d'étape existe déjà. », alors que l'utilisateur a saisi un nom ; avis affiché deux fois. Rejoué deux fois. `e6d-doublon.png`, `e7-toasts.png`
4. **ZB-4 (mineur)** Réouverture : « Motif de dérogation » et « Motif de la réouverture » côte à côte, puis un troisième motif, facultatif et vide, dans le dialogue. `d4-refus.png`, `d4o-*`

À vérifier : à 390, texte des mentions manquantes coupé à droite sur la carte de facture (`d1m-prendre.png`, déjà noté par rejuge11) ; stock « 20 articles suivis » contre « 22 articles ».

## Laissé sur la pile (tout m'appartient)
- Leads 2408, 2409, 2410, 2413, 2414 ; clients 2685, 2686, 2687, 2692, 2693 ; produit ZB-INST.
- Devis acceptés sans signature DEV-202612-0001, -0002, -0003.
- Factures FAC-202612-0027 (émise, 60 000), BROUILLON-122 (30 000), BROUILLON-123 (27 000).
- Chantiers 118, 120 (signés), 121, 124, 125 (réceptionnés) ; interventions 29, 30, 31 ; visites 49, 50 ; actes 26 (émis) et 21 (brouillon), non signés.
- Compte portail du client 2685, non provisionné.
Étapes d'essai supprimées (liste relue vide). Aucun envoi, aucune signature, aucun chantier ni facture supprimé.
