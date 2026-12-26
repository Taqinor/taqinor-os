import { lazy, Suspense, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSelector } from 'react-redux'
import { useLocation } from 'react-router-dom'
import RailChantiers from './RailChantiers'
import EnteteModule from './EnteteModule'
import { ContexteCoque, peutOuvrirVue, useBadgeMateriel } from './contexteCoque'
import { JOURNEE, coquePorteLaBarre } from './barreTelephone'
import useEstTelephone from '../../../hooks/useEstTelephone'

// Au téléphone, chaque écran du module porte la barre du bas de « Ma journée »
// (tour 3 J6, tour 5 J4 ; la règle est dans `barreTelephone.js`). Chargée à part : elle tire les écrans du terrain.
const BarreJournee = lazy(() => import('../terrain/BarreJournee'))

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
  const roleNom = useSelector((s) => s.auth?.role_nom)
  const voitMateriel = peutOuvrirVue(config, '/chantiers/materiel', role, permissions, roleNom)
  const badgeMateriel = useBadgeMateriel(
    voitMateriel && !telephone,
    pathname === '/chantiers/materiel' ? badgeEcran : undefined,
  )
  const barreTelephone = telephone && coquePorteLaBarre(config, pathname)
    && peutOuvrirVue(config, JOURNEE, role, permissions, roleNom)
  const plein = !telephone && (config?.routes ?? []).some((r) => r.plein === 'bureau' && r.path === pathname)
  // Emplacement de la recherche dans l'en-tête : l'écran y rend SA recherche (portail).
  const [emplacement, setEmplacement] = useState(null)
  const emplacementRecherche = plein ? emplacement : null
  // Place du geste propre à l'écran, à droite de l'en-tête.
  const [actions, setActions] = useState(null)
  const emplacementActions = plein ? actions : null
  // ACHT1950 — le geste que l'écran range dans « Plus » (`useGesteDansPlus`).
  const [geste, poserGeste] = useState(null)
  const coque = useMemo(
    () => ({ config, badgeMateriel, plein, emplacementRecherche, emplacementActions, geste, poserGeste }),
    [config, badgeMateriel, plein, emplacementRecherche, emplacementActions, geste],
  )
  // Plein cadre (bureau) : la route passe par `WithAtelier`, sans `<main>` de l'ERP — l'écran porte le
  // repère `main` (WCAG 1.3.1 / 2.4.1, règle axe `landmark-one-main`). Ailleurs, le cadre de l'ERP a le sien.
  const Ecran = plein ? 'main' : 'div'
  return (
    <ContexteCoque.Provider value={coque}>
      <div className="chantiers-v2 ch-coque" data-cadre={plein ? 'plein' : undefined}>
        {plein && <EnteteModule chemin={pathname} poserEmplacement={setEmplacement} poserActions={setActions} />}
        <RailChantiers config={config} badgeMateriel={badgeMateriel} />
        <Ecran className="ch-coque__ecran">{children}</Ecran>
        {barreTelephone && createPortal(
          /* T4-J8 — le cadre est là dès le premier rendu : la place de la barre ne reste jamais à l'ancienne. */
          <div className="chantiers-v2 ch-barre-ecran">
            <Suspense fallback={<div className="ch-barre ch-barre--attente" />}><BarreJournee actions={geste ? [geste] : undefined} /></Suspense>
          </div>,
          document.body)}
      </div>
    </ContexteCoque.Provider>
  )
}
