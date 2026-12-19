import { useMemo } from 'react'
import RailChantiers from './RailChantiers'
import { ContexteCoque } from './contexteCoque'

/* ACHT1101 — coque du module Chantiers : pose la portée des jetons v2
   (.chantiers-v2), le rail des vues et l'écran routé à côté. `config` est le
   module.config du module, passé par lui (aucun import croisé ici) ; il est
   transmis par contexte à la fiche plein écran, qui reprend le même rail. */
export default function CoqueChantiers({ config, badgeMateriel = null, children }) {
  const coque = useMemo(() => ({ config, badgeMateriel }), [config, badgeMateriel])
  return (
    <ContexteCoque.Provider value={coque}>
      <div className="chantiers-v2 ch-coque">
        <RailChantiers config={config} badgeMateriel={badgeMateriel} />
        <div className="ch-coque__ecran">{children}</div>
      </div>
    </ContexteCoque.Provider>
  )
}
