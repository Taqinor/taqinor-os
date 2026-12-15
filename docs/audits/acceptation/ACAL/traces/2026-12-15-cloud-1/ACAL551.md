# ACAL551 - trace joueur (pile 1)

Clause jouée (ÉCRAN) : rendu de la silhouette rouge (dur) / ambre (relâchable) pendant le glissement, et effacement au relâchement.
Calepinage 42 (mode libre, 1 obstacle climatiseur), `?mode=expert`, Déplacer les panneaux.

Gestes : glisser le panneau 1 sur l'obstacle (maintenu, capture, relâcher, capture) ; glisser au bord du toit (cx -9,7) ; second essai cx -8,9 (retrait de rive).

Attendu : silhouette rouge sur obstacle/hors toit, ambre sous le retrait de rive, effacée au relâchement, note explicative.

Vu :
- ACAL551-1-pendant-dur.png : silhouette rouge translucide en forme de panneau sur l'obstacle ; note « Ici : il tomberait sur un obstacle (ou son dégagement). » ; couche rp9-glisse-silhouette présente, couleur #ff6b6b.
- ACAL551-2-apres-relachement.png : silhouette disparue, panneau revenu en place, note « Déplacement refusé : ... rien n'a bougé. » ; features de la couche = [] .
- ACAL551-3-pendant-bord.png : « Ici : le panneau sortirait du toit. » (dur).
- ACAL551-4-ambre-0.png : « Ici : il passerait sous le retrait de rive que vous avez fixé. », nature relachable, silhouette jaune/ambre pâle au bord gauche du toit (#f3cc66).

Défaut vu (capture ACAL551-4-ambre-0.png, recadrée) : deux infobulles se superposent au bas du panneau : « Accès solaire 100 % (année entière) · Ombrage : 11 heure(s) sur 288 masquée(s) par une obstruction, dès février » sur « Rive : 49 cm · Voisin : 406 cm - il passerait sous le retrait de rive que vous avez fixé ». Texte illisible (imprimé l'un sur l'autre). Rejoué une fois : même résultat sur cette capture ; non rejoué à d'autres tailles.

Avis : TENU (rouge, ambre, effacement) ; défaut d'infobulles superposées à signaler.
Specs : scripts/zze1-ACAL551.spec.js, scripts/zze1-ACAL551b.spec.js ; mesures ACAL551-mesures.json, ACAL551-mesures-ambre.json.
