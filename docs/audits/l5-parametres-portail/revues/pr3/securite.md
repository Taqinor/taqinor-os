# PR 3 (L5 Paramètres et Portail) : critique sécurité

Dépôt lu : `C:\dev\taqinor-os\.claude\worktrees\l5pp-pr3`, HEAD `2bfd14ea80`, comparé à `origin/main` (base `f719622de6`).
Méthode : lecture du diff et du code appelé. Aucun test lancé, aucune base ouverte : tout constat ci-dessous est établi par lecture, sauf mention.

## Verdict

Aucun défaut ne bloque le merge. Un point est à corriger avant le merge de préférence (S1), car il se corrige dans des migrations pas encore livrées. Cinq autres peuvent attendre.
Aucune fuite entre sociétés, aucun prix d'achat visible d'un client, aucun test affaibli parmi les lignes retirées relues.

## Constats

### S1. À corriger vite : quatre colonnes obligatoires sans valeur par défaut EN BASE
- Où : `apps/records/migrations/0015*.py` (`is_deleted`) ; `apps/notifications/migrations/0081_notification_au_resume.py:16` (`au_resume`), `0082_ligne_de_cloche.py:30` et `:35` (`objet`, `phrase`), `0085_notification_dossier.py:19` (`dossier`).
- Cause : `default=` sans `db_default=`. Django retire le défaut SQL aussitôt la colonne ajoutée (`django/db/backends/base/schema.py::add_field`, bloc « Drop the default if we need to », lu en 5.2.17 ; le produit est en 5.2.19). L'ancien code, qui ignore ces colonnes, fait alors un INSERT refusé (NOT NULL).
- Scénario 1, à chaque deploy : `scripts/auto-deploy.sh` migre (l. 291) AVANT de servir le code neuf (l. 337). Dans l'intervalle, toute pièce jointe envoyée échoue, et toute notification est perdue sans bruit (`apps/notifications/services.py::notify` avale l'erreur et la journalise, l. 740-747).
- Scénario 2, plus grave : le contrôle de santé échoue, le script revient à l'ancien code sans toucher au schéma (bloc ADCG5). Pièces jointes et notifications restent alors en panne jusqu'au prochain deploy réussi. C'est contraire à la règle d'or de `docs/online-migrations.md` (« un rollback de CODE doit toujours pouvoir se faire sans toucher au schéma »).
- Correction : ajouter `db_default=False` ou `db_default=""` à ces champs, dans le modèle et la migration. Précédent exact : `apps/crm/migrations/0167_fiche_exemple.py`.
- Non exécuté : pas de PostgreSQL disponible ici (`connection refused`).

### S2. Peut attendre : « Mes appareils » incomplet pour un compte qui change de société
- Où : `authentication/appareils.py::MesAppareilsView` et `authentication/views.py::SessionListView` (l. 2054), `SessionRevokeView` (l. 2076), `_record_session` (l. 235), `SwitchCompanyView` (l. 696).
- Scénario : un compte rattaché à deux sociétés bascule de A vers B. La séance neuve est enregistrée avec A (la société active au moment de l'appel), la page filtre sur B. L'appareil courant n'apparaît plus, ni les séances ouvertes sous A ; les fermer répond 404. Un téléphone perdu peut donc rester invisible. Le commentaire promet pourtant que l'appareil courant est « toujours montré » (D-PP-18).
- Correction : pour ces deux vues, filtrer sur le seul utilisateur. La séance lui appartient déjà, aucune donnée d'une autre personne n'est exposée.

### S3. Peut attendre : la protection des pièces comptables (DT-07) s'efface par un PATCH
- Où : `apps/ged/serializers.py::DocumentSerializer.validate_custom_data`, `apps/customfields/serializers.py::validate_custom_data` (l. 444-507), `apps/ged/pieces_comptables.py::nature`.
- Scénario : `PATCH /ged/documents/<id>/ {"custom_data": {}}` par un compte `ged_gerer`. Le dictionnaire est remplacé et réduit aux champs personnalisés connus : `routage_source` et `type` disparaissent. `services` (routage) ne pose pas de `DocumentLien` : `nature()` rend alors vide. La facture part ensuite à la purge automatique, ou une version s'efface, sans le refus 409 ni la trace exigés par D-PP-14.
- Portée : appel direct de l'API seulement, aucun écran n'envoie `custom_data`. La purge manuelle demande en plus `ged_gouvernance`.
- Correction : au PATCH, conserver les clés système déjà présentes (`routage_*`, `type*`, `categorie`) et n'écraser que les champs personnalisés.

### S4. Peut attendre (loi 09-08) : un nom reste dans la corbeille après anonymisation
- Où : `apps/records/corbeille_pieces.py::retirer` (l. 45) écrit `… · {fiche}`, or `Lead.__str__` contient nom et prénom ; `apps/trash/services.py::caviarder_lead_anonymise` (l. 68) ne nettoie que les entrées `crm.lead`.
- Scénario : pièce retirée d'un lead, puis lead anonymisé. L'entrée de la pièce garde le nom dans la corbeille commune, 30 jours au plus ; le `DeletionRecord` de la pièce n'est pas nettoyé non plus.
- Correction : libellé sans nom (« Pièce jointe d'un prospect »), ou nettoyer aussi les entrées des pièces de ce lead.

### S5. Peut attendre : « Demande envoyée. » alors que personne n'est prévenu, ou pour rien
- Où : `apps/installations/demande_lien.py::demander_nouveau_lien` et `_lien_mort` (l. 45).
- a) Le bureau a refait le lien ; le client rouvre l'ANCIEN message et appuie. L'ancien jeton n'existe plus : aucune tâche, mais la page confirme. La réponse identique est voulue par PT-18 ; c'est le mot « envoyée » qui trompe.
- b) Intervention annulée : la tâche demande au bureau de générer un lien, geste que le serveur refuse en 409.
- Correction : a) phrase conditionnelle (« Si ce lien correspond à un dossier, la personne qui vous suit est prévenue ») ; b) autre note de tâche quand c'est annulé.

