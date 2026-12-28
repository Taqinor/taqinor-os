import { useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useLocation } from 'react-router-dom'
import { Ellipsis, Gauge, List, SquareEqual, Users } from 'lucide-react'
import { estAutoriseEntree } from '../../../../router/moduleGating'
import { Popover, PopoverContent, PopoverTrigger } from '../../../../ui/Popover'

/* L5S-206 — rail du CRM : quatre tuiles et « Plus ». UN seul menu pour le CRM :
   les tuiles sont la seule liste écrite ici ; « Plus » liste toutes les autres
   entrées de `config.nav.items` (features/crm/module.config.jsx), filtrées par la
   garde du menu. `config` est passé par l'appelant (aucun import du module.config
   ici : il chargera cette coque, ce serait un cycle). Droits d'une tuile : ceux de
   la route qui porte son chemin, comme le rail des Chantiers. */
const TUILES = [
  { cle: 'relances', libelle: 'Relances', to: '/crm/relances', picto: List },
  // Le contrôle du suivi vit aujourd'hui sur le cockpit ; SE19 lui donnera sa propre adresse.
  { cle: 'controle', libelle: 'Contrôle', to: '/crm/cockpit', picto: Gauge },
  { cle: 'equipe', libelle: 'Équipe', to: '/crm/cockpit-equipe', picto: Users },
  { cle: 'leads', libelle: 'Leads', to: '/crm/leads', picto: SquareEqual },
]

const couvre = (to, chemin) => chemin === to || chemin.startsWith(`${to}/`)

function peutOuvrir(config, chemin, droits) {
  const route = (config?.routes ?? []).find((r) => r.path === chemin)
  if (!route) return (config?.nav?.items ?? []).some((it) => it.to === chemin && estAutoriseEntree(it, ...droits))
  return !route.roles || estAutoriseEntree(route, ...droits)
}

export default function RailCrm({ config, compteControle = null }) {
  const role = useSelector((s) => s.auth?.role) || 'normal'
  const permissions = useSelector((s) => s.auth?.permissions)
  const roleNom = useSelector((s) => s.auth?.role_nom)
  const { pathname } = useLocation()
  const [ouvert, setOuvert] = useState(false)
  const droits = [role, permissions, roleNom]
  const tuiles = TUILES.filter((t) => peutOuvrir(config, t.to, droits))
  const plus = (config?.nav?.items ?? [])
    .filter((it) => estAutoriseEntree(it, ...droits) && !tuiles.some((t) => t.to === it.to))
  // L'entrée la plus précise couvre le chemin : « /crm » (Clients) ne prend pas tout le CRM.
  const courante = [...tuiles, ...plus]
    .filter((e) => couvre(e.to, pathname))
    .sort((a, b) => b.to.length - a.to.length)[0]?.to ?? null
  const compte = Number.isInteger(compteControle) && compteControle > 0 ? compteControle : 0

  return (
    <nav className="cs-piece cs-rail" aria-label="Menu du CRM">
      {tuiles.map(({ cle, libelle, to, picto }) => {
        const Picto = picto
        return (
          <Link key={cle} to={to} className="cs-rail__tuile" aria-current={courante === to ? 'page' : undefined}>
            <Picto size={20} strokeWidth={2.2} aria-hidden="true" focusable="false" />
            <span>{libelle}</span>
            {cle === 'controle' && compte > 0 && (
              <span className="cs-rail__compte">
                {compte}
                <span className="sr-only">{compte > 1 ? ' points à voir' : ' point à voir'}</span>
              </span>
            )}
          </Link>
        )
      })}
      {/* La liste sort en portail (clic dehors et Échap : ceux du Popover) : elle reprend les jetons. */}
      <Popover open={ouvert} onOpenChange={setOuvert}>
        <PopoverTrigger
          className="cs-rail__tuile cs-rail__plus"
          data-courant={plus.some((it) => it.to === courante) ? 'oui' : undefined}
        >
          <Ellipsis size={20} strokeWidth={2.2} aria-hidden="true" focusable="false" />
          <span>Plus</span>
        </PopoverTrigger>
        <PopoverContent side="right" align="end" sideOffset={12} className="crm-jetons cs-rail__liste">
          <ul aria-label="Autres écrans">
            {plus.map((it) => (
              <li key={it.to}>
                <Link
                  to={it.to}
                  className="cs-rail__lien"
                  aria-current={courante === it.to ? 'page' : undefined}
                  onClick={() => setOuvert(false)}
                >
                  {it.label}
                </Link>
              </li>
            ))}
            <li className="cs-rail__sortie">
              <Link to="/apps" className="cs-rail__lien" onClick={() => setOuvert(false)}>Toutes les applications</Link>
            </li>
          </ul>
        </PopoverContent>
      </Popover>
    </nav>
  )
}
