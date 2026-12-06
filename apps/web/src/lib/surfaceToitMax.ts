/**
 * ACAL1749 / D-ACAL-232 (fondateur, 06/12/2026) — LE seuil au-delà duquel une surface de toit n'est plus un toit : un
 * très grand site, ordre de grandeur dix hectares (100 000 m²). Cas réel : un document dont les sommets sont des MÈTRES
 * lus comme des degrés affichait « ~742 741 138 324 m² ».
 *
 * Lot 22 (reprise chaleur3) — SOURCE UNIQUE de la borne, dans un module SANS dépendance : l'outil de tracé
 * (`lib/roof.ts`, `scripts/roofToolShared.ts::ecrireSurfaceDuToit`), le champ de saisie (`max` de `lf-area`) et la route
 * serveur de capture du lead (`lib/enrichment.ts::cleanEnrichment`, tirée par `pages/api/preview-lead.ts` sans le moteur
 * de production) lisent tous cette constante : une surface écrite au champ est toujours une surface que le serveur garde.
 */
export const SURFACE_TOIT_MAX_M2 = 100_000;
