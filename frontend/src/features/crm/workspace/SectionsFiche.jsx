import { createElement, useCallback, useEffect, useRef, useState } from 'react'
import { ErrorBoundary } from '../../../ui'
import useDroitMetier from '../../sav/useDroitMetier' // ADRG121 — code fin, sinon palier
import BlocEnergie from './BlocEnergie'
import TableFiche from './TableFiche'
import useGroupesOuverts from './useGroupesOuverts'
import registreSections from './registreSections'
import { compterGroupe, groupeDuChamp, groupesDuType } from './groupesFiche'
import { chipsAComplete } from './missingFields'
import { jumpToField } from './jumpToField'
import { getField } from './draftCore'

// Les sections de chaque groupe de « Le reste de la fiche ».
const SECTIONS = {
  contact: ['contact'],
  toit: ['toiture'],
  origine: ['pipeline', 'origine', 'questionnaire'],
  visite: ['visite'],
  type: ['pro', 'energie', 'equipements', 'pompage', 'divers'],
}
const TOUS = ['contact', 'toit', 'origine', 'documents', 'devis', 'visite', 'type']
const SANS_BLOC = ['energie', 'equipements', 'toiture']

// Une section dans son groupe. Fermée, elle reste montée : ses champs gardent leur saisie.
function SectionDeGroupe({ id, label, Icon, ouverte, seule, onBascule, lectureSeule, children }) {
  return (
    <section className={`lw-section${seule ? ' lw-section--seule' : ''}`} data-nav-id={id}>
      <button type="button" className="lw-section-head" aria-expanded={ouverte} onClick={onBascule}>
        {Icon && <Icon className="lw-section-icon" aria-hidden="true" size={16} strokeWidth={1.8} />}
        <span className="lw-section-title">{label}</span>
        <span className="lw-section-chevron" aria-hidden="true">{ouverte ? '▾' : '▸'}</span>
      </button>
      <div className="lw-section-body" hidden={!ouverte}>
        {/* ADRG121 — sans `crm_modifier`, un seul fieldset désactive toute la section. */}
        <fieldset disabled={lectureSeule} style={{ display: 'contents' }}>
          <ErrorBoundary>{children}</ErrorBoundary>
        </fieldset>
      </div>
    </section>
  )
}

/* La droite de la fiche : « Énergie et facture », puis « Le reste de la fiche ».
   Props : celles de SectionsPane, plus `groupes` (état ouvert / fermé, sinon local),
   `pieces` ({ [groupe]: { avant, apres, compte } }) et `children`, posé sous la table. */
export default function SectionsFiche({
  state, setField, errors = {}, focusSection = null, refData = {}, scrollRef,
  groupes: groupesRecus, pieces = {}, children,
}) {
  const peutModifier = useDroitMetier('crm_modifier')
  const locaux = useGroupesOuverts(state.leadId, TOUS)
  const { ouverts, ouvrir, basculer, toutOuvrir } = groupesRecus ?? locaux
  const type = getField(state, 'type_installation')
  const registre = registreSections(state)
  const valeurs = { ...state.server, ...state.draft }
  const fautifs = new Set(Object.keys(errors).filter((c) => errors[c]).map((c) => groupeDuChamp(c, type)))

  // Sections refermées à la main dans un groupe ouvert ; un autre lead repart de zéro.
  const [refermees, setRefermees] = useState({})
  const [refermeesPour, setRefermeesPour] = useState(state.leadId)
  if (refermeesPour !== state.leadId) {
    setRefermeesPour(state.leadId)
    setRefermees({})
  }

  const jumpTo = useCallback((section, field = null) => {
    if (scrollRef.current) jumpToField({ section, field, root: scrollRef.current })
  }, [scrollRef])

  // QX25/VX223 — ouverture directe sur une section (prop `focusSection` ou clé
  // sessionStorage ciblant CE lead), une seule fois.
  const focusRan = useRef(false)
  useEffect(() => {
    if (focusRan.current) return
    let target = focusSection
    if (!target) {
      try {
        const raw = sessionStorage.getItem('taqinor.leadform.pendingFocus')
        if (raw) {
          const pending = JSON.parse(raw)
          sessionStorage.removeItem('taqinor.leadform.pendingFocus')
          if (pending && String(pending.leadId) === String(state.leadId)) target = pending.section
        }
      } catch { console.warn('SectionsFiche (pendingFocus) : best-effort') }
    }
    if (!target) return
    focusRan.current = true
    setTimeout(() => jumpTo(target), 0)
  }, [focusSection, state.leadId, jumpTo])

  // Ce qui manque au devis est déjà écrit dans la carte Énergie : ici, le reste seulement.
  const chips = chipsAComplete(state).filter((c) => !String(c.id).startsWith('devis:'))

  const rendreSections = (cle, groupeOuvert) => {
    const siennes = registre.filter((s) => SECTIONS[cle]?.includes(s.id))
    return siennes.map(({ id, label, Icon, Comp }) => {
      const ouverte = groupeOuvert && !refermees[id]
      return (
        <SectionDeGroupe
          key={id} id={id} label={label} Icon={Icon} ouverte={ouverte}
          seule={siennes.length === 1} lectureSeule={!peutModifier}
          onBascule={() => {
            if (!groupeOuvert) ouvrir(cle)
            setRefermees((r) => ({ ...r, [id]: ouverte }))
          }}
        >
          {createElement(Comp, {
            state, setField, errors, mode: 'edit', refData,
            ...(SANS_BLOC.includes(id) ? { sansBloc: true } : {}),
          })}
        </SectionDeGroupe>
      )
    })
  }

  const lignes = groupesDuType(type).map(({ cle, nom }) => {
    const enErreur = fautifs.has(cle)
    const piece = pieces[cle] ?? {}
    const { remplis, total } = compterGroupe(cle, valeurs, type)
    return {
      cle, nom, enErreur,
      compte: piece.compte ?? (total ? { remplis, total } : undefined),
      contenu: (
        <>
          {piece.avant}
          {rendreSections(cle, ouverts.has(cle) || enErreur)}
          {piece.apres}
        </>
      ),
    }
  })

  return (
    <div className="lw-zone lw-center lw-bas-droite" ref={scrollRef}>
      {chips.length > 0 && (
        <div className="lw-todo" role="group" aria-label="Informations à compléter">
          <span className="lw-todo-label">À compléter</span>
          {chips.map((c) => (
            <button
              key={c.id} type="button" className="lw-todo-chip" aria-label={`Compléter : ${c.label}`}
              onClick={() => jumpTo(c.section, c.field)}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
      <div className="lw-energie-place" data-nav-id="energie">
        <BlocEnergie state={state} setField={setField} errors={errors} lectureSeule={!peutModifier} />
      </div>
      <TableFiche groupes={lignes} ouverts={ouverts} onBasculer={basculer} onToutOuvrir={toutOuvrir} />
      {children}
    </div>
  )
}
