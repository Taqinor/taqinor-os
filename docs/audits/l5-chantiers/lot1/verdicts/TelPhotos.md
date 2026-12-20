ecran: TelPhotos (« Fin de journée », téléphone)
maquette: docs/audits/l5-chantiers/maquettes/TelPhotos.dc.html (+ captures/TelPhotos.png)
taille: 390 × 844, tactile mobile (hasTouch, isMobile), fuseau Africa/Casablanca
profil: technicien (hamza.idrissi) — /ma-journee puis bouton « Fin de journée »
sha: e159a4d18e (branche integ-l5ch ; rien de rendu n'a changé depuis b168d8f032)
verdict: PROCHE
instrument: réponses SIMULÉES de capturer.mjs, PAS de serveur réel ; 0 erreur console. La route 31/lien-rapport n'est pas simulée
  par l'outil (servie vide) : le relecteur l'a simulée lui-même pour voir le message (scratchpad/rev/base.mjs).
preuves: preuve/TelPhotos-paire-technicien.png, rel-P-01-ouverture.png, rel-P-02-en-bas.png, rel-P-04-compte-rendu.png,
  rel-R-01-cr-avec-lien.png, rel-R-02-terminer-{150,400,900,2000,4000}ms.png ; mesures : scratchpad/rev/j2.json, j4.json

| n° | où | maquette dit | réel montre | cause | gravité |
|---|---|---|---|---|---|
| 1 | « Pour le client » | 6 photos, 3 choisies numérotées, « 3 sur 3 choisies » | bloc absent | DÉCISION (choix de trois photos) | S2 |
| 2 | après « Aujourd'hui » | rien | bouton EN TROP « Envoyer le compte rendu au client » (48 px) → fenêtre WhatsApp au contact sur site | FORME | S2 |
| 3 | « Terminer la journée » (geste) | la journée se ferme | POST noter + POST retour partent, puis l'écran reste identique : aucune confirmation, le mot pour demain s'efface, le bouton reste actif ; un 2e appui renvoie un 2e POST retour | FORME (à confirmer sur serveur réel : la tournée simulée ne change pas) | S2 |
| 4 | bas fixe | zone du pouce collée en bas (bord net, fond blanc pleine largeur), « Le client reçoit : étape, 3 photos, heure de retour demain. » | bande blanche plus étroite que l'écran, flottant à ~600-710 px avec ~80 px de fond vide dessous ; « Enregistre votre retour au dépôt et le mot pour demain. » | FORME | S3 |
| 5 | « Aujourd'hui » | « 52 panneaux posés » ; « Au total : 148 sur 216 posés, séries relevées » ; « Chantier nettoyé, photo prise » | « à renseigner » en italique à la place du chiffre ; « Au total : 148 relevés sur à renseigner » (phrase cassée) ; ligne « Chantier nettoyé » absente ; ligne en plus « Numéros de série relevés aujourd'hui : 52 » | DONNÉE (posés et total non servis) + FORME (phrase « sur à renseigner ») | S3 |
| 6 | « Un mot pour demain » | bouton « Dicter » avec libellé | micro rond sans libellé visible (nom accessible « Dicter ») | FORME | S4 |
| 7 | état d'envoi | « 3 photos partiront dès qu'il y a du réseau. Rien n'est perdu. » | « Tout est envoyé. » dans le même encadré jaune d'avertissement (couleur d'alerte pour une bonne nouvelle) | DONNÉE (rien en attente) + FORME (couleur) | S4 |
| 8 | cadre | plein écran, bandeau « Fin de journée » en haut | barre d'application « CHANTIERS / Ma jou… » + barre du bas 5 entrées au-dessus et au-dessous du bandeau | FORME | S3 |
| 9 | bandeau | « Usine Atlas Plast · jour 2 sur 4 » ; « Ven. 18 déc. » | « Usine Atlas Plast » ; « Sam. 19 déc. » | DONNÉE | S4 |

Mesures DOM : bouton doré visible 1 (« Terminer la journée », 56 px) ; cibles du contenu ≥ 48 px (retour 48, compte rendu 48, champ 60,
Dicter 56, Terminer 56) ; plus petit texte : barre du bas 9,92 px, « FR » 11,2, « CHANTIERS » 11,5 (contenu ≥ 13 px) ;
aucune clé brute, aucun identifiant, aucun montant / DH / MAD / prix / marge ; pas de débordement (390 = 390).

Les 3 gestes :
1. Ouvrir : depuis Ma journée, « Fin de journée » → l'écran s'ouvre (titre « Fin de journée »). ENCHAÎNEMENT OK. Retour → Ma journée.
2. « Envoyer le compte rendu au client » → fenêtre « Au contact sur site, par WhatsApp. Rien ne part sans vous. », message
   « Bonjour, voici le compte rendu de notre intervention : <lien> », Annuler / Ouvrir WhatsApp. Sans lien servi par l'outil, le
   message affichait « … intervention : undefined » (rel-P-04-compte-rendu.png) : l'écran ne refuse pas un lien absent — à vérifier serveur réel.
3. Saisir le mot puis « Terminer la journée » → voir n°3.

Ce qui empêcherait FIDÈLE :
- le bouton « Envoyer le compte rendu » en trop et le bas fixe qui flotte au milieu (n°2, n°4) ;
- « Terminer la journée » sans aucun retour visible (n°3) ; la phrase « sur à renseigner » (n°5) ; « Pour le client » attend sa DÉCISION.
