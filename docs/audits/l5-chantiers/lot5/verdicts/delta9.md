# Delta 9 — jugement sur le vrai produit, tête 7f532cdaf9 (pile 5261 / 8051, horloge figée au samedi 26/12/2026)

Captures : `cap/`. Scripts et relevés réseau : `scripts/`.

## Verdicts

| Point | Verdict | Preuve |
|---|---|---|
| 1. Montants du tableau de bord | PASS | `P1-<profil>-01/02` + corps de toutes les réponses |
| 2. Conflits vus par un Technicien | PASS (défauts D1 et D4 à côté) | `P2a-*`, `P2b-*`, `P2c-*` |
| 3. Client opposé au contact | PASS | relevés `scripts/p3.json`, `scripts/p3.log`, captures `P3*` |
| 4. Liste et calendrier des interventions | PASS (défaut D5 à côté) | `P4-resp-01/03`, `P5c-resp-06`, `P5d-resp-04` |
| 5a. Commercial sur `/dashboard` | PASS | point 1 |
| 5b. « Consommé » du compte rendu client | PASS sur mon intervention ; NON JOUABLE sur 3 et 12 du semis | `P5-cr-3/12.pdf`, `P5-public-3/12`, `P5c-cr-33.pdf` |
| 5c. Corbeille des photos d'un chantier | **FAIL** (D2) | `P5c-confirm-photo`, `P5e-confirm`, `P5g-dir-01` |
| 6. Erreurs et montants en passant | PASS, sauf un 403 (D3) | relevés JSON |

### 1. Qui lit quoi sur `/dashboard`
- Technicien : aucun montant à l'écran. `/reporting/demo-resume/` sert `ca_facture_ht: null`. Aucune route de vente ni de tableau financier appelée. Seuls `/parametres/` sert le capital social et le tarif du kWh (réglages de la société).
- Commercial : pas le chiffre d'affaires de la société. Ses chiffres restent : « CA SIGNÉ 40 500 MAD », devis de 40 500 et 150 000 MAD.
- Directeur : 1 538 403 MAD (6 mois), 1 560 103 MAD facturés ce mois, encours 33 024 MAD.
- Admin des ventes : le même chiffre d'affaires de la société que le Directeur.
- Responsable : le même, plus « CA SIGNÉ 2 324 000 MAD ».

### 2. Conflits
- Technicien sur ZQ Alpha seulement : fiche (`P2a-tech-01`), Planning (`P2a-tech-03`) et Aujourd'hui (`P2a-tech-04`) marquent tous vendredi 1er : « Équipe Karim aussi sur un autre chantier ». Planning : « un responsable des chantiers règle ce conflit ». Pas de bouton de remède. « ZQ Bravo » absent du DOM et de toutes les réponses.
- Technicien sur les deux : les trois écrans marquent vendredi et nomment les deux (`P2b-tech-01` à `05`). Toujours pas de remède.
- Responsable : les deux chantiers nommés, « Ouvrir le planning », « Régler le conflit… », « Changer la date » (`P2a-resp-01` à `05`).

