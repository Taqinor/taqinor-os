import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { titleFor } from './routes.meta'
import { getCurrentTenantTheme } from '../../design/tenantTheme'
import { useT } from '../../i18n'

/* VX197 — navigation SPA accessible (WCAG 2.4.1 « Bypass Blocks » / 2.4.3
   « Focus Order »). Avant ce composant : `<main>` (Layout.jsx) n'avait ni
   `id` ni `tabIndex`, la barre de progression de route n'avait pas
   `aria-live`, et RIEN n'annonçait ni ne déplaçait le focus après un
   changement de route — un lecteur d'écran restait planté sur le header/
   sidebar après chaque clic de menu, et aucun raccourci clavier ne permettait
   de sauter la navigation. Trois choses, dans l'ordre du DOM :
   1) Skip-link « Aller au contenu » — premier élément focalisable de la page,
      visible seulement au focus clavier (`sr-only focus:not-sr-only`).
   2) Région `aria-live="polite"` dédiée qui annonce le nom d'écran à CHAQUE
      navigation — consomme `titleFor()` de routes.meta.js, la MÊME source
      que VX82 (`useDocumentTitle`, monté par chaque page) affiche dans
      l'onglet. RouteFocus ne recrée PAS la gestion du titre d'onglet, il
      l'ANNONCE.
   3) À chaque changement de route, le focus clavier est déplacé sur
      `<main id="contenu" tabIndex={-1}>` (posé dans Layout.jsx) — Tab part
      du contenu, pas du header, après une navigation SPA. */
/* Lot 58 — le focus de navigation part UNE fois par changement de route, tout
   de suite, et jamais par-dessus une saisie. Avant : l'effet dépendait de `t`,
   dont l'identité change quand les surcharges de traduction arrivent
   (I18nProvider : `t` = useCallback([locale, overrides]) ; ServerLocaleSync
   appelle `setOverrides` après `/auth/me/`, donc parfois des secondes après
   l'ouverture). L'effet se rejouait alors et reposait le focus sur <main> au
   milieu d'une saisie — la liste « Rechercher un lead… » de /calepinage/nouveau
   se refermait (CALX387). Désormais l'effet ne dépend que du chemin, garde le
   dernier chemin traité (aucun rejeu, même en StrictMode) et lit `t` par
   référence. */
const SELECTEUR_SAISIE = [
  'input', 'textarea', 'select',
  '[contenteditable]:not([contenteditable="false"])',
  '[role="combobox"]', '[role="listbox"]', '[role="searchbox"]', '[role="textbox"]',
  '[role="dialog"]', '[role="alertdialog"]', 'dialog',
  '[role="menu"]', '[role="menubar"]',
].join(', ')

// Vrai si l'utilisateur est en train de saisir ou de choisir : focus dans un
// champ, une liste ouverte ou une fenêtre/menu ouvert, ou une fenêtre modale
// ouverte ailleurs dans la page. Le focus de navigation ne part pas alors.
function saisieEnCours(doc = document) {
  const actif = doc.activeElement
  if (actif && actif !== doc.body && actif.id !== 'contenu') {
    if (actif.closest?.(SELECTEUR_SAISIE)) return true
    if (actif.getAttribute?.('aria-expanded') === 'true') return true
  }
  return Boolean(doc.querySelector('[aria-modal="true"], dialog[open]'))
}

export default function RouteFocus() {
  const location = useLocation()
  const t = useT()
  const announceRef = useRef(null)
  // `t` lu par référence : un changement d'identité de `t` (traductions
  // chargées après coup) ne doit JAMAIS rejouer le focus de navigation.
  const tRef = useRef(t)
  useEffect(() => { tRef.current = t }, [t])
  // Dernier chemin traité. Initialisé au chemin du premier rendu : le focus
  // initial de la page (chargement direct d'une URL) appartient au
  // navigateur, pas à une navigation SPA — ne PAS voler le focus au montage.
  const dernierChemin = useRef(location.pathname)

  useEffect(() => {
    if (dernierChemin.current === location.pathname) return
    dernierChemin.current = location.pathname
    if (!saisieEnCours()) document.getElementById('contenu')?.focus()
    // L'annonce part toujours, même quand le focus n'est pas déplacé.
    if (announceRef.current) {
      announceRef.current.textContent = titleFor(location.pathname, tRef.current)
        || getCurrentTenantTheme().nomAffichage
    }
  }, [location.pathname])

  return (
    <>
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[var(--z-modal)] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground focus:shadow-ui-lg"
      >
        Aller au contenu
      </a>
      <div ref={announceRef} aria-live="polite" role="status" className="sr-only" />
    </>
  )
}
