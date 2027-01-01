// SPL53 — LES BANDEAUX D'ÉDITION DU GÉNÉRATEUR, déplacés tels quels de
// DevisGenerator.jsx : devis envoyé, conflit de verrou (QJR549), attente de
// signature + compteurs (QJR540), reprise de brouillon et continuité EZ4,
// chargement / échec des référentiels, avertissements de vente (ZSAL9).
// `ScrollProgress`, `PageHeader` et l'ouverture du `<form noValidate>` restent
// dans la coquille. Props nommées une par une, jamais de spread.
import { Button, RelationCounters } from '../../../ui'
import { formatDateTime, formatDate } from '../../../lib/format'
import { heureMaroc } from '../../../lib/dateLocale'
import { useCatalogueNonLu } from '../../../hooks/useCatalogueProduits'
import BandeauConception from './BandeauConception'
import BandeauReprise from './BandeauReprise'

export default function BandeauxEdition({
  editDevis, conflitVerrou, setConflitVerrou, clear, setRechargeEdit, forcerSansJetonRef,
  handleSubmit, brouillonProposable, restored, handleRestoreDraft, discard, savedAt, refsLoading,
  loadFailed, relireFiches, saleWarnings, dirty = false, confirm = null, enregistrer = null,
  repriseAuto = false, reprise = null, setReprise = null, onRepartir = null, dejaCree = false,
}) {
  const relireCatalogue = useCatalogueNonLu() // lot 90 (B80)
  // E7d (revue lot 4, M4) — des modifications NON enregistrées à l'écran : « Mettre à
  // jour » (qui recharge le brouillon ENREGISTRÉ) demande d'abord — enregistrer puis
  // mettre à jour, ou annuler — et n'efface jamais une saisie en silence.
  const avantMiseAJour = async () => {
    if (!dirty) return true
    const ok = confirm ? await confirm({
      title: 'Enregistrer vos modifications d’abord ?',
      description: 'Des modifications de cet écran ne sont pas enregistrées. « Mettre à jour » repart du '
        + 'brouillon enregistré : enregistrez-les d’abord, ou annulez pour les garder à l’écran.',
      confirmLabel: 'Enregistrer puis mettre à jour',
    }) : false
    if (!ok) return false
    return enregistrer ? Boolean(await enregistrer()) : false
  }
  // T4-X6-012 — un brouillon qui a suivi la conception est RELU : une saisie non
  // enregistrée serait perdue, l'écran le demande d'abord (rien n'est enregistré ici).
  const avantRechargement = async () => {
    if (!dirty) return true
    return confirm ? Boolean(await confirm({
      title: 'Recharger le brouillon ?',
      description: 'Les modifications non enregistrées de cet écran seront perdues.',
      confirmLabel: 'Recharger',
    })) : false
  }
  return (
    <>
      {/* AGEN12 — la conception du lead a bougé : « Mettre à jour » (brouillon
          retouché) ou « Réviser le devis » (envoyé) ; puis l'écran se recharge. */}
      <BandeauConception devis={editDevis} avantMiseAJour={avantMiseAJour} avantRechargement={avantRechargement}
                         onMisAJour={() => { clear(); setRechargeEdit((n) => n + 1) }} />
      {/* R28-2 — version révisée calculée à un autre angle que le devis révisé : la phrase servie
          par le serveur (`ecart_inclinaison_revision`) dit pourquoi la production diffère. */}
      {editDevis?.ecart_inclinaison_revision && (
        <p data-testid="devis-ecart-inclinaison-revision" role="status"
           className="rounded-lg border border-info/30 bg-info/10 px-3 py-2 text-sm">
          {editDevis.ecart_inclinaison_revision}
        </p>
      )}
      {editDevis?.statut === 'envoye' && (
        <div
          data-testid="devis-envoye-banner"
          role="status"
          className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-warning"
        >
          Devis envoyé{editDevis.date_envoi ? ` le ${formatDate(editDevis.date_envoi)}` : ''} :
          vos corrections seront visibles sur le lien de la proposition ; un PDF déjà envoyé
          par email ou WhatsApp n'est pas mis à jour — renvoyez-le si besoin. Le statut reste Envoyé.
        </div>
      )}
      {/* QJR549 (ex-DevisForm VX243c) — bannière NON bloquante : le devis a
          été enregistré ailleurs pendant cette édition (409 devis_modifie). */}
      {conflitVerrou && (
        <div
          data-testid="devis-verrou-banner"
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-warning"
        >
          <span>
            {conflitVerrou.parVous
              ? "Modifié depuis votre ouverture — par vous, dans un autre onglet ou lors d'un envoi précédent : rechargez pour reprendre la dernière version."
              : `Modifié par ${conflitVerrou.par || 'un autre utilisateur'} pendant votre édition — vérifiez avant d'enregistrer.`}
          </span>
          <span className="flex gap-2">
            <Button
              type="button" size="sm" variant="outline"
              onClick={() => { setConflitVerrou(null); clear(); setRechargeEdit(n => n + 1) }}
            >
              Revoir
            </Button>
            <Button
              type="button" size="sm" variant="outline"
              onClick={() => {
                forcerSansJetonRef.current = true
                setConflitVerrou(null)
                handleSubmit({ preventDefault: () => {} })
              }}
            >
              Enregistrer quand même
            </Button>
          </span>
        </div>
      )}
      {/* QJR540 (ex-DevisForm VX250) — lecture PURE du statut chargé : ne
          change jamais un statut (règle #4). */}
      {editDevis?.statut === 'envoye' && (
        <p
          data-testid="devis-attente-signature"
          role="status"
          className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning"
        >
          En attente de signature client
        </p>
      )}
      {/* QJR540 (ex-DevisForm VX159/VX250) — compteurs dérivés du devis
          déjà chargé : zéro appel réseau nouveau. */}
      {editDevis?.id && (
        <RelationCounters
          counters={[
            {
              label: 'factures liées',
              count: editDevis.factures_liees?.length ?? 0,
              to: `/ventes/factures?q=${encodeURIComponent(editDevis.client_nom ?? '')}`,
            },
            { label: 'bon de commande', count: editDevis.bon_commande_etat?.exists ? 1 : 0 },
            {
              label: 'chantier',
              count: editDevis.chantier ? 1 : 0,
              to: editDevis.chantier ? `/chantiers?id=${editDevis.chantier.id}` : undefined,
            },
          ]}
        />
      )}
      <BandeauReprise reprise={reprise} dejaCree={dejaCree ? editDevis?.reference : null} onRepartir={onRepartir} onFermer={() => setReprise(null)} />
      {brouillonProposable && !repriseAuto && (
        <div
          data-testid="draft-restore-banner"
          className="flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-warning sm:flex-row sm:items-center sm:justify-between"
        >
          <span>
            Un brouillon non enregistré du{' '}
            {(() => {
              try { return formatDateTime(restored.savedAt) }
              catch { return 'précédent' }
            })()}{' '}
            a été retrouvé.
          </span>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={handleRestoreDraft}>
              Reprendre le brouillon
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={discard}>
              Ignorer
            </Button>
          </div>
        </div>
      )}
      {/* EZ4 — la confiance vient de la CONTINUITÉ VISIBLE (patron
          Docs/Notion) : tant qu'on ne voit rien, on ne sait pas si le travail
          est à l'abri. Discret, jamais bloquant. */}
      {savedAt && (
        <p
          data-testid="draft-saved-indicator"
          className="text-xs text-muted-foreground"
          role="status"
        >
          Brouillon enregistré à{' '}
          {heureMaroc(savedAt) || 'l’instant'}
        </p>
      )}
      {refsLoading && (
        <div className="rounded-lg border border-info/30 bg-info/10 p-3 text-sm text-info">
          Chargement des produits…
        </div>
      )}
      {loadFailed.length > 0 && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          <span>Lecture impossible : {loadFailed.join(', ')}. Ce qui est déjà affiché est gardé.</span>
          <Button type="button" size="sm" variant="outline" onClick={relireFiches}>Réessayer</Button>
        </div>
      )}
      {relireCatalogue && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          <span>Le catalogue des produits n’a pas pu être lu. Les lignes du devis sont gardées telles quelles.</span>
          <Button type="button" size="sm" variant="outline" onClick={relireCatalogue}>Réessayer</Button>
        </div>
      )}
      {/* ZSAL9 — avertissements de vente (client/produits) : bannière non
          intrusive ; un avertissement bloquant est signalé mais n'empêche pas
          la saisie (le blocage réel est côté serveur à l'acceptation). */}
      {saleWarnings.length > 0 && (
        <div
          data-testid="sale-warnings"
          className="flex flex-col gap-1 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-warning"
        >
          {saleWarnings.map(w => (
            <div key={w.key}>
              <span className="font-medium">{w.cible} :</span> {w.message}
              {w.bloquant && (
                <span className="ml-1 font-medium">
                  (bloquant — un responsable devra passer outre)
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  )
}
