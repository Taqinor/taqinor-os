# Lot 1 Ventes — critique du diff serveur

Portée : `git diff origin/main...HEAD -- backend/` (tête `06e827ad45`) et l'envoi
côté écran (`frontend/src/features/ventes/quote/hooks/usePersistanceDevis.js`).

Méthode : lecture du code seulement. Aucun test lancé, aucun serveur, aucune donnée
réelle. Les scénarios sont déduits du code, pas rejoués.

Sauf mention, les chemins sont sous `backend/django_core/apps/ventes/`.

## Verdict

| Changement | Verdict |
|---|---|
| 1. Note « à facturer » | fusionnable tel quel |
| 2. `client_email`, `signee_par_client` | fusionnable tel quel |
| 3. `force_etudes` | **pas encore** : une condition manque (constat A1). Le correctif « phase » n'est ni suffisant ni indispensable |

Correctif minimal du changement 3, dans `views/devis_edition.py::_remplacer_lignes` :
garder l'ancien forçage hors résidentiel, en ajoutant à `forcer` la condition
« `(devis.mode_installation or 'residentiel').strip().lower() != 'residentiel'` ».
Elle couvre A1 et A2, et rend `_etude_lit_les_prix` inutile. Aucune empreinte
enregistrée ne change. Le gain de temps reste acquis en résidentiel seulement.

## Ce qui atténue tous les cas « le lead a changé »

L'auteur ne cite pas ce mécanisme, qui change la gravité des cas.

- `serializers.py::DevisSerializer.get_lead_valeurs_modifiees` compare le lead à
  l'estampille du devis. `BandeauDeriveLead.jsx` affiche les champs changés dans
  l'éditeur et dans le panneau devis du lead.
- « Reprendre les valeurs du lead » passe par `domain/pipeline.py`, avec
  `force_etudes=True`.
- « Garder les valeurs du devis » (`views/devis_cycle.py::acquitter_derive`) promet des
  « études octet-identiques ». Sur `main`, l'enregistrement suivant les réécrivait
  quand même avec le lead. Le diff respecte mieux cette promesse.
- Le bandeau ne voit que `crm/fiche_selectors.py::LEAD_PROVENANCE_FIELDS` (et `_PRO`),
  et seulement sur un devis qui porte une estampille.

Les constats graves sont donc ceux que le bandeau ne voit pas.

## A. Chiffres périmés

### A1 — S2 (S1 si le devis part) — C&I sans batterie : consommation corrigée au lead. Non listé par l'auteur

Scénario :
1. Devis commercial ou industriel sans option batterie, lignes retouchées à l'écran.
   Sa consommation vient du relevé mensuel du lead (`releve_conso`).
2. La commerciale corrige ce relevé sur la fiche.
3. Elle rouvre le devis et clique « Enregistrer » sans rien changer.

Avant : étude forcée, donc nouveau bilan. Maintenant : ancien bilan, et aucun avertissement.

Preuves :
- `domain/etude_ci.py::_empreinte` contient les entrées du devis, le kWc, les onduleurs
  et la version. Rien du lead.
- `domain/etude_ci.py::CHEMINS_LEAD` lit le relevé dans la feuille `releve_kwh`, absente
  de `FEUILLES` : elle n'est donc jamais recopiée au devis. Le commentaire de
  `CLES_ENTREES_PERSISTEES` dit « le rafraîchisseur relit le lead ».
- `domain/etude_ci.py::rafraichir_etude_ci_devis` : sans `force` et à empreinte égale,
  il rend le bloc existant.
- `releve_conso`, `puissance_max_appelee_kva`, `charge_moyenne_pct` et
  `secteur_industriel` sont lus par le moteur et absents de la liste du bandeau.
- `domain/envoi.py` ne recalcule pas l'étude C&I avant l'envoi.

Ce que voit le client : `economie_ci` est assemblé à la lecture à partir du bilan
enregistré (`economie_ci.py`, CIQ210), puis servi au PDF par `quote_engine/builder.py`.
L'économie et le retour reposent donc sur l'ancienne consommation.

