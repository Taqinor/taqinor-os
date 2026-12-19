# Carte de rejeu lotP2 — acceptation en direct de ACAL1204 à ACAL1253 et ACAL1256 à ACAL1277 (ACAL1254)

Lot P2, branche `lot50/rr-2`. Cette carte dit, pour les 72 identifiants demandés par ACAL1254, quel enregistrement les couvre déjà, ce que les scripts de ce lot rejouent en plus, et ce qui ne s'automatise pas. Le plan n'est pas coché ici : cocher reste le geste de l'orchestrateur après la relecture des preuves.

Méthode : les enregistrements sont ceux de `docs/audits/acceptation/ACAL/` (`*.md` et `*.results.json`). Un identifiant est « couvert » quand il figure dans le champ `couvre:` d'un enregistrement (ou, pour ACAL1244 et ACAL1271, dans une étape `L43.REJEU.PASS`). Un enregistrement qui ne fait que citer l'identifiant dans son texte est listé à part (« mentions »), il ne vaut pas couverture. Les noms d'enregistrement s'écrivent sans le préfixe `2026-` (mois-jour-empreinte). Des traces existent sous `docs/audits/acceptation/ACAL/traces/` pour 1222, 1252, 1253, 1260, 1272 : elles ne sont pas dans un `couvre:`, ce sont des preuves partielles (voir « Rejoués ici »).

## Déjà couverts (table des 72 identifiants)

Résultat du script de dépouillement : 62 identifiants ont un enregistrement qui les couvre ; 10 n'en ont aucun : ACAL1216, 1218, 1219, 1221, 1222, 1242, 1252, 1253, 1260, 1272.

