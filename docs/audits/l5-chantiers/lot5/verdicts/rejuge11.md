# Rejuge 11 — ACHT2004, ACHT2019, ACTR4, ACTR71, APOD5
Pile `chl5` (écran 5261, API 8051), commit servi ad76ebd8e9, jour du semis 26/12/2026. Captures dans `cap/`, scripts dans `scripts/`.

## Verdicts
| Tâche | Point | Verdict |
|---|---|---|
| ACHT2004 | aucun enregistrement sans choix, deux montants montrés | PASS (1440 et 390) |
| ACHT2004 | sans le droit aux montants, aucun chiffre | NON JOUABLE |
| ACHT2019 | réponse perdue : dossier relu et dit | PASS (1440 et 390) ; défaut D2 |
| ACHT2019 | stockage réellement coupé | NON JOUABLE |
| ACTR4 | vente corrigée : brouillon, 0 partage | PASS |
| ACTR4 | vente égale : émis et re-partagé | PASS |
| ACTR4 | portail client à l'écran, lien envoyé mort, motif d'annulation vidé | NON JOUÉ |
| ACTR71 | émettre, régénérer, rouvrir (1440 et 390), enregistrer avec avertissement de geste (1440) | PASS (avertissement simulé) |
| ACTR71 | « Enregistré. » quand seul le résumé avertit | PASS (réponse réelle, 1440 et 390) |
| ACTR71 | signer, marquer signé | NON JOUÉ (signature interdite) |
| APOD5 | Directeur : facture émise, devis accepté, client du chantier clôturé, réouverture | PASS (1440) ; défaut D4 |
| APOD5 | Commercial : refus simple | PASS, avec réserves de portée (voir plus bas) |
| APOD5 | Administrateur ; acte signé rouvert ; session de support « Autoriser » | NON JOUABLE |
| APOD5 | consignation dans `docs/audits/acceptation/APOD/` | FAIL |

APOD5 est donc **FAIL sur son « fini quand »** (qui est la consignation), bien que les gestes joués tiennent.

## Preuves
### ACHT2004
- 1440, Directeur : facture 48 000 contre devis 60 000 : PUT 409 `montant_devis_different`, deux montants à l'écran, rien d'écrit. « Prendre celui du devis » : PUT 200, 60 000, relu à la réouverture (`j3-choix1`, `j3-rouvre2`).
- 1440, Directeur : 30 000 contre 27 000 : le second enregistrement sans choix est impossible ; « Garder celui de la facture (30 000,00 DH) » : PUT 200 `montant_retenu:"facture"`, 30 000 relu (`j6-rouvre`).
- 390, Admin Ventes : même choix, « Prendre celui du devis (27 000,00 DH) » : 27 000 relu par l'API (`j7m-choix`). La réouverture à l'écran à 390 n'a pas été relue.
- Non jouable : aucun compte ne modifie une facture sans voir les montants ; le Technicien reçoit 403.

### ACHT2019
- Vrai POST `/emettre/` arrivé au serveur, réponse jetée dans le navigateur : « La réponse du serveur n'est pas arrivée. Le dossier a été relu : vérifiez l'état de l'acte avant de recommencer. » et la carte dit déjà « Émis le 26/12/2026 » ; API `emis` (`j8-perdu`, `j8m-*`).
- Relecture ratée (1440 seulement) : « … le dossier n'a pas pu être relu : rechargez la page avant de recommencer. »
- Stockage coupé : il faudrait arrêter MinIO (`docker` interdit). Le délai non additionné n'est donc pas prouvé.

