# Critique des plis finaux lot 22 (SHA gelé c1ac88ed8)

Méthode : lecture seule par `git show <sha>` / `git show c1ac88ed8:<chemin>`, sans Docker ni Django (Django et tzdata absents).
Petits harnais Python purs dans le scratchpad : `crit_enclair.py`, `crit_surface.py` et `crit_403.py`.
Calibrage : seuls la justesse et la conformité au contrat comptent. Le reste est rangé sous « facultatif ».

## eef98dab3 : empreinte calculée sur les textes rangés (ContextVar) — sans réserve
- `empreinte_livrable.py::_simulation_servie` (l.68-85) entoure `selectors.resultat_servi` d'un bloc `with textes_tels_que_ranges()`.
  Le context manager (`thermique.py` l.304-319) fait `reset(token)` dans un `finally`. La porte s'arrête tôt (l.346) quand la variable est désarmée.
- Harnais `crit_enclair.py` :
  - dans le bloc, la porte laisse le dict intact ;
  - après une exception levée dans le bloc, la variable est réarmée (`True`) ;
  - aucune fuite hors du bloc.
- Les autres empreintes ne sont pas touchées, car aucune ne lit les textes servis :
  - `simulation.py:1175` (`empreinte_deja_calculee`) ne compare que le `hash_entree` stocké ;
  - `chaines.py:1458` et `simulation.py:658` hachent des entrées ;
  - `mise_en_page.py:102` est un cache de page local à l'appel ;
  - `ventes/selectors_conception._empreinte_des_entrees` hache les entrées de conception.
- Aucune mémoïsation de `resultat_servi` qui garderait une version dite en clair.
- Non refait : l'égalité sha complète avant/après, qui exige Django. La preuve est structurelle : dans le bloc, les blocs servis sont un `deepcopy` des blocs stockés, comme sur main.

## f4ef5495a + 70718ca74 : chaleur dite en clair à une seule porte — sans réserve
- Harnais sur 52 textes aux formes que main stockait. Cas couverts :
  - correspondance chassis/pose_libre et integre/dos_isole, avec « (D-ACAL-84) » ;
  - absent, sans source, sans Uc ;
  - mélange avec les MENTIONS fiche/noct et avec « Table société : … Champ manquant ».
- Clés testées : south, eastwest, flat, pitched, chassis, integre, sol, ombriere, facade, bac_acier, pose_libre, None.
- Résultat : 0 fuite de clé ou de numéro de décision, sortie idempotente.
- La phrase générique est vraie. Pour une ligne écartée, main écrivait la pose et non la ligne. Elle dit maintenant « la ligne de la table société retenue pour cette pose ».
- Les lignes `a_renseigner` portent `etape`, donc la porte les atteint. Le champ `couverture` n'existe pas sur main.
- Aucun lecteur ne contourne la porte. Ces lecteurs passent tous par `resultat_servi` / `resultat_calepinage` :
  - rapport/__init__ (l.266, 282), documents/__init__ ;
  - pertes_en_postes, plan_cablage, presentation_compacte, export_csv ;
  - assistant l.246, publicapi.
- `assistant._simulation_stockee` et `views/pompage` lisent le stocké, mais aucun texte de chaleur.

## c77b1da1d : borne de surface du toit — à reprendre
1. **Message faux dans le cas du toit incliné.**
   - Où : `roofToolShared.ts:31` pose `champ.placeholder = INVITE_CHAMP_SURFACE_REFUSEE`, défini à `roof.ts:167` : « Tracé de plus de 10 ha : redessinez le toit ou saisissez la surface ».
   - Ce texte s'affiche aussi quand c'est la surface inclinée qui dépasse la borne. Le tracé fait alors moins de 10 ha et l'écran montre « ~90000 m² ».
   - Seule l'infobulle `MOTIF_SURFACE_INCLINEE_REFUSEE` (l.34) est vraie.
   - Preuve (`crit_surface.py`) : 90000 m² tracés à 30° donnent 103923 m² inclinés. Le champ reste vide avec le placeholder « Tracé de plus de 10 ha ».
   - `contactPrefillW110.test.ts:155` verrouille ce placeholder dans ce cas.
2. **Deux décisions sur la bande 100000 à 100000,5 m² (toit plat).**
   - L'étiquette `roof.ts::roofAreaLabel` lit `surfaceToitRefusee` non arrondie et affiche MESSAGE_TOIT_DEMESURE.
   - Le champ écrit la valeur arrondie 100000, que le serveur garde (`enrichment.ts:71`, `area <= ROOF_AREA_MAX`).
   - L'écran dit donc « refusé » pendant que la valeur passe. Il faut une seule règle, appliquée à la même valeur (arrondie ou non) des deux côtés.
- Conforme : la constante est unique (`surfaceToitMax.ts:11`), lue par `roof.ts:78/140`, `enrichment.ts:14/50` et `DiagnosticFormEnriched.astro:136`.
- Bords vérifiés :
  - 99999,6 donne « 100000 », gardé ;
  - 100000,6 est refusé, avec l'infobulle vraie « tracé dépasse » ;
  - un toit incliné de 86600 tracés donne 99997, gardé.

