/** Le nom d'une application dans une phrase : « Stock », « Tableau de bord ». Les menus l'écrivent en capitales ;
 *  un sigle (CRM, GED) les garde. */
export const nomDeLApp = ({ label }) => (label.length > 3 && label === label.toUpperCase()
  ? label.charAt(0) + label.slice(1).toLowerCase() : label)
