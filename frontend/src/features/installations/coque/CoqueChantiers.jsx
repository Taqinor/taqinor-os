import RailChantiers from './RailChantiers'

/* ACHT1101 — coque du module Chantiers : pose la portée des jetons v2
   (.chantiers-v2), le rail des vues et l'écran routé à côté. `config` est le
   module.config du module, passé par lui (aucun import croisé ici). */
export default function CoqueChantiers({ config, badgeMateriel = null, children }) {
  return (
    <div className="chantiers-v2 ch-coque">
      <RailChantiers config={config} badgeMateriel={badgeMateriel} />
      <div className="ch-coque__ecran">{children}</div>
    </div>
  )
}
