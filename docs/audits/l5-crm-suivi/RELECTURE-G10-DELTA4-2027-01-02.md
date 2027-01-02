# RELECTURE G10 — DELTA 4 (99aaf2a547, ce851955d6, 046d19cb20, 96b3ade6d0)

Lecture seule, tête ce851955d6. Preuve d'exécution : `scratchpad\d4_pure.py` (fonctions pures de `file_suivi.py` extraites et lancées seules, Python nu).

## 1. N-1 : PAS LEVÉ (levé pour les cas du DELTA3, pas pour « toujours »)

Ce qui est réparé (exécuté) : la note sort entière et une seule fois dans le bloc déplié, quoi que cite la phrase : « Rappeler après la paie », « Il touche son salaire le 5 », « Garder la cadence : … », note de 500 signes, « Pièce reçue hier par mail », « Visite planifiée samedi ». `LigneDepliee.jsx::noteDeLaPersonne` ne devine plus rien : il affiche `note_personne` ou rien.

Ce qui reste : le serveur reconnaît encore une note du moteur à son DÉBUT. Une note humaine qui commence pareil rend `note_personne: null` et une phrase ordinaire : elle n'est nulle part sur la ligne. Sur main, la ligne dépliée montrait `etape.note` brute ; c'est donc une perte d'affichage (la donnée reste en base).

## 2. BLOQUANTS de correction

### B-1. Une note humaine disparaît encore (`file_suivi.py::_NOTES_MOTEUR`, `_NOTES_MOTEUR_ENTIERES`, `_marques_du_moteur`)
Toutes exécutées, résultat `None`, avec un report (nb_reports = 1) :
- « La proposition est trop chère, il veut moins de panneaux » — la plus plausible ; préfixe AJOUTÉ par ce commit
- « La proposition lui plaît, il en parle à son frère » (idem)
- « Le client a demandé une visite. Il préfère samedi » / « Le client a demandé une visite : plutôt après 17 h » (ajoutés par ce commit)
- « Rappel demandé le soir après 18 h », « Mise en veille à sa demande, il construit », « Rappel convenu — après la paie »
- « Posée : la question du prix, il réfléchit », « Annulée : la visite de samedi, il rappellera », « devis envoyé », « visite planifiée »

Attendu : reconnaître la forme COMPLÈTE de la phrase du moteur (ex. « La proposition <réf> expire le … »), pas son début ; égalité stricte pour « Le client a demandé une visite. ». « Rappel demandé le » et « Mise en veille » ne sont écrits que dans l'historique (`cadence_reperes.py::PREFIXE_NOTE_*`), et « devis envoyé », « visite planifiée », « visite retirée » que sur des étapes annulées sans auteur, déjà écartées par `_annulee_par_le_moteur` : ces entrées ne coûtent que des notes humaines, à retirer.

### B-2. « Pièce reçue » + note libre : la note libre est perdue
`cadence_reponses.py::enregistrer_piece_recue` écrit « Pièce reçue — facture — <note tapée> ». Exécuté : « Pièce reçue — facture — il envoie le verso jeudi » → `None`. Contraire au contrat (« une réponse typée suivie d'une note libre ne rend que la note libre »). Attendu : « il envoie le verso jeudi ».

### B-3. Une note du moteur s'affiche comme celle d'une personne
`suite_choisie.py:105` écrit « Suite posée par Sara. » quand la personne n'a rien tapé (`GestesControle.jsx::poser` n'envoie `note` que si elle est tapée : c'est donc le cas par défaut). Exécuté : `note_personne = {"texte": "Suite posée par Sara.", "report": false}` et phrase « Note : « Suite posée par Sara. » ». Attendu : `null` et phrase ordinaire. Le test « chaque note écrite par le code » ne couvre pas cet écrivain.

### Contrôlé, rien à signaler
- **Fuite entre sociétés** : aucune. `note_personne` lit seulement l'étape déjà servie ; les montants sont lus par société. (Lu, pas exécuté.)
- **Requête par ligne** : aucune ; `note_personne` est pure. (Lu.)
- **`devis_montant`** (`file_suivi.py::lit_les_montants`, clé retirée dans `serializers_cadence.py::get_fields`) : (Lu.)

| Compte | Voit le montant |
|---|---|
| superuser, palier administrateur | oui |
| compte hérité sans rôle fin (tous) | oui |
| rôle fin avec `ventes_voir` | oui |
| rôle fin sans `ventes_voir` (même avec `encaisser`) | non, clé absente |
| compte portail / externe | non |

  Cohérent avec `apps/ventes/gardes_lecture.py::LectureVentes` (mêmes règles pour superuser, administrateur, hérité). Seul écart, dans le sens strict : `LectureVentes` ouvre les devis à tout code du module ventes, `devis_montant` exige `ventes_voir`. Pas de fuite.
- **Fichiers interdits** : aucun parmi les 20 fichiers de `git diff 2cc8263caf ce851955d6 --name-only`.
- **Goldens** : 9 fichiers, 33 lignes ajoutées, 0 retirée ; seule la clé `note_personne` s'ajoute.
- **96b3ade6d0** : seulement le scénario e2e ; il attend les boutons visibles et actifs avant le clic, la mesure est inchangée.

## 3. Optionnel
- « Perdu — Prix trop élevé » (motif choisi, rien de tapé) rend « Prix trop élevé » comme note de la personne.
- `contract_samples/relance_piece_recue.json` dit encore « Note : « Pièce reçue — facture » » ; le code rend la phrase ordinaire. Les tests lus ne comparent que les clés.
- Solution durable : marquer l'auteur de la note à l'écriture plutôt que la deviner au texte (demande un champ, donc une migration, interdite à ce lot).

## Non exécuté
Tests Django (Django absent de cette machine), vitest (absent du worktree), Playwright / e2e, ERP d'essai (interdit), téléphone réel.
