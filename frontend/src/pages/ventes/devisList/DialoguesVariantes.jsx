// Les deux modales qui créent des devis frères. Sorties de DevisList.jsx sans changement : l'état et l'envoi
// restent dans l'écran.
import { Copy } from 'lucide-react'
import { Button, Label, Input } from '../../../ui'
import { ResponsiveDialog } from '../../../ui/ResponsiveDialog'

// QG10 — Modale « Variantes » : confirmer / éditer le pourcentage puis créer les 3 variantes et router vers la
// comparaison. Le champ % n'est éditable qu'avec le droit « Modifier les paramètres ».
export function DialogueVariantes({
  varianteTarget, closeVarianteModal, submitVariante, varianteBusy, varianteLoadingCfg, accesVariantePct,
  variantePct, setVariantePct, canEditVariantePct,
}) {
  return (
    <ResponsiveDialog
      open={!!varianteTarget}
      onOpenChange={(o) => { if (!o) closeVarianteModal() }}
      title={`Créer des variantes — ${varianteTarget?.reference ?? ''}`}
      description="Trois variantes de taille sont générées : réduite (−p %), standard, et augmentée (+p %), pour une comparaison côte-à-côte."
      footer={(
        <>
          <Button variant="ghost" onClick={closeVarianteModal} disabled={varianteBusy}>
            Annuler
          </Button>
          <Button onClick={submitVariante} loading={varianteBusy} disabled={varianteLoadingCfg}>
            <Copy className="size-4 mr-1" aria-hidden="true" />
            Créer les variantes
          </Button>
        </>
      )}
    >
      <div className="flex flex-col gap-3">
        {varianteBusy && (
          <p role="status" className="text-sm">
            Création des trois variantes en cours : jusqu’à deux minutes. Gardez cette fenêtre ouverte, la comparaison
            s’affiche à la fin.
          </p>
        )}
        {accesVariantePct === 'reserve' && (
          <p className="text-sm">Pourcentage de variation : réservé</p>
        )}
        {accesVariantePct === 'visible' && (
        <div className="grid gap-1.5">
          <Label htmlFor="variante-pct">Pourcentage de variation (%)</Label>
          <Input
            id="variante-pct"
            type="number"
            min="1"
            max="99"
            step="any"
            value={variantePct}
            onChange={e => setVariantePct(e.target.value)}
            readOnly={!canEditVariantePct}
            aria-readonly={!canEditVariantePct}
            disabled={varianteLoadingCfg}
          />
          <p className="text-xs text-muted-foreground">
            {canEditVariantePct
              ? 'Par défaut, la valeur de la société. Modifiez-la pour cette génération uniquement.'
              : 'Valeur par défaut de la société (modification réservée au droit « Modifier les paramètres »).'}
          </p>
          {/* Aperçu des 3 échelles dérivées du pourcentage. */}
          {(() => {
            const p = parseFloat(variantePct)
            if (!Number.isFinite(p) || !(p > 0 && p < 100)) return null
            return (
              <p className="text-xs text-muted-foreground">
                Échelles : <strong>−{p} %</strong> · <strong>Standard</strong> · <strong>+{p} %</strong>
              </p>
            )
          })()}
        </div>
        )}
      </div>
    </ResponsiveDialog>
  )
}

// GAMMES (fondateur 2026-08-18) — Modale « Créer une variante de gamme » : crée le devis FRÈRE d'une seconde gamme
// (composition et prix propres, à retoucher ensuite). Les deux libellés sont LIBRES ; « Essentielle » / « Premium »
// ne sont que des défauts proposés.
export function DialogueGamme({
  gammeTarget, closeGammeModal, submitGamme, gammeBusy, gammeNomSource, setGammeNomSource, gammeNom, setGammeNom,
  gammeRecommandee, setGammeRecommandee,
}) {
  return (
    <ResponsiveDialog
      open={!!gammeTarget}
      onOpenChange={(o) => { if (!o) closeGammeModal() }}
      title={`Créer une variante de gamme — ${gammeTarget?.reference ?? ''}`}
      description="Une seconde gamme est créée comme devis frère : mêmes lignes au départ, à retoucher ensuite (composition et prix propres). Le client choisira au moment de la signature si vous envoyez les deux."
      footer={(
        <>
          <Button variant="ghost" onClick={closeGammeModal} disabled={gammeBusy}>
            Annuler
          </Button>
          <Button onClick={submitGamme} loading={gammeBusy}>
            <Copy className="size-4 mr-1" aria-hidden="true" />
            Créer la gamme
          </Button>
        </>
      )}
    >
      <div className="flex flex-col gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="gamme-nom-source">Nom de la gamme de ce devis</Label>
          <Input
            id="gamme-nom-source"
            value={gammeNomSource}
            onChange={e => setGammeNomSource(e.target.value)}
            placeholder="Essentielle"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="gamme-nom">Nom de la nouvelle gamme</Label>
          <Input
            id="gamme-nom"
            value={gammeNom}
            onChange={e => setGammeNom(e.target.value)}
            placeholder="Premium"
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={gammeRecommandee}
            onChange={e => setGammeRecommandee(e.target.checked)}
          />
          <span>Recommander la nouvelle gamme (badge « Recommandé » côté client)</span>
        </label>
        <p className="text-xs text-muted-foreground">
          Sans cette case, c’est ce devis-ci qui porte la recommandation.
        </p>
      </div>
    </ResponsiveDialog>
  )
}
