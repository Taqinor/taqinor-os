import { useState } from 'react'
import { Plus } from 'lucide-react'
import { getField } from './draftCore'
import { SEGMENTS_PRO } from './reglesSections'
import fieldLabels, { CHOIX_BATTERIE_SOUHAITEE } from './fieldLabels'
import { jumpToField } from './jumpToField'
import ChampDecimal from './ChampDecimal'
import ManqueDevis from './ManqueDevis'
import useSaisieFacture from './useSaisieFacture'
import {
  CHOIX_OCCUPATION_JOUR, CHOIX_RACCORDEMENT, LIBELLES_ENERGIE,
  compteEnergie, estRempli, texteValeur, valeurBloc,
} from './reglesEnergie'
import { libelleFacture } from './fieldLabels'
import { enumOptions } from './sections/enumOptions'
import TriStateSelect from './sections/TriStateSelect'
import { onTriStateChange } from './sections/triState'

const ID_CHAMP = (champ) => ({
  // La surface et la batterie gardent l'id qu'elles ont dans « Toit et site ».
  surface_toiture_m2: 'lf-surface-toiture',
  batterie_souhaitee: 'lf-batterie',
}[champ] ?? fieldLabels[champ].inputId)

const CHOIX_SELECT = {
  raccordement: CHOIX_RACCORDEMENT,
  batterie_souhaitee: CHOIX_BATTERIE_SOUHAITEE,
  occupation_jour: CHOIX_OCCUPATION_JOUR,
}

function Valeur({ champ, valeur }) {
  if (!estRempli(valeur)) {
    return (
      <span className="lw-energie__vide">
        <Plus size={14} strokeWidth={1.8} aria-hidden="true" />Ajouter
      </span>
    )
  }
  const { texte, unite } = texteValeur(champ, valeur)
  return (
    <span className="lw-energie__valeur">
      {texte}{unite && <small>{unite}</small>}
    </span>
  )
}

/* L5F-225 — la carte « Énergie » : les champs qui font le devis, toujours ouverts,
   vides compris. Les ids et les clés saisies sont ceux des sections. Le lien d'erreur
   et les raccourcis visent les champs par leur `id` : le contrôle est TOUJOURS monté,
   transparent par-dessus la valeur tant qu'on n'y est pas. */
