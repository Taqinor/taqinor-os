import { nomLead } from '../../../features/crm/stages'

/** Le nom d'un lead pour les messages des modales (repli « ce lead »). */
export const nomLeadModale = (lead) => nomLead(lead) || 'ce lead'
