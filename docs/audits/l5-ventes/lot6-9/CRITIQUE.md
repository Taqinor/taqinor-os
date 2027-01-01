# Critique des lots 6 (À faire) et 9 (Factures, Encaissements)

Lecture seule du 01/01/2027. Base commune `c9dea308c9` (= `origin/l5-ventes/lot1`).
Lot 6 : `b92191e32e`. Lot 9 : `722c060172`.

« Exécuté » = lancé sur une copie jetable hors du dépôt, base SQLite en mémoire, sans migrations ni
contraintes PostgreSQL, WeasyPrint simulé. « Lu » = constaté dans le code, pas exécuté.

## Lot 6, page « À faire »

### Constats, du plus grave au moins grave

**6-1. BLOQUANT. Un devis accepté par le chemin normal n'apparaît jamais dans « Devis acceptés à facturer ».** (exécuté)
- `ventes/selectors_a_faire.py:120::_devis_a_facturer` lit `ventes/selectors_facturation.py:634::_ventes_sans_facture_active`, qui écarte tout devis portant une facture non annulée, brouillon compris.
- Or l'acceptation crée elle-même un brouillon d'acompte : `facturation/receivers.py:28::_acompte_provisoire_on_devis_accepted` puis `ventes/domain/facturation_vente.py:713::acompte_a_l_acceptation`.
- Essai : devis envoyé de 12 000 MAD, accepté par `accept_devis`, puis `GET /ventes/a-faire/` :
  ```
  AVANT [1] devis 1
  STATUT accepte FACTURES [('BROUILLON-1', 'brouillon', '3600.00', 1)]
  A_FAIRE 0 {'factures_en_retard': [], 'devis_a_facturer': [], 'devis_sans_suite': []}
  ```
- Effet : le client signe, le devis quitte « sans suite » et n'entre nulle part. L'acompte n'est pas émis et la page dit « Tout est réglé ». Seuls restent visibles les devis sans premier acompte à créer, ou dont le brouillon a échoué ou a été annulé. Les tranches suivantes, une fois l'acompte émis, sont absentes elles aussi.
- Manqués : V-F-01 (« accepté à facturer ») et V-F-07 (« le devis reste visible dans À faire »).
- Le test ne le voit pas : `ventes/tests/test_a_faire.py::_accepte` crée le devis directement en `accepte`, sans passer par l'acceptation.
- Le sélecteur sert aussi au rappel (`ventes/scheduled.py:769`) et au carnet de commande (`selectors_facturation.py:737`) : le corriger sur place change ces deux lecteurs.

**6-2. Un devis entièrement facturé par une facture consolidée est annoncé « à facturer », pour son montant entier.** (exécuté)
- Même sélecteur : il ne regarde que `Facture.devis`. Une consolidée a `devis` vide et passe par `FactureSource`, que `ventes/vente_facturation.py:183::factures_de_la_vente` sait lire.
- Essai, deux devis consolidés dans une facture émise de 36 000 MAD :
  ```
  RESTE VENTE 1  convenu 12000.00  prévu 12000.00
  RESTE VENTE 2  convenu 24000.00  prévu 24000.00
  A_FACTURER 2 36000.00 [1, 2]
  ```
