// Carte lead À LA SOURIS : le corps commun, plus « Devis auto » en action rapide
// (révélé au survol ou au focus).
import { Zap } from 'lucide-react'
import { raisonCatalogueCi } from '../../../../features/crm/workspace/devisTabLogique'
import useRegleReglages from '../../../../features/crm/workspace/useRegleReglages'
import LeadCardArticle from './LeadCardArticle'

export default function LeadCardSouris(vue) {
  const { lead, onAutoQuote, devisAutoOk, devisReady, roofReady, releveEau } = vue
  const regle = useRegleReglages()
  return (
    <LeadCardArticle
      {...vue}
      actionEnPlus={(
        <>
            {/* ⚡ Devis auto : révélé au survol en pointeur fin, mais MASQUÉ au
                toucher — il double l'item « Devis auto » du menu •••, et la
                ligne tactile ne garde que ce qui n'existe nulle part ailleurs
                (appeler / WhatsApp). */}
            <button
              type="button"
              className="kb-flash kb-quick-btn"
              disabled={!devisAutoOk}
              title={devisAutoOk
                ? (roofReady ? 'Devis auto — repère toit disponible' : 'Devis auto')
                : (devisReady ? raisonCatalogueCi(lead.devis_auto, regle)
                  : (lead.devis_auto?.message ?? releveEau?.message ?? 'Devis auto indisponible'))}
              aria-label="Devis auto"
              onPointerDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                if (onAutoQuote) onAutoQuote(lead)
              }}
            >
              <Zap size={14} aria-hidden="true" />
            </button>
        </>
      )}
    />
  )
}
