# Rapport du lot `chantiers` (écran « Tous les chantiers ») — 24/12/2026

Branche `lane/l5ch3-chantiers`. Rien vu dans un navigateur : le verdict FIDÈLE reste au relecteur.

| Écart / tâche | Sort | Commit |
|---|---|---|
| ACHT1522 calendrier | lit la date de pose servie (`datePoseDe`), la carte Kanban aussi | bdd4b0cf3b |
| ACHT1522, défaut trouvé à la relecture | une pose datée par une intervention ne se déplaçait pas alors que l'écran annonçait « déplacée » : il dit maintenant qu'elle reste, et où la déplacer ; aucune date laissée écrite | 4ec79a9615 |
| Écart 1, phrase utile | servie par ACHT1512 (`srv-syntheses`, 7b16e6618a) dans `etat_carte`, affichée mot pour mot. Défaut fermé : une carte glissée perdait sa phrase (la réponse d'écriture ne la sert pas), la liste est relue après chaque geste | 4ec79a9615 |
| Écart 2, Liste | liste dans le style de la maquette ; l'ancien écran (Excel, actions groupées, Kanban, Calendrier) reste sous « Tableau », lien en pied | b10087f5db |
| Écart 2, Carte | présente seulement si au moins une position est servie (ACHT1511) | 9d29ad78d9 |
| Écart 3, « kWc » | espace insécable et `nowrap` | ee71a6beab |
| Écart 5, sous-titres | « Sur le toit cette semaine » ; Planifié, Installé, Réceptionné ont un repli, le montant servi garde la priorité | 8d12eeb3c3 |
| ACHT1500, saut du Directeur | la requête part pour un saut en avant, l'intercepteur et le dialogue communs font le reste ; recul de plus d'un pas et autres profils : refus en clair, sans requête. Relu contre le contrat 70c9b0ed00 | bc7fc5b401, 846aa9f3d6 |
| ACHT1904 | « Client sans nouvelle depuis N jours », N servi ; s'ajoute à la phrase utile de la carte, sous un « à régler » aussi depuis le jugement à l’aveugle (section en fin de rapport) | 756da42c2d, 11b1c9d148, b91de31c58 |
| Forme, retouches | espacements, polices et icônes de la maquette ; pastille conservée entre les vues ; badge « Nouveau » en Liste | d4c8f3aa5b, 7c9012f9cf, 0bd1a4b9d2, 000f396ee9 |
| Écarts 4 et 7 (Ctrl K, badge du rail) | pas à ce lot : `transverse` (ACHT1525) | — |
| Écart 6, « Nouveau chantier » | gardé (D-CHL5-12) | — |

**Contrôles** (tête 4ec79a9615) : `npx vitest run` sur la page et `views/` : 4 fichiers, 105/105 ; `npx eslint` : 0 erreur ;
`InstallationsVX79ShareLink.test.mjs` : 4/4. Chaque correction de comportement a été vue rouge avant ; 7c9012f9cf et
0bd1a4b9d2 (CSS seul) n'ont pas de test. `check_ownership.py` : OK. `check_forme_code.py` : NON CONCLUANT (« clone
superficiel : garde inopérante ») ; mes fichiers font moins de 800 lignes.

**Lecteurs de `date_pose_prevue`** : page `poseKey` et carte Kanban (lectures, corrigées) ; page `replanifier` et valeur
« avant » (écriture, gardées sur le champ saisi) ; `ListView` lisait déjà `datePoseDe` ; `FilterBar` : aucun.

**À corriger par l'orchestrateur (hors de mes fichiers, specs non lancées)** : `e2e/acceptation/adrg9.spec.js:308`,
`adrg.spec.js:644`, `adrg14.spec.js:170` posent `taqinor.chantiers.view = 'liste'` pour l'ancien écran : mettre `'tableau'`.

**À savoir** : les clés serveur (`positions`, `clients_sans_nouvelle`, saut du Directeur) vivent sur d'autres branches ; les
tests d'écran utilisent des données écrites d'après les contrats, jamais le vrai serveur (voir « Après le pli »).
« 7,5 CV » (pompage) : aucune puissance en CV servie, la carte dit ce qui est servi. Aucun fichier partagé touché.

**À juger à l'écran** : la Liste (largeurs, téléphone), la Carte (hauteur, thème sombre), la coupure « kWc », les deux
lignes d'état quand deux faits sont « à surveiller », le pied avec le lien « Tableau complet », le dialogue du Directeur.

## Après le pli (intégration d865e110ac, fusionnée sans rebase)

- **Test en échec, corrigé (b91de31c58)** : le contrat plié sert une position, donc « Carte » s'affiche, comme la maquette
  (Par étape / Liste / Carte). L'écran était juste, le test périmé : il vérifie maintenant les deux cas, avec et sans position.
- **`clients_sans_nouvelle`** : calcul serveur lu (`synthese_chantiers.py`, seuil 7 jours) ; mêmes clés que l'écran. Un test
  lit l'exemple du contrat plié.
- **`etape_utile` / `phrase_reception` (ACHT1512)** : servies dans `etat_carte`, affichées mot pour mot. Leurs phrases « tout
  va bien » disent maintenant un fait (« Pose prévue le 23 déc. », « Pose jour 2 sur 4 ») : la ligne « sans nouvelle » les
  effaçait depuis 11b1c9d148, elle s'y ajoute désormais (rouge puis vert).