Limites :
- Le kWh mensuel et la facture d'hiver ont le même défaut, mais le bandeau les signale.
- Un brouillon non retouché est réaligné par la chaîne de conception.
- La tension et les horaires sont recopiés au devis : leur comportement ne change guère.

Fréquence : faible, limitée au C&I.

### A2 — S3 — Pompage : mesures de la visite technique. Non listé

Scénario : devis agricole déjà calculé. Une visite relève ensuite le niveau dynamique, la
hauteur de refoulement ou la conduite. Un enregistrement sans changement garde
l'ancienne hauteur (HMT) et l'ancien volume d'eau.

Preuves :
- `domain/pompage.py::_couche_visite` et `MESURES_VISITE` lisent ces mesures.
- `domain/pompage.py::_empreinte` ne porte que `'lead': lead_id`, pas ces valeurs.
- Ces mesures sont absentes du bandeau. `hmt_m` et `m3_jour` sont imprimés par
  `quote_engine/agricole/pages.py`.

Les colonnes de pompage du lead sont en grande partie couvertes :
`useChargeurEdition.js` les repose dans les champs vides à la réouverture, puis
l'enregistrement les écrit au devis, ce qui change l'empreinte.

Limite : je n'ai pas vérifié qu'un autre geste de fin de visite ne recalcule pas déjà le devis.

### A3 — S3 — Phase du lead (listé) : réel, mais signalé

Scénario : résidentiel retouché, `raccordement` passé de mono à triphasé, puis
enregistrement sans changement. Le tableau des tailles reste chiffré en monophasé.

- `conception/etudes_lignes.py::_arguments_du_balayage` passe `phase` au balayage.
  `domain/entrees.py::empreinte_entrees` ne la contient pas.
- Le client peut le voir sur les cartes de tailles et le balayage de stockage de la page
  publique (`public_views.py`, `offres_tailles.py`). Le PDF est en partie gardé
  (`_optimum_decrit_ce_devis`).
- `raccordement` est dans la liste du bandeau : l'écart est affiché, avec le geste qui recalcule.
- Les lignes du devis (onduleur mono) ne suivaient pas non plus sur `main` : seul le
  bouton « Reprendre » les corrige.

**Ne pas ajouter la phase à `empreinte_entrees`.** Cette empreinte est aussi lue par :
- l'étude horaire (`domain/etudes.py::_bloc_horaire_deja_a_jour`), qui n'utilise pas la phase ;
- les profils comparatifs (`profils_comparatifs.py::_empreinte_profils`) ;
- l'écrêtage (`domain/ecretage_onduleur.py::_entrees_du_bloc`) ;
- la conception du lead (`conception/entrees.py`), qui ajoute déjà `raccordement` elle-même.

Toutes les études résidentielles enregistrées deviendraient périmées d'un coup, et
`ecretage_onduleur.py::bloc_frais` cesserait de servir l'écrêtage des brouillons
jusqu'au recalcul.

Si on veut le corriger : écrire la phase dans le seul bloc `dimensionnement`, et ne
recalculer que si elle est présente et différente.

### A4 — S3 — Prix catalogue et réglages société (listé) : réel, sans avertissement

Scénario : le prix d'une batterie change au catalogue, puis enregistrement sans
changement. Le tableau des tailles garde les retours calculés aux anciens prix.

- Les prix du devis lui-même ne sont pas touchés : seules les tailles comparées le sont.
- Sur `main`, la mise à jour dépendait déjà d'un enregistrement, jamais de l'envoi. Un
  devis non rouvert avait le même défaut.
- Non bloquant. Un bouton « recalculer » serait plus clair qu'un recalcul caché.

### A5 — S4 — Autres cas

- **Gamme** : `gamme_nom` entre dans le balayage et pas dans l'empreinte. Elle s'écrit
  par son propre geste ; un enregistrement ne rattrape plus un tableau périmé.
