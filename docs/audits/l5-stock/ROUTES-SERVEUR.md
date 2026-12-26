# Stock L5 — routes et champs du serveur que les écrans appellent (26/12/2026)

La forme exacte (corps, réponse, refus) est dans l'échantillon cité : l'écran et son test l'importent, jamais un mock inventé.
« Construit » = servi sur `main` ; « lot 1 » = en construction, la forme ci-dessous est fixée. Échantillons sous
`backend/django_core/apps/stock/contract_samples/`, sauf le comptage (`backend/django_core/apps/installations/contract_samples/`).
Préfixe : `/api/django/stock/`.

| Écran | Route | Échantillon | Tâche | État |
|---|---|---|---|---|
| Main, TelAccueil, TelAccueilTech | `GET aujourdhui/` | `aujourdhui_stock.json` (`a_charger[].jour` = `en_retard` / `aujourdhui` / `demain` : seul ce qui reste à charger) | ASTK287 | lot 1 |
| Mouvements (panneau), TelCharger | `POST gestes/charger/`, `GET gestes/`, `GET gestes/<id>/` | `gestes_stock.json` | ASTK273 | lot 1 |
| Mouvements (panneau), TelCharger : la liste d'un chantier et « prêt » | `GET gestes/a-charger/?installation=`, `POST gestes/preparer/` | `a_charger.json` | ASTK273 | lot 1 |
| TelRendre | `POST gestes/rendre/`, `GET gestes/bilan/?installation=`, `GET gestes/a-rendre/` (page `count, next, previous, results`) | `gestes_stock.json` | ASTK274 | lot 1 |
| tous, « Enregistré · Annuler » | `POST gestes/<id>/annuler/`, `POST mouvements/<id>/annuler/` | `gestes_stock.json` | ASTK278 | lot 1 |
| Main, « À vérifier » | `GET a-verifier/`, `POST a-verifier/<id>/regler/` | `points_a_verifier.json` | ASTK275 | lot 1 |
| Mouvements | `GET journal/` | `journal_stock.json` | ASTK286 | lot 1 |
| Produits, Fiche, TelProduit | `GET produits/` (filtre `etat`, tri `disponible` et `urgence`), `GET produits/compteurs/`, `GET produits/<id>/promis/` | `promis_et_compteurs.json` | ASTK271, 272, 288 | lot 1 |
| Fiche, « Libérer » | `POST /api/django/installations/chantiers/<id>/promesses/liberer/` et `…/reserver/` | `promesses_chantier.json` (installations) | ASTK290 | lot 1 |
| Fiche, Numero, TelProduit | `GET /api/django/installations/series-entrepot/?produit=` | `series_d_un_article.json` (installations) | ASTK290 | servi ; deux noms en plus au lot 1 |
| Fiche, prix | `GET produits/<id>/`, clé `cout_moyen` (absente sans `prix_achat_voir`) | à écrire | lot 1 | lot 1 |
| tous | `nom_court` (jamais vide) et `rangement` (texte ou null) sur les articles | à écrire | lot 1 | lot 1 |
| TelAccueilTech, « Demander au bureau » | `POST /api/django/installations/demandes-achat/`, déjà ouvert au technicien : créer, ajouter une ligne, soumettre, relire | forme d’aujourd’hui | (test seul) | servi |
| « Demander au bureau » en un envoi | `POST /api/django/installations/demandes-achat/demander/` | `demander_au_bureau.json` (installations) | ASTK283 | lot 1 |
| Mouvements, « Sortir » | `POST mouvements/` avec `installation`, `emplacement_source`, `accepter_depassement` | `sortie_pour_un_chantier.json` | ASTK275, 277 | lot 1 |
| Mouvements, « Sortir » plusieurs articles | `POST gestes/sortir/` (tout ou rien, un seul 409 `depassement`, droit `stock_magasin`) | `gestes_stock.json` (`autres_routes.sortir`) | lot 1 | lot 1 |
| Inventaire, TelComptage | `GET lieux/`, `PATCH lieux/<id>/` ; `/api/django/installations/sessions-comptage/`, `…/comptage-lignes/<id>/`, `…/appliquer/` | `lieux_stock.json`, `comptage_par_lieu.json` | ASTK279, 280, 281 | lot 1 |
| Achats | `POST bons-commande-fournisseur/<id>/whatsapp/` avec `marquer: false`, puis `…/confirmer-envoi/` ; « Relancer » : `relance: true` (409 si rien n’est attendu) | `envoi_fournisseur.json` | ASTK285 | lot 1 |
| Reception, TelReception | `POST receptions-fournisseur/<id>/confirmer/`, clé neuve `trop_recu` | `envoi_fournisseur.json` | ASTK284 | lot 1 |
| Numero, TelNumero | frise d'un numéro | `GET series/frise/?numero=&produit=` | `frise_serie.json` | ASTK294, lot 2 |
| TelNumero « Prendre celui-ci pour <chantier> » | `POST gestes/echanger-numero/` `{installation, produit, numero_promis, numero}`, `Idempotency-Key` ; 200 : la frise du numéro pris ; 409 `{detail, produit, numero}` ; annuler : la même route, numéros inversés | `echanger_numero.json` | ASTK327 | lot 2 |
| Demarrage | `GET demarrage/`, `POST demarrage/import/` (fichier, `ecrire`), `POST demarrage/imports/<id>/annuler/`, `POST demarrage/etapes/<cle>/` | `demarrage_guide.json` | ASTK297 | lot 2 |
| Reception, TelReception, Achats : abîmés, photos, numéro du bon, réclamations | `…/recevoir/` (clés `abimes`, `numero_bon`), `receptions-fournisseur/<id>/photos/`, `abimes-reception/` | `reception_abimes.json` | ASTK291 | lot 2, en construction |
| Achats, Aujourd'hui : « il manque 440 m, vendu par rouleau de 500 m », « Pas cette fois » | `POST propositions/{produit_id}/pas-cette-fois/` (défaire : `DELETE`, 204 / 404) ; `aujourdhui/` → `a_commander` (`arrondi`, `conditionnement`, `ecartees`) — l’écart est consommé à la première baisse écrite (mouvement qui retire, promesse, mise de côté) ; `ecartees` ne liste que les articles encore dans le besoin | `pas_cette_fois.json`, `aujourdhui_stock.json` | ASTK293 | lot 2 |
| Demarrage étape 4, Produits : « seuil à définir », seuil proposé | `GET seuils/` (paginé : `page`, `page_size` → `{count,next,previous,results}`) — le seuil et l’état servis sont ceux du moment (profil saisonnier compris) | `seuils_stock.json` | ASTK296 | lot 2 |

