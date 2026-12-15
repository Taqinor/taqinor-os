# ACAL432 - fiche calepinage + refus d'approbation, clair et sombre

Avis du joueur : TENU (ecran). Pas le verdict final.

Geste : API PUT parametres presets.approbation_exigee=true (200), ouverture d'un calepinage 150 panneaux en mode Expert, etape Documents, fiche (cal-fiche-bloc) defilee et capturee, clic "Generer le devis", capture du refus ; theme clair puis sombre ; drapeau restaure a false (200).
ATTENDU : fiche lisible dans les deux themes, refus "Approbation" visible dans la zone de devis, sans classe cine-.
VU : captures ACAL432-clair-1-fiche, -clair-2-devis-refus, -sombre-1-fiche, -sombre-2-devis-refus (vues). Fiche lisible (RESPONSABLE, LEAD, EMPREINTE...), bloc "Approbation / Approbation a jour exigee avant de generer ou resynchroniser le devis" en rouge dans les deux themes, contraste correct.
Observations (non prouvees comme defaut) : la pastille "Jeu de reglages - Reglages societe - toiture beton applique aux nouveaux pans" se replie sur 4 lignes dans une forme arrondie 320 px et chevauche la notice "Fond non affiche" sur la carte a 1280x720 ; en capture 1 elle est masquee par un toast "La piece jointe designee comme plan de fond n'est pas rattachee" (donnee de demo sans fond).
Etat prepare : drapeau approbation_exigee (aucun interrupteur UI, positionne par API puis restaure).
Non joue : purete des classes (couverte par langageVisuel.test.mjs::ACAL479, non rejoue). 500 en console correles a la saturation Postgres.
Script : scripts/zze1-ACAL432.spec.js
