# L5F-280 — plan : la fiche envoie la version lue et traite le refus

Décision du fondateur : en cas de conflit, **le serveur refuse**. L'écran ne devine plus ce que le serveur contient : il
envoie la version qu'il a lue, et trie la réponse.

Cette branche ne contient que ce plan et des tests rouges
(`frontend/src/features/crm/workspace/LeadWorkspace.conflitVersion.test.jsx`). Aucun fichier produit n'est touché.

## 1. Le contrat du serveur

Lu sur `origin/l5-crm-fiche/s34-version-depassee` (5d44628080), sous `backend/django_core/`. **Pas encore sur main.**

| Point | Ce que fait le serveur | Où |
|---|---|---|
| Nom et place | champ du **corps** `lock_version`, entier ≥ 0 ; aucun en-tête | `core/verrou_optimiste.py:30`, `:52-71` |
| Où la lire | en lecture seule dans la fiche : liste, détail, réponse d'un PATCH, archivage | `apps/crm/serializers_lead.py:919` |
| Quand elle monte | +1 à chaque `save()` d'une fiche existante | `core/champs_plateforme.py:31-53` |
| PATCH réussi | 200, fiche entière et nouvelle version. Un seul PATCH peut monter de **plus de 1** (score, premier contact) : ne jamais calculer « +1 » | `apps/crm/leads_score.py:27`, `leads_premier_contact.py:29` |
| PATCH sans changement réel | 200, rien d'écrit, version inchangée | `apps/crm/views.py:369-375` |
| Version absente, `null` ou `''` | acceptée **sans protection** ; la version monte quand même | `core/verrou_optimiste.py:52-71` |
| Version mal formée | 400 `{lock_version: [...]}` | idem |
| Version dépassée | 409, rien d'écrit ; vérifiée une seconde fois sous verrou, donc deux PATCH simultanés de même version : un seul passe | `core/mixins.py:260-314` |
| 400 et 409 possibles ensemble | le **400 gagne** (champs validés d'abord) | `core/mixins.py:298-302` |

Corps du 409 (`core/mixins.py:276-283`, `apps/crm/serializers_lead.py:1263-1295`, `core/exceptions.py:76`) :

```json
{"detail": "Cet enregistrement a été modifié par quelqu'un d'autre depuis son ouverture. Rechargez-le avant d'enregistrer.",
 "code": "conflit_version", "lock_version": 8, "actuel": {"id": 1, "lock_version": 8, "ville": "Agadir"},
 "champs_changes": [{"champ": "ville", "libelle": "Ville", "valeur_actuelle": "Agadir"}],
 "error": {"code": "version_conflict", "message": "…", "request_id": "…"}}
```

- `actuel` est la fiche entière, **sans** les blocs calculés du détail (chatter récent, conception…) : la fusionner avec
  `fusionnerServeur`, ne jamais remplacer la fiche affichée.
- `champs_changes` compare l'**envoyé** à l'**actuel**. Il ignore ce que l'écran avait lu : il ne suffit donc pas à dire
  « changé par l'autre ». Le tri se fait à l'écran (§3).
- D'autres 409 existent sur la même route (règles métier) : se fier à `code === 'conflit_version'`, jamais au seul statut.

Points d'entrée :

| Entrée | Vérifie la version ? | Rend la version ? |
|---|---|---|
| PATCH/PUT de la fiche, y compris `{stage}` et `{stage, undo}` | oui | oui |
| `archiver` / `restaurer` (`archivage_views.py:23-43`) | non | oui |
| `noter`, `log-interaction` (`chatter_views.py:127-175`, `:189-261`) | non | **non**, alors qu'ils peuvent la monter |
| DELETE, fusion, actions en masse, cadence | non | à préciser par la file serveur |

Conséquence : une note ou un appel fait depuis la fiche peut dépasser notre propre version. Le PATCH suivant reçoit un
409 **sans vrai conflit** : le tri doit le résoudre en silence.

## 2. Ce que l'écran garde en mémoire

Par fiche, dans l'état du moteur :

- `server` : dernière fiche lue, avec sa `lock_version` (existe déjà).
- `draft` : ce qui est tapé (existe déjà).
- `base[champ]` : valeur du serveur **au moment de la première frappe** sur ce champ. Neuf.
- `envoye[champ]` : valeurs parties **sans réponse reçue** (coupure, délai). Neuf. Une valeur y entre quand son envoi
  échoue sans réponse ; la liste est vidée après un 200, ou après le tri d'un 409.
- `conflits[champ]` : `{ sienne }`, jusqu'au geste de la commerciale. Neuf.

La copie de session (`taqinor.lead.draft.<id>`) garde `{draft, base, envoye, version, note}`. Une ancienne copie sans
`base` reste lisible : sa base est inconnue, donc toute différence avec le serveur est montrée comme un conflit.

| Moment | `server` et version | `base` |
|---|---|---|
| lecture d'ouverture, relecture | posés, puis tri du §3 si un brouillon existe | selon le tri |
| première frappe sur un champ | — | `base = server[champ]` |
| PATCH réussi | posés depuis la réponse | retirée des champs enregistrés ; une frappe faite pendant l'envoi repart de la valeur rendue |
| 409 `conflit_version` | `actuel` fusionné | selon le tri |

Deux règles : une réponse dont la version est **inférieure** à celle détenue est jetée ; une fiche sans `lock_version`
s'enregistre comme aujourd'hui (l'écran peut donc être livré avant ou après le serveur).

## 3. Le déroulé d'un enregistrement

1. Silence de 1,5 s, fermeture, ◀▶ ou « Réessayer » : la demande entre dans la file **existante** de la fiche.
   Un seul PATCH en vol ; au plus une demande en attente.
2. Au départ, et pas avant, le corps est lu : champs à enregistrer, **sauf ceux en conflit**, plus la version détenue
   à cet instant. Le second PATCH porte donc la version rendue par le premier.
   À enregistrer = valeur tapée différente du serveur, **ou** champ présent dans `envoye` : après une coupure, on ignore
   si l'envoi a été écrit, donc remettre l'ancienne valeur doit partir aussi.
3. 200 : fiche et version posées.
4. 409 `conflit_version` : `actuel` posé, puis chaque champ est trié, dans cet ordre :

| Cas | Décision |
|---|---|
| non tapé ici | rechargé en silence |
| actuel = saisie | déjà enregistré (souvent notre propre envoi dont la réponse s'est perdue) : retiré du brouillon |
| actuel = base | l'autre n'y a pas touché : renvoyé avec la nouvelle version |
| actuel est dans `envoye` | c'est notre écriture : la dernière frappe est renvoyée |
| saisie = base | valeur remise à l'origine, rien à défendre : valeur de l'autre prise |
| sinon | **conflit** : non renvoyé, montré |

5. S'il reste des champs à renvoyer, un PATCH repart aussitôt avec la version du 409. **Trois renvois automatiques au
   plus** ; ensuite « Non enregistré — Réessayer », la saisie gardée.

La comparaison utilise `canonEq` (« 800 » = « 800.00 »). Les champs qui vont ensemble sont triés **en bloc** : latitude
et longitude, facture été/hiver, perdu et motif, date et heure de relance. Un conflit sur l'un bloque le bloc et le
montre une seule fois.

### Ce que voit la commerciale

En tête de fiche, dans une alerte lue par les lecteurs d'écran, un bloc par champ :

> **Cette fiche a été modifiée par quelqu'un d'autre**
> **Ville / quartier** — sa valeur : Agadir · la vôtre : Rabat
> [Garder la mienne] [Prendre la sienne]

- Le champ est marqué en erreur et contient toujours « Rabat ». Le libellé vient de `fieldLabels` ; `libelle` du serveur
  en repli ; « Étape » pour l'étape. Une valeur vide s'écrit « vide », jamais un blanc.
- **Garder la mienne** : `base` prend la valeur de l'autre, la saisie repart avec la nouvelle version. Si le champ a
  encore changé entre-temps, un nouveau conflit s'affiche.
- **Prendre la sienne** : la valeur du serveur s'affiche, la saisie est retirée. Aucun PATCH.
- Retaper dans un champ en conflit met à jour « la vôtre », sans envoi. Pas de toast : le bandeau suffit.
- Les autres champs continuent de s'enregistrer.

### Cas particuliers

- **Hors ligne** : rien n'est perdu, le brouillon et sa version restent en copie de session. Au retour, l'envoi porte
  l'**ancienne** version : c'est le serveur qui juge.
- **Fiche fermée puis rouverte** : la copie est comparée à la lecture d'ouverture par le même tri. L'ouverture n'écrit
  rien (règle R5A-N5b gardée) ; un conflit s'affiche tout de suite.
- **◀▶ ou fermeture** : l'envoi part d'abord. Conflit : on reste sur la fiche, le bandeau est visible. Une fois tranché,
  la sortie marche.
- **Démontage sans garde** (déconnexion, lien direct) : la copie de session garde la saisie, le conflit apparaît à la
  réouverture.
- **Étape** : `{stage}` porte aussi la version. Étape inchangée ailleurs : renvoi automatique. Étape changée ailleurs :
  bandeau « Étape », jamais forcée. « Garder la mienne » repasse par la confirmation de recul, calculée sur la
  **nouvelle** étape. « Annuler » (toast) suit la même règle.

## 4. Ce qui disparaît, ce qui reste

À retirer (dernier commit) :

- `useLeadDraft.js` : `openedAtRef` et `setOpenedAt` (l.153-156 et appels) ; la branche `checkStale` de `flush`
  (l.319-340, un GET de moins à chaque sortie) ; `saveAnyway`, `dismissStale` (l.346-347) ; la branche « fiche
  modifiée » de `leaveGuard` (l.368-372) ; le traitement de `conflit_version` comme un refus à signature (l.284).
- `draftCore.js` : `SET_STALE` / `CLEAR_STALE` (l.691-694) et `state.stale`.
- `LeadWorkspace.jsx` : le bandeau « Modifié par … pendant votre édition » et ses deux boutons. « Enregistrer quand
  même » écrasait tout : il n'a plus de raison d'être.

À garder : la file (`mettreEnFile`, `patcher`, `enregistrer`), `relire`, `quitteesRef` / `etatDe` / `agir`, `dirtyKeys`,
`canonEq`, `fusionnerServeur`, `toPayload`, `refused` / `signatureCharge` pour les 400 et les 409 métier, la copie de
session, `restored` / `touched`.

### Sort des branches `…-fix5`

Elles sont empilées (E20 → E21 → E22 → E23). **Aucune n'est à fusionner.** Leur cœur (les « doutes », les valeurs « à
confirmer », `echangesLead.js`, la clé `taqinor.lead.doute.<id>`) devine l'état du serveur : la version le remplace.

À recouper depuis main, un par un, car indépendants de ce cœur (à relire au moment de les recouper) :

| Tâche | Commit | Contenu |
|---|---|---|
| L5F-136 | bf484e61b3 | champs qui vont ensemble (utile au tri en bloc) |
| L5F-137 | 81c9948e03, 945a59f3ef, f5ac2494a8 | champ refusé mis de côté, les autres enregistrés |
| L5F-138 | 1cdae59db3, 31c5ebf825 | l'enveloppe `error` n'est pas un champ |
| L5F-139 | dfe4a71ec2 | « Nom requis » |
| L5F-140 | 52b15532e1 | nouveaux essais espacés |
| L5F-141 | cbc50d859a, 5b378b1ae8 | renvoi au retour du réseau, pas de toast répété |
| L5F-142 | aa30a5836c | une seule lecture à l'ouverture par adresse |

## 5. Ce que le contrat ne couvre pas : questions à la file serveur

1. **Écritures qui ne montent pas la version** (L5F-282) : les `.update()` directs, dont le changement de responsable
   (`dispatch.py:482`) et la reprise Meta (`leads_meta.py:634`, `:874`). Après elles, une version dépassée passe encore
   et l'écrasement reste silencieux. À traiter avant de déclarer L5F-280 finie.
2. **`noter` et `log-interaction`** : rendre `lock_version`. Sinon chaque note ou appel coûte un 409 inutile.
3. **Coordonnées masquées** : pour un compte sans `client_pii_voir`, `valeur_actuelle` vaut `null`, comme un champ vide.
   Ajouter `"masque": true`, pour écrire « modifiée, valeur masquée » au lieu de « vide ».
4. **Qui a modifié** : le 409 ne le dit pas. `actuel.updated_by_nom` est-il toujours l'auteur de la dernière écriture ?
   En attendant, le texte dit « quelqu'un d'autre ».
5. **Archivage, suppression, fusion, actions en masse** : sans contrôle de version. Voulu ?
6. **Exemple de contrat** `apps/crm/contract_samples/lead_conflit_version.json` : à amener sur main, avec l'enveloppe
   `error` qui y manque. Le faux serveur des tests s'en servira.

Hors de cette tâche, côté écran : cinq autres endroits écrivent la fiche **sans version**, donc sans protection :
`CallLogPopover.jsx:162`, `relances/PanneauScriptAppel.jsx:215`, `workspace/IdentityRail.jsx:288`,
`workspace/useEnvoiDevis.js:101` et `store/crmSlice.js:158` (kanban et liste). Ils peuvent écraser un collègue ; la
fiche ouverte, elle, est avertie à son enregistrement suivant. À mettre dans une tâche à part.

## 6. Ordre de construction (6 commits)

| # | Commit | Tests qui passent au vert |
|---|---|---|
| 1 | La version part au moment de l'envoi et suit chaque réponse ; réponse plus ancienne jetée | les 4 de « la version lue part… », « ▶ pendant un enregistrement réussi » |
| 2 | Le tri, fonction pure dans `draftCore.js` (`base`, `envoye`, blocs) | nouveaux cas dans `draftCore.test.mjs`, une ligne de table = un cas |
| 3 | 409 : recharger en silence, renvoyer, trois fois au plus | « changé ailleurs, sans conflit » (sauf « deux champs tapés ») |
| 4 | Le bandeau et les deux gestes ; rester sur la fiche | « un même champ changé des deux côtés », « deux champs tapés », « ▶ alors que la saisie est refusée », « hors ligne puis retour » |
| 5 | Copie de session avec base et version ; valeur remise à l'origine ; étape | le reste de « hors ligne, réouverture, navigation, étape » |
| 6 | Retrait de l'ancienne garde par date (§4) | rien de neuf ; toute la suite de la fiche verte |

L'ordre compte : après le commit 1 seul, un 409 s'afficherait comme un refus ordinaire. **Les commits 1 à 5 se livrent
ensemble.** Les tests de l'ancien bandeau se retirent au commit 6, avec le bandeau.

Fini quand les tests du fichier `conflitVersion` sont verts et que ceux de `workspace/` le sont restés, puis qu'un essai
réel à deux navigateurs sur le même champ confirme le bandeau : le faux serveur ne prouve pas le vrai.
