# Demande à la session Ventes : figer à l'envoi les réglages encore lus en direct

Décision D-PP-36 : tout est figé quand le devis part ; les devis envoyés avant novembre 2026 restent comme ils sont. Établi par lecture du code le 02/01/2027, aucun test joué. Chemins relatifs à `backend/django_core/apps/ventes/`.

**Gel existant** : l'entrée `reglages_figes` du JSON `Devis.clauses_appliquees` (donc aucune migration), écrite par `domain/envoi.py::figer_reglages_rendu`, lue par `domain/reglages_figes_lecture.py`. Déjà figés : identité, tarif, tranches, redevance, fiches produit, textes et CGV, échéancier, validité, TVA des lignes.

| réglage | lu en direct à | surface |
|---|---|---|
| Logo | `quote_engine/conditions_commerciales.py:439` | PDF |
| Logo et nom du schéma électrique | `diagram_views.py:250` | PDF du schéma |
| Délais de visite et d'installation | `quote_engine/conditions_commerciales.py:466` | PDF, page client |
| Délai de suivi | `quote_engine/reglages_societe.py:63` | PDF, page client |
| Charges du pompage, règle de l'aide FDA | `economie_pompage.py:1410` | PDF, page client |
| Repères d'énergie agricole | `economie_pompage.py:1418` | PDF, page client |
| Heures, part du débit, marge de câble, salissure | `domain/pompage.py:266` | étude de pompage |
| Mention du crédit-bail, sensibilités C&I | `economie_ci.py:1854` | PDF, page client |
| Entretien minimum et TVA associée | `economie_ci.py:1849` | PDF, page client |
| Facteur CO2 | `quote_engine/reglages_societe.py:50` | PDF, page client |
| Langue de repli | `quote_engine/builder.py:760` | PDF, page client |
| RIB après signature en ligne | `public/paiement_views.py:30` | écran (figé, mais relu en direct) |
| RIB de l'e-mail d'acompte | `domain/cycle_vie.py:1066` | e-mail (idem) |

À laisser en direct, avis : habillage des e-mails, nom du fichier PDF.

**Pièges**
- Logo : remplacer le logo efface l'ancien fichier, et `selectors_facturation.py::cle_citee_par_une_identite_figee` ne regarde que les factures. L'étendre aux devis d'abord, sinon un devis envoyé perd son logo.
- Une entrée existe déjà sans ces clés : tester `"cle" in fige`, jamais `fige.get(cle) or direct`. Une valeur figée vide gagne.
- Devis sans entrée : ne rien créer (`domain/cable_dc.py:92` teste sa présence).
- Corrigé sur place : les valeurs de l'envoi restent. Révision V2 : celles de son propre envoi.
- À mettre à jour : `contract_samples/reglages_figes_envoi.json`, les tests `test_portee_*` qui exigent la lecture en direct, et les phrases de `frontend/src/pages/parametres/porteeReglages.js`.

**Acceptation**
1. Devis envoyé après livraison : changer chaque réglage du tableau ne change ni PDF, ni page, ni schéma, ni RIB affiché.
2. Brouillon, devis sans entrée, entrée ancienne sans la clé : même rendu qu'aujourd'hui, sans migration ni rattrapage.
3. Logo remplacé ou supprimé : le devis envoyé montre l'ancien.
4. Un réglage vide à l'envoi reste vide ensuite.

**Non vérifié** : effet chiffré des quatre réglages techniques du pompage ; portail client et `apps/web` non examinés en entier.