| id | état au plan | écran | enregistrement(s) qui couvre(nt) | mentions seules | rejoué ici |
|---|---|---|---|---|---|
| ACAL1204 | coché | generateur | `12-19-4777b657c` | aucune |  |
| ACAL1205 | coché | generateur | `12-15-2c95c8894` | aucune |  |
| ACAL1206 | coché | generateur | `12-04-89ca26be9` | aucune |  |
| ACAL1207 | coché | generateur | `12-15-ba5a72ecf` | aucune |  |
| ACAL1208 | coché | generateur | `12-04-89ca26be9` | aucune |  |
| ACAL1209 | coché | generateur | `12-19-4777b657c` | aucune |  |
| ACAL1210 | coché | generateur | `12-04-89ca26be9` | aucune |  |
| ACAL1211 | coché | generateur | `12-15-2c95c8894` | aucune |  |
| ACAL1212 | coché | generateur | `12-19-e6900644e` | `12-19-4777b657c` |  |
| ACAL1213 | coché | generateur | `12-19-e6900644e` | `12-19-4777b657c` |  |
| ACAL1214 | coché | generateur | `12-19-e6900644e` | `12-19-4777b657c`, `12-19-7fe1d57d8`, `12-19-916141c3f`, `12-19-aafbccaf5`, `12-19-d80e98954`, `12-19-d9baa91cf`, `12-19-f7ada9ab0` |  |
| ACAL1215 | coché | generateur | `12-19-4777b657c` | aucune |  |
| ACAL1216 | BLOCKED, preuve en direct due | generateur | aucun | aucune | oui |
| ACAL1217 | coché | moteur | `12-19-7fe1d57d8` | `12-04-89ca26be9` |  |
| ACAL1218 | BLOCKED, preuve en direct due | moteur | aucun | aucune | oui |
| ACAL1219 | BLOCKED, sans objet | moteur | aucun | aucune |  |
| ACAL1220 | coché | moteur | `12-19-d9baa91cf` | `12-19-916141c3f` |  |
| ACAL1221 | BLOCKED, preuve en direct due | moteur | aucun | aucune | oui |
| ACAL1222 | BLOCKED, preuve en direct due | devis | aucun | aucune | oui |
| ACAL1223 | coché | devis | `12-04-2a28c75b2` | aucune |  |
| ACAL1224 | coché | devis | `12-04-89ca26be9` | aucune |  |
| ACAL1225 | coché | devis | `12-04-89ca26be9` | aucune |  |
| ACAL1226 | coché | devis | `12-04-89ca26be9` | aucune |  |
| ACAL1227 | coché | devis | `12-19-4777b657c` | aucune |  |
| ACAL1228 | coché | devis | `12-19-7fe1d57d8` | `12-18-8f4cdcb65`, `12-19-916141c3f`, `12-19-d80e98954`, `12-19-d9baa91cf`, `12-19-f7ada9ab0` |  |
| ACAL1229 | coché | devis | `12-18-8f4cdcb65` | `12-15-ba5a72ecf` |  |
| ACAL1230 | coché | devis | `12-19-4777b657c` | aucune |  |
| ACAL1231 | coché | devis | `12-19-4777b657c` | aucune |  |
| ACAL1232 | coché | lead | `12-15-ba5a72ecf` | aucune |  |
| ACAL1233 | coché | devis | `12-19-d9baa91cf` | `12-18-8f4cdcb65`, `12-19-916141c3f` |  |
| ACAL1234 | coché | lead | `12-19-d9baa91cf` | `12-18-8f4cdcb65`, `12-19-916141c3f`, `12-19-d80e98954` |  |
| ACAL1235 | coché | lead | `12-15-995559b88` | aucune |  |
| ACAL1236 | coché | devis | `12-19-d9baa91cf` | `12-18-8f4cdcb65`, `12-19-916141c3f`, `12-19-d80e98954` |  |
| ACAL1237 | coché | devis | `12-19-d9baa91cf` | `12-18-8f4cdcb65`, `12-19-916141c3f`, `12-19-d80e98954` |  |
| ACAL1238 | coché | devis | `12-19-d9baa91cf` | `12-18-8f4cdcb65`, `12-19-916141c3f`, `12-19-d80e98954` |  |
| ACAL1239 | coché | devis | `12-19-d9baa91cf` | `12-18-8f4cdcb65`, `12-19-916141c3f`, `12-19-d80e98954` |  |
| ACAL1240 | coché | devis | `12-15-2c95c8894` | aucune |  |
| ACAL1241 | coché | devis | `12-19-916141c3f` | aucune |  |
| ACAL1242 | BLOCKED, sans objet | devis | aucun | aucune |  |
| ACAL1243 | coché | lead | `12-15-995559b88` | aucune |  |
| ACAL1244 | coché | lead | `12-19-d80e98954:etape:L43.REJEU.PASS` (étape), `12-19-d9baa91cf` | `12-18-8f4cdcb65`, `12-19-916141c3f` |  |
| ACAL1245 | coché | transverse | `12-19-7fe1d57d8` | aucune |  |
| ACAL1246 | coché | calepinage | `12-05-2a28c75b2` | aucune |  |
| ACAL1247 | coché | calepinage | `12-15-995559b88` | aucune |  |
| ACAL1248 | coché | calepinage | `11-23-f7d5f1a7e` | aucune |  |
| ACAL1249 | coché | calepinage | `12-15-bdcd40f2b` | aucune |  |
| ACAL1250 | coché | calepinage | `12-19-4777b657c` | aucune |  |
| ACAL1251 | coché | calepinage | `12-15-b41ddcea3` | aucune |  |
| ACAL1252 | BLOCKED, preuve en direct due | calepinage | aucun | aucune |  |
| ACAL1253 | BLOCKED, preuve en direct due | calepinage | aucun | aucune | oui |
| ACAL1256 | coché | generateur | `12-15-995559b88` | aucune |  |
| ACAL1257 | coché | devis | `12-04-2a28c75b2` | aucune |  |
| ACAL1258 | coché | generateur | `12-15-995559b88` | aucune |  |
| ACAL1259 | coché | generateur | `12-15-bdcd40f2b` | aucune |  |
| ACAL1260 | non coché | devis | aucun | aucune | oui |
| ACAL1261 | coché | devis | `12-04-89ca26be9` | aucune |  |
| ACAL1262 | coché | generateur | `12-04-89ca26be9` | aucune |  |
| ACAL1263 | coché | generateur | `12-19-916141c3f` | `12-18-8f4cdcb65`, `12-19-d80e98954` |  |
| ACAL1264 | coché | generateur | `12-19-4777b657c` | aucune |  |
| ACAL1265 | coché | devis | `12-19-7fe1d57d8` | aucune |  |
| ACAL1266 | coché | moteur | `12-04-89ca26be9` | aucune |  |
| ACAL1267 | coché | calepinage | `12-05-2a28c75b2` | aucune |  |
| ACAL1268 | coché | calepinage | `12-06-702c2e3f5` | aucune |  |
| ACAL1269 | coché | lead | `12-05-2a28c75b2` | aucune |  |
| ACAL1270 | coché | lead | `12-15-ba5a72ecf` | aucune |  |
| ACAL1271 | coché | lead | `12-19-916141c3f`, `12-19-d80e98954:etape:L43.REJEU.PASS` (étape) | aucune |  |
| ACAL1272 | BLOCKED, preuve en direct due | calepinage | aucun | aucune | oui |
| ACAL1273 | coché | calepinage | `11-23-f7d5f1a7e` | aucune |  |
| ACAL1274 | coché | calepinage | `11-23-f7d5f1a7e` | aucune |  |
| ACAL1275 | coché | calepinage | `12-15-2c95c8894` | aucune |  |
| ACAL1276 | coché | deploy | `12-19-e6900644e` | `12-19-4777b657c`, `12-19-916141c3f`, `12-19-d80e98954` |  |
| ACAL1277 | coché | deploy | `12-04-89ca26be9` | aucune |  |

