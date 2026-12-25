# Lot 4 Chantiers — critique adversariale du diff ÉCRAN

Branche `dev-l5-chantiers-lot4`, HEAD `f29054d31d`, diff `origin/dev-l5-chantiers-lot3...HEAD -- frontend/` (15 fichiers, +926/-82), lu en entier.
Chemins relatifs à `frontend/src/pages/installations/` sauf mention. Aucun fichier produit modifié : chaque mutant et chaque sonde a été retiré, `git status --short` vide à la fin.
Rien n'a été vu dans un navigateur ni sur une pile réelle : tout vient du code, de vitest (jsdom) et de sondes jetables.

Bilan : **16 TENU, 1 PARTIEL (APOD12), 0 NON TENU.** Un défaut de jumeau hors du texte des tâches (Réception).

## Défauts de correction

### D1 — APOD12 PARTIEL : « Annuler » laisse un message après « Mettre à jour » quand le geste est un changement de STATUT
`InstallationDetail.jsx::handleSave`, l.654-657. Le filtre `else if (err?.passe_outre !== 'directeur')` ne vaut que pour la branche du bandeau. La branche d'avant, `Array.isArray(err?.statut)` → `setStatutBlockedReasons(raisons)`, passe la première et ne lit pas la marque.

Or tout 409 marqué sur un changement de statut porte la clé `statut` :
- `apps/installations/regles_etape.py::changer_ou_sauter` : `corps = {'statut': exc.raisons}` puis `passe_outre.marquer(...)` (saut d'étapes) ;
- `regles_etape.py`, l.154 : passage à « Matériel commandé » sans bon envoyé ;
- `serializers_gel_cloture.py::garder_reouverture` (APOD16, CE lot) : `{'detail': phrase, 'statut': [phrase]}`.

Preuve : sonde jetable montée comme `InstallationDetail.cht22.test.jsx` (compte Directeur, API qui rejette le 409 marqué, état après « Annuler ») :
- corps = `exemple` du contrat `chantier_changer_statut.json` (Signé → Installé) → reçu « Étape bloquée par un gate :• Passage de Signé à Installé refusé : un pas à la fois. » ;
- corps de `garder_reouverture` (Clôturé → Réceptionné) → reçu « Étape bloquée par un gate :• Ce chantier est CLÔTURÉ : seul un Directeur peut le rouvrir. », dit au Directeur lui-même.

`Tests 2 failed (2)`. La clause « « Annuler » ne laisse aucun message d'erreur dans InstallationDetail (« Mettre à jour » …) » n'est donc tenue que pour les champs gelés (puissance, devis…).

Pourquoi le test livré est vert : le cas APOD12 de `InstallationDetail.cht22.test.jsx` change justement le statut (Signé → Installé), mais avec un corps écrit à la main, `{detail, code: 'chantier_cloture', passe_outre}`, sans `statut`. Le serveur n'envoie jamais ce corps pour ce geste.
Le comportement existait avant le lot ; le texte de la tâche ne nommait que la branche `else`. À la correction : le champ « Motif de réouverture » n'est rendu que si `statutBlockedReasons` est posé (l.1375-1400), donc taire le message ne doit pas faire perdre ce champ de vue.

Le reste d'APOD12 est tenu : `confirmAnnuler` (l.779), `contrats/ContratsChantier.jsx::executer` (l.149), `contrats/useSoumission.js` (l.20).

### D2 — Jumeau non mis à jour : l'écran Réception (`src/features/installations/reception/ReceptionChantier.jsx`)
Les textes d'ACTR46, 47 et 71 comptent « 1 écran » appelant. C'est inexact : la Réception appelle les mêmes routes, `whatsappActe` (l.268) et `emettreActe` (l.250). Le fichier n'est pas dans le diff.
- **ACTR47** : `client_oppose` n'est pas lu (l.269). Un agent envoie un PV à un client « ne plus contacter » sans être averti, contre D-ACTR-12 (« envoi permis, opposition affichée »).
- **ACTR46** : numéro absent, « pendant 30 jours » écrit en dur (l.622).
- **ACTR71** : la réponse d'`emettreActe` est jetée (l.250) ; un `avertissements_geste` (PDF non rangé) n'est dit nulle part.
- **APOD12** (lecture seule du code) : « Annuler » du passe-outre sur « Faire signer la réception » tombe dans `setRefus` (l.254) sans `estRefusFranchissable`.

Preuve (sonde, réponse `client_oppose: true, duree_jours: 7, phone: '+212611223344'`), texte du dialogue rendu : « Rien n'est encore envoyé : vérifiez le texte, puis ouvrez WhatsApp. Le lien ouvre le procès-verbal sans compte, pendant 30 jours. » Ni avertissement, ni numéro, ni 7.
Les clauses « fini quand » ne nomment pas cet écran : les tâches restent TENU, le trou est réel.

## Verdict par tâche

| Tâche | Verdict | Où | Mutant ou preuve |
|---|---|---|---|
| APOD11 | TENU | `ChampClientChantier.jsx` l.16, 23-29, 38 ; `InstallationDetail.jsx` l.1312 | offert à tous : 1 rouge ; hors clôture : 1 rouge ; sonde avec le vrai intercepteur (ci-dessous) |
| APOD12 | **PARTIEL** | `InstallationDetail.jsx` l.654-657 (D1) | 4 filtres retirés un à un : 1 rouge chacun ; sonde D1 : 2 rouges |
| APOD13 | TENU (écran) | `SupprimerChantierDirecteur.jsx` l.26 | `en_cours` ajouté : 2 rouges |
| APOD17 | TENU, sous réserve d'APOD2 | fixtures de `ContratsChantier.test.jsx`, `InstallationDetail.acht57.test.jsx` | hook basculé sur `passe_outre_directeur` : 51/51 et 16/16 verts ; fixtures remises à l'ancien droit : 4 et 6 rouges |
| ACTR45 | TENU | `contrats/SignaturePapierDialog.jsx` l.29-32, 64, 75 | sans bornes : 1 rouge ; borne haute retirée : 1 rouge |
| ACTR46 | TENU | `contrats/ContratsChantier.jsx` l.25-35, 195 | « 30 » en dur : 2 rouges ; voir D2 |
| ACTR47 | TENU | `contrats/ContratsChantier.jsx` l.196, 456-460 | jamais affiché : 1 rouge ; toujours affiché : 1 rouge ; voir D2 |
| ACTR48 | TENU | `contrats/ActePublicPage.jsx` l.253, 57, 189 | condition sans l'aperçu : 3 rouges ; clic sans effet : 2 rouges |
| ACTR49 | TENU | `contrats/ActePublicPage.jsx` l.178, 218-231 | 429 rangé en panne : 1 rouge ; français seul : 4 rouges |
| ACTR70 | TENU | `contrats/outils.js::signataireParDefaut` | repli sur la raison sociale : 2 rouges |
| ACTR71 | TENU | `contrats/outils.js::annoncerGeste` | lecture de `avertissements` : 3 rouges ; voir D2 |
| ACTR72 | TENU | `contrats/ContratsChantier.jsx` l.119, 270-276 | code ignoré : 1 rouge |
| ACTR73 | TENU | `contrats/ContratsChantier.jsx` l.153 | relecture retirée : 1 rouge |
| ACTR74 | TENU | `contrats/ContratsChantier.jsx` l.69-71 | `key` retirée : 1 rouge |
| ACTR75 | TENU | `SignatureActeDialog.jsx`, `SignaturePapierDialog.jsx` l.53-54 | phrase retirée dans chacun : 1 rouge chacun |
| ACTR76 | TENU | `contrats/ActeEditeur.jsx` l.555-556 | bouton toujours actif : 1 rouge |
| ACTR77 | TENU | `contrats/ContratsChantier.jsx` l.488-493 | détail rendu ignoré : 1 rouge |

Tests de base (verts) : ContratsChantier 51, ActeEditeur 39, SignatureActe 34, acht57 16, cht22 10. 25 mutants sur le code produit, tous rouges, hors essais du hook d'APOD17.

APOD17 : le droit dédié est AJOUTÉ à `journal_activite_voir`, pas mis « à la place ». APOD2 n'étant pas sur la branche, le remplacer rendrait les bancs rouges aujourd'hui. L'ancien droit est à retirer des deux fixtures quand APOD2 arrive.

## Points demandés

1. **Tests** : tous rendent l'écran ; celui d'APOD13 compare la constante exportée au contrat ET rend la fiche. Aucun test incapable de rougir. Un test au corps irréaliste (D1).
2. **Gestes du Directeur** : `useEstDirecteur` et `core/passe_outre.py::est_directeur` lisent aujourd'hui le même droit (`journal_activite_voir`, sinon palier admin). Aucun geste offert à un autre rôle dans ce diff.
3. **Passe-outre** : sonde avec le vrai `api/axios.js`, le vrai `ConfirmProvider` et un transport simulé. Rouvrir un acte : « Annuler » = 1 requête sans en-tête, aucun message ; « Passer outre » = 2 requêtes identiques, la seconde avec `X-Taqinor-Passe-Outre: directeur`. Même résultat pour le PATCH `{"client":2}`, la fiche n'étant relue qu'après « oui ». 4/4 verts. `installationsApi`, `documentsApi` et `actePublicApi` n'ont aucun appel hors de l'instance commune.
4. **Page publique** : lien faux, expiré ou acte rouvert = même 404 (`apps/documents/public_views.py::_lien_mort`) ; l'écran n'affiche alors que le message bilingue. Le formulaire demande le PDF reçu, et le clic si l'aperçu a échoué.
5. **Client opposé** : alerte dans le dialogue, bouton actif, `window.open` seulement au clic.
6. **Clés** : `phone`, `duree_jours`, `client_oppose`, `signable`, `avertissements_geste`, `emis_le`, `contenu.client.type` et `representant`, `cloture_verrouillee`, `client` sont servis. Aucune clé lue sans être servie.

## Non vérifié
- Pile réelle, navigateur, téléphone (rendu PDF.js, tactile, lecture arabe) : rien n'a été joué.
- Côté backend : lu pour les clés et les refus, aucun test backend lancé.
- D2, moitié « Annuler du passe-outre » et moitié `avertissements_geste` : lecture du code seulement.
- Suite front complète, lint et gardes CI non lancés.

## OPTIONNEL
- APOD2 (autre plan) : `features/calepinage/useEstDirecteurSansStore.js` recopie la règle et lit aussi `journal_activite_voir`. Il sert `ChampStatut.jsx`, `ReceptionChantier.jsx` et `BoutonDevis.jsx`, et le texte d'APOD2 ne le nomme pas. S'il est oublié, un Administrateur qui lit le journal se verra encore proposer les sauts d'étape (le serveur refusera).
- ACTR76 : le bouton désactivé porte `disabled:pointer-events-none` (`ui/Button.jsx` l.22), donc le `title` ne s'affiche pas au survol. Le texte de la tâche demandait ce `title` ; même défaut sur le bouton voisin.
- ACTR48 : le formulaire est visible pendant que l'aperçu se dessine ; si le dessin échoue ensuite, il disparaît avec la saisie jusqu'au clic.
- APOD11, APOD12 : les tests livrés simulent l'API et ne passent pas par l'intercepteur ; la chaîne complète n'est prouvée que par la sonde ci-dessus.
