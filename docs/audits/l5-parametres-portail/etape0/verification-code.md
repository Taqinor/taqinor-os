# Vérification dans le code : 5 constats d'écran (L5 Paramètres, Documents, Portail)

Lecture seule. Aucun serveur, aucune base, aucune commande git, aucun fichier produit modifié.
Chemins Python relatifs à `backend/django_core/`, chemins front relatifs à `frontend/src/`.

| # | Constat | Verdict | Touche un client ou des données réelles ? |
|---|---------|---------|-------------------------------------------|
| 1 | `{marque}`, `{prenom}`… bruts | Aperçu : CONFIRMÉ. Messages clients : RÉFUTÉ | Non, écran de réglage seulement |
| 2 | Lien de dépôt sans fin | CONFIRMÉ | Oui, écriture publique dans la GED |
| 3 | Corbeille en un clic, sans retour pour le commercial | CONFIRMÉ à l'écran ; « restauration réservée à d'autres » RÉFUTÉ côté API | Oui, mais réversible |
| 4 | Facture en GED supprimable définitivement | CONFIRMÉ ; le PDF de facturation n'en dépend PAS | Oui, la copie GED et son historique |
| 5 | Devis 2 options : un seul montant au portail | CONFIRMÉ (le plus élevé en résidentiel seulement) | Oui, vu par le client |

## 1. Aperçu « Messages & relances » avec accolades

**L'aperçu est calculé dans le navigateur, sans appel serveur.**
- `pages/parametres/MessagesSection.jsx:9-15` : `SAMPLE` ne connaît que `civilite, nom, reference, lien, n` ; toute autre variable reste telle quelle (`(k in SAMPLE ? SAMPLE[k] : m)`). Même liste dans l'aide, `:96-102`.

**Les vrais envois remplissent les variables.**
- Devis et facture : `apps/ventes/utils/whatsapp.py` : `render_message_template` (:18), `build_devis_whatsapp` (:113, dont `marque`), facture (:227-263).
- Relance de devis : `apps/ventes/views/devis_envoi.py:182-190`.
- Cadence de suivi, dont le message d'identité : `apps/crm/cadence_messages.py:911-1019` remplit `prenom, conseiller, marque, mois_dossier`, etc. Une phrase dont la variable manque est retirée (:1014-1019), pas envoyée avec des accolades.
- Relances de facture : `apps/facturation/recouvrement.py:93-126` retire toute accolade restante.
- L'enregistrement d'un modèle refuse une variable inconnue : `apps/parametres/views_messages.py:204-216`.

**Exécuté** (script hors dépôt, sans base, managers simulés) : 74 clés de modèles ; aucun texte livré (FR et darija) n'utilise une variable absente de la liste du moteur correspondant ; les rendus devis, facture et relances sortent sans accolades. La fonction de rendu de la cadence n'a pas été exécutée (lecture du code).

**Reste** : le défaut est réel pour la personne qui règle les messages (aperçu trompeur), pas pour le client.

## 2. « Lien de dépôt »

- Modèle : `apps/ged/models.py:2585-2660`. `expires_at` facultatif sans valeur par défaut (:2612-2613) ; `quota_fichiers` et `quota_octets` nuls = illimité (:2614-2618) ; `actif=True` (:2623).
- Service : `apps/ged/services.py:5023-5034`, aucun défaut ajouté.
- Écran : `features/ged/GedNavigator.jsx:96-111` n'envoie que `{ folder }`, sans question, puis copie l'adresse.
- Dépôt public : `apps/ged/views.py:4841-4906`, sans connexion. Limites existantes : 10 Mo par fichier et PDF/PNG/JPEG/WebP contrôlés sur le contenu (`apps/records/storage.py:58-86`), 30 requêtes par minute par IP et jeton (`erp_agentique/settings/base.py:754`), quota de stockage de la société (0 = illimité, `services.py:5006-5013`). Aucune limite de nombre total ni de durée par défaut.
- Révocation : l'API existe (`views.py:3752-3799`, liste, `revoquer`, DELETE, bornée à la société). **Aucun écran ne l'utilise** : `api/gedApi.js:516-517` définit `getDepotsPublics` (jamais appelé) et la création ; rien pour révoquer.
- Portée : toute personne ayant l'adresse peut déposer des fichiers dans le dossier, indéfiniment. Elle ne peut pas lire le contenu par ce lien (lecture du code).

## 3. Corbeille en un clic

- Écran : bouton visible avec `ged_gerer` (`GedNavigator.jsx:75`, `:655-660`) ; appel direct, message « Document mis en corbeille. », ni confirmation ni « Annuler » (`:288-293`).
- La page `/ged/corbeille` est réservée aux paliers `responsable` et `admin` (`features/ged/module.config.jsx:55`, `:78`, `:107`). Le rôle Commercial est au palier `normal` : `COMMERCIAL_PERMISSIONS` n'a pas `users_voir` (`apps/roles/permissions_registre.py:1116-1180`).
- API : `mettre_en_corbeille`, `destroy` et `restaurer_corbeille` demandent **le même droit**, `ged_gerer`, plus l'accès « écriture » au document (`apps/ged/views.py:450-505`, `:1481`, `:1501`). Le commercial l'a (`permissions_registre.py:1137`). Le serveur ne réserve donc pas la restauration à d'autres ; seul l'écran la lui ferme.
- La mise en corbeille est réversible (`apps/ged/services.py:2486-2536`).
- Non exécuté : un test Django (client Commercial : mettre en corbeille puis `restaurer-corbeille`, 200 attendu) trancherait à l'exécution.