- **`chantier_changer_statut` plié** : mêmes règles, rien à changer à l'écran.
- **Contrôles** : les trois modules de test du lot sont verts, eslint 0 erreur. Le dossier entier n'est PAS vert, hors de mes
  fichiers : `PlanificationPage.test.jsx` (8), `AujourdhuiChantiers.test.jsx` (2, ACHT1901 et ACHT1904),
  `FinDeJournee.test.jsx` (1, ACHT1408 écart 5). Le lot `planning` a poussé 4ad28898e0, « tests du Planning alignés sur le
  contrat plié », pas encore plié (non essayé ici).

## Verdict 1 du relecteur (tête eea8a886a9), corrigé

Verdict écrit lu depuis. E14 à E17 sont les clés serveur listées plus bas. **E6 gardé** : la recherche reste à 44 px
(maquette 40), la cible tactile du module, et sa taille vient de la coque, hors de ce lot. Le badge « Nouveau » étiré de la
Liste (E12) est réduit à son texte. Pas changé : le mot « entonnoir » du refus (G6).

| Écart | Ce qui a changé |
|---|---|
| G1 | Cause : le rail est « collant », il forme son propre plan, et les colonnes qui le suivent passaient devant son menu. Le rail a maintenant un rang au-dessus d'elles. |
| E1, E2, E3 | Fond crème sur les trois vues ; ambre (91,74,18) et cercle (201,154,43) ; cartes de 177 px, ombre entière. |
| E4 | « Ind. / Commerce · 16 kWc » sur une ligne, libellé entier au survol. Le serveur n'a qu'un type pour les deux : « Commerce » seul (maquette) n'est pas servi. |
| E5, E10 | Coche rendue ; « Tableau complet » rangé après la phrase du pied, légende à droite comme la maquette. |
| E7 | Signé avec un manque : « Matériel à commander ». Signé avec 5 / 5 : « Matériel en stock », sans vert. **Écart voulu** : 5 / 5 veut dire que tout est disponible en stock, « à commander » serait faux. |
| E11 | « Équipe non renseignée » dès « Installé » ; « à choisir » avant. |
| E12 | En-têtes, qui restent en haut quand les lignes défilent ; la date est dans sa colonne avec le jour (« jeu. 24 déc. ») et n'est plus répétée par la phrase ; le pied reste visible. |
| E13 | Épingle à la couleur de l'état ; l'état est aussi écrit dans la liste des points. |
| G2 | Entrée ouvre la fiche ; Espace saisit la carte, annoncé au lecteur d'écran. Vaut aussi pour l'ancien Kanban. |
| G3 | Titre filtré « 3 affichés sur 13 », à la largeur du titre plein ; les messages se posent par-dessus le tableau. |
| G4 | « Chargement… » et vue estompée jusqu'à la réponse ; plus de « aucun chantier » pendant l'attente. |
| G5 | L'ancien écran s'ouvre pour la visite, il n'est plus mémorisé. Un choix « Tableau » déjà mémorisé reste lu jusqu'au prochain choix de vue. |
| G6 | Le refus reste jusqu'à « Fermer » ou au glisser suivant. |
| G7 | Bulle masquée (feuille de l'écran) : `MapView.jsx`, partagé, n'est pas à ce lot. |

**Côté serveur, non corrigé ici**
- E8 : les phrases de `etat_carte` (`carte_chantier.py`) ne portent ni jour de semaine ni nom d'équipe ; elles vont encore
  jusqu'à 3 lignes sur une carte.
- E9 : une réserve ouverte n'est dite que si aucun solde n'est à encaisser (`etape_utile`) ; « Mise en service
  aujourd'hui » n'est servie par aucune clé.
- Confirmation du client absente de la liste ; recherche par numéro de série ; puissance de pompe en CV ; montant à
  encaisser pour Planifié et Installé (en construction chez `srv-syntheses` ; l'écran affiche déjà tout montant servi).
- G8 : carte d'Omar Tazi « acompte non reçu » (`etat_et_action`) alors que sa fiche dit « À l'heure ». L'écran
  affiche la phrase servie.

**Contrôles**
- Vrai navigateur (Chromium, 1440 × 900), vrai écran, **réponses serveur simulées** d'après les captures du relecteur :
  menu « Plus » 11 entrées sur 11 au premier plan ; pastilles et tableau immobiles (0 px) avec filtre, résultat vide,
  attente et refus ; Entrée ouvre, Espace saisit, Échap rend la carte ; refus encore lisible après 5,5 s, aucune requête.
  À 390 px : aucun débordement. Fond de carte non chargé (réseau fermé). Captures : `preuves/chantiers-verdict1/`.
- Tests : `src/pages/installations`, `src/features/installations`, `useStatutConfig` : 930 verts, 0 échec ; ShareLink 4 / 4 ;
  eslint 0 ; `check_ownership.py` OK. Un test par écart corrigé dans « Tous les chantiers · verdict 1 », sauf E1, E2, E3,
  E5, E10, G6 et G7, vus au navigateur ou à la capture seulement. Le mode sombre n'a pas été regardé.
- À rejouer sur la pile réelle par un relecteur.

## Garde `check_tests_source_regex.py`

Le test du menu « Plus » lisait la feuille de style. Il est remplacé par `VueParEtape.menuPlus.test.jsx`, qui monte la coque,
le rail et l'écran avec les vraies feuilles, ouvre le menu et compare son rang de peinture à celui de tout l'écran ; ses 11
liens prennent le focus. Rouge si on retire la correction, vert avec. Le menu n'est pas passé dans un portail : `RailChantiers.jsx`
n'est pas à ce lot, et le rang suffit (11 entrées sur 11 vues au premier plan au navigateur).

## CI, garde des couches (`mobile-foundation.test.mjs`)

Le rang du rail était écrit en dur (`2`). Il est ancré au barème : `calc(var(--z-base) + 2)`, même valeur, donc même
empilement. `--z-dropdown` (1000) a été écarté : une carte qu'on glisse (999) serait passée sous le rail. Le test du menu
« Plus » lit maintenant les jetons ; il est toujours rouge sans la règle.

## Verdict 2 (relecteur neuf, pile réelle, tête f731ea1dc)

Travail fait d'après la liste reçue par message : `verdicts-2/Chantiers.md` et `preuve-2/` n'étaient pas poussés à mon dernier
fetch. Mesures au navigateur, réponses serveur simulées, 1440×900, à côté de `Chantiers.dc.html` ouvert dans le même navigateur.
Captures : `lot3/preuves/chantiers-verdict2/`. Pas rejoué sur la pile réelle ; mode sombre non regardé.

| Point | Ce qui a changé | Mesure (écran / maquette) |
|---|---|---|
| 1. Têtes et hauteur | interligne du compteur, pied de page à 20 px, marge basse du tableau retirée | titre y163 / 163 ; sous-titre et montant y183,8 / 183,8 ; colonnes 704 / 704 |
| 2. Ombres | pastilles et bouton Clôturé à l'ombre fine de la maquette ; pastille active sans ombre ; vue active avec la sienne | valeurs de la maquette |
| 3. Milliers | l'espace fine ne mesure que 1,2 px en Archivo 12 px, d'où « 82320 ». Espace insécable ordinaire, sur cet écran seulement (`lib/format.js` est commun, non touché) | 2,4 px |
| 4. Type | « Professionnel » au lieu de « Ind. / Commerce », entier au survol. « Commerce » ou « Industrie » : le serveur ne sert qu'un type pour les deux | une ligne partout |
| 4. Phrases | deux lignes au plus. Les tournures longues prennent les mots de la maquette (« Réception à faire, posé il y a 8 jours », « client à confirmer ») ; le texte servi reste entier au survol ; une phrase inconnue passe telle quelle, coupée à deux lignes | 13 cartes sur 13 sans coupure |
| 4. Dates | jamais coupées ; jour de semaine quand `date_pose` ou `livraison_prevue` confirme la date (« Pose jeu. 24 déc. »), sinon la date seule | |
| 4. Équipe | « Pose jour 2 sur 4 · Équipe Hamza » ; plus de rond vide une fois la pose faite, l'absence d'équipe reste dite au lecteur d'écran | |
| 4. « Tableau complet » | GARDÉ, plus discret. Brief du lot, « Ta mission » : « l'ancien écran et ses gestes (Exporter Excel, Calendrier, Entonnoir) restent joignables (rien n'est supprimé) ». C'est leur seul accès | |
| D2 | survol : « au-dessus de la colonne … » (et « dépôt impossible ») ; dépôt : « en cours d'enregistrement » ; puis l'issue réelle : passé, refusé ou annulé | |
| D3 | une carte non modifiable est un bouton simple, sans `aria-disabled` | |
| D4 | le montant reste sous un filtre ou une recherche. Il porte sur toute l'étape, donc il le dit : « 82 320 DH dus sur l'étape » | hauteur inchangée |
| G6 (tour 1) | le mot « entonnoir » retiré du bandeau de refus | |

**D1, non corrigé : hors de ce lot.** Le dialogue « Passer outre » est celui de tout l'ERP (`src/lib/passeOutre.js`). Il colle
`detail` et `passe_outre_effet`, servis par `regles_etape.py`, puis sa règle fixe. La trace est dite deux fois : « le saut sera
inscrit à l'historique du chantier » (serveur) et « Le geste sera inscrit au journal d'activité » (dialogue).
Proposition : côté serveur, « Le chantier passera par : Matériel commandé, Planifié, En cours, Installé, avec les effets de chaque
étape. » ; côté dialogue, ne garder que « Ce blocage est la règle de l'équipe. Votre passage outre sera inscrit au journal. »

**Côté serveur, dit sans corriger** : « Mise en service aujourd'hui » (Agdal) ; réserve ouverte, numéro de série et CV non servis ;
Omar Tazi rouge sur la carte et « À l'heure » sur sa fiche ; École Al Manar « Solde à encaisser » alors que l'échéance due est celle
de la livraison ; un type distinct pour commerce et industrie.

Contrôles : `src/pages/installations` + `src/features/installations` + `useStatutConfig` 1 062 verts, 0 échec ; après la dernière
retouche (mot « entonnoir »), `src/pages/installations` rejoué seul, 0 échec ; `mobile-foundation` 15/15 ; eslint 0 ;
`check_tests_source_regex` et `check_ownership` OK. Gestes rejoués au navigateur : menu « Plus » 11/11, pastilles immobiles, clavier, refus.

## Verdict 3 (relecteur neuf, tête 9b79a5152)

Mesures au navigateur (Chromium, 1440 de large), **réponses serveur simulées**. Pas rejoué sur la pile réelle ; mode sombre non
regardé. Captures : `lot3/preuves/chantiers-verdict3/`.

| Point | Ce qui a changé | Mesure |
|---|---|---|
| A1 phrase coupée | « 2 articles manquent, acompte non reçu, pose sam. 26 déc. » : le chiffre d'abord, rien de coupé. Une troisième ligne est permise quand trois faits se cumulent | 0 carte coupée sur 13 ; carte de Riad Fassi 179 px au lieu de 162. Les autres cumuls connus du serveur sont raccourcis de même |
| A2 défilement | la cible tactile de « Tableau complet » dépassait de 12 px sous le pied ; elle déborde vers le haut seulement | aucune zone défilante à 900, 800 et 768 px ; molette : le titre ne bouge pas |
| A3 refus en double | la requête du glisser ne déclenche plus la bulle commune : le bandeau est le seul message | 1 bandeau, 0 bulle |
| A3, suites | « Annuler » dans « Passer outre » ne laisse aucun refus à l'écran ; le lecteur d'écran entend « Boulangerie Nour reste à « Signé » ». Réponse jamais arrivée : « l'action a peut-être abouti, vérifiez » | rejoué |
| A5 accents | la recherche ignore accents et casse, dans les trois vues | « kenitra » : 1 sur 13 |
| A6 équipe absente | cercle pointillé remis après la pose, dit « Équipe non renseignée » | 2 cartes |
| A8 libellés | « Pompage agricole », « Matériel complet » (le compte 6 / 6 reste au survol) | |
| A9 lecteur d'écran | « carte à déplacer » au lieu de « draggable » ; le client est nommé, plus la référence | |

**A7, « Tableau complet » : gardé.** Décision : brief du lot, « Ta mission » : « l'ancien écran et ses gestes (Exporter Excel,
Calendrier, Entonnoir) restent joignables (rien n'est supprimé) ». C'est leur seul accès. Le verdict demande que Reda le nomme :
à lui poser. S'il dit non, le lien s'enlève en une ligne, mais ces trois gestes n'ont alors plus d'entrée.

**A8, « Commerce » ou « Industrie » : pas fait.** Le serveur ne sert qu'un type pour les deux, d'où « Professionnel ».

**A4, « Passer outre » : NON CORRIGÉ, aucun des fichiers n'est à ce lot.** Textes proposés, une phrase par idée :

| Idée | Fichier (propriétaire) | Texte |
|---|---|---|
| refus et raison | `installations/regles_etape.py::RAISON_PASSAGE_SANS_BON` (chantiers, lot serveur) | « Passage à « Matériel commandé » refusé : aucun bon de commande fournisseur n'est envoyé pour ce chantier. » |
| effet | `EFFET_PASSAGE_SANS_BON` (même fichier) | « Si vous passez outre, le chantier avancera sans ce bon. » |
| effet d'un saut | `EFFET_SAUT` (même fichier) | « Le chantier traversera : {etapes}, avec les effets de chaque étape. » |
| trace | `src/lib/passeOutre.js::texteDuDialogue` (deploy, tout l'ERP) | « Le geste sera inscrit au journal d'activité. » Retirer « Ce blocage est la règle de l'équipe : vous pouvez le passer outre. » |

Le conseil à l'équipe (« Créez le bon de commande… ») est lu aussi par ceux qui ne peuvent pas passer outre : à servir dans une clé à
part plutôt qu'à supprimer. Mise en page (un paragraphe par phrase) : `src/providers/ConfirmProvider.jsx` ; titre collé en haut :
`src/ui/AlertDialog.jsx`. Les deux sont à deploy et servent tout l'ERP.

**H1, Commercial sans rail ni en-tête : lot transverse** (`coque/CoqueChantiers.jsx`). Le retrait du rail est voulu (ACHT1427,
décision du 19/12/2026 : lecture restreinte à l'état), mais la route est en plein cadre, donc sans le menu de l'ERP non plus :
aucune sortie. Il faut y garder un en-tête avec un lien de retour. « Aucun chantier » vient de la liste servie, vide pour ce
compte ; cause non cherchée.

**H2** (École Al Manar, « Prêt à poser ? 3 sur 4 ») : lot fiche.
**Serveur, non corrigé** : C1 numéro de série dans la recherche ; C2 puissance de pompe en CV ; C3 « Crochets 3 demandés » ;
C4 « 1 réserve ouverte » (École Al Manar).
**À trancher par Reda** : D2, la fiche reprend-elle l'alerte rouge de la carte au lieu de « À l'heure » ? D3, Villa Idrissi, pose
aujourd'hui sans équipe : ambre ou rouge ?

Fichier partagé, en ajout seul : `src/api/installationsApi.js::deplacerChantier`.

Contrôles : `src/pages/installations` + `src/features/installations` 1 206 verts, 0 échec ; `mobile-foundation` 15/15 ; eslint 0 ;
`check_tests_source_regex` et `check_ownership` OK. A1, A3, A5, A6, A8 et A9 ont un test ; A2 n'est vu qu'au navigateur.

## Tour 4 (PROCHE sur 5f8ff3793f)

Travail fait d'après la liste reçue par message : `verdicts-4/` n'était sur aucune branche poussée à mon fetch. Intégration
fusionnée (b94870ccb4). Mesures au navigateur (Chromium), **réponses serveur simulées** ; pas rejoué sur la pile réelle.
Captures : `lot3/preuves/chantiers-tour4/`.

| Point | Ce qui a changé | Mesure |
|---|---|---|
| C4-2 second refus muet | **non reproduit au glisser** : le second 409 (motif demandé) affiche déjà la raison dans le bandeau, qui reste. Un test sur l'exemple du contrat le tient désormais | encore affiché 5 s après, deux fois sur deux |
| Contre-4 recul | le recul de plusieurs étapes du Directeur part au serveur ; dialogue commun. Restent bloqués sur place les deux cas que le serveur refuse à tous : chantier annulé, et Clôturé (se rouvre par sa fiche, avec un motif) | En cours vers Matériel commandé : 1 requête, 1 dialogue |
| Contre C4-2 chevauchement | les cartes rétrécissaient dans une colonne pleine (hauteur minimale fixée) ; elles gardent leur taille et la colonne défile | avant : jusqu'à 38 px à 650 de haut, 71 px à 560 ; après : aucun de 900 à 560 |
| C4-10 après un glisser | la carte dit « Mise à jour… » jusqu'à la relecture, ses autres données restent ; « État à relire » si la relecture échoue. Les totaux prennent la première synthèse reçue au lieu d'attendre la seconde | test |
| C4-7 numéro de série | la recherche interroge le parc posé (même règle qu'Aujourd'hui : 4 signes, dont un chiffre). L'invite de la maquette n'est écrite qu'à qui a le droit de lire le parc | « 2304-1182 » : 1 sur 13 |

**Chemin muet trouvé, lot fiche.** `InstallationDetail.jsx`, enregistrement de la fiche : `if (err?.passe_outre === 'directeur') return`
prend tout refus marqué pour un « Annuler ». Le second refus (motif demandé) est marqué aussi : la fiche se tait. À y distinguer par
`err.motif_requis`, comme le contrat le sert. C'est la seule voie muette que j'ai trouvée ; lue dans le code, non rejouée.

**C4-3, rien changé ici.** La branche `lane/l5ch3-transverse` (78c9edfa0d) garde déjà l'en-tête et le rail au Commercial, avec la
sortie dans « Plus ». En ajouter un ici aurait fait deux en-têtes une fois les branches réunies.

**C4-4, lot fiche.** `coque/BandeauChantier.jsx::etatDelai` écrit « À l'heure » dès que `retard.en_retard` est faux, sans savoir que
la fiche charge encore ; `fiche/FicheChantier.jsx` doit lui passer un état neutre jusqu'au détail servi.

**C4-5, lots transverse et serveur.** Le motif est dans la branche transverse, mais son dialogue garde « Ce blocage est la règle de
l'équipe : vous pouvez le passer outre. Le geste sera inscrit au journal d'activité. » Textes proposés : section « Verdict 3 », A4.

**Laissés tels quels, décision de Reda** : C4-6 réserve ouverte, C4-8 « Tableau complet », C4-9 « Professionnel » et kWc.

## Rejeu des droits (pile ae2cef46ef) : P43-01 et P43-03

Travail fait d'après le message reçu : `rejeu-p4-3/RAPPORT.md` n'était pas dans l'intégration à mon fetch. Tests d'écran seulement ;
rien rejoué sur la pile réelle.

- **P43-01, recul de deux étapes du Directeur au glisser : déjà corrigé dans 3545aadb1d** (« Contre-4 » du tour 4), absent de
  ae2cef46ef et présent depuis dans l'intégration. La règle locale est `KanbanView.jsx::refusDuDepot`. Pour les autres profils, elle
  dit le refus une fois, sans requête.
- **P43-03, Admin Ventes : corrigé.** La page lit le droit de la route d'écriture (`installation_gerer` ; palier Responsable pour un
  compte sans rôle fin). Sans lui, les cartes ne se glissent plus dans « Par étape », « Kanban » et « Calendrier », et les
  changements d'étape, d'installateur ou groupés ne sont plus proposés ; la fiche s'ouvre toujours. Testé avec les droits du registre
  figé : Admin Ventes, Responsable, Directeur.
- **Cause, lot serveur** : dans la LISTE, `peut_modifier` (`serializers.py::get_peut_modifier`, `permissions.py::peut_modifier_la_fiche`)
  n'est faux que pour le Technicien, alors que le détail applique toute la règle du PATCH. Le Planning lit la même clé
  (`peut_modifier_la_fiche`) : à vérifier par son lot.

## Jugement à l'aveugle : ACHT1904, « et sur sa carte »

Constat exact : la carte taisait le client sans nouvelle dès qu'elle était « à régler », et un test figeait cette omission.

- **Corrigé** : la carte et la ligne de la Liste lisent `sans_nouvelle_jours`, servi par chantier, à la place de la liste de la synthèse.
  Sous un « à régler », la carte ajoute « Sans nouvelle, 8 jours » (phrase entière au survol) ; la Liste écrit la phrase entière.
  Le seuil reste au serveur : clé nulle, rien d'affiché.
- **Test vx192 réécrit** : deux lignes quand la clé est servie, la ligne « à régler » seule sinon ; plus `exemple_manque` du contrat.
- **« Fini quand » relu mot à mot** : « chantier actif sans nouvelle depuis sept jours révolus » : `jours_sans_nouvelle`, seuil 7, ni annulé
  ni clôturé (lu dans le code, tests Python non lancés ici) ; « signalé sur Aujourd'hui » : test existant de l'écran, vert ;
  « et sur sa carte » : cette correction. La « preuve en direct » de la tâche (geste « Donner des nouvelles ») n'a pas été rejouée
  sur la pile réelle ; je n'ai pas coché la tâche.

Hauteurs mesurées (Chromium, réponses simulées, cartes de 177 px de large à 1440 comme la maquette) :

| Carte « à régler » | Maquette | Sans la ligne | Avec la ligne |
|---|---|---|---|
| Omar Tazi, phrase de 2 lignes | absent | 144 | 165 |
| Riad Fassi, phrase de 3 lignes | 162 (phrase de 2 lignes) | 179 | 200 |

La ligne coûte 21 px à 1440 ; à 1280 elle passe sur deux lignes et coûte 38 px. Les cartes sans ce fait ne changent pas.
Captures : `lot3/preuves/chantiers-acht1904/`.

## Critique du tour 5, et points du tour 4 rejoués

**Filtre « Matériel manquant » (S5) : corrigé.** Il lit `materiel_manquant`, la règle de la pastille, au lieu de
`materiel_resume.manques`. Aucun test ne tenait ce filtre ; le nouveau (deux clés opposées, Par étape et Liste) échoue sans la correction.
Reste voulu par le serveur : une carte « En cours » peut dire « Manque 2 » hors du filtre, qui ne compte que les chantiers à venir.

**« Pose prévue le 21 déc. » pour une date passée : à corriger au serveur, encore ouvert.** L'écran ne compose pas cette phrase : il
affiche `etat_carte.libelle` (sur la carte, « Pose prévue le » y est seulement raccourci en « Pose le »). Elle vient de
`carte_chantier.py::_etape_avant_pose` (`pose = f'Pose prévue le …'`) et de `phrase_du_fait('acompte')`, qui ne regardent pas si la date
est passée ; la fin de pose étant future, le retard ne prend pas le relais. Un test tient que l'écran rend les mots servis sans y ajouter
« prévue ».

**Points du tour 4**, intégration a082bca984 fusionnée, Chromium à 1440 × 900, **réponses serveur simulées** ; pas rejoué sur la pile réelle.

| Point | Relevé | Où |
|---|---|---|
| C4-1 côté écran | retard servi : phrase rouge dite une fois, filtre « En retard » = Hôtel Al Kasbah seul. Le calcul du retard est au serveur, non vérifié ici ; la reprise (« reprise dim. 27 ») n'est pas dans la phrase servie | rien à changer |
| C4-2 | saut Signé vers En cours : champ de motif, bouton inactif sans motif, puis la carte arrive dans sa colonne. Second refus : bandeau encore là après 5 s | transverse, fusionné |
| P43-01 | recul de deux étapes : même dialogue, motif envoyé, carte déplacée. Responsable : un bandeau, 0 requête | 3545aadb1d |
| P43-03 | Admin Ventes : aucune carte déplaçable, 0 requête | 4dcb32dacd |
| C4-3 | Commercial : en-tête et rail (Chantiers, Matériel, Parc posé, Plus) | transverse, fusionné |
| C4-4 | fiche ralentie de 2,5 s : « Chargement… » neutre, puis l'état servi ; jamais « À l'heure » | fiche, fusionné |
| C4-5 | **partiel** : le titre reste collé en haut du dialogue, et le texte finit encore par la règle de l'équipe et la trace au journal | dialogue commun, lot transverse |
| C4-10 | carte jamais sans état dans les relevés suivant le geste ; attente « Mise à jour… » tenue par un test | 3545aadb1d |

Vu en passant, lot transverse : pour le Commercial, la page montre une pastille « 0 » seule, sans titre à côté.
Captures : `lot3/preuves/chantiers-tour5/`.

## Réponse au tour 5 (C5-1 à C5-8)

Fait d'après le message : `verdicts-5/` n'était pas dans l'intégration à mon fetch. Mesures Chromium, **réponses serveur simulées**.

| Point | État | Détail |
|---|---|---|
| C5-1 numéro de série | **écran prêt, serveur à faire** | voir ci-dessous |
| C5-2, C5-8 « Passer outre » | fait | titre à 21 px du haut comme de la gauche ; trace dite une fois. Le texte vit dans `lib/passeOutre.js`, commun à tout l'ERP : la phrase « Ce blocage est la règle de l'équipe… » disparaît partout, et « inscrit au journal d'activité » n'est ajouté que si l'effet servi ne dit pas déjà où le geste est inscrit |
| C5-3 réserve ouverte | **serveur à faire** | `carte_chantier.py::etape_utile`, étape Réceptionné : `reste_a_payer` passe avant `reserves_ouvertes`, et la réserve y est « à surveiller » ; l'étape Installé ne la dit pas. L'écran affiche la phrase dès qu'elle est servie (test) |
| C5-4 « reprise… » | **serveur à faire** | `carte_chantier.py::etat_et_action` ne sert que « En retard de N jours ». Trouvé en l'essayant : l'écran aurait dit « dim. dim. 27 déc. » si le serveur écrit le jour ; corrigé |
| C5-5 invite coupée | fait | la croix invisible du champ prenait la place de la dernière lettre |
| C5-6 faux « Aucun chantier » | fait | la réponse périmée est ignorée, qu'elle arrive avant ou après la bonne ; le test échoue sans la correction |
| C5-7 « 0 » seul | fait | « 0 chantier » |

**C5-1, à router au serveur synthèses.** Les numéros relevés sur le toit sont dans `ComponentSerial` (`intervention.serials`) ; la recherche ne
lisait que le parc (`sav/equipements/?search=`), où ils n'entrent que plus tard. L'écran interroge maintenant AUSSI
`GET /api/django/installations/chantiers/?search=SN-ATLAS-0001` et garde les `id` rendus. Il manque dans
`InstallationViewSet.search_fields` : `interventions__serials__numero_serie` et `equipements__numero_serie`. Réponse attendue : la liste
paginée habituelle, chaque chantier une seule fois. Aujourd'hui aucun champ de recherche ne lit un numéro de série, donc 0 résultat
(lu dans le code ; je n'ai pas interrogé le serveur). Tant que ce n'est pas fait, l'invite promet plus que ce que la recherche trouve.

**« Sans nouvelle, N jours », hauteur mesurée.** Sous un « à régler », la ligne passe à 12 px et tient sur une ligne jusqu'à 100 jours. À 1440,
la maquette a des cartes de 145 et 162 px : 162 (Omar Tazi, sans type), 163 (réserve ouverte, « En retard de 4 jours »), 180 quand la
phrase « à régler » prend déjà deux lignes. À 1280 : 178 à 213. Un test jsdom ne mesure pas une hauteur : vitest tient le texte
court et les deux lignes, la hauteur est tenue par la mesure ci-dessus.
Captures : `lot3/preuves/chantiers-tour6/`.

## Réponse au tour 6

D'après le message : `verdicts-6/` n'était pas dans l'intégration à mon fetch. Mesures Chromium, **réponses serveur simulées**.
Tests : `KanbanView.vx192.test.jsx` (K), `InstallationsPage.cht28.test.jsx` (P), `axiosRefreshRace.test.mjs` (A).

| Point | État | SHA | Test / raison |
|---|---|---|---|
| C5-1 numéro de série | **NON FAIT, serveur** | `68d3ed31a2` (écran, tour 5) | voir « À router » ; l'écran envoie déjà la requête |
| C5-2 « Passer outre », un pas | fait | `4f4ac000b4` | A « passe-outre court » ; une phrase, le motif, le champ. Un saut de plusieurs étapes garde le refus et ses conséquences (stock sorti, garantie) |
| C5-3 réserves ouvertes | fait | `6d497b36dc` | K « … réserve(s) ouverte(s) » ; seconde ligne lue dans `reserves_ouvertes`, l'argent garde la première ; carte et Liste |
| C5-4 « reprise » (Kasbah) | **NON FAIT, serveur** | — | la liste ne sert que « En retard de N jours » et aucune date de reprise ; l'écran l'affiche entière dès qu'elle est servie (K, tour 5) |
| C5-6 cadre effacé | fait | `92ff732a32` | P « « Mes chantiers » vide puis « Tous » » ; cadre et cartes grises jusqu'à la réponse (2,5 s simulées) |
| C5-8 mots du type | fait | `f235313d28` | K « C5-8 » ; mots servis, ceux de la fiche. Coût : « Industriel / Commercial » prend deux lignes, carte plus haute de 16 px |
| C6-2 manques cachés | **écran prêt, serveur à faire** | `33abeb5867` | K « manques servis en plus » ; une seule phrase est servie aujourd'hui, rien ne change donc encore à l'écran |
| C6-3 rien ne bouge | fait | `a31004162d` | K « carte lâchée » ; « Passage à « … » en cours… » dès le lâcher, carte ni ouvrable ni glissable |
| C5-9, C5-10 | non faits | — | attendent Reda |

**À router au serveur (aucun n'est dans les branches poussées à cette date).**
- C5-1 : `GET /api/django/installations/chantiers/?search=SN-ATLAS-0001`. Ajouter à `InstallationViewSet.search_fields`
  (`views/installation.py`) `interventions__serials__numero_serie` et `equipements__numero_serie`, chaque chantier une seule fois.
  L'invite garde « numéro de série » : c'est vrai pour les numéros déjà au parc, faux pour ceux relevés sur le toit. Si le serveur ne
  le fait pas dans ce lot, retirer ces mots.
- C5-4 : `carte_chantier.py::etat_et_action`, attendu « En retard de 2 jours, reprise dim. 27 déc. ».
- C6-2 : `carte_chantier.py::_etape_avant_pose` s'arrête au premier manque. Servir les suivants dans
  `etat_carte.autres`, liste de phrases (`["Client à confirmer", "Date de pose à fixer"]`), vide ou absente s'il n'y en a pas. L'écran dit
  alors « + 2 autres » et les nomme au survol et au lecteur d'écran.

Hauteurs à 1440 px : 145 à 183 px avec les réserves et le type en entier (maquette : 145 et 162).
Captures : `lot3/preuves/chantiers-verdict6/`.

### P46-06 (rejeu des droits) — le compte du technicien : **serveur, rien à corriger à l'écran**

Le titre « N chantiers en cours » est l'écran « Tous les chantiers » : il affiche tel quel `en_cours` servi par la synthèse, et les cartes la
liste servie. Lu dans le code, pas rejoué sur un serveur. Trois lectures à aligner :

| Route | Portée aujourd'hui |
|---|---|
| `GET /api/django/installations/chantiers/` | `InstallationViewSet.get_queryset` → `scoper_chantiers` : responsable ou créateur, jamais l'affecté |
| `GET /api/django/installations/chantiers/synthese/` (`en_cours`, compteurs) | même `get_queryset` |
| `GET /api/django/installations/chantiers/?mine=1` | en plus, `technicien_responsable = lui` seulement |

La portée du Planning est `planning_semaine.py::_miennes` : interventions affectées, équipe dont il est membre ou chef, équipe ponctuelle.
`selectors.py::scoper_chantiers_du_technicien` existe déjà mais ne lit que `Intervention.technicien`, pas les équipes : le reprendre tel
quel laisserait un écart avec le Planning. À décider en connaissance de cause : le commentaire de `get_queryset` borne exprès les listes
(ACHT50, ACHT79) ; ces chantiers de plus deviennent visibles au technicien, l'écriture doit rester bornée.

## Réponse au tour 7

`verdicts-7/` n'était pas dans l'intégration à mon fetch. Mesures Chromium, **réponses serveur simulées**. Chaque correction a un test vu rouge avant.

| Point | État | SHA | Test / raison |
|---|---|---|---|
| C5-1 numéro de série | **NON FAIT, serveur** (déjà dit aux tours 5 et 6) | — | terme suivi jusqu'à la requête, ci-dessous |
| C6-2 manques cachés | **moitié faite** | `adb31b98b0` | « Date de pose à fixer » (Idrissi) en seconde ligne, lue dans `date_pose` servi nul. « Client à confirmer » (Bennani) : la liste ne le sert pas, **serveur** ; « + N autres », sur sa ligne, s'affiche dès que `etat_carte.autres` est servi |
| C7-1 un chantier au lieu de trois | **serveur** | — | aucun filtre « responsable » à l'écran : « Tous » n'envoie ni `mine` ni technicien, « Mes chantiers » envoie `?mine=only`, que le serveur traduit par `technicien_responsable=lui` |
| C7-2 type sur deux lignes | fait | `d6be5cfac0` | une ligne ; le mot trop long se coupe (« Industriel / Com… · 16 kWc »), entier au survol et au lecteur d'écran, la puissance jamais. Les mots entiers ne tiennent pas dans 153 px |
| Recherche « kasbah marrakech » | fait | `a6d497e5b6` | chaque mot est cherché dans tous les champs |
| Kasbah « reprise » | **NON FAIT, serveur** | — | aucune date de reprise n'est servie (`carte_chantier.py::etat_et_action`) |
| `#fff` en dur | poussé | `6039c228ef` | `node --test` vert |

**C5-1, le terme suivi de bout en bout.**
1. À l'écran, taper `SN-ATLAS-0001` envoie, relevé au navigateur : `GET /api/django/sav/equipements/?search=SN-ATLAS-0001&page=1&page_size=200`
   et `GET /api/django/installations/chantiers/?search=SN-ATLAS-0001&page=1&page_size=200`. Le terme part donc au serveur.
2. La vraie requête SQL de la seconde route, construite avec le code du dépôt sans base, ne lit que : référence, nom et prénom du client,
   ville, référence du devis, nom de l'installateur. **Aucun numéro de série.** La première ne lit que le parc posé.
3. Les numéros relevés pendant une intervention sont dans `installations_componentserial` (`slot_cle` = l'emplacement).
4. Correction : ajouter `interventions__serials__numero_serie` et `equipements__numero_serie` à `InstallationViewSet.search_fields`
   (`views/installation.py`). Vérifié de la même façon : les deux chemins existent, la requête lit alors
   `installations_componentserial.numero_serie` et `sav_equipement.numero_serie` dans un `EXISTS`, donc sans doublon. L'écran n'a rien à changer.
   Pour le Technicien, le chantier doit aussi être dans sa portée (C7-1).

Hauteurs à 1440 px : 144 à 183 px. Capture : `lot3/preuves/chantiers-verdict7/`.

### « Prêts à poser » : un seul nombre avec l'accueil

Un chantier complet sans date compte « prêt à poser ». La pastille ET le filtre lisent les deux listes servies par
`chantiers/synthese/` (`prets_a_poser` et `prets_a_dater`, chaque chantier une fois), comme l'accueil : 2 chantiers complets sans date
donnent 2 des deux côtés (test vu rouge avant). Règle dans `features/installations/pretsAPoser.js` ; `AujourdhuiChantiers.jsx::pretsAPoser`
garde encore sa copie, même calcul, et peut l'importer (session de l'accueil).
Reste au serveur : `synthese_chantiers.py::synthese` sert toujours `filtres.prets_a_poser` sans les chantiers à dater ; l'écran ne lit plus ce
nombre quand la liste est servie.

## Réponse au tour 8

| Point | État | Preuve |
|---|---|---|
| C5-1 | Fait à l'écran : la recherche appelle `chantiers/?serie=` (relevés de la pose et parc), « Chargement… » pendant la recherche, « 0 chantier pour ce numéro de série » si rien, panne dite à part ; le champ ne promet le numéro de série qu'avec un droit du module et tant que le serveur ne répond pas `serie_ignoree`. Marche en réel une fois `lane/l5ch3-srv-syntheses` repliée | tests vus rouges avant ; pas essayé sur la vraie pile |
| C7-1 | L'écran n'ajoute aucun filtre par technicien : quatre chantiers servis à un Technicien, dont trois d'un autre responsable, s'affichent tous sous « Tous » et sous « Mes chantiers » (`ef5f6e30b1`). Le reste est la portée du serveur | test |
| C8-1 | Poussé avant ce verdict (`65a1f3245e`) : pastille et filtre lisent les deux listes servies, comme l'accueil | test vu rouge avant |
| C7-2 | « Industriel / Commercial » entier, sur une ligne ; sa puissance suit alors la ville (« Mohammedia · 120 kWc ») (`31ec00cb3f`) | capture, 1440 et 1280 px |
| C8-2 | Le dossier réseau a sa propre ligne, passe à la ligne si besoin ; la coupure à trois lignes est retirée (`dd67212e6f`) | capture |
| C5-4 | Reste au serveur : `carte_chantier.py::etat_et_action` ne sert pas le jour de reprise ; l'écran affiche la phrase servie | lecture du code |
| « Aucun relevé » pendant le chargement | Non reproduit : `SerialsPanel` affiche son état de chargement tant que la liste ou les attendus n'ont pas répondu | essai jetable, deux lectures lentes |

Capture (serveur simulé, pas la vraie pile) : `lot3/preuves/chantiers-verdict8/v11-cartes.png`.
