# ACAL487 : relecteur G, soleil animé de la page publique (lot 94)

Paquet servi : `index-DmZDltba.js` (tête `11b58598f`). Rejeu : 28/12/2026, 08:35 UTC. La ligne du plan est marquée GATED et dit « Preuve en direct : n/a ».

| Clause | Verdict | Mesure |
|---|---|---|
| La visionneuse expose un réglage de l'heure et du mois | NON JOUÉE | L'ERP d'essai ne sert pas la page publique : `/proposition/abc`, `/devis/mon-toit` et une adresse inventée rendent le même fichier (14 710 octets, md5 `adc6ce8f57ef…`), la coquille de l'ERP. `roof3d-soleil` : 0 fois. |
| Le réglage déplace le soleil et les ombres | NON JOUÉE | Même raison. |
| Les chiffres affichés restent ceux du devis | NON JOUÉE | Même raison. |

PVGIS n'est pas en cause. Le code est livré (`apps/web/src/scripts/roofPro11/viewerFullBoot.ts::poserInstant`, `viewerSoleil.ts`, `BarreSoleil.astro`) : lu, pas vu fonctionner.

Pour jouer : servir le site public (Astro) contre l'API d'essai, ouvrir le lien « confiance » d'un devis qui a un toit 3D, à 390 × 844 et 1440 × 900 ; changer le mois, puis l'heure ; comparer les ombres et les chiffres avant et après. Même geste pour ACAL1026 (`docs/WEB_PLAN.md`), encore ouverte.

COCHABLE : NON — BLOQUÉE HORS CODE : la page publique n'est pas servie sur l'instrument. De plus, texte de tâche périmé : « [GATED : corps de tâche à écrire — la page hôte … n'est pas routée] » est à retirer, et la preuve en direct à écrire : « sur le site public servi contre l'API d'essai, lien “confiance” d'un devis avec toit 3D, 390 × 844 et 1440 × 900, mois puis heure ».
