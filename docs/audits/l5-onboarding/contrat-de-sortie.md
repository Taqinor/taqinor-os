# Contrat de sortie — « Prise en main » (go-deep L5, écrit au tour 0, AVANT tout relecteur)

Règle : une cible absente de ce fichier ne bloque jamais le merge plus tard ; une cible présente se mesure à chaque
tour. On peut resserrer un seuil (une ligne au journal) ; jamais le relâcher pour sortir. Tous les seuils sont des
valeurs de départ, non calibrées.

En-tête
- Demande (Reda, 26/12/2026), résumée : une prise en main que le Directeur accorde ou non à un nouvel employé ; les
  meilleures fonctions, bien plus simple, très belle ; d'abord Commercial et Technicien ; qui suit toute seule les
  fonctions de chaque rôle (chaque nouvelle fonction apporte son morceau), en restant très simple.
- Régime : MIXTE, lu sur `origin/main@8b8099a44` ; niveau : L5.
- Écrans dans le périmètre (liste fermée, un fichier de `maquettes/` par écran) :
  - Commercial, bureau : `Bienvenue`, `Main` (carte « Ma prise en main » dans la file du jour), `Geste` (bande d'aide
    posée + panneau « ? Aide »), `Termine`, `Nouveaute`.
  - Commercial, téléphone : `TelCommercial`.
  - Technicien, téléphone : `TelBienvenue`, `TelJournee`, `TelGeste`, `TelAide`.
  - Référent : `Referent` (bureau), `TelReferent` (téléphone).
  - Directeur, bureau : `DirNouvelEmploye`, `DirSuivi`, `DirFiche`, `DirReglages`.
  - Écrans CENTRAUX : `Main` et `TelJournee`.
- Hors périmètre (signalé, jamais touché) : les autres rôles ; un chantier d'exemple pour le Technicien ; le tournage
  de vidéos ; la liste d'intégration RH (`rh`, parquée) ; l'accueil des fournisseurs ; toute refonte des écrans hôtes
  (file du jour, fiche chantier) au-delà de l'ancre et de la carte.
- Références nommées : la maquette v1.2 (dessin, fait foi) ; le langage visuel
  `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md` (beauté) ; `recherche/SYNTHESE.md` (ce que les gens veulent).
- Appareils et vues : bureau 1440×900 clair ; téléphone 390×844 tactile clair (WebKit pour les parcours Technicien).

