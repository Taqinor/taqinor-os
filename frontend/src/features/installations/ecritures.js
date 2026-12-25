// Droit d'écrire servi par le serveur sur un chantier ou une intervention
// (`ecritures: { noter: true, pack_remise: false, … }`). Le bouton n'est masqué
// que si le serveur sert `false` ; clé ou objet non servi : comportement d'avant.
export const ecritureOuverte = (objet, cle) => objet?.ecritures?.[cle] !== false