## Rejoués ici (jamais couverts, avec preuve à rejouer)

Tous les scripts sont des scripts node autonomes (`node frontend/e2e/rejeux/<script>.mjs`) qui importent `_commun.mjs`, journalisent en jsonl `{tache, clause, verdict, texte_lu, capture, url, taille}`, et ne cliquent jamais envoi, acceptation, signature, « Copier le lien » ni suppression. Compte : un compte de revue de la société de revue, mot de passe lu à l'exécution (variable `MOT_DE_PASSE`). Navigateur : Chromium (WebKit non disponible ici). Aucun mot de passe ni adresse de serveur n'est écrit dans un fichier.

| id | clause rejouée (phrase du plan) | script::clause | dossier et taille | joué ici (pile locale de démo) |
|---|---|---|---|---|
| ACAL1216 | lead sans facture : aucune économie d'exemple (9 160 MAD), « renseignez la facture » | `lotP2-generateur-lead-bureau.mjs` ::ACAL1216 | `LEAD_SANS_FACTURE` (pas de valeur par défaut : le plan ne nomme pas de lead), bureau 1440 × 900 | oui, sur un lead résidentiel local sans facture : PASS (« Données insuffisantes pour dimensionner le devis : renseignez la facture d'électricité d'hiver … »). Sur la copie de revue : fournir le lead. |
| ACAL1260 | lead 151 (7,5 CV, triphasé 380 V, 8 h) : kW 5,5 « tiré des CV du lead » | `lotP2-generateur-lead-bureau.mjs` ::ACAL1260 (kW) | `LEAD_POMPAGE` (défaut 151), bureau 1440 × 900 | oui, lead local équivalent en « pompe existante » : FAIL attendu, le champ « Plaque : puissance (kW) » reste vide et le kW n'est montré que dessous (« ≈ … kW dérivé des CV ») ; écart au plan, décision D-ACAL-293 ouverte, pas une régression du script |
| ACAL1260 | l'alimentation est « tri » | idem ::ACAL1260 (alimentation) | idem | oui : PASS (`#gen-plaque-phases` = tri) ; NON_PROUVE si le bloc plaque est absent (lead non « pompe existante ») |
| ACAL1260 | heures actuelles 8, heures solaire vides | idem ::ACAL1260 (heures) | idem | oui : PASS (8, `#gen-heures` absent) |
| ACAL1272 | téléphone 390 × 664 : « Terminer le tracé » et « Annuler le dernier point », une ligne, entiers, au moins 44 × 44, rien dessus ; un tap pose un coin | `lotP2-trace-tactile.mjs` ::ACAL1272 (4 clauses au téléphone) | `CALEPINAGE_TRACE` (calepinage sans toit ; sinon le script crée un lead et un calepinage jetables listés par `brouillon()`), atelier `/calepinage/<id>?mode=expert`, 390 × 664 tactile | oui : 4 PASS (Terminer 139 × 44, Annuler 181 × 44, une ligne, rien dessus) |
| ACAL1272 | tablette 820 × 1180 : mêmes clauses, la bulle d'état ne recouvre pas les boutons | `lotP2-trace-tactile.mjs` ::ACAL1272 (4 clauses à la tablette) | idem, 820 × 1180 tactile | oui : 4 PASS (bulle d'état à y 924–948, sans recouvrement) ; la trace antérieure notait un défaut S2 (bulle sur les boutons), non reproduit ici |
| ACAL1222 | choix premium du dialogue PDF : « Devis premium — options, analyse, garanties », sans « 3 pages » ; PDF sans étude = 3 pages | `lotP2-pdf-devis-bureau.mjs` ::ACAL1222 | `DEVIS_PREMIUM` (défaut 72), bureau 1440 × 900 | non : le devis 72 n'existe pas sur la pile locale (5 devis) ; syntaxe vérifiée seulement. La trace du 15/12 (devis 72 absent de la démo) reste la seule lecture : libellé tenu, mais le texte `pdf-etude-condition` garde « garde ses 3 pages » |
| ACAL1221 | CGV : puce « Tarifs de référence : barème national de l'électricité », sans « ONEE/SRM » | `lotP2-pdf-devis-bureau.mjs` ::ACAL1221 | `DEVIS_CASABLANCA` (défaut = `DEVIS_PREMIUM`, il faut un brouillon d'un client de Casablanca), bureau | non : syntaxe seulement |
| ACAL1218 | brouillon « avec batterie » : économie 11 204 MAD/an partout, page 4 : facture avec = facture sans − 11 204 | `lotP2-pdf-devis-bureau.mjs` ::ACAL1218 | `DEVIS_ECONOMIE` (défaut 11204) sur le devis `DEVIS_PREMIUM`, bureau | non : syntaxe seulement |
| ACAL1253 | la copie du calepinage 9 désigne explicitement l'onduleur de l'original ; même P50, pas de + 1,9 % | `lotP2-copie-onduleur-lecture.mjs` ::ACAL1253 (3 clauses) | `CALEPINAGE_ORIGINE` (défaut 9), `CALEPINAGE_COPIE` (sans défaut : la duplication est une écriture, geste manuel), bureau | partiellement : les lectures `entree-electrique/` et `resultat/` répondent 200 sur la pile locale ; sans copie fournie, les 3 clauses sont NON_PROUVE (sur un calepinage vide aussi : pas d'onduleur) |

## Non automatisables ou hors de ce lot

| id | état au plan | pourquoi pas de script |
|---|---|---|
| ACAL1219 | BLOCKED, sans objet (D-AMOT-12 = écran seulement) | décision sans code : rien au PDF, rien à rejouer. |
| ACAL1242 | BLOCKED, sans objet (D-APUB-6 = garder) | décision sans changement de code. |
| ACAL1252 | BLOCKED, preuve en direct due | geste de production en lecture seule (liste « pluriannuel », commande `acal_dryrun_annee_moyenne --dry-run`) : appartient à l'orchestrateur. Trace du 15/12 : 9 résultats lus sur la démo, 0 concerné. |
| ACAL1253 (partie production) | idem | le chiffre « + 1,9 % » est propre au calepinage 9 de production ; la duplication d'un calepinage est une écriture que les scripts ne font pas. Geste : dupliquer le 9 vers un autre lead, lancer la simulation de la copie, puis jouer `lotP2-copie-onduleur-lecture.mjs` avec `CALEPINAGE_COPIE`. |
| ACAL1260 (persistance) | non coché | « enregistrer puis relire » exige d'écrire un devis ; non jouée. Les « données absentes n'écrivent rien » ne se prouvent pas sans enregistrer non plus. |
| ACAL1218, ACAL1221, ACAL1222 | BLOCKED | automatisés dans `lotP2-pdf-devis-bureau.mjs` mais à jouer sur la copie de revue (devis 72 et brouillon d'un client de Casablanca) : non jouables sur la pile locale de démo faute de ces dossiers. |
| ACAL1260 | non coché | l'identifiant n'est pas coché au plan : le rejeu documente l'écart (kW vide) sans cocher quoi que ce soit. |

## Limites dites

- `eslint` ne couvre pas `frontend/e2e/rejeux/*.mjs` (la configuration vise `**/*.{js,jsx}` et `e2e/**/*.js`) : seul `node --check` a été passé sur chaque script.
- Le socle n'expose pas `isMobile` : au tactile, seul `hasTouch` est actif (la spec d'origine `calepinage_tactile.spec.js` demandait les deux).
- Le socle écarte les boîtes de dialogue `beforeunload` : le script tactile défait ses points avant de changer de taille pour ne pas être interrompu.
- Brouillons laissés sur la pile locale de démo par les rejeux : trois leads (dont celui du script tactile) et un calepinage jetable ; aucun sur la copie de revue.
