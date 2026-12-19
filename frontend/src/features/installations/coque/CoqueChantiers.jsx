import { useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import RailChantiers from './RailChantiers'
import EnteteModule from './EnteteModule'
import { ContexteCoque } from './contexteCoque'
import useEstTelephone from '../../../hooks/useEstTelephone'

/* ACHT1101 — coque du module Chantiers : pose la portée des jetons v2
   (.chantiers-v2), le rail des vues et l'écran routé à côté. `config` est le
   module.config du module, passé par lui (aucun import croisé ici) ; il est
   transmis par contexte à la fiche plein écran, qui reprend le même rail.
   L5 coque-cadre — sur une route `plein: 'bureau'` (les vues du rail), hors
   téléphone, la coque remplit la fenêtre : en-tête du module en haut, rail à
   gauche, écran à droite (`plein` exposé aux écrans par le contexte). */
export default function CoqueChantiers({ config, badgeMateriel = null, children }) {
  const { pathname } = useLocation()
  const telephone = useEstTelephone()
  const plein = !telephone && (config?.routes ?? []).some((r) => r.plein === 'bureau' && r.path === pathname)
  // Emplacement de la recherche dans l'en-tête : l'écran y rend SA recherche (portail).
  const [emplacement, setEmplacement] = useState(null)
  const emplacementRecherche = plein ? emplacement : null
  const coque = useMemo(
    () => ({ config, badgeMateriel, plein, emplacementRecherche }),
    [config, badgeMateriel, plein, emplacementRecherche],
  )
  return (
    <ContexteCoque.Provider value={coque}>
      <div className="chantiers-v2 ch-coque" data-cadre={plein ? 'plein' : undefined}>
        {plein && <EnteteModule chemin={pathname} poserEmplacement={setEmplacement} />}
        <RailChantiers config={config} badgeMateriel={badgeMateriel} />
        <div className="ch-coque__ecran">{children}</div>
      </div>
    </ContexteCoque.Provider>
  )
}
