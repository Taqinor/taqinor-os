// Paramètres › Devis › « Prestations commerce et industrie » : un bloc replié par
// prestation, dont la ligne fermée dit les montants. Mêmes ids
// (pe-ci-<cle>-<champ>), mêmes data-testid, même état (`forfaits_ci`).
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Input, Label } from '../../ui'
import stockApi from '../../api/stockApi'
import {
  PRESTATIONS_CI, MONTANTS_FORFAIT_CI, sourceManquante, MSG_SOURCE, resumePrestationsCi,
} from './peConstants'
import Pli from './Pli'
import { aChange, useRefusDevis, valeursForfait } from './plisDevis'

function Champ({ id, titre, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label htmlFor={id} className="text-[11px] font-normal text-muted-foreground">{titre}</Label>
      {children}
    </div>
  )
}

/** `forfaits` = `form.forfaits_ci` ; `lus` = les mêmes tels qu'enregistrés ;
    `onChange(cle, champ, valeur)` = setForfaitCi. */
export default function PrestationsCiTable({ forfaits, lus, onChange, profileError }) {
  // CCAT102 — état ENREGISTRÉ lu une fois ; une aide, pas un verrou : en cas
  // d'erreur (ou en attendant) on ne rend rien de plus.
  const [postes, setPostes] = useState(null)
  useEffect(() => {
    let actif = true
    ;(async () => {
      try {
        const res = await stockApi.getPretDevisCi()
        if (actif && Array.isArray(res?.data?.postes)) setPostes(res.data.postes)
      } catch (e) {
        // une aide, pas un verrou : le formulaire fonctionne comme avant
        console.warn('Tableau « Prêt pour le devis » indisponible', e)
      }
    })()
    return () => { actif = false }
  }, [])
  const resume = useMemo(() => resumePrestationsCi(postes), [postes])
  const refus = useRefusDevis(profileError)('forfaits_ci')
  // Le refus nomme la prestation : son bloc s'ouvre et le dit.
  const nommee = PRESTATIONS_CI.some(([cle]) => refus.includes(cle))

  return (
    <div data-testid="prestations-ci">
      {resume && (
        <p className="mb-2 text-xs font-medium text-foreground" data-testid="prestations-ci-resume">
          État enregistré : {resume.texte}
        </p>
      )}
      {refus && !nommee && (
        <p role="alert" data-testid="erreur-forfaits_ci" className="text-xs text-destructive">{refus}</p>
      )}
      {PRESTATIONS_CI.map(([cle, libelle]) => {
        const f = (forfaits || {})[cle] || {}
        const sansSource = sourceManquante(f, MONTANTS_FORFAIT_CI)
        const modifie = lus !== undefined && aChange(lus?.[cle], f)
        const refuse = nommee ? refus.includes(cle) : Boolean(refus) && modifie
        const id = (champ) => `pe-ci-${cle}-${champ}`
        return (
          <div key={cle} data-testid={`prestation-ci-${cle}`} className="border-t border-border">
            <Pli titre={libelle} niveau="h4" valeurs={valeursForfait(f)} aEnregistrer={modifie}
                 ouvre={sansSource || refuse} signal={profileError}>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {MONTANTS_FORFAIT_CI.map(([k, lbl]) => (
                  <Champ key={k} id={id(k)} titre={lbl}>
                    <Input id={id(k)} type="number" step="any"
                           aria-label={`${libelle} — ${lbl}`}
                           value={f[k] ?? ''}
                           onChange={e => onChange(cle, k, e.target.value)} />
                  </Champ>
                ))}
              </div>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[2fr_1fr]">
                <Champ id={id('source')} titre="Source">
                  <Input id={id('source')}
                         aria-label={`${libelle} — source`}
                         value={f.source ?? ''}
                         aria-invalid={sansSource}
                         onChange={e => onChange(cle, 'source', e.target.value)} />
                  {sansSource && (
                    <p role="alert" className="text-[11px] text-destructive">{MSG_SOURCE}</p>
                  )}
                </Champ>
                <Champ id={id('date')} titre="Date">
                  <Input id={id('date')} type="date"
                         aria-label={`${libelle} — date`}
                         value={f.date ?? ''}
                         onChange={e => onChange(cle, 'date', e.target.value)} />
                </Champ>
              </div>
              {refuse && nommee && (
                <p role="alert" data-testid="erreur-forfaits_ci" className="mt-1 text-xs text-destructive">{refus}</p>
              )}
            </Pli>
            {resume?.sansArticle.has(`forfait:${cle}`) && (
              <p className="pb-2 pl-6 text-[11px] text-warning-text"
                 data-testid={`prestation-ci-${cle}-sans-article`}>
                aucun article « {libelle} » au catalogue — le forfait n'apparaîtrait pas sur le devis{' '}
                <Link to="/stock" className="underline">Créer l'article en Stock</Link>
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