### 3. Client opposé (ZQ Opposé, chantier 123)
- Responsable, Directeur, Technicien × 1440 et 390 px : « Appeler » présent, éteint, sans lien, raison « Contact refusé : la personne a demandé à ne plus être contactée ». « WhatsApp » de même pour Responsable et Directeur ; absent pour le Technicien (pas le droit d'écrire).
- Numéro absent du DOM et des réponses : fiche, « Tout le détail », liste des chantiers, Ma journée, liste des interventions, réponse du calendrier.
- La liste des chantiers sert `client`, `client_nom`, `contact_site_nom`, `contact_site_telephone` ; aucun téléphone de client, pour aucun chantier.
- Client non opposé (ZQ Alpha) : « Appeler » et « WhatsApp » actifs.
- Observation, non comptée : si le bureau saisit ce même numéro comme contact de chantier, le Responsable le reçoit dans `contact_site_telephone` et le lit dans le champ modifiable. Aucun lien d'appel. Le Technicien ne reçoit rien.

### 4. Interventions
- `/interventions` : Kanban et Liste s'ouvrent, 32 interventions = les 28 d'avant + mes 4.
- Calendrier (Planning > « Autres vues » > « Calendrier techniciens ») : jour et semaine s'ouvrent, mes interventions et celles du semis y sont, aucune erreur. L'API du calendrier rend les 32 mêmes.

### 5b. Compte rendu client
- Interventions 3 et 12 du semis : ni la page publique ni le PDF n'ont de ligne de matériel. Au bureau, leur consommation n'est pas validée (3 : panneaux prévu 216, utilisé 0 ; 12 : prévu 64, utilisé 0). Rien de faux n'est dit au client, mais il n'y a pas de quantité à comparer.
- Sur mon intervention 33, consommation validée : bureau 17, PDF « Câble ZQ — test (hors devis) | 0 | 17 | Câble ajouté sur place ». Vrai. Page publique de 33 non lue : le produit la refuse tant que l'intervention n'est pas terminée (la terminer demande 6 photos obligatoires ; pas joué).
- Les autres interventions terminées du semis n'ont pas été lues.

### 5c. Photos retirées
- Photo d'intervention (Responsable) : ajoutée, puis « Supprimer cette photo ? … Elle sera effacée définitivement ; l'historique garde la trace de la suppression. » L'historique de l'intervention le dit bien.
- Photo de chantier : le Responsable n'a pas de bouton pour retirer ; le Directeur l'a : « Supprimer ce fichier ? Cette action est irréversible. »
- Après les deux : `/parametres/corbeille` est vide.

## Défauts

**D1 — moyen — faux et contradiction.** Technicien, `/chantiers/aujourdhui`.
- Geste : une autre équipe (Karim) a une pose aujourd'hui sur un chantier qui n'est pas le sien (ZQ Charlie).
- Attendu : « non visible avec votre compte », comme son propre Planning le dit de la même équipe.
- Lu : « Équipe Karim — Pas de chantier aujourd'hui » et « Karim : sans chantier ». Le Responsable lit au même moment « Équipe Karim · 3 poseurs, ZQ Charlie — test · pose, Pas encore partie ».
- Capture : `P2c-tech-01`, contrôle `P4-resp-05`.

**D2 — moyen — perte sans trace, et corbeille qui dit autre chose.** Directeur, fiche du chantier 124 > Photos > « Supprimer ».
- Attendu : la photo retirée se retrouve dans la corbeille, ou au moins une trace dit qui l'a retirée.
- Lu : « Cette action est irréversible. », DELETE 204. Le fil perd aussi la ligne « 1 photo ajoutée par Responsable » et rien ne dit qu'une photo a été retirée ; l'historique du chantier non plus.
- `/parametres/corbeille` dit « Éléments supprimés de toute l'application, conservés 30 jours et restaurables », et reste à 0. Idem pour la photo d'intervention, mais celle-là laisse une trace.
- Captures : `P5e-confirm`, `P5f-dir-01`, `P5g-dir-01`. Je n'ai pas établi si c'est ancien ou nouveau.

**D3 — mineur.** Admin des ventes, ouverture de `/dashboard` : `403 GET /sav/tickets/?ouvert=tous&page=1&page_size=200` et une erreur de console. Attendu : pas d'appel refusé d'avance.

**D4 — mineur.** Responsable, fiche ZQ Bravo, « Ouvrir le planning » du conflit de vendredi 1er janvier. Attendu : la semaine de ce conflit. Lu : la semaine du 21 au 27 décembre et le remède d'un autre conflit ; il faut changer de semaine à la main (`P3a-resp-01`).

**D5 — mineur.** Responsable, « Calendrier techniciens », vue Jour : la colonne Hamza Chef (4 interventions) ne montre que « CHT-202612-0001 »… sans nom de client. Attendu : le client lisible, comme en vue Semaine (`P5c-resp-06`). Même vue : ZQ Charlie, donné à l'Équipe Karim, est sous « Non assigné ».

**D6 — mineur.** Technicien, `/dashboard` : « CLIENTS 0 enregistrés », « DEVIS ACCEPTÉS 0 sur 0 devis », « FACTURES ÉMISES 0 ». Ces zéros sont faux : il n'a pas le droit de les lire. Attendu : tuile absente ou « non visible avec votre compte ».

**D7 — mineur, réseau seulement.** Commercial, `/dashboard` : `/reporting/dashboard/` lui sert `valeur_stock 7433094` et `nb_clients 63` de toute la société. Rien de cela n'est affiché.

## Non joué
- Page publique avec une ligne de matériel (5b) ; autres interventions terminées du semis.
- Photo d'un chantier : retrait essayé avec Responsable et Directeur seulement.
- Commercial : pas d'accès aux fiches ni à `/interventions` (403 propre) ; `/chantiers` lu, 2 cartes, aucun montant, aucune erreur.

## Laissé sur la pile
- Clients 2688 à 2691, chantiers 121 à 124 (ZQ Alpha, Bravo, Opposé, Charlie), lead 2408 « Ne plus contacter », interventions 30 à 33. Contact de chantier de 123 = numéro du client.
- Intervention 33 : consommation validée (17, hors devis, aucune sortie de stock). Deux photos d'essai ajoutées puis supprimées.
- **Hors de mes données** : ouvrir l'onglet « Consommé » de l'intervention 12 du semis a créé sa feuille de consommation, non validée. Lire le lien client et le lien de rapport de 3 et 12 a pu créer ces liens. Rien d'envoyé, rien de signé, aucun chantier supprimé.
