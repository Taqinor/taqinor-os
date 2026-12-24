import { useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { useLocation } from 'react-router-dom'
import RailChantiers from './RailChantiers'
import EnteteModule from './EnteteModule'
import { ContexteCoque, peutOuvrirVue, useBadgeMateriel } from './contexteCoque'
import useEstTelephone from '../../../hooks/useEstTelephone'

/* ACHT1101 — coque du module Chantiers : pose la portée des jetons v2
   (.chantiers-v2), le rail des vues et l'écran routé à côté. `config` est le
   module.config du module, passé par lui (aucun import croisé ici) ; il est
   transmis par contexte à la fiche plein écran, qui reprend le même rail.
   L5 coque-cadre — sur une route `plein: 'bureau'` (les vues du rail), hors
   téléphone, la coque remplit la fenêtre : en-tête du module en haut, rail à
   gauche, écran à droite (`plein` exposé aux écrans par le contexte). */
export default function CoqueChantiers({ config, badgeMateriel: badgeEcran = null, children }) {
  const { pathname } = useLocation()
  const telephone = useEstTelephone()
  // ACHT1525 — le badge « Matériel » a une seule source pour tous les écrans (contexteCoque).
  // Le chiffre passé par l'écran n'est repris que sur Matériel, qui vient de lire la même clé.
  const role = useSelector((s) => s.auth?.role) || 'normal'
  const permissions = useSelector((s) => s.auth?.permissions)
  const voitMateriel = peutOuvrirVue(config, '/chantiers/materiel', role, permissions)
  const badgeMateriel = useBadgeMateriel(
    voitMateriel && !telephone,
    pathname === '/chantiers/materiel' ? badgeEcran : undefined,
  )
  const plein = !telephone && (config?.routes ?? []).some((r) => r.plein === 'bureau' && r.path === pathname)
  // Emplacement de la recherche dans l'en-tête : l'écran y rend SA recherche (portail).
  const [emplacement, setEmplacement] = useState(null)
  const emplacementRecherche = plein ? emplacement : null
  // Place du geste propre à l'écran, à droite de l'en-tête.
  const [actions, setActions] = useState(null)
  const emplacementActions = plein ? actions : null
  // ACHT1427 — l'écran signale la vue SERVIE « etat » : ni rail des autres vues
  // ni en-tête de module (leurs routes répondraient 403 à ce lecteur).
  const [vueEtat, signalerVueEtat] = useState(false)
  const coque = useMemo(
    () => ({ config, badgeMateriel, plein: plein && !vueEtat, emplacementRecherche, emplacementActions, signalerVueEtat }),
    [config, badgeMateriel, plein, vueEtat, emplacementRecherche, emplacementActions],
  )
  // Plein cadre (bureau) : la route passe par `WithAtelier`, sans `<main>` de l'ERP — l'écran porte le
  // repère `main` (WCAG 1.3.1 / 2.4.1, règle axe `landmark-one-main`). Ailleurs, le cadre de l'ERP a le sien.
  const Ecran = plein ? 'main' : 'div'
  return (
    <ContexteCoque.Provider value={coque}>
      <div className="chantiers-v2 ch-coque" data-cadre={plein && !vueEtat ? 'plein' : undefined}>
        {plein && !vueEtat && <EnteteModule chemin={pathname} poserEmplacement={setEmplacement} poserActions={setActions} />}
        {!vueEtat && <RailChantiers config={config} badgeMateriel={badgeMateriel} />}
        <Ecran className="ch-coque__ecran">{children}</Ecran>
      </div>
    </ContexteCoque.Provider>
  )
}
