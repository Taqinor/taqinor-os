// Contrôle du suivi, le haut du bloc : le verdict, la phrase de la période, la
// comparaison et les sélecteurs (`Forme`, partagée avec les listes, vit ici).
import {
  Segmented, Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '../../../../ui'
import { cn } from '../../../../lib/cn'
import {
  MOTS_NIVEAU, comparaisonPrecedent, phraseExceptions, phrasePeriode, SEGMENTS_CONTROLE,
  SEGMENT_TOUS,
} from '../../../../pages/crm/controleSuiviTexte'
import { PERIODES_SUIVI } from '../libellesSuivi'

// Le VERDICT : forme + couleur + mot (jamais la couleur seule). Le mot et la
// forme portent le sens ; la teinte ne fait que l'appuyer.
const NIVEAUX = {
  ok: {
    glyphe: '●', mot: MOTS_NIVEAU.ok,
    bande: 'border-success/40 bg-success/10', texte: 'text-success-text',
  },
  attention: {
    glyphe: '◆', mot: MOTS_NIVEAU.attention,
    bande: 'border-warning/50 bg-warning/10', texte: 'text-warning-text',
  },
  // « Action requise » et non « En retard » : le niveau peut venir d'un dossier
  // sans prochaine étape ou d'un premier contact hors délai, pas d'un retard.
  alerte: {
    glyphe: '▲', mot: MOTS_NIVEAU.alerte,
    bande: 'border-destructive/40 bg-destructive/10', texte: 'text-destructive',
  },
  vide: {
    glyphe: '–', mot: MOTS_NIVEAU.vide,
    bande: 'border-border bg-muted/50', texte: 'text-muted-foreground',
  },
}
// Un niveau que cet écran ne connaît pas (serveur plus récent) : dit tel quel,
// jamais rabattu sur « Tout est à jour ».
const niveauInconnu = (niveau) => ({
  glyphe: '–', mot: niveau ? `Niveau « ${niveau} »` : 'Niveau inconnu',
  bande: 'border-border bg-muted/50', texte: 'text-muted-foreground',
})

/** La forme d'un état (rond, losange, triangle, cadran, tiret) : décorative, le
 *  texte voisin porte toujours le sens. */
export function Forme({ glyphe, className }) {
  return (
    <span aria-hidden="true" className={cn('inline-block w-4 text-center leading-none', className)}>
      {glyphe}
    </span>
  )
}

// ── En-tête : période + commercial ─────────────────────────────────────────
export function Selecteurs({
  jours, onJours, ownerId, onOwner, commerciaux, erreurs, segment, onSegment,
}) {
  const autres = Object.entries(erreurs || {})
    .filter(([champ]) => champ !== 'jours' && champ !== 'owner' && champ !== 'segment')
    .map(([, message]) => message)
  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-2" data-testid="controle-selecteurs">
      <div className="flex flex-col gap-1">
        <Segmented
          size="sm" aria-label="Période" data-testid="controle-periode"
          options={PERIODES_SUIVI} value={jours} onChange={onJours}
        />
        {erreurs?.jours && (
          <p role="alert" className="text-xs text-destructive" data-testid="controle-erreur-jours">
            {erreurs.jours}
          </p>
        )}
      </div>
      {commerciaux.length > 1 && (
        <div className="flex flex-col gap-1">
          <Select
            value={ownerId === null ? 'tous' : String(ownerId)}
            onValueChange={(v) => onOwner(v === 'tous' ? null : Number(v))}
          >
            <SelectTrigger className="w-48" aria-label="Commercial">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="tous">Toute l&apos;équipe</SelectItem>
              {commerciaux.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>{c.nom}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {erreurs?.owner && (
            <p role="alert" className="text-xs text-destructive" data-testid="controle-erreur-owner">
              {erreurs.owner}
            </p>
          )}
        </div>
      )}
      {/* AGR543 — le segment (type du lead) : même page pour tous les rôles. */}
      <div className="flex flex-col gap-1">
        <Select
          value={segment ?? SEGMENT_TOUS}
          onValueChange={(v) => onSegment(v === SEGMENT_TOUS ? null : v)}
        >
          <SelectTrigger className="w-44" aria-label="Segment">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SEGMENTS_CONTROLE.map((s) => (
              <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {erreurs?.segment && (
          <p role="alert" className="text-xs text-destructive" data-testid="controle-erreur-segment">
            {erreurs.segment}
          </p>
        )}
      </div>
      {autres.length > 0 && (
        <p role="alert" className="basis-full text-xs text-destructive" data-testid="controle-erreur-autre">
          {autres.join(' ')}
        </p>
      )}
    </div>
  )
}

// ── Bandeau : le verdict et la phrase de la période (toujours visibles) ─────
export function Bandeau({ donnees }) {
  const { verdict, exceptions, periode_jours: periode } = donnees
  const niveau = NIVEAUX[verdict?.niveau] ?? niveauInconnu(verdict?.niveau)
  const phrase = phraseExceptions(exceptions, verdict?.niveau)
  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="status" data-testid="controle-verdict" data-niveau={verdict?.niveau}
        className={cn(
          'flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2.5',
          niveau.bande,
        )}
      >
        <span className={cn('inline-flex items-center gap-1.5 text-base font-semibold', niveau.texte)}>
          <Forme glyphe={niveau.glyphe} />
          {niveau.mot}
        </span>
        {phrase && <span className="text-sm text-foreground">{phrase}</span>}
      </div>
      <p className="text-sm text-muted-foreground" data-testid="controle-phrase-periode">
        {phrasePeriode(verdict, periode)}
      </p>
    </div>
  )
}

/** ↑ / ↓ / → face à la période précédente : dans le détail, pas dans le bandeau. */
export function Comparaison({ verdict }) {
  const comparaison = comparaisonPrecedent(verdict)
  if (!comparaison) return null
  return (
    <p
      className={cn(
        'text-xs font-medium',
        comparaison.sens === 'hausse' && 'text-success-text',
        comparaison.sens === 'baisse' && 'text-destructive',
        comparaison.sens === 'stable' && 'text-muted-foreground',
      )}
      data-testid="controle-comparaison"
    >
      {comparaison.texte}
    </p>
  )
}
