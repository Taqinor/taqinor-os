# Acceptation en direct AVIS — tour 1 (rejoueur `acc`)

Instrument : front http://127.0.0.1:4061, API http://127.0.0.1:8061/api/django, code servi `origin/main@51378db3c`.
Comptes : `rv_t1acc` (technicien, id 6167) et `rv_b1acc` (responsable, id 6171) seulement.
Scripts, sorties et captures : `S = C:/Users/kasri/AppData/Local/Temp/claude/s/479279188307/scratchpad/T1/acc/`
(`S/out/*`, `S/shots/*`). iPhone = WebKit `devices['iPhone 13']` en 390×844 ; bureau = Chromium en 1440×900.
Horloge : la tzdata servie (2026d) donne Africa/Casablanca = +00:00 en décembre ; le « +01:00 » des clauses est
périmé, le serveur est cohérent.

**Bilan : 24 PASS · 7 FAIL · 3 NA (34 tâches).**
FAIL : AVIS3, AVIS5, AVIS12, AVIS20, AVIS22, AVIS23, AVIS31.

Leads créés pour la preuve (propriétaire b1acc) : 2430 à 2445. Visites créées : 77 à 94.
Visites de départ du technicien touchées : 60, 61, 62, 63. 61 est terminée, 60/62/63 sont en cours, 75 est « à refaire ».

---

### AVIS1 — PASS
- `POST /visites/visites/` avec heure 09:30 → `duree_minutes` 60 (toiture). Lead agricole → `point_eau` 90 ; lead
  industriel → `ci` 120.
- Durée 601 ou 0 → 400 nommant `duree_minutes`.
- PATCH heure/durée relu 15:00 / 75. Sans heure → `heure_debut` null. Preuves : `S/out/A2.txt`.
- Remarque : le gabarit vient du type d'installation du lead ; le champ `gabarit` du POST est ignoré.

### AVIS2 — PASS
- L'agrégat sert `heure_debut`, `duree_minutes` et `fin_prevue` (« 2026-12-05T10:00:00+00:00 »).
- `liens` = `{lead:{id,nom}, client:null, chantier:null, devis:[]}`.
- `completude` porte `pourcent`, `faits` et `total` (0/20, puis 100/20/20). Preuves : `S/out/A.txt`.
- Non exercé : des liens non nuls (aucune donnée de l'instrument n'a de client, de chantier ni de devis).

### AVIS3 — FAIL
- `GET /visites/visites/?lead=2430&forme=resume` → 200, mais forme LONGUE : `forme` est ignoré en silence. La forme
  courte n'est servie qu'à `/visites/visites/resume/`.
- `?bidon=1` → 200 ; la tâche veut 400 pour un paramètre non déclaré.
- Le fond fonctionne : `/resume/` est trié du plus récent au plus ancien, le technicien ne voit que ses visites, et il
  reçoit 404 sur la visite 82.
- Écart : contrat `?forme=resume` absent et paramètre inconnu non refusé. Conséquence vue en AVIS23 : Ma journée
  n'a pas l'heure.
- Non testables (pas de données) : `?client=` et `?installation=`.

### AVIS4 — NA
Sans objet avant L4 (la tâche le dit).

### AVIS5 — FAIL
Ce qui marche :
- Rendez-vous 32 créé au 10/12 09:30, puis déplacé au 12/12 (même id) ; `visite_prevue_le` du lead suit.
- Visite sans heure → aucun rendez-vous.
- PATCH du lead au 16/12 → déplace la visite 80 et le rendez-vous 34. PATCH `null` → rendez-vous annulé.
- PATCH `visite_effectuee` → 400 nommant le champ.
- PATCH du rendez-vous → déplace la visite 81 au 17/12 11:00.
- `book_appointment` → un seul rendez-vous, `notes` et `created_by` 6171 posés.
- Terminer la visite 77 → rendez-vous « effectué » et `visite_effectuee` vrai.

Écart (rejoué deux fois, la dernière en fin de session) : `PATCH /crm/leads/2443/ {"visite_prevue_le":"2026-11-20"}`
→ **409** `state_conflict` (« La visite ne peut pas être planifiée dans le passé… », `visite_prevue_le` nommé dans le
corps). La clause veut « date passée : 400 nommant `visite_prevue_le` ».