export default function BlocEnergie({ state, setField, errors = {}, lectureSeule = false }) {
  const [ouvert, setOuvert] = useState(null)
  const facture = useSaisieFacture(state, setField)
  const { champs, total, remplis, ailleurs } = compteEnergie(state)
  const pro = SEGMENTS_PRO.includes(getField(state, 'type_installation'))
  const v = (k) => getField(state, k) ?? ''
  // T4-U3-001 — l'étoile « requis devis auto » : la règle SERVIE.
  const requisAuto = new Set((state?.server?.devis_auto?.requis ?? []).flat())
  // T4-U3-023 — la phase lue sur la plaque de la pompe conservée, proposée tant
  // que la phase du site n'est pas dite.
  const plaque = { mono: 'monophase', tri: 'triphase' }[v('pompe_actuelle_phases')]
  const reprise = !pro && requisAuto.has('raccordement') && plaque
    && !['monophase', 'triphase', 'aucun'].includes(v('raccordement'))

  const saisirEte = (brut) => {
    if (!getField(state, 'ete_differente')) setField('ete_differente', true)
    facture.saisirFacture('facture_ete', brut)
  }

  const controle = (champ, id) => {
    const invalide = !!errors[champ]
    const classe = invalide ? 'form-select is-invalid' : 'form-select'
    if (champ === 'facture_hiver' || champ === 'facture_ete') {
      const ete = champ === 'facture_ete'
      return (
        <ChampDecimal
          id={id} invalid={invalide} placeholder={ete ? 'ex: 420' : 'ex: 650'}
          value={ete && state.draft?.ete_differente === false ? '' : facture.valeurFacture(champ)}
          onValue={(x) => (ete ? saisirEte(x) : facture.saisirFacture(champ, x))}
        />
      )
    }
    if (champ === 'surface_toiture_m2') {
      return (
        <ChampDecimal
          id={id} invalid={invalide} value={v(champ)} onValue={(x) => setField(champ, x)}
        />
      )
    }
    if (champ.startsWith('equip_')) {
      return (
        <TriStateSelect
          id={id} value={getField(state, champ)} invalid={invalide}
          onChange={onTriStateChange(setField, champ)}
        />
      )
    }
    return (
      <select
        id={id} className={classe} aria-invalid={invalide ? true : undefined}
        value={v(champ)} onChange={(e) => setField(champ, e.target.value)}
      >
        {enumOptions(CHOIX_SELECT[champ])}
      </select>
    )
  }

  // Ce qui accompagne la saisie, visible tant qu'on est sur la ligne.
  const complement = (champ) => {
    if (champ === 'facture_hiver') {
      return (
        <>
          <select
            id="lf-facture-periode" className="form-select" aria-label="La facture couvre"
            value={facture.periodicite} onChange={(e) => facture.setPeriodicite(e.target.value)}
          >
            <option value="mensuelle">1 mois</option>
            <option value="bimestrielle">2 mois (montant ramené au mois)</option>
          </select>
          {facture.indiceMensuel(champ) && <p className="gen-hint">{facture.indiceMensuel(champ)}</p>}
        </>
      )
    }
    if (champ === 'facture_ete') {
      return (
        <>
          {/* Le focus reste sur le montant : la case ne referme pas la ligne. */}
          <label className="pdf-toggle" onMouseDown={(e) => e.preventDefault()}>
            <input
              type="checkbox" checked={!!getField(state, 'ete_differente')}
              onChange={(e) => setField('ete_differente', e.target.checked)}
            />
            <span>L&apos;été est différent de l&apos;hiver ?</span>
          </label>
          {facture.indiceMensuel(champ) && <p className="gen-hint">{facture.indiceMensuel(champ)}</p>}
          {/* T4-U1-022 — aucun champ « conso d'été (kWh) » sur le lead : le dire. */}
          {!!getField(state, 'ete_differente') && v('facture_hiver') === '' && v('conso_mensuelle_kwh') !== '' && (
            <p className="gen-hint" data-testid="energie-ete-kwh-absent">
              La consommation d’été en kWh ne peut pas encore être saisie : seule une facture d’été en MAD peut l’être ici.
            </p>
          )}
        </>
      )
    }
    return null
  }

  return (
    <section className="lw-energie" data-testid="lw-energie" aria-labelledby="lw-energie-titre">
      <h3 id="lw-energie-titre" className="lw-energie__titre">
        Énergie <span data-testid="energie-compte">{`${remplis} sur ${total}${ailleurs ? ` · ${ailleurs} à compléter ailleurs` : ''}`}</span>
      </h3>
      <ManqueDevis state={state} />
      <fieldset
        className="lw-energie__grille" disabled={lectureSeule}
        style={{ '--lignes': Math.ceil(champs.length / 2) }}
      >
        {champs.map((champ) => {
          const id = ID_CHAMP(champ)
          const renvoi = pro && champ === 'raccordement'
          const estOuvert = ouvert === champ || !!errors[champ]
          return (
            <div
              key={champ} data-testid={`energie-ch-${champ}`}
              className={`lw-energie__ch${estOuvert ? ' lw-energie__ch--ouvert' : ''}`}
              onFocus={() => setOuvert(champ)}
              onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOuvert(null) }}
            >
              <label htmlFor={renvoi ? undefined : id}>
                {champ === 'facture_hiver' ? libelleFacture(getField(state, 'ete_differente')) : LIBELLES_ENERGIE[champ]}
                {champ === 'raccordement' && !pro && requisAuto.has(champ) && <span className="req-auto"> *</span>}
              </label>
              {renvoi ? (
                // ALEA53 — la phase d'un site professionnel se saisit dans « Professionnel ».
                <button
                  type="button" className="lw-energie__renvoi"
                  aria-label="Raccordement : ouvrir « Professionnel »"
                  onClick={() => jumpToField({ section: 'pro', field: id })}
                >
                  <Valeur champ={champ} valeur={valeurBloc(state, champ)} />
                </button>
              ) : (
                <span className="lw-energie__cellule">
                  <span className="lw-energie__lu" aria-hidden="true">
                    <Valeur champ={champ} valeur={valeurBloc(state, champ)} />
                  </span>
                  <span className="lw-energie__saisie">{controle(champ, id)}</span>
                </span>
              )}
              {estOuvert && complement(champ) && (
                <div className="lw-energie__plus">{complement(champ)}</div>
              )}
              {errors[champ] && <p className="lw-energie__erreur" role="alert">{errors[champ]}</p>}
              {champ === 'raccordement' && !pro && requisAuto.has(champ) && (estOuvert || reprise) && (
                <div className="lw-energie__plus">
                  <p className="gen-hint" data-testid="lf-raccordement-compte">
                    Ce champ est la « Phase du site » que demande le devis automatique.
                    {reprise && (
                      <>
                        {' '}
                        <button type="button" className="link-button" onClick={() => setField('raccordement', plaque)}>
                          {`Reprendre « ${CHOIX_RACCORDEMENT[plaque]} » de la plaque de la pompe`}
                        </button>
                      </>
                    )}
                  </p>
                </div>
              )}
            </div>
          )
        })}
      </fieldset>
    </section>
  )
}
