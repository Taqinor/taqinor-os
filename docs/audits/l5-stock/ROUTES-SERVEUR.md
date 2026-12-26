# Stock L5 — routes et champs du serveur que les écrans appellent (26/12/2026)

La forme exacte (corps, réponse, refus) est dans l'échantillon cité : l'écran et son test l'importent, jamais un mock inventé.
« Construit » = servi sur `main` ; « lot 1 » = en construction, la forme ci-dessous est fixée. Échantillons sous
`backend/django_core/apps/stock/contract_samples/`, sauf le comptage (`backend/django_core/apps/installations/contract_samples/`).
Préfixe : `/api/django/stock/`.

| Écran | Route | Échantillon | Tâche | État |
|---|---|---|---|---|
| Main, TelAccueil, TelAccueilTech | `GET aujourdhui/` | `aujourdhui_stock.json` | ASTK287 | lot 1 |
| Mouvements (panneau), TelCharger | `POST gestes/charger/`, `GET gestes/`, `GET gestes/<id>/` | `gestes_stock.json` | ASTK273 | lot 1 |
| Mouvements (panneau), TelCharger : la liste d'un chantier et « prêt » | `GET gestes/a-charger/?installation=`, `POST gestes/preparer/` | `a_charger.json` | ASTK273 | lot 1 |
| TelRendre | `POST gestes/rendre/`, `GET gestes/bilan/?installation=`, `GET gestes/a-rendre/` | `gestes_stock.json` | ASTK274 | lot 1 |
| tous, « Enregistré · Annuler » | `POST gestes/<id>/annuler/`, `POST mouvements/<id>/annuler/` | `gestes_stock.json` | ASTK278 | lot 1 |
| Main, « À vérifier » | `GET a-verifier/`, `POST a-verifier/<id>/regler/` | `points_a_verifier.json` | ASTK275 | lot 1 |
| Mouvements | `GET journal/` | `journal_stock.json` | ASTK286 | lot 1 |
| Produits, Fiche, TelProduit | `GET produits/` (filtre `etat`, tri `disponible`), `GET produits/compteurs/`, `GET produits/<id>/promis/` | `promis_et_compteurs.json` | ASTK271, 272, 288 | lot 1 |
| Mouvements, « Sortir » | `POST mouvements/` avec `installation`, `emplacement_source`, `accepter_depassement` | `sortie_pour_un_chantier.json` | ASTK275, 277 | lot 1 |
| Inventaire, TelComptage | `GET lieux/`, `PATCH lieux/<id>/` ; `/api/django/installations/sessions-comptage/`, `…/comptage-lignes/<id>/`, `…/appliquer/` | `lieux_stock.json`, `comptage_par_lieu.json` | ASTK279, 280, 281 | lot 1 |
| Achats | `POST bons-commande-fournisseur/<id>/whatsapp/` avec `marquer: false`, puis `…/confirmer-envoi/` | `envoi_fournisseur.json` | ASTK285 | lot 1 |
| Reception, TelReception | `POST receptions-fournisseur/<id>/confirmer/`, clé neuve `trop_recu` | `envoi_fournisseur.json` | ASTK284 | lot 1 |
| Numero, TelNumero | frise d'un numéro | à écrire | ASTK294 | lot 2 |
| Demarrage | avancement et annulation d'import | à écrire | ASTK297 | lot 2 |
| Reception, abîmés et photos | champs neufs de la réception | à écrire | ASTK291 | lot 2 |

## Les quatre mots
- **En stock** = `quantite_stock` ; **Promis** = `quantite_reservee` ; **En route** = `quantite_en_route` (commandes ENVOYÉES seulement) ;
  **Disponible** = `quantite_disponible` = En stock − Promis − mis de côté (`quantite_mise_de_cote`). L'écran n'en recalcule aucun.
- Le brouillon est à part : `quantite_en_brouillon`. La quantité proposée le retire encore, pour ne pas commander deux fois.

## Règles à respecter à l'écran
- Tout geste d'écriture envoie l'en-tête `Idempotency-Key` ; la MÊME clé sert au rejeu d'un envoi gardé sur le téléphone.
- 409 `code=depassement` : montrer les phrases `lignes[].message`, puis renvoyer le même corps avec `accepter_depassement: true`.
- Une section interdite vaut `null` : dire la phrase du plan, jamais un zéro ni une carte vide.
- Droits : `stock_magasin` (code neuf ; Magasinier, Technicien responsable, Responsable, Administrateur, Directeur). Le Technicien ne l'a pas :
  il charge et rend SON chantier. Lire `droits` dans `aujourdhui/`, ne pas déduire d'un nom de rôle.
- Aucune de ces réponses ne porte de prix.