### ACTR4
- Chantier 119, vente égale : dés-acceptation, chantier annulé, 0 partage ; ré-acceptation : acte `emis` v1, re-partagé en français et en arabe (`j4b-ega-contrats`).
- Chantier 120, devis corrigé de 100 000 à 90 000 : ré-acceptation : `brouillon` version 2, 0 partage au client, « La version 1 avait été émise ; elle ne vaut plus » (`j4c-contrats`).
- Non joué : écran du portail (les clients d'essai n'ont pas de compte portail ; lu à la place : 0 droit de partage) ; lien mort (l'envoi est interdit) ; motif d'annulation (non exposé par l'API).

### ACTR71
- `avertissements_geste` ajouté à la vraie réponse 200 (simulation) : toast d'avertissement encore là après 16 s, aucun toast de succès : régénérer, rouvrir, émettre, enregistrer à 1440 ; régénérer, rouvrir, émettre à 390 (`j8-regen`).
- Vrai enregistrement d'un acte dont seul le résumé avertit : PATCH 200, `avertissements_geste []`, « Enregistré. » (j8e, j8m).

### APOD5
Directeur, 1440 (`j12-o.json`, `j14-o.json`). Chaque objet est relu par l'API, et par rechargement pour la facture et le chantier.
| Garde | « Annuler » | « Passer outre » | Journal |
|---|---|---|---|
| Facture émise FAC-202612-0028 | DELETE 409, aucun message, facture toujours émise | DELETE 204, puis 404, absente après rechargement, stock 90 -> 100 | « Suppression de la facture FAC-202612-0028 (Émise) — motif : … » |
| Devis accepté DEV-202612-0003 | 409, aucun message, 90 000 inchangé | 200, 910 000, toujours accepté | « modification des lignes … (total TTC 90000.00 → 910000.00) » |
| Client du chantier clôturé CHT-202612-0053 | 409, aucun message, client inchangé | 200, nouveau client | « Modification des champs gelés du chantier clôturé … » |
| Réouverture du même chantier | 409, aucun message, statut revenu à « Clôturé » | 200, « Réceptionné étape 6 sur 7 » | « Réouverture du chantier clôturé … (motif de réouverture : …) » |
Les dialogues disent l'effet (stock rendu, trou dans la numérotation, contrat qui repasse en brouillon, aval qui le croit clos).

Commercial, 1440 (`j12c-o.json`, `j13-o.json`) : aucune réponse ne porte `passe_outre`, aucun dialogue ouvert. DELETE facture 403 ; PATCH client et statut du chantier clôturé 403 ; `/admin/impersonation` : « Accès refusé (403) ». Sur son propre devis accepté ZC-ACC4-01, « Éditer » est éteint avec « Devis accepté : révisez-le », et l'API refuse par un 409 simple (mêmes lignes renvoyées, total inchangé à 40 500).
Réserves : il ne voit ni la facture ni le chantier de l'essai (« Ce chantier n'est pas dans vos chantiers »), donc aucun bouton n'était offert ; ces refus-là viennent de l'API, pas d'un geste à l'écran.

Admin Ventes (en plus) : facture 409 simple, devis 409 simple, chantier 403, support 403 ; menu de la facture sans « Supprimer », client en lecture seule.

Non jouable : aucun compte Administrateur (le rôle existe, personne ne le porte) ; aucun acte signé dans le semis et signature interdite ; aucune demande de support (« Aucune demande. ») ni compte éditeur pour en créer une.

Consignation : les six fichiers du dossier (2026-12-25-faf2e59ff, 2026-12-26-51fbb9b14, -529caca2d, -6054d5d5d, -d72733a42, -e133d9e9f) ne contiennent ni « sonde », ni « repro », ni « Administrateur » ; aucun ne porte le commit servi ad76ebd8e.

## Défauts
- **D1 — moyen — facture d'acompte, « Prendre celui du devis »** (1440 et 390). Attendu : l'échéancier du devis reste 30/60/10 %. Lu : il devient « acompte 27 000 (montant), matériel 60 %, solde 9 000 (montant) » (relu avant/après sur DEV-202612-0002 ; même effet sur -0001). Suite : le changement de prix suivant est refusé « Total des tranches : 110 % du TTC — il doit faire 100 %. » (`j3b-save`), et remettre 30 % est refusé « La tranche « Acompte » est déjà facturée », même au Directeur.
- **D3 — moyen — onglet Contrats, fermer un toast par sa croix ferme toute la fiche du chantier** (1440 Directeur, 390 Responsable, sans simulation). Geste : émettre ou rouvrir un acte, puis croix du toast. Attendu : seul le toast se ferme. Lu : `/chantiers?id=118` devient `/chantiers` (`j9-mettre-ferme`, `j9m-mettre-toast`). Gênant ici : l'avertissement d'ACTR71 ne part que par cette croix. Son étiquette est en anglais, « Close toast ».
- **D4 — moyen — rouvrir un chantier clôturé, Tout le détail > Aperçu** (1440, Directeur, rejoué quatre fois). Geste : Statut « Réceptionné », « Mettre à jour ». Attendu : la demande de motif sous les yeux, en français courant. Lu : rien ne bouge à l'écran (`j12-rouvrir_annuler`) ; le refus et le champ de motif sont plus bas, hors de vue (champ à 1 221 px pour un écran de 900), et le texte montre un nom de code : « exige un motif explicite (`motif_reouverture`) » (`j14-annuler-motif`). Le motif donné, le dialogue en redemande un.
- **D5 — moyen — fiche chantier, « L'argent »** (1440, Directeur, chantier 120). Geste : porter le devis accepté de 90 000 à 910 000 en passe-outre, la facture d'acompte restant un brouillon de 27 000. Attendu : 30 % d'acompte, comme le devis et la facture (« Acompte 30 % »). Lu : « Prochaine échéance : 3 % d'acompte, à facturer. » (`j14-outre-relu`, `j15-o.json`). L'écart entre brouillon et devis n'est pas dit à cet endroit.
- **D2 — faible — réponse perdue à l'émission** (1440 et 390). Attendu : un seul message. Lu : en même temps, « Connexion perdue. Vérifiez le réseau, puis réessayez. », qui contredit « vérifiez l'état de l'acte avant de recommencer » alors que l'acte est émis (`j8-perdu`).

Observations mineures : après « Garder », le toast « choisissez lequel garder » reste plusieurs secondes (`j6-garder`) ; à 390, le texte des mentions manquantes est coupé à droite de la carte (`j3m-choix`) ; le changement de client d'un chantier clôturé est au journal d'activité mais pas dans le fil du chantier (`j14-o.json`).

## Bon, à ne pas casser
Choix obligatoire du montant ; acte redevenu brouillon version 2 et dé-partagé quand la vente change ; dialogues de passe-outre qui disent l'effet ; « Annuler » sans message d'erreur ; journal filtrable sur « Passe-outre ».

## Laissé sur la pile (rien de signé, rien d'envoyé, aucun objet du semis modifié)
- Produit « ZV Installation — test » (stock revenu à 100) ; leads 2408 à 2410, clients 2685 à 2687.
- Devis acceptés DEV-202612-0001 (200 000), -0002 (90 000), -0003 (910 000) ; les échéanciers de -0001 et -0002 sont altérés par D1.
- Chantiers 118 et 119 « Signé », 120 (CHT-202612-0053) rouvert à « Réceptionné » et rattaché au client « ZV Contrat Égal — test ».
- Brouillons 124 et 126 (27 000) ; BROUILLON-122, 123, 125 annulés ; FAC-202612-0028 supprimée : **trou dans la numérotation de la démo**.
- Actes 1 et 6 émis, 11 redevenu brouillon ; actes 2 et 7 au texte personnalisé.