## Les quatre mots
- **En stock** = `quantite_stock` ; **Promis** = `quantite_reservee` ; **En route** = `quantite_en_route` (commandes ENVOYÉES seulement) ;
  **Disponible** = `quantite_disponible` = En stock − Promis − mis de côté (`quantite_mise_de_cote`). L'écran n'en recalcule aucun.
- Le brouillon est à part : `quantite_en_brouillon`. La quantité proposée le retire encore, pour ne pas commander deux fois.
- « À commander » seulement si disponible + en route ne couvre pas le seuil (D18) : sinon rien n’est proposé (`quantite_suggeree` 0) et l’article reste « bas, mais en route ». Une prestation a `etat_stock` null : ni pastille, ni compteur, ni seuil.

## Règles à respecter à l'écran
- Tout geste d'écriture envoie l'en-tête `Idempotency-Key` ; la MÊME clé sert au rejeu d'un envoi gardé sur le téléphone.
- 409 `code=depassement` : montrer les phrases `lignes[].message`, puis renvoyer le même corps avec `accepter_depassement: true`.
- Besoin du chantier (`gestes/charger/`, `gestes/sortir/`, sortie d'un chantier) : un article promis au chantier ne
  se prend pas deux fois. Chargé encore en camionnette (hors lieu de départ) + posé ou sorti + demande au-delà du
  besoin : même 409 (`exemple_409_depassement_du_besoin`). Un article hors du besoin (complément) n'est pas concerné.
- `numeros_serie` (`gestes/charger/`, `rendre/`, `sortir/`) : un numéro inconnu du registre y entre (article, statut,
  lieu, chantier), un numéro connu est mis à jour. 400 : plus de numéros que la quantité, ou un numéro cité deux fois.
  409 qui le nomme : reparti chez le fournisseur ; posé sur un autre chantier (posé tout court pour un chargement) ;
  chargement d'un numéro à bord d'une autre camionnette (sauf retour de l'article parti d'elle depuis) ; numéro déjà
  rendu ; numéro déjà sorti. Annuler le geste qui l'a inscrit le remet « en stock » au dépôt.
- `gestes/<id>/annuler/` : 409 si un numéro du geste a bougé depuis (autre geste, pose, sortie, retour fournisseur).
- `series/frise/` : l'état affiché est celui du registre quand il connaît le numéro ; l'équipement d'un relevé annulé
  ne compte pas. Hors `stock_magasin`, `chantier` vaut `null` (et la ligne disparaît d'`attendus`) pour les chantiers
  des autres ; sans droit d'achat non plus, `reception.fournisseur_nom` vaut `null`. Un numéro promis et déjà
  monté dans une camionnette n'est plus dans `attendus`.
- 409 `code=chantier_requis` (`gestes/rendre/` sans `installation`) : montrer `chantiers`, puis renvoyer le même corps avec `installation`.
- 409 sur `bons-commande-fournisseur/<id>/annuler/` : la commande vient d’être annulée par un autre geste (ou une réception vient d’entrer) — recharger la commande, le motif déjà enregistré reste.
- Une section interdite vaut `null` : dire la phrase du plan, jamais un zéro ni une carte vide.
- Droits : `stock_magasin` (code neuf ; Magasinier, Technicien responsable, Responsable, Administrateur, Directeur). Le Technicien ne l'a pas :
  il charge et rend SON chantier. Lire `droits` dans `aujourdhui/`, ne pas déduire d'un nom de rôle.
- Compter : `stock_magasin` ouvre une feuille et saisit dans tout lieu ; le Technicien, dans sa camionnette seulement :
  lire `peut_compter` par lieu dans `lieux/` (`droits.compter` d'`aujourdhui/` : vrai si au moins un lieu l'est). `…/appliquer/` et
  `…/terminer/` (qui applique les écarts restants) sont à l'administrateur : le Magasinier laisse la feuille en cours, le gérant la valide.
  Une quantité saisie vaut `compte` = true, sauf envoi de `compte` = false : une ligne non comptée ne corrige jamais le stock.
- `promis/`, `votre_chantier` : vrai seulement si le compte est le technicien responsable du chantier, ou s'il y sort (lui ou son équipe).
- `produits/` et `produits/<id>/`, bloc `fournisseur` : `{id, nom}` seul sans `achats_commander`, `achats_receptionner`, `achats_payer` ni
  `stock_modifier` (Technicien, commerciaux, Viewer) ; le bloc entier sinon (Magasinier : il réceptionne).
- `fournisseurs/` et `fournisseurs/<id>/`, même règle : sans l'un de ces quatre droits, `id`, `nom`, `type`, `statut`, `statut_validation`,
  `categorie`, `categorie_nom`, `is_archived`, `nb_produits`, `nb_bons_commande` seulement (clés facultatives au schéma pour le reste) ;
  `contacts-fournisseur/` et `documents-fournisseur/<id>/telecharger/` : 403 ; une pièce y perd `reference`, `note`, `filename`.
- `rib` d'un fournisseur ou d'un sous-traitant (`fournisseurs/`, bloc `fournisseur`, `sous-traitants/`, `tiers/`) : clé absente sans `achats_commander`
  ni `achats_payer` (donc absente pour le Magasinier) ; une pièce `rib_certifie` suit la même règle (`telecharger` : 403). Un `rib` vide envoyé
  par un compte qui ne le lit pas n'efface rien.
- Aucune de ces réponses ne porte de prix. `produits/<id>/rebuter/` (`valeur_perdue`), `mouvements-rebut/` (`valeur_perte`) et `produits/decoupes/`
  (`valeur_transferee`, `cout_unitaire`) : clé absente sans `prix_achat_voir`, rejeu compris.

## Rejeu (en-tête `Idempotency-Key`)

Même clé et même corps : un seul effet, même réponse. Lisent la clé, côté stock : `gestes/charger/`,
`gestes/rendre/`, `gestes/sortir/`, `gestes/preparer/`, `gestes/<id>/annuler/`, `mouvements/<id>/annuler/`,
`a-verifier/<id>/regler/`, `propositions/<id>/pas-cette-fois/`, `lieux/<id>/` (PATCH), `bons-commande-fournisseur/<id>/recevoir/` et
`confirmer-envoi/`, `produits/<id>/rebuter/`, `mouvements-rebut/`, `demarrage/import/`,
`demarrage/imports/<id>/annuler/`, `demarrage/etapes/<cle>/`, et la création d'un mouvement et d'un
transfert. Côté installations (lane terrain, commit `0b60d362a9`) : `demandes-achat/demander/`, les gestes des
sessions de comptage et de leurs lignes, et les gestes sur un article d'une promesse de chantier.
