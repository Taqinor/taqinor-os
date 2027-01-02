import { useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { KeyRound, LogOut } from 'lucide-react'
import { logoutUser } from '../auth/store/authSlice'
import {
  getCurrentTenantTheme, resetTenantTheme, setTenantTheme,
  subscribeTenantTheme,
} from '../../design/tenantTheme'
import coreApi from '../../api/coreApi'
import portailApi from '../../api/portailApi'
import { ARABE_RELU } from '../lien/langueLien'
import {
  LANGUE_PAR_DEFAUT, LANGUES, chrome, directionLangue, libelle,
} from './langue'
import { cheminMotDePassePortail, porteeDe } from './portalScope'
import { Button } from '../../ui'
import { CIBLES } from './cibles'

/* ============================================================================
   NTPRT8/20/27 — Shell des PORTAILS EXTERNES (client / fournisseur /
   partenaire).
   ----------------------------------------------------------------------------
   Volontairement DISTINCT du shell ERP interne (`components/layout/Layout`) :
   pas de sidebar métier, pas de palette de commandes, pas de copilote, pas de
   coachmarks — un client externe ne doit voir AUCUNE surface interne. On
   réutilise en revanche les tokens `design/` et les primitives `ui/` (même
   design system, aucune duplication de style).

   NTPRT19 — branding par société : ce shell est le lecteur réseau du portail
   (exactement comme `Layout` l'est pour l'ERP) — il pose `TenantTheme` sur
   <html> via `setTenantTheme`, puis lit la marque publiée. Un échec réseau ou
   un thème absent retombe en SILENCE sur le thème neutre (`tokens.css`) : un
   logo manquant ne casse jamais un écran client.

   NTPRT34 — langue du portail (FR/AR) : la préférence est SERVEUR (elle suit
   le compte, jamais un cookie), elle ne couvre que la nav et la chrome de ce
   shell, et l'arabe bascule le sens d'écriture (`dir="rtl"`). Une lecture ou
   une écriture en échec laisse la langue courante : le portail ne se met
   jamais à moitié en arabe à cause d'une requête perdue.
   D-PP-28 — tant que l'arabe n'est pas relu (`ARABE_RELU`), ni bouton ni langue lue : un compte
   resté sur « AR » revient en français, et retrouvera son choix.
   ========================================================================== */

export default function PortalLayout({ titre, titreAr, items, children }) {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const ongletsRef = useRef(null)
  // PT-04 — tant que le mot de passe temporaire n'est pas changé, le serveur
  // refuse tout le portail : ni onglet, ni langue, ni lecture vouée au refus
  // (chacune affichait le même avertissement). La page du mot de passe le dit.
  const doitChanger = useSelector((s) => !!s.auth.user?.must_change_password)
  const motDePasse = useSelector((s) => cheminMotDePassePortail(porteeDe(s.auth.user)))
  const [marque, setMarque] = useState(getCurrentTenantTheme)
  const [langue, setLangue] = useState(LANGUE_PAR_DEFAUT)

  // Le thème est publié par un pub/sub en mémoire (design/tenantTheme).
  useEffect(() => subscribeTenantTheme(setMarque), [])

  // NTPRT19 — chargement du thème de la société du compte portail connecté.
  // `GET /core/theme/courant/` est ouvert à tout compte authentifié et scopé
  // société côté serveur : un compte portail y lit SA marque, jamais celle
  // d'un autre tenant.
  useEffect(() => {
    if (doitChanger) return undefined
    let annule = false
    coreApi.theme.getCourant()
      .then((res) => { if (!annule) setTenantTheme(res.data) })
      .catch(() => { if (!annule) resetTenantTheme() })
    return () => { annule = true }
  }, [doitChanger])

  // NTPRT34 — langue choisie par CE compte portail (serveur). Un échec de
  // lecture garde le français : jamais d'erreur visible pour un libellé.
  useEffect(() => {
    if (doitChanger || !ARABE_RELU) return undefined
    let annule = false
    portailApi.preference.get()
      .then((r) => {
        if (!annule && LANGUES.includes(r.data?.langue)) {
          setLangue(r.data.langue)
        }
      })
      .catch(() => {})
    return () => { annule = true }
  }, [doitChanger])

  // PT-01 — au téléphone la barre d'onglets défile : l'onglet ouvert y est
  // toujours visible. PT-03 — dès 768 px elle passe à la ligne : aucun onglet coupé.
  useEffect(() => {
    ongletsRef.current?.querySelector('[aria-current="page"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [pathname, langue])

  const changerLangue = (code) => {
    const precedente = langue
    setLangue(code)
    // La préférence est SERVEUR : si l'écriture échoue, on revient à l'état
    // affiché avant le clic plutôt que de mentir sur ce qui est enregistré.
    portailApi.preference.set(code).catch(() => setLangue(precedente))
  }

  const handleLogout = async () => {
    await dispatch(logoutUser())
    navigate('/login')
  }

  // PT-01 — `#root` est une boîte flex à la hauteur de l'écran : sans
  // `w-full min-w-0` la page prenait la largeur de ses onglets (1024 px) et la
  // moitié sortait du téléphone ; `self-start` la laisse grandir vers le bas.
  return (
    <div className="min-h-screen w-full min-w-0 self-start bg-background text-foreground"
         lang={langue} dir={directionLangue(langue)}>
      {!doitChanger && (
        <a href="#contenu"
           className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-md focus:bg-card focus:px-4 focus:py-3 focus:text-sm focus:shadow-card">
          {chrome(langue, 'contenu')}
        </a>
      )}
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3">
          {marque.logoUrl
            ? (
              <img src={marque.logoUrl} alt="" aria-hidden="true"
                   className="h-8 w-auto max-w-[160px] object-contain" />
              )
            : null}
          <span className="font-display text-base font-semibold tracking-tight">
            {marque.nomAffichage || libelle({ label: titre, labelAr: titreAr }, langue)}
          </span>
          <span className="ms-auto" />
          {!doitChanger && ARABE_RELU && (
            <div className="flex items-center gap-1"
                 role="group" aria-label={chrome(langue, 'langue')}>
              {LANGUES.map((code) => (
                <Button
                  key={code}
                  variant={code === langue ? 'secondary' : 'ghost'}
                  size="sm"
                  className="pointer-coarse:min-h-12 pointer-coarse:min-w-12"
                  aria-pressed={code === langue}
                  onClick={() => changerLangue(code)}
                >
                  {code.toUpperCase()}
                </Button>
              ))}
            </div>
          )}
          {/* PT-08 — la page du mot de passe n'avait aucun lien qui y mène. */}
          {!doitChanger && motDePasse && (
            <Button asChild variant="ghost" size="sm" className="pointer-coarse:min-h-12">
              <Link to={motDePasse}>
                <KeyRound className="size-4" aria-hidden="true" />
                {chrome(langue, 'motDePasse')}
              </Link>
            </Button>
          )}
          <Button variant="ghost" size="sm" className="pointer-coarse:min-h-12"
                  onClick={handleLogout}>
            <LogOut className="size-4" aria-hidden="true" />
            {chrome(langue, 'deconnexion')}
          </Button>
        </div>
        {!doitChanger && (
          <nav aria-label={chrome(langue, 'navigation')}
               className="scroll-x-touch mx-auto max-w-5xl overflow-x-auto px-4">
            <ul ref={ongletsRef} className="flex min-w-max items-center gap-1 pb-2 md:min-w-0 md:flex-wrap">
              {(items || []).map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => [
                      'inline-flex items-center rounded-md px-3 py-1.5 text-sm pointer-coarse:min-h-12',
                      isActive
                        ? 'bg-muted font-medium text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    ].join(' ')}
                  >
                    {libelle(item, langue)}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>
      {/* Le routeur enveloppe la page dans `.route-fade` : c'est elle qui espace titre, texte et cartes. */}
      <main id="contenu" tabIndex={-1}
            className={`mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6 [&>.route-fade]:flex [&>.route-fade]:flex-col [&>.route-fade]:gap-4 pointer-coarse:[&_:is(a,button).bg-primary]:min-h-14 pointer-coarse:[&_:is(a,button).bg-primary]:min-w-28 ${CIBLES}`}>
        {children}
      </main>
    </div>
  )
}
