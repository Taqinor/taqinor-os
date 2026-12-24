# Ma journée (téléphone) — verdict du tour 4 (relecteur neuf)

Écran `/ma-journee`, profil rev_technicien, 390×844, pile 5261/8051, tête ae2cef46ef, jeudi 24/12/2026.
Maquette `TelJournee.dc.html` mesurée élément par élément. Verdict écrit AVANT lecture du tour 3 ; le sort de ses points est en fin de fichier.
Captures : `lot3/preuve-4/TelJournee-*.png`. Mesures et réponses : `s1.json` à `s10.json` du dossier `t4b-journee` du scratchpad.

## Verdict : PROCHE

La forme est celle de la maquette à 1 px près, tout tient dans 844 px, et tous les gestes de la maquette répondent avec le réseau.
Ce qui sépare de FIDÈLE est de l'usage : hors ligne, un seul toucher (« Mes chantiers » ou « Voir la liste ») fait perdre l'application ; « À charger demain matin » dit « à renseigner » alors que le serveur sait ; le deuxième arrêt du jour n'est toujours pas annoncé ; et deux défauts autour de l'écran.

### Majeur
| Id | Écart | Preuve | Fermable |
|---|---|---|---|
| T4-J1 | **Hors ligne, toucher « Mes chantiers » (onglet du bas) ou « Voir la liste » remplace l'application par la page d'erreur du navigateur.** Vu 4 fois : 2 sur chaque. Les morceaux de la page ne sont pas sur le téléphone, l'application recharge alors l'adresse entière, sans réseau : écran d'erreur, et rouvrir `/ma-journee` échoue aussi tant que le réseau n'est pas revenu. Attendu : rester sur l'écran et dire « Hors ligne : cette page s'ouvrira au retour du réseau ». « Continuer le chantier », lui, marche hors ligne. | `s6.json` et `s7.json` (voir-liste), `s8.json` et `s10.json` (mes-chantiers ; `s8` : 29 fichiers en échec puis navigation vers `/chantiers`), adresse finale `chrome-error://` ; les captures `k-hl-voir-liste`, `k-hl-mes-chantiers` sont blanches | Par le code (ne pas recharger quand le réseau est coupé). La pile ne sert aucun service worker : à vérifier si l'application livrée en a un, qui adoucirait la recharge. |

### Moyens
| Id | Écart | Preuve | Fermable |
|---|---|---|---|
| T4-J2 | **« À charger demain matin : à renseigner » est faux** : le serveur connaît la réponse. `ma-tournee` rend `demain.a_charger: null`, mais `/chantiers/materiel/` rend pour la même équipe et le même jour `source: deja_sorti`. Le technicien croit que le bureau a oublié la liste. « Voir la liste » mène à « aucun article listé », sans plus d'explication. Attendu : « Rien à charger, tout est déjà sorti du dépôt ». | `TelJournee-reel.png`, `TelJournee-k-materiel.png`, `s9.json` | Par le code |
| T4-J3 | **Interventions (menu Plus) : le champ « Technicien » est toujours là, vide, et n'offre que « — Technicien — »**, sur les 9 cartes (252×44) et dans le détail. L'intervention semble affectée à personne et le menu ne sert à rien. Attendu : le nom en texte, sans menu, pour qui n'affecte pas. | `TelJournee-k-interventions.png`, `TelJournee-k-reaffecter.png`, `TelJournee-k-detail.png` | Par le code |
| T4-J4 | **Première ouverture : après « J'ai lu et j'accepte », l'écran réaffiche la notice et un second « J'ai lu et j'accepte »** (134×32 px, sous 44) serré dans le titre « À faire sur ce chantier », et la page reste défilée de 123 px (le bonjour et le haut de la carte sont coupés). Disparaît à la recharge. Vu une seule fois : le rejouer demanderait de retirer l'accord. | Mesures dans `s2.json` ; la capture prise à cet instant a été écrasée ensuite par l'écran normal, c'est ma faute | Par le code |

| T3-J1 (repris du tour 3, que mon jugement libre n'avait pas relevé) | **Le deuxième arrêt du jour n'est pas annoncé.** Le serveur rend deux arrêts pour le 24/12 : Usine Atlas (sur site) et Omar Tazi (intervention 2, à préparer). « Ensuite » passe directement à demain ; Omar Tazi n'est visible que par Plus, « Carte et liste du jour ». | `TelJournee-reel.png`, `TelJournee-k-plus-carte.png`, `s9.json` | Demande une décision de Reda : la maquette ne prévoit pas ce cas. Question : « Ensuite » doit-il citer d'abord l'arrêt suivant du jour ? Ensuite, par le code |

### Forme et mineurs
| Id | Écart | Preuve | Fermable |
|---|---|---|---|
| T4-J5 | « Il me manque du matériel » propose « Installation et mise en service », qui est un service. | `s3.json` | Par le code |
| T4-J6 | « Bienvenue chez Taqinor » revient à chaque nouvelle connexion après « Plus tard » et couvre l'écran ; « Plus tard » mesure 47×16 px. | `TelJournee-01-recharge.png` et suivantes, `s2.json` | Par le code (commun à toute l'application) |