- **Rafraîchissement échoué** (listé) : en grande partie faux. L'empreinte n'est posée
  qu'en cas de succès, et l'étude horaire compare aussi le kWc et la batterie. Le prochain
  enregistrement recalcule donc. Doute restant : un calcul fait avec PVGIS hors ligne.
- **`_passer_aux_regles_2710`** (listé) : réel, et plutôt une amélioration. Un devis C&I
  ne change plus de règles sur un simple « Enregistrer ». Le correctif proposé en tête
  rétablit l'ancien comportement : à savoir avant de choisir.

### Vérifié et sain

- **Les 12 rôles exclus** : aucun moteur d'étude ne les lit. Le câble DC reste compté.
  La conception électrique a sa propre empreinte.
- **Prix des lignes** : seule l'option C&I avec batterie les lit, et elle est toujours recalculée.
- **Comparaison des lignes** : produit, quantité, variante, option, groupe, ordre et
  grandeurs du libellé sont comparés, sur les lignes relues en base.
- **Comparaison de `etude_params`** : l'ordre des clés est sans effet, `1800` égale
  `1800.0`, une clé absente égale `null`. `"1800"` diffère de `1800` : un recalcul de
  trop, sans danger.
- **Photo « avant »** : copie profonde prise avant toute écriture.
- **PATCH de l'en-tête** : chemin inchangé.
- **Tests** : aucun affaibli. Aucun ne couvre un lead modifié.

## B. Isolation et exposition

Aucun constat.

- `client_email` : lecture seule, sur un queryset filtré par société.
- Les sérialiseurs `PublicDevisSerializer` (`publicapi`) et `ProjetDevisSerializer`
  (`installations`) sont indépendants : l'e-mail n'y apparaît pas.
- Un compte portail ne lit que ses propres devis, donc au plus sa propre adresse.
- Rôles : d'après `core/rbac_matrix.py`, les rôles standards qui lisent les devis sont
  ceux qui lisent les leads, et la liste des clients leur est ouverte.
- `signee_par_client` est un booléen : ni IP ni navigateur ne sortent.
- Non vérifié : que chaque voie de signature client (lien, portail, avenant) enregistre
  bien l'IP ou le navigateur.

## C. Note « à facturer »

Aucun constat bloquant.

- `date_acceptation` vide : `selectors_facturation.py::devis_a_facturer` exclut déjà ces
  devis. Pas de régression.
- Fuseau : comparaison en heure de Casablanca, cohérente avec la date.
- Nouvelle acceptation : une nouvelle entrée « Acceptation » rouvre le droit à une note.
  Le rappel n'arrive qu'après au moins 7 jours : le même jour n'est pas un problème.
- Lecteurs : aucun autre code de ventes, crm, reporting ou notifications ne compte ces notes.
- S4, non démontré : une nouvelle acceptation par une voie qui n'écrirait pas
  « Acceptation » resterait sans note.

## D. Devis envoyés ou acceptés

Aucun constat. Le rendu n'est pas modifié. Un envoyé enregistré sans changement n'a plus
ses études réécrites : c'est plus sûr qu'avant. Revers : A1 à A4 valent aussi pour un
envoyé que l'on corrige.

## Non couvert

- Aucun scénario exécuté, aucun PDF rendu, aucun temps mesuré.
- Nombre réel de devis C&I ou agricoles concernés en production.
- Calcul PVGIS hors ligne enregistré comme frais.

## OPTIONNEL

- `client_email` part aussi sur chaque ligne de la liste (`DevisListeSerializer`) ; à
  retirer si seul le détail s'en sert.
- Un rôle sur mesure avec `ventes_voir`, mais sans `crm_voir`, `sav_voir` ni
  `installation_voir`, voit désormais l'e-mail du client.
- Ajouter `releve_conso`, `puissance_max_appelee_kva`, `charge_moyenne_pct` et
  `secteur_industriel` à la liste du bandeau.
- Ajouter un test : relevé du lead modifié, puis enregistrement sans changement d'un
  devis C&I sans batterie.
