# L93J — ACAL935 et contre-vérifications (relecteur F, relance du 28/12)

ERP d'essai, paquet servi `index-zCP45nfs.js`.

| Constat | Verdict | Preuve |
|---|---|---|
| L93F-7 | ok | dossier 1207, devis envoyé DEV-202612-0245, 10 panneaux au devis et 12 posés : l'aperçu refuse (« Ce devis chiffre 10 panneaux, le calepinage en pose 12 … Rien n'a été écrit. »), offre « Corriger la quantité dans le devis », et « Créer la version 2 » n'y est plus. Une passe complète (la première, à 25 s, n'avait pas fini de charger) ; `L93F-H-935-1207-envoye-pJ2.png` |
| L93F-11 | ok | dossier 1226 : 27,89 kWc à l'en-tête et à « Total du site » ; `L93F-H-853-1226-pJ1.png` |
| L93F-13 | partiel | 1256 : le faux point « ne suit plus la conception » a disparu, mais le grand bouton « Resynchroniser le devis » et celui de l'en-tête restent, et répondent « Rien à changer » ; `L93F-2148-1256-resync-pJ1-1.png`. Sur 1355, tout concorde : « Devis à jour » |
| L93F-15 | ok | éditeur du devis 1027 : 109 702 kWh/an, comme au PDF ; `L93F-J-1027-deplie-pJ1.png` |
| L93F-16 | ok | fiche du devis 1033 : production affichée ; `L93F-J-2148-1033-fiche-p2.png` |
| L93F-20 | non conclu | devis 1021 : encore « Calcul en cours… » après 22 s, graphique pas affiché ; `L93F-J-1021-deplie-pJ1.png` |

| Clause d'ACAL935 | Verdict | Mesure |
|---|---|---|
| le cadre de génération affiche « À compléter : N points » | TENUE | dossiers 1354 et 1355 : « À compléter : 3 points (toutes les étapes) », jamais « indéterminé » |
| le résumé de l'affectation dit les mêmes mots | NON JOUÉE à ce tour | dernier jugement : `L93H-ACAL935.md` |

L93F-7 ne s'oppose plus à la coche. Le résumé de l'affectation n'a pas été rejoué sur cette tête.

COCHABLE : OUI (le résumé de l'affectation a été joué au tour précédent, pas sur cette tête)
