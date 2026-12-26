# Lot 4 : le compte rendu lu par le client (B1 et mineurs de la garde d'avant fusion)

Tâches ACHT1910 (B1) et ACHT1911 (m1), écrites au plan, **non cochées** : rien n'a été joué en direct, et les tests
qui demandent une base ne sont pas lancés (consigne : ni Docker, ni base de test).

## B1 : « Matériel posé » jamais confirmé. Corrigé

**Règle retenue : le client ne lit que la consommation VALIDÉE.** L'autre règle possible (les lignes réellement saisies
par quelqu'un) n'est pas tenable : une ligne ne garde pas qui l'a saisie, et une quantité confirmée telle quelle ne se
distingue pas d'une quantité pré-remplie.

| Lecteur des lignes | Lu par le client ? | Fait |
|---|---|---|
| PDF « Compte-rendu » téléchargé au bureau | oui, il lui est remis | validé seulement |
| PDF du lien public | oui | validé seulement |
| Page publique du compte rendu | oui | validé seulement |
| Onglet « Consommé » et synchronisation terrain | non | inchangés |
| Stock, coût du chantier, besoin matériel, retour, ticket SAV | non | ne lisent déjà que les lignes validées ou sorties du stock |
| Suggestions de pièces (`suggestion_pieces_intervention`) | non | inchangées ; comptent aussi des lignes non validées |
| **Facture brouillon d'une intervention** | **oui, une fois émise** | **non touchée, à trancher (ci-dessous)** |

Les trois premiers passent par une seule fonction, `intervention_pdf._consommation_payload`. Sans quantité validée, la
section du PDF n'existe pas, comme sur la page.

**À trancher : la facture.** `ventes/domain/facturation_ops.py::generer_facture_intervention` facture toutes les lignes,
validées ou non. Ouvrir l'onglet « Consommé » puis « Générer la facture » met donc tout le prévu au prix de vente dans un
brouillon. Constat par lecture du code, non rejoué. Ce n'est pas un rendu mais de l'argent, chez un autre propriétaire :
je ne l'ai pas changé. Correction proposée : refuser de facturer tant que la réconciliation n'est pas validée.

## Mineurs

- **m1, « Aucune photo enregistrée ». Corrigé.** Le PDF compte les photos hors créneau : « 7 photos non reproduites dans
  ce document ». Il n'en montre aucune : une photo hors créneau n'est jamais publiée (APUB30).
- **m2, lien d'une intervention non terminée. Déjà fait au lot 4** (P48-02) : bouton inactif avec sa raison, 409 du
  serveur avant tout jeton.
- **m3, client opposé : boutons offerts puis refusés. Non touché.** Le rapport `srv-terrain.md` rapporte une réponse de
  Reda du 25/12, « Garder les messages », contraire au refus actuel de ces liens. Masquer les boutons figerait la règle
  peut-être fausse : dire d'abord si ces deux liens restent refusés.
- **m4, 30/12 contre 29/12. Cause probable trouvée dans le code, non rejouée, non corrigée.** Déplacer le rendez-vous
  d'une intervention (`services.replanifier`) écrit la date de l'intervention, pas `date_pose_prevue` du chantier. Les
  écrans et la page du client lisent la règle unique (`date_de_pose` : l'intervention d'abord), donc 29/12 partout ; la
  colonne du chantier garde l'ancienne valeur. L'accord par téléphone n'écrit aucune de ces deux dates. Aligner la colonne
  change un geste d'écriture (pose de plusieurs jours, ACHT1935) : à décider avec elle.

## Contrôles lancés

- `DocumentDuClientSansBaseTests` et `test_affichage_chantier`, sans base : 12 tests, `OK`. Avec l'ancien code remis :
  `FAILED (failures=3)`, les trois tests neufs.
- `ConsommationDuClientTests` (par les routes : bureau, page et PDF publics) et les deux tests ACHT1909 recalés
  (réconciliation validée avant lecture, mêmes assertions) : écrits, **non lancés**.