- Effet : 36 000 MAD annoncés à facturer alors qu'il reste 0. La fenêtre « Facturer » relit l'état de la vente au serveur ; le risque constaté est le chiffre faux, pas une double facturation (le refus serveur n'a pas été exécuté).

**6-3. V-F-02 : l'autre chemin de relance écrit encore « envoyée » sans confirmation.** (lu)
- `frontend/src/pages/ventes/devisList/useDevisEnvoi.js:250-255` : depuis la liste des devis, ouvrir WhatsApp en relance note aussitôt « Relance … envoyée par WhatsApp ».
- Effet aggravé par ce lot : `selectors_a_faire.py::_devis_sans_suite` croit cette note et retire le devis de la page pendant 3 jours, même si rien n'est parti.

**6-4. V-B-06 : le nombre affiché ne mène pas à une liste du même compte.** (lu)
- `selectors_a_faire.py:37-41` : « à facturer » ouvre tous les acceptés, « sans suite » ouvre tous les envoyés, suivis au CRM compris. `AFairePage.jsx::Groupe` écrit pourtant « N autres dans la liste ».
- Le FAIT.md du lot le reconnaît et renvoie aux lots 7 et 9. Le lot 9 n'apporte pas ces filtres.

**6-5. V-F-11 : seules les ouvertures sont dites, pas les parties lues** (économies, options, signature). (lu)
- `frontend/src/features/ventes/aFaire/textesAFaire.js:52-63`. « Pas d'ouverture vue » est bien là. Le test exigé (« le texte reprend les parties lues ») n'existe pas.

**6-6. Contenu perdu avec les deux écrans supprimés.** (lu)
- « Chantiers à facturer » (tranche devenue due par l'avancement) et « Refusés sans motif » n'ont plus d'écran de tête ; `installationsApi.js:182 getChantiersAFacturer` n'a plus d'appelant. La maquette ne les montre pas non plus : c'est une perte à décider, pas un oubli de construction.

**6-7. Test affaibli.** (lu)
- `frontend/e2e/acceptation/amsg.spec.js`, après `goto('/ventes/devis/action-requise')` : l'ancien test exigeait les trois lignes visibles et un témoin AVEC boutons. Le nouveau n'exige que `toHaveCount(0)` sur « Relancer » : il passe aussi si aucune ligne n'est affichée. Ce cas est réel avec la règle CRM du lot. Il faut remettre le témoin positif.

### Critères

| Ligne | Verdict | Preuve |
|---|---|---|
| V-F-01 | partiel | Exclusion CRM juste (`apps.crm.selectors.prochaine_touche_par_lead`, testée), deux clics testés ; groupe « à facturer » vide en pratique (6-1), faux pour une consolidée (6-2) |
| V-F-02 | partiel | Juste sur la page et testé ; faux depuis la liste des devis (6-3) |
| V-F-10 | ok sur « À faire » | `RefusRapideDialog.jsx`, deux clics testés ; « Expirent bientôt » est hors de cette branche |
| V-F-11 | partiel | 6-5 |
| V-E-14 | ok sur cette page | Chargement, vide, erreur avec « Réessayer », testés ; pas de filtre ici |
| V-E-16 | ok | Un appel, budget de requêtes testé |
| V-E-19 | ok | Montant prérempli, enregistré au second clic, testé |
| V-B-06 | non-fait | 6-4 |
| D-VENTES-1, 2, 5 | ok | Redirections, menu « Plus », motif facultatif avec « Je ne sais pas » |
| D-VENTES-7 | partiel | « Ouvrir la facture » utilise `?facture=`, qui n'ouvre pas la fiche du lot 9 (9-5) |

Vérifié sans défaut : société prise sur `request.user.company`, rien lu du corps ; CRM lu par ses sélecteurs ; aucun prix d'achat ni marge ; boutons affichés selon les droits du serveur ; anciennes adresses redirigées ; totaux des devis par la chaîne commune.

## Lot 9, Factures et Encaissements

### Constats, du plus grave au moins grave

**9-1. BLOQUANT pour la CI. `check_test_placement` échoue.** (exécuté : `python scripts/check_test_placement.py`, code 1)
- Cinq fichiers de test neufs sans « Nouveau fichier car : » sur une tâche cochée : `facturation/tests/test_montants_memes_partout.py`, `FactureList.panneau.test.jsx`, `PaiementsPage.liste.test.jsx`, `factureList/vueFactures.test.mjs`, `paiements/vuePaiements.test.mjs`. La branche ne coche aucune tâche.

**9-2. Une facture avec retenue de garantie a deux « restes » différents.** (exécuté)
- Facture de 12 000 MAD, retenue de 1 200 MAD : `RG a_faire 10800.00 liste/fiche 12000.00 exigible servi 10800.00`.
- À faire lit `montant_exigible` (`selectors_a_faire.py::_lignes_factures`) ; la liste, la fiche et le total lisent `montant_du` (`vueFactures.js:85::resteAPayer`). Aucun des deux écrans ne nomme la retenue. Contraire à V-F-05. Le défaut naît de la réunion des deux lots ; choisir un terme et dire la retenue.

**9-3. « Voir l'encaissement » ouvre une liste vide.** (exécuté côté serveur, lu côté écran)
- `FactureList.jsx:48` mène à `/ventes/paiements?client=<id>` ; `paiements/vuePaiements.js:33` compare `p.client`. Or un paiement posé sur une facture n'a pas de client propre : `POST enregistrer-paiement/` 201, puis `PAIEMENT [(None, 'Tazi Karim', 1, '400.00')] client facture 1`.
- Effet : juste après avoir encaissé, la personne lit « Aucun encaissement ». `ReaffecterPaiement` filtre pareil et ne propose aucune facture.
- Défaut déjà présent au lot 1, conservé par l'écran réécrit. Les tests le masquent : leurs jeux d'essai inventent `client`.

**9-4. Dans la fiche, les lignes n'aboutissent pas toujours au « Reste sur cette facture ».** (lu)
- `FacturePanneau.jsx:63::CetteFacture` montre montant, paiements et avoirs. `Facture.montant_du` compte aussi notes de débit, retenues à la source, abandons, escomptes et avances affectées.
- Exemple : 10 000 facturés, 9 000 reçus, 1 000 de retenue à la source ; la fiche montre 10 000, − 9 000, reste 0.

**9-5. D-VENTES-7 : `?facture=<id>` surligne la ligne sans ouvrir la fiche.** (lu)
- `FactureList.jsx:68::useFactureSignalee`. C'est l'adresse employée par À faire (`AFairePage.jsx:129`) et par Encaissements ; seul `?id=` ouvre la fiche.

**9-6. V-E-08 partiel.** (lu) `vueFactures.js:24` : `TRIS_FACTURE = ['client', 'total', 'reste']`, pas de tri par date. La recherche sur Relances n'est pas dans ce lot.

**9-7. V-F-02 partiel.** (lu) La date de la dernière relance n'est lisible que dans la fiche, pas sur la ligne.

**9-8. Le test de V-F-05 couvre moins que demandé.** (exécuté : 2 tests passent)
- `test_montants_memes_partout.py` compare liste, fiche, paiements, total et vente par de vraies adresses, avec de vraies assertions. Il ne couvre ni la liste des devis ni la fiche du lead, ni retenue, avoir, note de débit ou avance : 9-2 et 9-4 lui échappent.

### Critères

| Ligne | Verdict | Preuve |
|---|---|---|
| V-F-05 | partiel | Liste, fiche et total partagent le même objet servi ; 9-2, 9-4, 9-8 |
| V-B-08 | ok sur les deux listes | CSS `.liste-argent`, `formatMAD` |
| V-B-01 | partiel par périmètre | `gabaritListe.jsx` : deux listes sur six |
| V-E-08 | partiel | 9-6 ; recherche et tri portent bien sur toutes les pages chargées |
| V-E-17 | ok | Somme de toute la vue, testée avec onglet et recherche |
| V-F-02 | partiel | 9-7 ; « préparé » puis « Oui, envoyé » testé dans la fiche |
| D-VENTES-7 | partiel | Fiche à côté, liste gardée, testé ; 9-5 |

### Écarts avec les maquettes
- `Q6-a` : « Devis accepté le 13/12 » ; construit : « accepté » sans date (`FacturePanneau.jsx:140`).
- Les quatre cartes de trésorerie ont disparu, comme sur la maquette. « Encaissé ce mois » n'est donc plus sur cet écran : à confirmer.

## Réunion des deux branches
- `git merge-tree` : un seul conflit, `docs/CODEMAP.md` (empreinte à régénérer).
- Défauts visibles seulement ensemble : 9-2 (deux restes) et 9-5 (lien d'À faire).

## Gardes et tests lancés

| Contrôle | Lot 6 | Lot 9 |
|---|---|---|
| Empreinte CODEMAP | ok | ok |
| `check_forme_code` | ok | ok |
| `check_test_placement` | ok | **échec** (9-1) |
| `check_ownership` | ok | ok |
| `check_choices_declares`, `check_decisions`, `check_modules` | ok | ok |
| Carte de l'ERP de l'assistant | ok | ok |
| `check_money_rounding`, page_size, fetchAllPages, champs sans consommateur, lanceurs de tests | ok | ok |
| import-linter | 22 contrats tenus | non lancé (aucun code produit serveur changé) |
| Duplicats littéraux | ok | délai dépassé |
| Tests serveur du lot | `test_a_faire` : passent | 2 passent |
| `node --test` (pages/ventes et voisins) | 916 sur 919 | 429 sur 431 |

- Ces échecs viennent de la copie incomplète (`lucide-react` absent sans `node_modules`, `frontend/scripts` non exporté). Relancés sur la copie complète du lot 9, `print.test.mjs` et `solar.calculs.corpus` passent ; seul `DevisGeneratorCommercialDayShare` reste en échec, faute de `lucide-react`.
- `check_stages.py` : délai dépassé. À la place, recherche des noms d'étape entre guillemets dans les lignes ajoutées (hors tests) : aucun.
- Aucun fichier `.py`, `.js`, `.jsx` ou `.css` touché n'atteint 1 500 lignes.

## Non vérifié
- Les tests `.jsx` (vitest) et `.spec.js` (Playwright) : lus, pas lancés. Aucun écran ouvert dans un navigateur.
- PostgreSQL : non utilisé. Le budget de requêtes est mesuré sous SQLite.
- `check_api_contract`, `check_api_shapes`, `check_liste_page1`, `check_ecrans_atteignables`, `check_test_tags` : délai dépassé. `check_frontend_query_params` : non exécuté (schéma OpenAPI absent).
- Les fichiers de référence HTML régénérés en masse par le lot 9 : non relus un à un, ils ne prouvent pas l'absence de régression.
- Le refus serveur d'une seconde facture sur un devis déjà consolidé.

## FACULTATIF (pas des défauts)
- Le même client s'écrit « prénom nom » (À faire), « nom prénom » (Encaissements), « nom » (Factures) : sérialiseurs antérieurs.
- Encaissements : le même titre « Aucun encaissement » sert pour la liste vide et pour le filtre sans résultat ; un 403 y affiche l'erreur générale, alors que Factures le traite.
- Restes sans appelant : `ventesApi.getFacturesKpis`, `getChantiersAFacturer` ; anciennes adresses encore citées dans `features/ia/cartes/ecrans.js` (elles marchent par redirection).
- Changement de rôle : l'ancien tableau montrait appel et WhatsApp au commercial ; « Relancer » est réservé au responsable et à l'administrateur, comme le serveur l'exigeait déjà.
- `encaisserGagne.ez13` : le compte exact de boutons est devenu « chaque bouton dit Encaisser ».
