# Contrat de sortie : module SAV (go-deep L5, brouillon écrit le 01/01/2027, avant tout relecteur)

Règle : une cible absente de ce fichier ne bloque jamais un merge plus tard. Une cible présente se mesure à chaque
tour. On peut resserrer un seuil (une ligne au journal, avec la raison), jamais le relâcher pour sortir.
Tous les seuils sont des valeurs de départ, non calibrées. **Ce brouillon est à valider par la session du poste :
elle seule peut mesurer sur l'ERP d'essai.**

En-tête
- Demande, mot pour mot : « run the L5 campaign of the SAV (after-sales) module of TAQINOR OS, as far as a cloud
  session can take it » ; objectif du fondateur (01/01/2027) : le meilleur sur trois axes jugés à part, fonctions,
  facilité, beauté.
- Régime : EXISTANT, lu sur `origin/main@6376250dd` ; niveau : L5.
- Écrans dans le périmètre (liste fermée, `SYNTHESE.md` section 6) : (1) `/sav`, file et fiche du ticket, avec la
  fenêtre « Nouveau ticket » ; (2) clôture sur téléphone ; (3) page publique `/suivi/:token` et `/e/:token` ;
  (4) fiche équipement, garantie et dossier de retour au fabricant. Écrans CENTRAUX : (1) et (2).
- Hors périmètre (signalé, jamais touché) : `frontend/src/pages/interventions` (Chantiers), `apps/monitoring`,
  ventes, reporting, paramètres, portail client, documents. Écrans SAV non redessinés : base de connaissances,
  problèmes, rapport SLA, calendrier (sauf la date), cockpit (liens seulement), alarmes (un bouton), contrats.
- Références nommées : fonctions : ServiceM8 (files d'attente), Enphase (matériel et main-d'œuvre séparés) ;
  facilité : ServiceTitan (clôture), Zendesk et Attio (panneau de détails) ; beauté : Linear (liste), Stripe
  (badges d'état), Uber Eats (suivi client). Maquettes : `maquettes/*.html`. Attention : ces références sont
  connues par des résumés de moteur de recherche, aucune page n'a été ouverte ni capturée (voir `ETAT.md`).
- Appareils et vues : bureau 1440 × 900 (écrans 1 et 4) ; téléphone 390 × 844 tactile (écrans 2 et 3) ; thème clair
  d'abord, sombre ensuite.

## 1. Critères

| id | Axe | Critère | Seuil de sortie | Mesure (qui, comment) |
|---|---|---|---|---|
| K1 | tous | constats S1-S2 ouverts | 0 | registre |
| K2 | tous | constats S3 ouverts par écran | 3 au plus par écran | registre |
| K3 | tous | corrections contre-vérifiées par un agent neuf | 85 % `ok` au moins, 0 `regression` | registre, étape `contre-verification` |
| K4 | tous | rendement du tour par relecteur | un tiers au plus de celui du tour 1 | registre, même définition à chaque tour |
| K5 | fonction | parcours critiques rejoués de bout en bout | G1, G2, G3 verts, 3 essais chacun | specs e2e (`frontend/e2e/sav.spec.js` ne contient aujourd'hui qu'un `test.fixme` : à écrire) + rejeu sur l'ERP d'essai |
| K6a | facilité | G1, ouvrir un ticket complet (client, objet, priorité, équipement, technicien) | 8 clics au plus, 0 réouverture (aujourd'hui : 4 + 6, lecture du code) | relecteur, gestes comptés ; cible à nous, aucune source externe |
| K6b | facilité | G2, trier le matin : ouvrir, affecter, dater, enregistrer | 5 clics au plus (aujourd'hui : 9 à 10) | idem |
| K6c | facilité | G3, clôturer sur téléphone | 10 clics au plus (aujourd'hui : 18), 1 seul écran, aucune saisie perdue | idem |
| K7a | beauté | tailles de texte par écran | 3 au plus | `maquettes/capturer.cjs` puis le même comptage sur l'écran réel |
| K7b | beauté | cibles tactiles | 24 px au moins partout ; 44 px au moins pour la clôture et les pages publiques | idem, à 375 px |
| K7c | beauté | texte le plus petit | 12 px au bureau, 13 px au téléphone | idem |
| K7d | beauté | bouton doré (action principale) | 1 seul par écran | idem (`[data-or]`) |
| K7e | beauté | rouge | réservé au retard et à l'erreur : 0 ton `danger` ailleurs | test de composant |
| K8 | beauté | jugement par paires contre la référence nommée | 4 paires sur 6 préférées ou à égalité, par écran central | 2 relecteurs aveugles ; impossible tant que les références ne sont pas capturées : jugé contre la maquette en attendant |
| K9 | accessibilité | violations automatiques | 0 avec la version d'axe de la CI ; contraste texte 4,5:1, bordures et icônes 3:1 | spec a11y ; liste manuelle clavier et zoom |
| K10 | données | chiffres servis | aucun nombre montré à un client ne change sans correction nommée (devis de réparation, mention de garantie du PDF) | tests `tests_xsav3`, `tests_xsav13` ; goldens à enregistrer sur le commit intact par le poste |
| K11 | serveur | critique adverse du diff | 0 bloquant (sécurité, isolation par société, perte de données) | une critique neuve par lot mergé |
| K12 | L5 | reste estimé | rapporté seulement | 2 relecteurs sur les écrans centraux |
| K13 | fonction | aucune notification ni ligne de « Ma file » ne mène ailleurs que sur LE ticket | 0 lien `/sav/tickets/` émis | tests du lot 1 (PR 1823) |
| K14 | fonction | la page publique ne sert ni prix, ni note interne, ni nom, ni adresse, ni numéro de série complet | 0 champ interdit dans la réponse | test d'API |
| K15 | fonction | vérité des libellés : aucun texte n'annonce un envoi au client qui ne part pas | 0 | tests de page (clôture, fusion) |
| K16 | recherche | toute exigence « Proposée » est relue page ouverte avant d'être construite | 100 % | `recherche/CONTRE-VERIF-*.md` puis lecture par le poste |

## 2. Plafonds
- Tours : 3 au plus, le dernier compris ; puis la vérification finale (un relecteur ciblé + la critique du diff).
- Disjoncteur par constat : 3 tentatives au plus.
- Arrêt : le premier de « K1 à K16 atteints », « plafond de tours », « plafond de quota ».
- Cette session cloud ne peut jouer aucun tour de relecteur sur le produit en marche (pas de base, pas de Docker) :
  les tours se jouent au poste.

## 3. Décisions de produit
Le lot est dans `decisions-a-poser.md` (16 questions). Il n'est pas posé ici : la session du poste les regroupe.

## 4. Journal du contrat (ajout seulement)
- 01/01/2027 : brouillon écrit par la session cloud. Budgets K6 tirés de la lecture du code (`inventaire/I3-parcours.md`), pas d'un chronométrage.