## 4. Facture dans la bibliothèque

**Les deux affirmations sont exactes, avec des conditions.**
- `apps/ged/models.py:706-720` : `Document.delete` ne refuse que l'archivage légal et la rétention (legal hold) ; même garde en cascade (`apps/ged/receivers.py:46`).
- La suppression définitive n'est pas en un clic : corbeille d'abord (`services.py:2539-2561`), puis `purger` réservé à `ged_gouvernance`, direction (`views.py:124`, `:1528` ; `permissions_registre.py:857`), avec confirmation à l'écran (`features/ged/advanced/CorbeillePage.jsx:111-120`). Les fichiers propres au document sont alors effacés.
- La copie routée n'est ni archivée légalement ni mise sous rétention par le routage (`services.py:6630-6700`). Des règles de dossier configurées par la société n'ont pas été examinées.
- Purge automatique après 30 jours : coupée par défaut (`GED_PURGE_AUTO_APPLY=0`, `settings/base.py:1800-1801`). Valeur de production non lue.
- Dossier ou armoire contenant un document : suppression refusée en 409 (`views.py`, `CabinetViewSet.destroy` et `FolderViewSet.destroy`).
- Pièces jointes : `apps/records/views.py:1309-1319`, effacement immédiat sauf chantier/intervention. **Mais** réservé à l'administrateur (`:1198-1199`), avec confirmation à l'écran (`components/AttachmentsPanel.jsx:105-108`, `:195`). Le fichier physique est conservé si une autre ligne le référence (`apps/records/storage.py:291-313`).

**Le PDF de la facture ne dépend pas de la copie GED.**
- Il est stocké dans un autre bucket (`erp-pdf`, clé `facture.fichier_pdf`, `apps/ventes/utils/pdf.py:538-539`) ; le routage crée sa propre clé dans `erp-uploads`.
- Le téléchargement lit ce bucket et re-rend depuis la base si les données ont changé (`apps/facturation/views/facture_documents.py:46-83`, `pdf.py:939-979`).
- À noter : la clé de facturation est écrasée à chaque nouveau rendu, alors que la GED garde des versions. Purger la copie fait perdre ces anciens rendus. Elle n'est pas redéposée tant que les données de la facture ne changent pas (`pdf.py:570`). Le versionnage du bucket n'a pas été vérifié.

## 5. Devis à deux options au portail

- Le sérialiseur `apps/portail/serializers.py:402-420` ne sert qu'au schéma. La valeur vient de `apps/ventes/selectors_portail.py:76` : `'total_ttc': str(d.total_ttc)`, un seul montant, pour la liste et le détail (`apps/portail/views_client.py:542-569`).
- `Devis.total_ttc` = total de l'option « effective » (`apps/ventes/models.py:540-618`, `apps/ventes/utils/options.py:359-429`) :
  - option acceptée si le devis est accepté ;
  - sinon le scénario mono déclaré s'il y en a un ;
  - sinon résidentiel = **avec batterie** ; commercial et industriel = **sans batterie**.
- **Exécuté** (fonction `option_effective`, devis factices, prédicat « deux options » forcé) : résidentiel → `avec_batterie` ; commercial → `sans_batterie` ; industriel → `sans_batterie` ; résidentiel accepté « sans » → `sans_batterie`.
- L'écran affiche « Total TTC : » avec ce seul montant, sans mention des deux options (`features/portail/client/PortailClientDevis.jsx:189-190`). Les options n'apparaissent que dans la fenêtre d'acceptation, sans montants (`:231-243`, `selectors_portail.py:213-226`), et seulement si le devis est acceptable. Le PDF ouvert du portail montre les deux (constat d'écran PP-E0-11, non revérifié ici).
- La liste ERP montre les deux montants (`pages/ventes/devisList/DevisRow.jsx:413-432`).
- Le montant affiché n'est pas faux (c'est le total d'une option réelle), il est incomplet. Le même champ part dans les autres sorties du sélecteur portail (export des données, `views_client.py:361`).

## Non couvert
- Aucun écran rejoué, aucune base, aucun réglage de production lu.
- Points 2, 3 et 4 : établis par lecture du code uniquement.

## Remarques facultatives (hors des 5 constats)
- Dépôt public et routage GED appellent `store_attachment` sans `company=` : clé de stockage non préfixée par société (aucune fuite constatée).
- `apps/crm/models_cadence.py` (`MessageTemplate.render`) ne remplace que `prenom, ville, lien, lien_rdv` pour l'aperçu CRM ; non vérifié comme chemin d'envoi.