## 1. Critères
| id | Axe | Critère | Seuil de sortie | Mesure (qui, comment) |
|---|---|---|---|---|
| K1 | tous | constats S1-S2 ouverts | 0 | registre |
| K2 | tous | constats S3 ouverts par écran | ≤ 2 | registre |
| K3 | tous | corrections contre-vérifiées par un relecteur neuf | ≥ 85 % `ok`, 0 `regression` | registre |
| K4 | fidélité | chaque écran de la liste comparé à sa maquette, capture à la même taille posée à côté | 16 / 16 au verdict FIDÈLE ou PROCHE, 0 ÉLOIGNÉ, 0 ABSENT ; les 2 centraux FIDÈLES | relecteur neuf, méthode `maquettes-comparer-avant-de-dire-construit.md` |
| K5 | fonction | parcours rejoués de bout en bout, 3 essais tous verts : (a) le Directeur crée un compte Commercial, accorde, nomme un référent, coche un « sait déjà » ; (b) la commerciale ouvre sa fiche d'exemple, fait ses 3 gestes du jour, chacun se coche par le fait réel, sans clic sur une case ; (c) le technicien fait ses 5 gestes du premier chantier au téléphone, dont un hors réseau qui se coche au retour du réseau ; (d) le référent valide « Prêt » ; (e) le Directeur n'accorde pas : rien ne s'affiche chez l'employé | 5 / 5 | specs e2e sur le build assemblé (CI) + rejeu sur l'instrument |
| K6 | fonction | un geste ne se coche JAMAIS par un clic de l'employé sur sa case, seulement par sa preuve (événement du bus ou fait en base) ou par un « sait déjà » du Directeur ou du référent | 0 contre-exemple | test serveur par geste déclaré : la preuve absente → non coché ; la preuve présente → coché une fois |
| K7 | fonction | la fiche d'exemple n'entre dans aucun chiffre | 0 occurrence dans : tableaux de bord, cockpit du suivi, rapports, exports, cadences, audiences publicitaires, numérotation des devis | test serveur qui crée une fiche d'exemple puis interroge chaque sortie listée |
| K8 | évolution | toute permission des rôles Commercial et Technicien est couverte par un geste ou inscrite dans une liste d'exemptions qui ne peut que rétrécir | garde rouge sur une permission ajoutée sans geste ; prouvée rouge une fois sur une permission factice | garde de CI (modèle : `core/tests/test_platform_coverage.py`) |
| K9 | évolution | toute ancre d'écran déclarée par un geste existe dans le front ; toute preuve déclarée désigne un événement ou un champ réel | 0 ancre morte, 0 preuve morte ; garde prouvée rouge une fois sur chaque cas | garde de CI (modèle : `scripts/check_ecrans_atteignables.py`) |
| K10 | évolution | ajouter un geste à une fonction = un seul fichier touché dans l'app qui possède la fonction (`prise_en_main.py`), aucune migration | démontré par le geste ajouté en dernier dans la campagne | diff de ce commit lu par le relecteur du lot |
| K11 | évolution | un geste dont la version monte apparaît « Nouveau » chez qui a déjà fini, sans rien décocher | 1 essai vert | test serveur + écran `Nouveaute` |
| K12 | simplicité | budget de gestes de l'utilisateur : accorder la prise en main à la création d'un compte ≤ 2 gestes de plus que la création seule ; ouvrir l'aide du geste en cours ≤ 1 geste depuis tout écran du périmètre ; reporter (« Plus tard ») = 1 geste, et rien ne revient avant la prochaine connexion | tenus | relecteur, gestes comptés |
| K13 | simplicité | rien ne bloque le travail : aucune fenêtre modale, aucun écran imposé ; tout se ferme ou se reporte | 0 modale dans le périmètre | script DOM (`role="dialog"` ouvert sans action de l'utilisateur) + relecteur |
| K14 | simplicité | mots : aucun des termes « onboarding », « checklist », « tutoriel », « tour » dans un texte visible ; un palier montre au plus 6 gestes | 0 occurrence ; ≤ 6 | script sur le DOM rendu de chaque écran |
| K15 | beauté | mesures DOM : une seule action or par écran ; cibles tactiles ≥ 44 px au téléphone ; ≤ 5 tailles de texte par écran ; aucun débordement horizontal à 390 px | tenues sur 16 / 16 | script de mesure, le même à chaque tour |
| K16 | beauté | jugement par paires, écran construit contre sa maquette et contre l'écran d'accueil actuel | ≥ 12 paires sur 16 préférées ou à égalité face à la maquette ; 16 / 16 préférées face à l'existant | 2 relecteurs aveugles (accord rapporté) |
| K17 | accessibilité | violations automatiques | 0 (version d'axe de la CI) | spec a11y + clavier sur les écrans bureau |
| K18 | existant | les cinq anciens mécanismes sont retirés seulement quand K5 est vert ; aucun compte existant ne voit réapparaître un accueil | 0 réapparition sur un compte ancien ; 0 route ou composant orphelin (`check_ecrans_atteignables`) | test serveur + garde |
| K19 | serveur | critique adverse du diff : isolation par société, droits (qui peut accorder, qui peut valider, « Valider moi-même » du Directeur), aucune donnée d'un autre employé visible | 0 bloquant | une critique neuve par lot + la finale |
| K21 | fonction | la validation « Prêt » par le référent est honnête : le bouton n'est actif que si tous les gestes des deux premiers paliers sont cochés par leur preuve, la validation est datée et nominative, et l'écran pose une seule question à deux réponses (« Je l'ai vu faire » / « Pas encore ») — jamais une note ni trois niveaux (recherche : R3/V, V019, V031, V048) | 1 essai vert ; refus serveur si un geste manque (sauf « Valider moi-même » du Directeur, tracé) | test serveur + écran `Referent` |
| K22 | fonction | la fiche d'exemple est sans danger : le serveur refuse tout envoi réel depuis elle (WhatsApp, e-mail, SMS, PDF envoyé, événement publicitaire) ; elle porte « Exemple » dans son nom et sur une pastille, sans coordonnée d'un vrai client ; rien de réel ne peut lui être rattaché ; l'employé la retire en un geste, qui n'efface qu'elle (par son marqueur et sa société, jamais par son nom) ; elle est proposée, jamais recréée d'office (recherche R3/S : S044, S046, S049-S051, S053, S079) | 0 envoi possible ; retrait vert ; 0 vraie donnée touchée | tests serveur par canal d'envoi + test du retrait sur une base qui contient un vrai lead du même nom |
| K23 | fonction | rien ne casse quand l'écran change : un geste dont le repère est absent à l'écran est sauté sans erreur ni page blanche ; « Pas encore » du référent est neutre et réversible ; le nom du référent est toujours montré au nouveau ; une nouveauté vue reste vue (gardé par le serveur) (recherche R3/X : X143, X163-X165 ; R3/V) | 1 essai vert par point | tests front (repère retiré) + tests serveur |
| K20 | L5 | reste estimé | rapporté seulement | 2 relecteurs sur les écrans centraux |

## 2. Plafonds
- Quota hebdomadaire illisible depuis une session cloud : chaque session de construction lit le sien au départ et
  applique la formule de `L4.md` ; à 90 %, committer, pousser, écrire l'état, s'arrêter.
- Disjoncteur par constat : 3 tentatives.
- Arrêt : le premier de « K1-K19 tous atteints », « plafond de tours », « plafond de quota ».

## 3. Décisions de produit
| # | Question | Recommandation | Réponse de Reda (26/12/2026) | Coût si faux |
|---|---|---|---|---|
| 1 | Les cinq mécanismes existants | les remplacer | **remplacés** | faible : l'ancien code reste dans l'historique git |
| 2 | S'exercer | vrais leads avec le référent | **fiche d'exemple d'abord** | moyen : un marqueur d'exemple à poser sur lead, devis, chantier (migration) et K7 à tenir |
| 3 | Qui valide « Prêt » | le Directeur | **le référent** (le Directeur garde « Valider moi-même ») | faible |
| 4 | Vidéos | texte et image d'abord | **texte et image d'abord** | nul |

Recopiées dans `docs/claude-memory/prise-en-main-decisions-l5.md`.

Pris par défaut, À CONFIRMER par Reda au premier écran qui tourne : vouvoiement dans tous les textes ; le référent est
choisi parmi les comptes actifs du même rôle ou d'un rôle d'encadrement ; un compte déjà actif avant la mise en
service ne reçoit pas la prise en main sauf si le Directeur l'accorde ; le Technicien n'a pas de chantier d'exemple.

## 4. Journal du contrat
- 26/12/2026 — création, après les quatre réponses de Reda.
- 26/12/2026 — K21 ajouté (validation par le référent : observation dite, deux réponses) — la synthèse et le registre R3/V montrent qu'une case signée sans observation ne prouve rien ; la maquette `Referent` reçoit la phrase « Je l'ai vu faire » à la construction.
- 26/12/2026 — à savoir : aucune preuve lue ne vient d'un installateur solaire marocain, et aucun essai ne montre qu'une application d'accueil réduit les départs ; ne rien promettre là-dessus (`recherche/SYNTHESE.md` § 6).
- 26/12/2026 — K22 et K23 ajoutés — la synthèse mise à jour (§ 8) liste 15 exigences de construction dont 11 n'étaient couvertes par aucun critère ; les plus graves (message envoyé à tort depuis l'exemple, vraie donnée effacée au retrait) deviennent des critères. Les tâches PEM21 à PEM26, PEM32 et PEM42 doivent les servir.
- 26/12/2026 — K4 précisé pour les deux écrans centraux (Main, TelJournee) — les maquettes y dessinent l'écran hôte SIMPLIFIÉ (file de leads, journée du technicien) ; la prise en main n'y ajoute que sa carte, sa ligne de compte et la fiche d'exemple. La fidélité se juge donc sur ce que la prise en main AJOUTE (carte, placement, mots, fiche d'exemple), pas sur l'écran hôte, qui garde sa forme d'aujourd'hui (le refaire est hors périmètre). Constat de la lane PEM28 : carte PROCHE, écran entier ÉLOIGNÉ de `Main` pour cette raison. À CONFIRMER par Reda : s'il veut l'écran du commercial lui-même redessiné comme la maquette, c'est un autre chantier (suivi commercial).