## eec8df8ce : consigne batterie hors du rapport client — sans réserve
- `batterie.py::MOTIF_SANS_DECLARATION` (~l.116) ne contient plus que le constat. Ce motif est levé à `batterie.py:527-529`.
- Le rapport client (`rapport/autoconsommation.py:155`) imprime le motif stocké tel quel, sans consigne.
- La consigne est ajoutée par `champs_lisibles.py:484::_avec_consigne_batterie`. Ce n'est appelé que via `avec_motifs_lisibles`, utilisé seulement par `views/electrique.py:131/138/195` (écran).
- La consigne est vraie dans les trois cas :
  - son ordre (produit saisi d'abord, puis devis lié) suit `chaines.py::batterie_du_calepinage` (l.580) ;
  - la carte « Batterie » existe (`EtapeElectrique.jsx:398`) ;
  - « à défaut » couvre l'absence de devis lié.
- Déjà présent, pas une régression : les résultats stockés par main portent « … Champ manquant : « batterie.groupes » ». Le rapport client les imprime tels quels, comme sur main.

## 1191733f8 : ombrage servi lu par le devis — sans réserve
- Le calepinage vient de `selectors.py::ombrage_servi` (~l.903-923), qui passe par `_calepinage_lisible_pour_devis` puis `calepinage_du_devis(devis_id, company)`, filtré par société.
- `ventes/selectors.py:156::get_devis_by_pk` n'est pas filtré, mais n'est retenu que si `calepinage.devis_id == devis.pk`. C'est la même ligne que la clé étrangère chargerait, lue dans le même appel.
- `equipements.py:169-188::devis_lie_et_pose` revérifie `devis.company_id`.
- Aucun devis périmé ni d'une autre société n'est servi, et aucune valeur servie ne change.

## ce51d7ed6 : ChiffrageEgalDevis lit le devis imprimé — à reprendre
1. **L'oracle réimplémente le lecteur produit.**
   - `test_acal_verdict_unique.py:550-566::etude_imprimee_du_devis` est un jumeau de `conception/valeurs.py::_bilan` (l.84-93), pas du chemin d'impression.
   - Il diverge de ce que le PDF imprime sur quatre points :
     - (a) Choix du bloc : le produit le choisit par kWc (`etude_chiffrage.py:132::bloc_horaire_pour_kwc`), le test par nom d'option.
     - (b) Garde périmé/invalide : `pricing.py:1221::_lire_etude_horaire` refuse un bloc périmé ou invalide (production et consommation > 0, 12 mois). Le test ne fait pas cette garde.
     - (c) Production du calepinage : le produit ne l'ignore que si `_corrige` est vrai (`etude_chiffrage.py:~600-603`, lit `devis_etude_override`). Le test l'ignore toujours (l.563).
     - (d) Saisie : le produit tronque par `int(...)` (l.608) et recalcule `economies_annuelles = roi["eco_s_ann"]`.
   - Conséquence : le test peut être vert alors que le devis imprime autre chose.
   - Correctif : lire `apps.ventes.selectors_calepinage.production_imprimee_du_devis(devis)` (l.819). Ce sélecteur inter-app est déjà utilisé par `presentation_compacte.py:215`.
   - Pour les économies, il n'existe pas de sélecteur public. Il faut en exposer un dans `ventes/selectors_calepinage` qui lit le `roi` de `build_quote_data`.

## 4bf39ed11 : échantillon de contrat 403 — sans réserve
- Harnais `crit_403.py` : l'AST de `views/calepinages.py::_refus_derogation_sans_droit` (l.1236-1248) est comparé à l'échantillon. Résultat : « egal vue/contrat : True ».
- Le parcours JSON avant/après donne un seul écart, `('ajout', '/exemple_refus_403')`. Le changement est purement additif.
- `exempleContrat` existe (`frontend/src/test/fixtures/contractSamples.js:76`).

## b0d79b900 — sans réserve
- La chaîne d'égalité exacte de `test_acal_garde_publication.py:215` est identique à celle de la vue.

## fcad92145 : helpers rendus privés — sans réserve (revue légère)
- Seul le fichier final a été lu. Les noms `_mention_dite` et `_en_clair` y sont bien ceux utilisés.

## Facultatif
- f4ef5495a :
  - « Aucune ligne « Plein sud » … par type de pose » nomme une orientation comme si c'était une pose ;
  - un nom de pose personnalisé tombe dans la phrase générique.
- c77b1da1d :
  - le champ manuel porte `max=`, mais `novalidate` (astro l.62) l'annule, si bien qu'une saisie au-dessus de la borne est toujours écartée en silence par le serveur ;
  - « saisissez la surface » invite à taper une valeur que le serveur écartera.

## Non couvert
- Aucun test Django ni frontend exécuté.
- L'égalité sha de bout en bout pour eef98dab3 n'a pas été rejouée (preuve structurelle seulement).
- fcad92145 n'a eu qu'une revue légère.

A REPRENDRE: c77b1da1d ce51d7ed6
