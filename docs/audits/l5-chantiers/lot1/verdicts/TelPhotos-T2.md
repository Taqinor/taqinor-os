ecran: TelPhotos (« Fin de journée », téléphone) — TOUR 2, relecteur neuf
maquette: docs/audits/l5-chantiers/maquettes/TelPhotos.dc.html (+ captures/TelPhotos.png)
taille: 390 × 844, tactile mobile (hasTouch, isMobile), fuseau Africa/Casablanca
profil: technicien — /ma-journee/fin-de-journee/31, atteint depuis le bouton « Fin de journée » de Ma journée
sha: 6161091d8d (branche integ-l5ch ; tour 1 à e159a4d18e)
verdict: PROCHE
instrument: réponses SIMULÉES de capturer.mjs, PAS de serveur réel ; 0 erreur console.
preuves (scratchpad/t2-5273/) : P-fin-ouvrir, P-fin-pleine, P-fin-mot, P-fin-terminer-200ms, P-fin-terminer-1, P-fin-terminer-2,
  P-compte-rendu-toucher, P-compte-rendu-whatsapp, P-fin-rouvrir, P-fin-retour, V2-fin-dicter, TelPhotos-paire-technicien.png ;
  mesures et écritures j3.json, j5.json

## Contre-vérification des écarts FORME du tour 1
| n° T1 | verdict | preuve |
|---|---|---|
| 2 bouton compte rendu en trop | partiel | n'apparaît plus qu'après « Terminer », en gris secondaire 48 px ; mène à une fenêtre sur place (P-fin-terminer-1, P-compte-rendu-toucher) — reste absent de la maquette |
| 3 « Terminer la journée » | ok | 1er toucher : POST chantiers/12/noter {body:"Un mot pour demain : …"} + POST interventions/31/retour ; statut « Journée terminée, envoyée. », bouton « Journée terminée » désactivé ; 2e toucher : AUCUNE écriture (j3.json, P-fin-terminer-2) |
| 4 bas fixe | ok | zone du pouce pleine largeur, collée en bas 735-844, fond blanc (P-fin-pleine) |
| 5 phrase / chiffres « Aujourd'hui » | partiel | reformulé proprement (« à renseigner » en italique, « 148 numéros relevés · total à renseigner ») mais la ligne garde un rond vide qui se lit comme « non fait » (écart C) |
| 6 « Dicter » sans libellé | non-fait | micro rond 56 px sans libellé visible (P-fin-mot) |
| 7 couleur « Tout est envoyé. » | non-fait | toujours dans l'encadré crème d'avertissement (P-fin-pleine) |
| 8 cadre | ok | plein écran, carte d'en-tête « Fin de journée / Usine Atlas Plast / Sam. 19 déc. », plus de barre d'appli (P-fin-ouvrir) |

## Nouveaux écarts
| n° | où | maquette dit | réel montre | cause | gravité |
|---|---|---|---|---|---|
| A | statut après « Terminer » | confirmation | « Journée terminée, envoyée. » dans une pastille blanche bordée, pleine largeur, entre deux boutons : se lit comme un 3e bouton (P-fin-terminer-1) | FORME | S3 |
| B | « Un mot pour demain » après « Terminer » | — | le texte tapé disparaît du champ sans écho de ce qui a été gardé ; le technicien ne voit plus son mot (P-fin-mot → P-fin-terminer-1) | FORME | S3 |
| C | ligne « 148 numéros relevés · total à renseigner » | coche verte comme les 2 lignes au-dessus | rond vide : ressemble à une tâche non faite alors que rien n'est à faire par le technicien (P-fin-pleine) | FORME | S4 |
| D | sous « Tout est envoyé. » | bloc « Pour le client » | ~240 px de fond vide jusqu'au bas fixe (P-fin-pleine) — conséquence du bloc retiré (DÉCISION T1 n°1) | DÉCISION | S3 |

## Mesures DOM (j3/j5.json, outil)
largeur 390, aucun débordement ; cibles : retour 48, champ 60, Dicter 56, Terminer 56, compte rendu 48 ; texte min 13 px ;
1 doré ; aucune clé brute, aucun login, aucun montant/DH/MAD/prix/marge.

## 3 gestes
1. « Terminer la journée » → 2 POST puis état terminé sur place ; 2e toucher → rien ne part : OK.
2. « Envoyer le compte rendu au client » → fenêtre sur place « Au contact sur site, par WhatsApp. Rien ne part sans vous. »,
   message + lien public ; « Ouvrir WhatsApp » → api.whatsapp.com phone=212523000000 avec le texte (P-compte-rendu-whatsapp) : OK.
3. Flèche retour → /ma-journee : OK. « Dicter » → aucun retour visible en headless (V2-fin-dicter, micro barré) : à vérifier.

## Ce qui empêcherait FIDÈLE
« Pour le client » absent (DÉCISION) qui laisse un grand vide ; « Dicter » sans libellé ; « Tout est envoyé. » en couleur
d'alerte ; statut final qui ressemble à un bouton.

## À vérifier (non prouvé ici)
Rouvrir Fin de journée après rechargement remontre « Terminer la journée » actif (P-fin-rouvrir) : simulation statique, il faut
voir sur le vrai serveur si l'état « retour fait » est relu — sinon un 2e « Terminer » renverrait le retour après un rechargement.