| T4-J7 | Photos, « Rafale » : au-dessus de « 1 photo en attente — Toiture avant pose », la feuille dit « rien en attente d'envoi » ; et les deux boutons de la vignette (tourner, retirer) font 16×48 px. | `TelJournee-k-raf-2-choisie.png`, `s10.json` | Par le code |
| T4-J8 | Pendant « Chargement de la page… » de Mes chantiers, la barre du bas passe à 5 onglets de 9,9 px, puis revient à 3 onglets de 13 px. Mesuré une fois. | `s8.json` (mes-chantiers), `TelJournee-k-mes-chantiers2.png` | Par le code |

### Ne comptent pas
- (b) « Départ du dépôt à … » absent (`heure_depart_depot: null`) ; « Demain vendredi 25 · Usine Atlas Plast, jour 3 » sur deux lignes : le nom semé est plus long que celui de la maquette et la carte garde sa hauteur de 101 px ; l'itinéraire vise la ville seule (chantier sans coordonnées).
- (d) valider, annuler et déplacer une intervention sont réservés au bureau.

## Ce qui est bon et ne doit pas être cassé
- Géométrie : en-tête 14/48, carte sombre 16/72/358×213 (maquette 212), « À faire » 296, rangées de 60, « Ensuite » 516, « Il me manque » 653/48, bouton doré 716/56, barre 780/64. Hauteur du document 844, aucun débordement de côté.
- Toutes les cibles de Ma journée font 44 px ou plus.
- GPS : un seul bouton, avec la notice et la marche à suivre.
- Aucun montant à l'écran ; dans les réponses lues (tournée, interventions, chantiers, matériel, check-list, photos, séries, sécurité), aucun prix. Seul chiffre d'argent servi : le tarif ONEE général dans `/parametres/`.
- Interventions : le menu de statut offre À préparer, Prête, En route, Sur site, Terminée ; ni Validée ni Annulée.
- Hors ligne : « Hors ligne · jeudi 24 décembre », bouton « Hors ligne » ; photos, check-list et séries s'ouvrent avec l'heure de la copie ; « Il me manque » refuse en clair d'envoyer ; retour à la normale quand le réseau revient.
- « Il me manque » vide est refusé avec la phrase utile. Aucune erreur serveur, aucune erreur de console avec le réseau.

## Pas essayé
- Puce GPS quand la journée est finie : la journée ne l'est pas et je n'avais pas le droit de la finir.
- Client opposé : aucun pour ce profil, `peut_appeler` vaut `true` sur ses deux chantiers.
- Géolocalisation réellement accordée (elle écrirait des positions). Envoi réel d'une demande de matériel.

## Données changées
- Accord GPS de rev_technicien accepté (24/12, 07:04 UTC) : reste changé, sans lui l'écran est inaccessible.
- Traces d'usage automatiques. Rien d'autre : aucun statut, aucune case, aucune photo envoyée (la photo de l'essai « Rafale » a été prise sans réseau dans un navigateur ensuite fermé).

---

# Sort des points du tour 3 (fichier ouvert après ce qui précède)

5 RÉGLÉ, 1 PARTIEL, 1 NON FAIT, 0 RÉGRESSION.

| Point | Sort | Constat du tour 4 | Preuve |
|---|---|---|---|
| T3-J1 deuxième arrêt du jour | NON FAIT | Omar Tazi, prévu aujourd'hui, absent de l'écran ; « Ensuite » dit demain | `TelJournee-reel.png`, `s9.json` |
| T3-J2 photo « Rafale » perdue à la fermeture | RÉGLÉ | Rejoué hors ligne : à la fermeture « 1 photo de la rafale gardée : l'envoi se fait tout seul », compte 8 puis 9, bouton « 1 à envoyer », photo présente à la réouverture. Non rejoué avec le réseau (pour ne pas ajouter de photo) | `TelJournee-k-raf-2-choisie.png`, `-3-fermee`, `-4-rouverte`, `-6-envoi` |
| T3-J3 « Hors ligne — Connexion rétablie. » | RÉGLÉ | « Hors ligne — rien en attente d'envoi. » | `TelJournee-k-hl-photos.png` |
| T3-J4 « Pourquoi ? » de 16 px | RÉGLÉ | Un seul bouton de 104×48. La pastille reste un ajout à la maquette, sans rien déplacer | `TelJournee-reel.png`, `s4.json` |
| T3-J5 écran des conditions GPS | RÉGLÉ | Texte à 14 px, titre 22 px, bouton de 56 px. Voir T4-J4 pour ce qui suit l'accord | `TelJournee-00b-conditions.png`, `s1.json` |
| T3-J6 barre du bas qui change | PARTIEL | Mêmes 3 onglets à 13 px sur Ma journée, Mes chantiers et Matériel ; l'ancienne barre reparaît pendant le chargement (T4-J8) et les titres du haut restent coupés (« Chan… », « Matér… ») | `TelJournee-k-mes-chantiers2.png`, `TelJournee-k-materiel.png` |
| T3-J7 « 1 photo(s) » | RÉGLÉ | « 1 photo en attente d'envoi », « À envoyer : 1 photo » | `TelJournee-k-raf-4-rouverte.png`, `-6-envoi` |

Le tour 3 classait « À charger : à renseigner » en donnée semée. Je le compte (T4-J2) : l'écran Matériel, lui, reçoit « déjà sorti » pour la même pose.
Le tour 3 tenait la recharge hors ligne pour propre à la pile de test. T4-J1 est différent : c'est un simple toucher dans l'écran, pas une recharge demandée.