### S6. Peut attendre : fichiers de test livrés dans le produit
- Où : `backend/django_core/compta/portail_docs/` : `facture.pdf`, `facture.txt`, `facture_9rpRnNJ.pdf`, `facture_SP5Wx0r.pdf`, `plan.txt`, ajoutés par `161bb84f4f` (PT-06). Contenu factice, aucune donnée de client.
- Correction : les retirer du dépôt, et faire écrire ces tests dans un dossier temporaire.

## Vérifié sans défaut

| Sujet | Verdict | Preuve |
|---|---|---|
| Séances : voir ou fermer celles d'un autre | ok | filtre `user=request.user`, même 404 pour inconnu et étranger, `jti` jamais rendu |
| Lien de suivi et `nouveau-lien` | ok | jeton `token_urlsafe(32)`, 5 par minute, rien lu du corps, une tâche ouverte par chantier sous verrou, jetons masqués dans les journaux (`public_urls.py::CHEMINS_SENSIBLES`, `nginx.conf`) ; monté sous `/api/django/public/` |
| Lien de suivi ouvert jusqu'au dossier complet (D-PP-9) | ok | `lien_suivi.py` |
| Liens GED, 30 jours (D-PP-12) | ok | `liens.py::fin_de_lien` ; date montrée et modifiable (`LienPublic.jsx`) |
| Invitation portail | ok | 60 par heure, 404 unique, aucune écriture à la vérification ; renvoi réservé à l'administrateur, dans sa société |
| `core/rbac_inventory.py` | ok | inchangé ; les routes neuves portent le segment `public` |
| DT-06 | ok | `restaurer-corbeille` : `ged_gerer` et niveau ACL écriture, même palier que la mise à la corbeille |
| DT-09, DT-10, D-PP-15 | ok | `armoires.py`, `LectureDuModule`, `folders_visibles` |
| DT-07, D-PP-14 (hors S3) | ok | purge et version passent par `passe_outre.franchir` ; journal écrit |
| DT-08 (hors S4) | ok | la restauration ferme l'entrée de corbeille : la purge ne supprime pas le fichier d'une pièce rendue |
| Notifications, D-PP-16 et 17 | ok | stock bas : rôle stock en cloche ; alertes visiteurs : `avec_direction` ajoute toujours la direction (`crm/visites.py:743`) et elles sonnent tout de suite |
| Paramètres | ok | purge du journal et import resserrés ; import tout ou rien ; secrets masqués |
| ATCH64, jeton Tâches | ok | refusé si créé avant `password_changed_at` |
| Conflits `Header.jsx`, `router/index.jsx` | ok | « Mes appareils » pour tous, Paramètres et Utilisateurs gardés par rôle ; `/mon-compte` et `/mes-appareils` présents |
| Migrations | partiel | 0080 à 0085 et records 0015 : additives, aucune donnée touchée ; voir S1 |
| Tests retirés | ok | aucun fichier supprimé ; lignes retirées du backend relues, réécrites selon NT-06, NT-08, PT-15 ; partage GED (mot de passe, lien expiré) repris dans `PublicDepotPage.test.jsx` |
| PT-18, lien de paiement | non-fait | déclaré « non fait » dans le rapport de lot |

## À savoir (décision, pas défaut)

D-PP-7 appliquée à la lettre : un nouveau lead sans responsable, dans une société dont le seul manager est le Directeur, n'apparaît que dans le résumé de 7 h 30.

## Non couvert

- Aucun test lancé, aucun essai en direct, aucune requête réelle aux routes publiques.
- Tests frontend : lignes retirées parcourues, réécritures non comparées une à une (Tâches, Paramètres).
- Le rapport de lot fait seul foi pour le lien de paiement (code hors du diff).

## OPTIONAL

- L'API accepte `expires_at: null` en modification (`PartageGedSerializer`, `DepotPublicSerializer`) : lien sans fin possible hors écran ; les liens anciens sans date le restent.
- Jetons GED non déclarés à `core.chemins_sensibles` (antérieur à la PR).
- `recover_owner` change le mot de passe sans poser `password_changed_at` : les jetons Tâches survivraient.
- Un compte qui coupe le résumé ne voit plus ses lignes déjà mises en attente.