Non vérifiable : le réarmement de `reminder_sent` (pas de Celery, et le champ n'est pas servi).

### AVIS6 — PASS
- Chevauchement 10:00 / 30 min → `conflits` [77].
- Créneau contigu à 10:30 → [].
- PATCH à 10:15 → [77, 80].
- Un autre technicien → []. Preuves : `S/out/B2.txt`.

### AVIS7 — PASS
- `arriver` avec lat 91, lng -200, précision -1 ou précision "abc" → 400 nommant le champ, et `arrivee_le` reste null.
- Corps valide → 200 `en_cours`. Sans corps → 200.
- Non vérifiable par API : la persistance et la non-réécriture des coordonnées. Aucune route ne les sert ; à lire en
  base par l'orchestrateur.

### AVIS8 — PASS
- Recherche « Benali » en b1acc → groupe Visites « Visite — Rachid Benali [b1acc] · Terminée · 05/12/2026 ».
- Le technicien ne voit que sa visite (60). La recherche par ville et par téléphone 611009006 marche aussi.
- Tuiles KPI : `visites_a_venir` 31, `visites_attente_feu_vert` 9, `visites_validees_30j` 0.
- ⌘K « AccA6 » → groupe VISITES, ouvre /visites/83 (`S/shots/avis8_cmdk.png`).
- Lenteur : la recherche prend 35 à 50 s.

### AVIS9 — PASS
- Visite 83 : 4 messages dans l'ordre, liens wa.me en FR et en darija, texte daté « jeudi 10 décembre ».
- Lead sans téléphone (84) → liens null.
- Journaliser `en_route` darija → 201, et l'historique du lead montre « WhatsApp ouvert — message de visite
  « technicien en route » en darija… ».
- Type inconnu → 400 nommant `type`.

### AVIS10 — PASS
- Lead 2444 : durée préremplie à 60.
- Corps envoyé `{date_prevue, commercial:6167, heure_debut:'09:45', duree_minutes:60}`, réponse `conflits` [83].
- Toast « Attention : le technicien a déjà une visite sur ce créneau (Acc AccA6 [b1acc]). La visite est planifiée
  quand même. » Captures `S/shots/avis10_2444_*.png`, sortie `S/out/s_crm_2444.json`.
- 5 gestes, dont le choix du technicien (aucun n'est mis par défaut).

### AVIS11 — PASS
- Onglet Visite : statut en texte et badge, « 23/12/2026 · 14:00–15:00 », Technicien Anas Revue, Complétude 0 %,
  0 photo.
- « Ouvrir la visite » mesure 325×48 et ouvre /visites/90 (`S/shots/avis11_13_onglet.png`).

### AVIS12 — FAIL
Les 4 messages de la visite sont inaccessibles à l'écran.
- Aucun appelant ne passe `visiteId` à `MessageVisiteDialog` (grep sur PanneauProposerVisite, PanneauScriptAppel et
  PlaybookChecklistPanel du code servi).
- L'onglet Visite du lead n'offre que « Planifier une visite » et « Ouvrir la visite » (`S/shots/avis11_13_onglet.png`).

### AVIS13 — PASS
Liste des visites du lead, la plus récente d'abord (Brouillon 23/12, Terminée 12/12, Annulée), chacune avec son
créneau et son technicien (`S/shots/avis11_13_page.png`).

### AVIS20 — FAIL
Mode avion WebKit (`context.setOffline`). Scripts `s_ip20.js` et `s_ip20c.js` ; sorties `S/out/ip20.txt` et
`S/out/ip20c.txt` ; captures `S/shots/avis20*_*.png`.

Ce qui marche :
- Hors ligne, chaque geste passe en file : En route et Arrivé sur la visite 63 (GPS dans la charge), qualification et
  Terminer sur la visite 61. L'écran dit « Départ / Arrivée / Qualification / Terminer : Enregistré sur l'appareil ».
- Au retour du réseau SUR LA MÊME PAGE (événement `online`), un seul `POST /offlinesync/operations/batch/` part, avec
  les ops dans l'ordre et un `client_op_id` chacune.
- L'API relue montre ensuite 61 `terminee` avec sa qualification, et 63 `en_cours` avec `en_route_le` et
  `arrivee_le` posés.

Écart à la preuve « fermer l'appli, rouvrir en ligne : la visite est terminée », rejoué deux fois :
- Après fermeture de la page et réouverture en ligne de /visites/61 ou /visites/63, AUCUN envoi en 12 à 37 s.
- La visite reste « En cours » / « Brouillon », et l'écran ne dit plus « Enregistré sur l'appareil ».
- Les événements `visibilitychange` et `online` déclenchés à la main sur la page rouverte n'ont rien envoyé non plus.
- La file (base IndexedDB `taqinor-field-outbox`) ne s'est vidée qu'au passage réel hors ligne → en ligne d'une
  page suivante.
- Le code (`visitesOffline.js::installerVidageAuPremierPlan`) n'écoute que `visibilitychange` et `online`. Rien ne
  vide la file au démarrage : un démarrage à froid de l'appli ne vide pas la file.

### AVIS21 — PASS
Visite 63, WebKit hors ligne (`S/out/ip21.txt`).
- Photo choisie dans l'emplacement « Secours existant » → « Photo 1 : Enregistré sur l'appareil ».
- Réseau rétabli → `POST /visites/visites/63/photos/` 200, puis « Photo 1 : Envoyé », avec une icône coche et du
  texte (`S/shots/avis21_2_retour_reseau.png`). Aucun chargeur bloquant.
- Réserves, non jugées ici :
  - la ligne « Terminer » de la visite 61 est restée « Enregistré sur l'appareil » 30 s après l'envoi accepté par le
    serveur ; la requête a été annulée côté client, le serveur étant lent ;
  - la persistance après rechargement n'est pas tenue (voir AVIS20) ;
  - le badge « Manquant » et « 0/6 photos » ne se mettent pas à jour après « Envoyé ».

### AVIS22 — FAIL
Visite 60, iPhone 390×844 (`S/out/ip22_60.txt`, `S/out/ip22b_60.txt`).

Ce qui marche :
- En-tête « 05/12/2026 · 09:00–10:00 (60 min) », statut en texte, « 0 % complète ».
- Appeler 101×48 (`tel:`), Itinéraire 104×48 (`geo:`), WhatsApp 114×48 (wa.me).
- La page « Vérifier avant de terminer » liste chaque section avec ses « N manquant(s) » et les libellés serveur, plus
  la qualification et le retour terrain, chacun avec un bouton « Modifier ».
- « Terminer sans qualification » n'existe que là, et il est désactivé tant que la visite est incomplète.
- Visite incomplète : « Il manque des éléments » (désactivé) et « Voir ce qui manque » remplacent « Vérifier et
  terminer » ; ce dernier apparaît bien quand la complétude atteint 100 % (visite 61).

Écarts (rejoués deux fois) :
1. La barre basse « En route » / « Déjà sur place » / « Arrivé » / « Terminer » mesure **44 px** de haut, pas ≥ 56.
2. Elle est **recouverte par la barre d'onglets de l'appli** (Apps / Ma journée, y=792). Le clic Playwright normal
   est intercepté deux fois, et seul un `dispatchEvent` la déclenche (`S/shots/avis22_1_ouverte.png` : seule une
   lisière jaune dépasse).

### AVIS23 — FAIL
iPhone, `S/out/ip_journee.json` et `S/out/ip23.json`.

Ce qui marche :
- « Reprendre la visite en cours » ouvre /visites/62 en 1 geste.
- « En route » est sur la carte : ouvrir puis En route = 2 gestes.
- Le sélecteur « Aujourd'hui | Semaine » porte `aria-pressed`.
- La vue Semaine montre 7 jours à partir du 05/12, chaque visite avec son créneau (« 09:00–10:00 », « 14:30–16:00 »),
  et « Aucune visite » les jours vides (`S/shots/avis23_semaine.png`).

Écarts (deux chargements) :
1. En vue Aujourd'hui, chaque carte affiche « **sans heure** » (`S/shots/ip_journee.png`), alors que les visites ont
   09:00, 11:00 et 14:30. `GET /visites/ma-journee/` ne sert pas `heure_debut` (`S/out/mj.txt`), et la vue n'appelle
   pas la forme courte : le tri par heure de la vue du jour est inopérant.
2. Le bouton principal de la prochaine visite (« En route ») mesure 112×**44**, pas ≥ 56 px.

### AVIS24 — PASS
- WebKit n'a pas de caméra en direct : l'écran se replie sur « Choisir une photo », sans calque, comme la clause le
  veut.
- Chromium mobile 390×844 avec caméra simulée, sur l'emplacement de la visite 63 qui a déjà une photo (`S/out/ip24.json`,
  `S/shots/avis24_camera.png`) : un `<img>` de la photo existante (attachment 184) se pose au-dessus de la vidéo en
  direct, avec `opacity 0.4` et `pointer-events none`.
- Un bouton bascule `aria-pressed` accompagne le calque.
- Réserve de libellé : le bouton dit « Masquer la photo précédente », pas « Masquer le calque ». La fonction est la même.

### AVIS25 — PASS
- La complétude « 100 % (20/20) » s'affiche avant les deux panneaux.
- Une photo s'agrandit en dialogue.
- Raccourcis annoncés : « Raccourcis : V valider · R renvoyer · ← visite précédente · → visite suivante ».
- V valide la visite 88 puis la 77 en 2 gestes, toast « Visite validée — feu vert calepinage. »
- Les flèches naviguent 74 → 72 → 74.
- Captures `S/shots/avis25_*.png`. Premières passes avortées par la charge (environnement) ; le rejeu a réussi.

### AVIS26 — PASS
- Dialogue « Renvoyer la visite — demander un complément », cases pré-cochées depuis les manquants, motif prérempli.
- L'envoi est désactivé si le motif est vide.
- `POST renvoyer {photos:[], mesures:[15], motif}` → 200 `a_refaire` (`S/shots/avis26_1_dialog.png`).

### AVIS27 — PASS
- Grille semaine × technicien, avec « Conflit : chevauche Visite #94 (10:15–11:55), Visite #83 (10:00–10:45) ».
- Filtres : 12 visites → Anas 6 → terminée 1 → point d'eau 0.
- « Déplacer » (48 px) envoie `PATCH {date_prevue:'2026-12-11', heure_debut:'16:00'}` → 200.
- Le glisser envoie `PATCH {date_prevue:'2026-12-12'}`, et l'API confirme la visite 93 au 12/12.
- Captures `S/shots/avis27_*.png`.

### AVIS28 — PASS
- Durées par défaut : ci 120, point d'eau 90, toiture 60. Une durée modifiée est gardée.
- `POST {lead:2445, date_prevue, commercial:6167, heure_debut:'10:15', duree_minutes:100}` → 201.
- Conflits listés « Acc AccA14 [b1acc] (09:45–10:45) » et « Acc AccA6 [b1acc] (10:00–10:45) ».
- « Ouvrir la visite » mène à /visites/94 (`S/shots/avis28_*.png`).

### AVIS29 — PASS
- Nom vide → 400 `nom` ; JPEG → 400 `fichier` ; PNG de plus de 512 Ko → 400 `fichier` ; b1acc non assigné → 403.
- Signature en data-URL et en multipart acceptées ; la seconde remplace la première.
- L'agrégat sert `signature` = `{nom, signee_le, url}`, et `signature-image` répond en `image/png`.
- Visite validée → 409 ; visite annulée → 409.

### AVIS30 — PASS
- Compte rendu de la visite 77 : `application/pdf`, 132 Ko, 2 pages (`S/out/cr77_T.pdf`, `S/shots/cr77_p1.png`).
- Il contient : société, client, « 12/12/2026 · 09:30–10:30 », technicien, photos par emplacement (4 au plus),
  mesures avec leurs libellés, « Suite convenue : Devis à modifier », signature.
- Ni « prix », ni DH/MAD, ni 45 000.
- Le technicien reçoit 404 sur la visite 82.

### AVIS31 — FAIL
Visite 60, page Vérifier, iPhone (`S/out/ip22b_60.txt`, `S/out/ip31.json`).

Ce qui marche :
- « Enregistrer la signature » est désactivé à vide, désactivé avec le nom seul, actif après un tracé, et redésactivé
  après « Effacer ».
- Tracé au doigt + nom → `POST /visites/visites/60/signature/ {"nom":"Rachid Benali","data_url":"data:image/png;base64,…"}`
  → 200.
- Relu : « Signée par Rachid Benali le 05/12/2026 » (`S/shots/avis31_60_signature_lue.png`).
- « Compte rendu PDF » lance `GET …/60/compte-rendu.pdf/` et ouvre un nouvel onglet.
- Visite gelée (61, « Terminée — à revoir ») : pas de bloc signature, pas de canvas.

Écart (deux passes) : « tous les boutons ≥ 48 px » n'est pas tenu. « Effacer » mesure 75×**44**, « Enregistrer la
signature » 252×**44** et « Compte rendu PDF » 335×**44**.

### AVIS32 — PASS
- Lot hors ligne de 5 ops appliqué : la visite 87 finit `terminee`, avec sa qualification et son retour terrain.
- Rejeu du même lot → `replayed` 5.
- Non assigné → erreur « Seul le commercial assigné… ».
- lat 120 → erreur, rien n'est écrit.
- Terminer incomplet sur 79 → « 20 élément(s) manquent encore » (`S/out/D.txt`).

### AVIS33 — PASS
- Planifier depuis le lead à 10:00 / 45 min → 201 avec `conflits` [77] ; la forme courte relit 10:00 / 45.
- Heure 25:99 → 400 `heure_debut` ; durée 0 → 400 ; rien n'est écrit.
- Sans heure → [] et une durée de 60.

### AVIS34 — PASS
Une seule ligne `visite_prevue_le` par changement dans l'historique du lead (12-10 → 12-16, puis 12-16 → —)
(`S/hist_A4_*.json`).

### AVIS35 — PASS
« baisser à 45 000 DH » (détail de la qualification) est absent du PDF ; seul « Devis à modifier » y figure
(`S/out/cr77_T.txt`).

### AVIS36 — PASS
- Vignettes JPEG 800×600.
- Le PDF fait 132 Ko pour 14 photos de 6,7 Mo.
- Non exercés : le plafond de 30 vignettes et le cas des 15 emplacements.

### AVIS37 — PASS
- `{gps:{…}}` imbriqué → 200 `en_cours`.
- gps lat 95 → 400.
- Même réserve qu'AVIS7 : la persistance des coordonnées n'est lisible qu'en base.

### AVIS38 — NA
- La tâche n'exige pas de preuve en direct.
- Observé : un corps `[1]`, `-3` ou `"x"` → 400 « Un objet JSON est attendu en corps. », avec `fields` null (aucun champ
  nommé).

### AVIS39 — PASS
- Retour terrain + mesures avec la base U → 4 appliquées, 0 conflit, puis Terminer la visite 88 → 200.
- Retour terrain seul sur la 83 : `updated_at` inchangé.

### AVIS41 — NA (non jouable par le rejoueur)
- La preuve demande `showmigrations` / `docker`, interdits ici.
- Toutes les visites de départ ont déjà une heure.

---

## En passant
- **Lenteur et erreurs de charge.** POST d'un lead 5 à 44 s ; recherche 35 à 50 s ; KPI 173 s ; axios coupe à 20 s.
  D'où des « Lecture impossible » et des requêtes « Load request cancelled » / « WebKit encountered an internal
  error » sous charge.
- **Retour réseau.** Après le retour du réseau, l'en-tête de la visite garde « Visite pas à jour — la relecture a
  échoué. Réessayer ».
- **Format d'erreur.** Les erreurs des visites sont au format `{"erreurs":{…}}`, différent de l'enveloppe standard
  `error{code,…}`. Le message 403 est sans accents (« assigne a »).
- **Données de départ.** Les téléphones des leads seedés ont 8 chiffres, donc invalides : leurs liens WhatsApp sont
  null.
- **Revue bureau.** La page de revue télécharge les photos ORIGINALES (14 × 6,7 Mo), ce qui retarde la validation.
- **Planning.** Il propose « Déplacer » et le glisser sur une visite `en_cours` (83), que le serveur refuse en 409
  (« seule une visite en brouillon se replanifie »). Les cartes disent « Visite #id » au lieu du nom du client.
- **Choix du technicien.** Le sélecteur « commercial » affiche des identifiants (rv_t1acc), pas des noms.
- **Photos de visite.** La vignette d'une photo envoyée paraît vide sur la page de visite
  (`S/shots/avis24_camera.png`). Le badge « Manquant » et « 0/6 photos » ne se mettent pas à jour après « Envoyé ».
- **Jalons hors ligne.** Un jalon pointé hors ligne est horodaté à la RÉCEPTION et non au geste (`arrivee_le`
  12:10:52 pour un geste à 12:08:05), alors que `queued_at` est envoyé.
- **Erreurs console.** `pageerror` « XMLHttpRequest cannot load …/stock/produits/?page_size=1 due to access control
  checks » et la même pour `…/reporting/reports/kpi-federes/?vue=badges` (WebKit, visite 60, première passe).
- **Bannière PWA.** La bannière « Installer Taqinor OS » couvre le bas de Ma journée à 390×844.
