// SPL49 — LE BAS DU FORMULAIRE DU GÉNÉRATEUR, déplacé tel quel de
// DevisGenerator.jsx : montage de l'échéancier (Édition complète), notes
// client (QJR627), avertissements non bloquants, raisons de blocage et carte
// « Création du Devis » (QJ28 contacter le supérieur, Réinitialiser, Annuler,
// Enregistrer). Props nommées une par une, jamais de spread.
import { Link } from 'react-router-dom'
import CarteEcheancier from './CarteEcheancier'
import fieldLabels from '../../../features/crm/workspace/fieldLabels'
import { erreursConditions } from '../../../features/ventes/echeancierEdition'
import { Button, Card, CardContent, Textarea } from '../../../ui'
import { GenCardHeader } from './CarteMetrique'
import { FileText, RotateCcw, StickyNote, Sun } from 'lucide-react'
import { formatMoney } from '../../../features/ventes/solar'
import { erreursBloquantes } from '../../../features/ventes/quote/etatDevis'
import { messagePompeSansPrix } from '../../../features/ventes/etudePompagePreviewPur'

export default function CarteCreation({
  embedded, clients, onSearchClient, saving, errors, warnings, cancel, editDevis, superieurBusy, superieurMsg,
  contacterSuperieur, note, setNote, echeancierSaisie, termesEffectifs, conditions, setCondition,
  setEcheancierSaisie, modeInstallation, apercuPompage, kpiTotal, handleReset,
  // EDC7/EDC4 (contrat EDC) — l'écran reste ouvert après l'enregistrement.
  onEnregistre = null, onVoirPdf = null,
  // T4-U3-008 — confirmation explicite des lignes sans produit écartées.
  onConfirmerSansLignes = null,
}) {
  const { lignes: avisLignes, lignesNombre, ...autresAvis } = warnings || {}
  return (
    <>
      {/* ── QJR624 — Échéancier (Édition complète seulement) ── */}
      {editDevis && (
        // EDC9 — ancre de navigation « Échéancier » (jamais repliable).
        <div id="gen-sec-echeancier" data-nav-libelle="Échéancier">
          <CarteEcheancier saisie={echeancierSaisie} setSaisie={setEcheancierSaisie}
                           mode={modeInstallation} effectifs={termesEffectifs}
                           conditions={conditions} setCondition={setCondition}
                           erreursConditions={erreursConditions(conditions)} clients={clients} onSearchClient={onSearchClient}
                           totalTtc={kpiTotal} erreurServeur={errors.echeancier} />
        </div>
      )}
      {errors.conditions && (
        <p role="alert" className="text-xs text-destructive" data-testid="erreur-conditions">{errors.conditions}</p>
      )}

      {/* ── QJR627 (D-QJR5-6) — Notes = texte CLIENT, imprimé (PDF + proposition) ── */}
      <Card id="gen-sec-texte" data-nav-libelle="Texte client">
        <GenCardHeader icon={StickyNote} title="Texte pour le client (imprimé sur le devis)" />
        <CardContent className="pt-4">
          <Textarea rows={3} value={note}
                    onChange={e => setNote(e.target.value)}
                    placeholder="Conditions particulières, précisions pour le client…" />
        </CardContent>
      </Card>

      {/* Avertissements NON bloquants (lead perdu/archivé, chiffres d'étude
          auto) — informatifs, n'empêchent jamais l'enregistrement. */}
      {Object.values(autresAvis).filter(Boolean).length > 0 && (
        <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
          {Object.values(autresAvis).filter(Boolean).map((w, i) => (
            <p key={i}>{w}</p>
          ))}
        </div>
      )}
      {/* T4-U3-008 — les lignes sans produit écartées : le bandeau porte SON
          bouton, jamais un 1er clic muet sur « Créer le devis ». */}
      {avisLignes && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-warning"
             data-testid="lignes-ecartees" role="status">
          <p className="min-w-0 flex-1">{avisLignes}</p>
          {onConfirmerSansLignes && (
            <Button type="button" size="sm" variant="outline" loading={saving}
                    onClick={onConfirmerSansLignes}>
              {`${editDevis ? 'Enregistrer' : 'Créer'} sans ${lignesNombre > 1 ? 'ces lignes' : 'cette ligne'}`}
            </Button>
          )}
        </div>
      )}
      {/* Toute raison de blocage est VISIBLE à côté du bouton — jamais de
          clic silencieux sans effet. */}
      {erreursBloquantes(errors).length > 0 && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive" data-testid="erreur-enregistrement">
          {/* AGNR77 — toutes les raisons d'un coup (une seule : texte nu). */}
          {erreursBloquantes(errors).length === 1
            ? erreursBloquantes(errors)[0]
            : (
              <ul className="list-disc pl-5">
                {erreursBloquantes(errors).map(m => <li key={m}>{m}</li>)}
              </ul>
            )}
          {/* ALEA51 — le refus du devis AUTOMATIQUE nomme le champ du lead à
              compléter (`field`) : même geste que « Compléter » du panneau de
              la fiche lead. */}
          {errors.submit && errors.submitField && fieldLabels[errors.submitField.field] && (
            <p className="mt-1">
              <Link to={`/crm/leads/${errors.submitField.leadId}`} className="underline"
                    data-testid="erreur-completer-lead">
                Compléter sur la fiche du lead : {fieldLabels[errors.submitField.field].label}
              </Link>
            </p>
          )}
        </div>
      )}

      {/* ── Création ── */}
      <Card id="gen-sec-enregistrer" data-nav-libelle="Enregistrement">
        <GenCardHeader icon={FileText}
                       title={editDevis ? `Modification du devis ${editDevis.reference}` : 'Création du Devis'} />
        <CardContent className="pt-4">
          <p className="text-sm text-muted-foreground">
            {/* EDC7 — en Édition complète embarquée, l'écran RESTE ouvert
                après l'enregistrement : le texte le dit. */}
            {embedded && editDevis && onEnregistre
              ? "Vérifiez puis enregistrez : l'écran reste ouvert après l'enregistrement."
                + (onVoirPdf ? ' « Voir le PDF », en haut, affiche le document.' : '')
              : embedded
              ? "Vérifiez puis enregistrez. Le devis s'affiche ensuite ici même "
                + 'avec son PDF, sans quitter la fiche du lead.'
              : 'Vérifiez les informations ci-dessus puis créez le devis. Le PDF '
                + 'premium se génère ensuite depuis la liste des devis (bouton « PDF »).'}
          </p>
          {/* T4-U3-004 — la pompe que retient le dimensionnement, pourquoi, et
              QUI peut saisir son prix (jamais une liste sans suite). */}
          {modeInstallation === 'agricole' && messagePompeSansPrix(apercuPompage?.donnees) && (
            <div className="mt-3 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-warning"
                 data-testid="pompage-prix-a-renseigner">
              {messagePompeSansPrix(apercuPompage.donnees)}
            </div>
          )}
          {superieurMsg && (
            <div className={`mt-3 rounded-lg border p-3 text-sm ${superieurMsg.ok
              ? 'border-success/30 bg-success/10 text-success'
              : 'border-destructive/30 bg-destructive/10 text-destructive'}`}>
              {superieurMsg.text}
            </div>
          )}
          <div className="gen-actions-sticky mt-3 flex flex-wrap items-center justify-end gap-3">
            {/* VX138(d) — bandeau sticky au scroll (plus seulement mobile) :
                TTC courant condensé, dérivé de `totals`/`kpiTotal` déjà en
                mémoire (même valeur que le rail latéral VX16).
                EDC2 — masqué SEULEMENT quand le rail est visible
                (`gen-ttc-condense`, même container query que le rail) : le
                rail replié, le total reprend sa place ici. */}
            <div className="gen-ttc-condense mr-auto flex items-baseline gap-1.5 text-sm">
              <span className="text-muted-foreground">Total TTC</span>
              <strong className="tabular-nums text-base font-semibold text-foreground">
                {formatMoney(kpiTotal)}
              </strong>
            </div>
            {/* QJ28 — notification manuelle au supérieur (devis déjà enregistré) */}
            {editDevis && (
              <Button type="button" variant="outline" loading={superieurBusy}
                      onClick={contacterSuperieur}
                      title="Envoyer une notification à mon supérieur avec le lien de ce devis">
                Contacter mon supérieur
              </Button>
            )}
            {!embedded && (
              <Button type="button" variant="outline" onClick={handleReset}>
                <RotateCcw /> Réinitialiser
              </Button>
            )}
            <Button type="button" variant="ghost" onClick={cancel}>
              Annuler
            </Button>
            <Button type="submit" loading={saving}>
              {saving
                ? 'Enregistrement...'
                : (editDevis ? <><Sun /> Enregistrer les modifications</> : <><Sun /> Créer le devis</>)}
            </Button>
          </div>
        </CardContent>
      </Card>
    </>
  )
}
