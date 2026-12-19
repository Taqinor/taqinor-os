ecran: TelIntervention (« Sur le toit », écran central du téléphone) — TOUR 2, relecteur neuf
maquette: docs/audits/l5-chantiers/maquettes/TelIntervention.dc.html (+ captures/TelIntervention.png)
taille: 390 × 844, tactile mobile (hasTouch, isMobile), fuseau Africa/Casablanca, géolocalisation accordée
profil: technicien — /ma-journee/sur-le-toit/31, atteint depuis « Continuer le chantier »
sha: 6161091d8d (branche integ-l5ch ; tour 1 à e159a4d18e)
verdict: PROCHE
instrument: réponses SIMULÉES de capturer.mjs, PAS de serveur réel ; 0 erreur console. Les écritures (POST) partent mais la
  simulation renvoie les mêmes listes : les compteurs ne bougent pas, ce n'est pas compté.
preuves (scratchpad/t2-5273/) : T01-depuis-continuer, V2-toit-vignettes, T-photo, T-scanner, T-serie-saisie, T-serie-composant,
  T-micro, T-micro-2, T-temps4, T-detail-avant, T-tout-le-detail, T-toit-echec-11/13, V-vignette-touchee, V2-apres-vignette,
  V2-apres-retour, TelIntervention-paire-technicien.png ; mesures j2.json, j3.json, j5.json

## Contre-vérification des écarts FORME du tour 1
| n° T1 | verdict | preuve |
|---|---|---|
| 1 cadre | ok | plein écran : bandeau ~64 px, les 5 temps visibles, bas fixe 740-844, plus de barre d'appli (V2-toit-vignettes) |
| 2 Scanner | ok | feuille « N° de série » sur le toit ; saisie + « Ajouter le relevé » → POST ajouter-serial, toast « N° de série enregistré. », on reste (T-scanner, T-serie-saisie) |
| 3 micro | ok | feuille « Note vocale » sur le toit, on reste (T-micro) |
| 4 « Tout le détail » en trop | partiel | devenu un lien discret, mais toujours là et il éjecte : voir nouvel écart A |
| 5 « à venir » / description temps 4 | partiel | « à venir » tient sur une ligne ; la description « Chantier nettoyé, photo, note pour demain » reste sur 2 lignes (V2-toit-vignettes) |
| 6 « Arrivée » | non-fait | « Arrivée sur le chantier » (V2-toit-vignettes) |
| 7 texte du bas | partiel | une ligne, « (sauf les notes vocales) » retiré, mais toujours sans icône — et la feuille micro dit « La note vocale demande du réseau » : contradiction (écart C) |

## Nouveaux écarts
| n° | où | maquette dit | réel montre | cause | gravité |
|---|---|---|---|---|---|
| A | lien « Tout le détail de l'intervention » (geste) | rien | lien 221×48 à y=732, à moitié caché sous le bas fixe (hautDoc 897) ; le toucher QUITTE vers /ma-journee + ancien tiroir de bureau (Statut modifiable, « Compte-rendu PDF », ~13 onglets, doré « Confirmer « Tout est chargé » ») ; le fermer ramène à Ma journée, pas au toit ; non fermé, recharger /ma-journee rouvre le tiroir (T-tout-le-detail, T-toit-echec-11/13) | FORME | S2 |
| B | vignette d'une photo faite (geste) | voir la photo sur place | `<a target=_blank>` : ouvre la photo dans un NOUVEL ONGLET du navigateur, le technicien sort de l'appli (popup /pwa-512.png prouvé, j5.json ; V2-apres-vignette) | FORME | S2 |
| C | bas fixe vs feuille micro | « Tout est gardé sur le téléphone, même sans réseau. » | même phrase, alors que la feuille « Note vocale » annonce « La note vocale demande du réseau » ; pas de note écrite de repli (T-micro) | FORME | S3 |
| D | feuille « N° de série » | — | champs à 40 px (< 48), champ fichier natif en anglais « Choose File / No file chosen » (T-serie-composant, j2.json) | FORME | S3 |
| E | toast « Photo ajoutée. » | — | le toast se pose sur le bandeau (nom du chantier masqué ~2 s) (T-photo) | FORME | S4 |
| F | temps 4 « Fin de journée » (geste) | — | toucher ne fait rien ; on ne peut aller à Fin de journée qu'en revenant à Ma journée (T-temps4) | FORME | S3 |

## Mesures DOM (j2/j3/j5.json, outil)
largeur 390, aucun débordement ; aucune cible < 48 px sur l'écran ; texte min 13 px ; 1 doré (« Prendre la photo suivante », 56 px) ;
aucune clé brute, aucun login, aucun montant/DH/MAD/prix/marge. Photo : sélecteur accept=image/*, capture=environment.

## 3 gestes
1. « Prendre la photo suivante » → sélecteur fichier → POST ajouter-photo, toast « Photo ajoutée. », on reste : OK.
2. « Scanner » → feuille sur le toit → POST ajouter-serial, on reste : OK. Micro → feuille sur le toit : OK.
3. Vignette faite → nouvel onglet (écart B) ; « Tout le détail » → éjecte (écart A) ; flèche retour → /ma-journee : OK.

## Ce qui empêcherait FIDÈLE
Le lien « Tout le détail » en trop, à moitié sous le bas fixe, qui éjecte vers l'ancien tiroir de bureau ; la vignette qui ouvre
un onglet hors de l'appli ; « Arrivée sur le chantier » et la description du temps 4 sur 2 lignes.

## À vérifier (non prouvé ici)
Sous-titre « Intervention » via Continuer mais « Pose » en URL directe ; « Arrivée déclarée, sans position » ; « 5 sur 6 » et
« Aucun relevé. » inchangés après écriture (simulation statique) ; enregistrement vocal réel (headless : « Micro indisponible. »).
