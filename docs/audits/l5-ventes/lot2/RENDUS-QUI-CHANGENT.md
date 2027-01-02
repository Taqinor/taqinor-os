# L5 ventes lot 2 — ce qui change dans le rendu d'un devis déjà envoyé

Règle du lot : aucune migration de données, aucune commande de réparation, aucun devis stocké réécrit par ce lot. Ce fichier dit ce qu'un client peut voir changer APRÈS la fusion et le deploy, et à quelle condition exacte.

## 1. Le seul rendu qui change : la capacité de la batterie d'un devis C&I (ADNV30, ADNV32, ADNV39)

**Pourquoi** : décision fondateur du 04/12/2026 — la capacité montrée au client est la NOMINALE (`docs/claude-memory/page-client-batteries-0412.md`). Le PDF C&I imprimait la capacité utile.

**Condition exacte, les quatre à la fois** :
1. devis commercial ou industriel avec l'option « avec batterie » (ou la case « départ à une batterie ») ;
2. la fiche catalogue de CHAQUE batterie du devis publie sa capacité nominale (`bat_kwh_nominal`) — une seule fiche muette : texte d'hier ;
3. l'étude rangée du devis porte la clé `capacite_nominale_kwh` ;
4. cette clé n'arrive que par un GESTE D'ÉCRITURE qui rafraîchit l'étude — jamais par l'ouverture du PDF ou de la page client.

| Rendu | Avant | Après |
|---|---|---|
| Phrase de l'option (PDF commercial et industriel, page publique) | « Batterie de 41,5 kWh utiles : … » | « Batterie de 46,1 kWh : … » |
| Carte de la page finance à deux options (PDF industriel) | « batterie de 41,5 kWh utiles » | « batterie de 46,1 kWh » |
| Départ à une batterie, case cochée (PDF, page publique) | « 1 batterie de 4,6 kWh utiles » | « 1 batterie de 5,12 kWh » |

En anglais « usable » disparaît, en arabe « مفيدة ». Seuls des kilowattheures affichés changent : **aucun montant en dirhams**, aucune économie, aucun retour sur investissement (les calculs lisent toujours la capacité utile — vérifié par la critique, puis par comparaison avec `main`, voir `ETAT.md`).

**À ne pas confondre** : ré-enregistrer un devis envoyé peut, sur `main` comme avec ce lot, recalculer toute son étude quand son empreinte rangée ne correspond plus ; l'économie suit alors le catalogue du jour et peut bouger un peu. Ce lot n'y ajoute ni n'y retire rien.

**Devis envoyé AVANT ce lot et jamais ré-enregistré** : rendu inchangé (« kWh utiles »), testé (`test_quote_engine_amot36_pages_ci.py::CapaciteNominaleClientTests::test_sans_nominal_le_texte_d_hier`).

**Devis envoyé avant ce lot, puis touché** : au premier geste d'écriture qui rafraîchit l'étude, la seule clé `capacite_nominale_kwh` est ajoutée à l'étude rangée (quand l'empreinte est égale : rien d'autre n'est recalculé ni réécrit — testé : `test_ciq206_flux_ci.py::DepartUneBatterieRemiseTests::test_devis_existant_a_empreinte_egale_recoit_la_cle` ; `updated_at` avance une fois). À partir de là son PDF et sa page publique impriment la nominale. Gestes concernés :
- vendeur : enregistrer les lignes (`replace-lines`), modifier le devis quand une entrée de l'étude change, ajouter / modifier / supprimer une ligne, `etude-params` quand une entrée du moteur ou la case « une batterie » change, forçages, appliquer une taille d'offre, resynchroniser la pose ;
- client : activer une ligne optionnelle sur la page publique.

**Statuts** : brouillon et ENVOYÉ sont touchés par ces gestes. Accepté, refusé, expiré : fermés, sauf passe-outre du Directeur (le geste poserait alors la clé, donc changerait le rendu). Signé électroniquement : fermé à tous. Le sceau de signature et l'empreinte « la proposition a changé » ne couvrent pas la capacité (lu dans `modifiabilite.py`).

**Ce que le poste et le fondateur décident (rien n'est fait par ce lot)** : faut-il rafraîchir d'un coup les devis C&I envoyés encore ouverts pour qu'ils impriment tous la nominale, ou laisser chacun basculer à son prochain geste ? Une liste à blanc se tire en lecture seule : devis C&I envoyés dont l'étude a l'option « avec » sans `capacite_nominale_kwh` et dont toutes les batteries publient `bat_kwh_nominal`. Non vérifié d'ici : si les fiches de la production publient `bat_kwh_nominal`.

## 2. Ce qui ne change le rendu d'AUCUN devis existant

Ces corrections n'agissent qu'au moment d'un geste ; un devis déjà rangé garde ses lignes et ses chiffres, même faux :
- ADNV1 (recomposition « Batteries au départ ») : brouillons seulement ; un prix déjà écrasé par une recomposition passée n'est pas restauré.
- ADNV2 (rack / boîtier haute tension) : un devis déjà composé sans son rack reste sous-chiffré jusqu'à sa prochaine composition.
- ADNV31, ADNV35 (assistant, lignes par option) : une batterie déjà rangée dans l'option « sans » y reste. Le geste de l'assistant est ouvert sur un devis envoyé et suit la nouvelle règle.
- ADNV5, ADNV6 (composition imposée) : seule une FUTURE création ou resynchronisation change ; la resynchronisation sur place existe aussi pour un devis envoyé — si quelqu'un la lance sur un devis marqué dont l'onduleur imposé a été remplacé, l'onduleur et la batterie viennent désormais du catalogue.
- ADNV33 : un devis qui porte déjà « Devis final » le garde.
- ADNV3, ADNV34, ADNV36, ADNV37, ADNV40, ATCH60 : assistant, listes, bouton, sélecteur — aucun document client.
