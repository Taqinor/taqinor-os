# Rejeu 13 — neuf points sur le commit servi 02a683f4e2

Pile de revue : écran 127.0.0.1:5261, serveur 127.0.0.1:8051. Vrais gestes, 1440 partout et 390 sur les écrans de terrain (points 2 et 6).
Captures et relevés dans `cap/` (`<essai>-<nom>.png`, `<essai>-o.json`). L'horloge du navigateur d'essai est figée au 26/12/2026 ; celle du serveur était au 27/12, 00 h.

| Point | Verdict |
|---|---|
| 1. Réglages de prix du Commercial, prix cible caché | PASS |
| 2. Montants masqués au Technicien | PARTIEL |
| 3. Changement de client d'un chantier | PARTIEL |
| 4. Tableau de bord par profil, valeur du stock | PARTIEL |
| 5. Facturer depuis la fiche | PASS (un détour, une lenteur) |
| 6. Liens du planning, jour impossible | PASS |
| 7. Photo à la corbeille, « non visible avec votre compte » | PASS (deux défauts mineurs) |
| 8. Accès de dépannage | PASS pour l'écran ; dernier Directeur NON JOUABLE |
| 9. Paramètres > Stock, « Enregistrer » | PASS |

## Défauts

- **D1 (S2, point 3) — L'attestation d'installation reste au nom de l'ancien client, sans avertissement ni remède à l'écran.** Gestes : attestation ouverte une fois sur le chantier au nom de A, client changé vers B, puis fiche > Tout le détail > Documents & historique > « Attestation d'installation ». Attendu : B, ou un avertissement « à réémettre » comme sur le contrat. Lu : « … chez le client ZA Client A — test », « Client : ZA Client A — test », sur une fiche titrée « ZA Client B — test ». Aucun bouton de réémission. Le dialogue du changement ne la cite pas. L'attestation de fin de travaux, jamais ouverte avant, sort bien au nom de B. Cause lue dans le code : l'attestation est figée à sa première ouverture ; le serveur sait la refaire (`?regenerer=1`), aucun écran ne le propose. Preuves : `z22-att.png`, `c3-apres-att.pdf`, `c3-apres-fin.pdf`.
- **D2 (S2, point 2) — Le détecteur masque des calibres de matériel au Technicien.** Lu en rev_technicien : « Installer onduleur Huawei 10K et batterie 5K » perd ses deux calibres ; « Disjoncteur DH 125 A à poser » devient « Disjoncteur [montant réservé au bureau] A à poser » ; « Solde payé. Onduleur Deye 12K posé. » perd « 12K » ; dans un compte rendu qui contient des montants ailleurs, « Coffret DH 63 posé, onduleur Deye 12K » est masqué deux fois, alors que la même phrase seule se lit. Attendu (ACHT1922) : aucune quantité ni référence masquée. Le technicien ne sait plus quel onduleur poser. À trancher : les tests du dépôt acceptent une partie de ces cas (« dans le doute, c'en est un »). Preuves : `z5t-hist.png`, `z4techn-01-fiche.png`, `z5t-o.json`.
- **D3 (S3, point 4) — Le bandeau d'accueil affiche un faux zéro, y compris au Technicien.** « Ce que vous avez accompli ce mois-ci : 0 devis envoyés, 4 chantiers réceptionnés… — données de démonstration ». Le Technicien n'a aucun droit sur les devis ; chez le Directeur, le même écran dit « Devis envoyés 7, Devis acceptés 7 ». Rejoué deux fois. Commercial (lu une fois) : « 0 envoyés, 0 acceptés » et « CA signé 40 500 MAD » côte à côte. Le Technicien voit aussi « Premiers pas : Importer vos clients ». Preuves : `z28dir-dash.png`, `z28tec-dash.png`, `q1commcomme-01-dashboard.png`. Lu une fois et non reproduit : « 0 % de signature » chez le Directeur ; au rejeu, 87 %, cohérent avec 13 signés sur 15.
- **D4 (S3, point 3) — Le fil du chantier ne dit pas que le client a changé.** Le dialogue annonce « Le geste sera inscrit au journal d'activité » ; c'est vrai du Journal général (deux lignes, motif compris), mais le fil et l'historique de la fiche n'en portent rien, alors que le passe-outre de clôture y figure. Qui ouvre la fiche ne comprend pas pourquoi le contrat est « établi au nom de l'ancien client ». Preuves : `z20-fil.png`, historique lu par le serveur (`z20-o.json`), journal (`z23-o.json`).
- **D5 (S3, point 5) — « Aujourd'hui » > « Voir le détail » : jusqu'à 16 s de boutons « Vérification… » éteints.** 75 lignes à l'ouverture, 48 puis 27, 0 à 16 s. Rien à cliquer pendant ce temps.
- **D6 (S4, point 7) — La pastille « Photos N » de la fiche garde l'ancien nombre** après ajout ou retrait, jusqu'au rechargement (0 avec une photo, 1 sans).
- **D7 (S4, point 7) — La corbeille affiche une heure de trop** (01:12, contre 00:12 au fil, pour le même geste) sur un navigateur dont les fuseaux datent d'avant le retour à l'heure GMT. Le fil applique la règle du dépôt, la corbeille non.

## Détail par point

**1. PASS.** En Commercial, `/parametres/` sert remise max, seuil d'accord, bande de prix au kWc et taux SAV ; ni prix cible ni commission. Rejoué avec de vraies valeurs : prix cible 7777 et taux SAV 111 posés par le Directeur ; le Commercial lit 111, jamais 7777, ni dans ses réponses, ni sur le générateur de devis. Le Responsable, pareil. Valeurs remises à vide et relues (`z24-res.json`). L'Administrateur et le Directeur lisent tout ; le Technicien, rien. Limite : remise max, seuil et bande sont vides sur cette pile, seule leur présence est constatée.

**2. PARTIEL.** Toutes les formes demandées (« 12 000 DH », « 12.000,00 MAD », « douze mille dirhams », « 1 200 dhs ») sont remplacées sur consignes, notes et comptes rendus, à 1440 et 390 ; le reste du texte se lit ; le bureau lit tout ; aucune erreur. Les cinq phrases de D-CHL5-86 sont masquées comme voulu. Manque : D2.

**3. PARTIEL.** Chantier 123, clôturé, client passé de A à B par l'écran (rev_directeur). Le dialogue nomme A → B et les quatre documents déjà remis à A. Seul 409 : celui qui ouvre ce dialogue.
- **Ce que B lit** : contrat et livraison, en français et en arabe, quatre partages passés de A à B ; A n'en garde aucun.
- **Au nom de B** : fiche, équipement du parc, PV de réception, bon de livraison, dossier de remise, réception (brouillon), attestation de fin de travaux.
- **Encore au nom de A** : le texte du contrat et de la livraison émis, avec l'avertissement « Établi au nom de l'ancien client : à réémettre… » et l'envoi WhatsApp éteint. « Régénérer » joué sur le contrat : version 2 au nom de B, partagée à B, avertissement parti. Restent aussi à A le devis, sa facture en brouillon et le lead ; et l'attestation d'installation (D1).
- **Non joué** : actes signés (interdit de signer) ; ouverture du portail de B (demande l'envoi d'un accès par e-mail ; lu par les partages de la GED).
- **Question** : sur un chantier non clôturé, le champ Client est en lecture seule, même pour le Directeur (relevé de l'écran, `z27-o.json`). On ne corrige donc une erreur de client qu'après la clôture. Est-ce voulu ?

**4. PARTIEL.** Technicien : ni tuile client, devis ou facture, ni valeur du stock ; ses tickets SAV s'affichent parce qu'il en a le droit. Commercial : pas de tuile, `valeur_stock` vide, rapport de stock sans valorisation, page des alertes KPI refusée ; par l'API il lit l'alerte « valeur du stock » créée pour l'essai, encore sans valeur calculée. Directeur : 9 517 683 DH, même chiffre au tableau de bord et au rapport au même instant, et valorisation d'achat pour lui. Manque : D3. Non joué : une alerte KPI déjà évaluée (tâche planifiée) ; le code vide sa valeur pour qui n'a pas le droit.

**5. PASS.** Villa Tazi (76) : « Solde à facturer » sur la carte, la fiche et « Aujourd'hui » (21 000 DH). Le dialogue « Facturer » montre prix, émis, brouillon, encaissé, reste et montant proposé avant de créer ; tranches indisponibles grisées avec leur raison ; facture créée (201), la fiche passe à l'échéance suivante. Observation : depuis la fiche, « à facturer » mène à la liste des devis, où il faut encore cliquer « Facturer… ».

**6. PASS.** Les liens d'un conflit et de la fiche ouvrent la bonne semaine et le bon chantier, à 1440 et 390. `2026-02-31` (avec ou sans chantier), `abc` et `2026-13-01` ramènent à la semaine en cours, sans erreur.

**7. PASS.** Photo ajoutée, retirée (« il peut être restauré pendant 30 jours »), vue dans la corbeille commune, restaurée, revenue sur la fiche ; le fil garde les gestes. Compte borné : « Non visible avec votre compte », jamais « Aucune équipe ». Observation : le grand « 0 équipe sur 0 » reste écrit au-dessus de cette phrase.

**8. PASS pour l'écran.** En rev_admin face à un Directeur : sélecteur de rôle grisé, « Seul un Directeur peut retirer le rôle « Directeur » : demandez à un Directeur. », e-mail et mot de passe grisés avec raison, option Directeur « donné par un Directeur seulement ». Refus du dernier Directeur NON JOUABLE : deux Directeurs actifs ; phrase lue dans le code seulement. À vérifier : « Compte actif » et « Désactiver » restent ouverts à l'Administrateur face à un Directeur (non joué).

**9. PASS.** Un seul enregistrement des trois interrupteurs, « Enregistré ! », tenu au rechargement, remis comme trouvés.

## À vérifier
- Le brouillon du quitus (CLO) ne porte le nom d'aucun client, avant comme après (texte du PDF). Non rejoué sur un quitus émis.

## Laissé sur la pile
- Produit ZA-INST ; leads 2411, 2412 ; clients 2689, 2690, 2691.
- Devis 2333 (DEV-202612-0004) et 2334 (DEV-202612-0005), acceptés ; facture FAC-202612-0028 (48 000, émise) ; brouillon BROUILLON-125.
- Chantier 122 (CHT-202612-0055) : intervention 28, notes, photo 177.
- Chantier 123 (CHT-202612-0056) : clôturé, client B, contrat v2 et livraison v1 émis, trois brouillons, documents GED 7 à 10, 13 et 14.
- Remis comme trouvés : trois interrupteurs Stock, deux réglages de prix. Alerte KPI d'essai supprimée.
