// FG16 — dérivation de l'état FAIT/À FAIRE de la checklist de configuration à
// partir des données existantes (profil entreprise, produits, utilisateurs).
// Aucun nouveau modèle serveur : on lit les endpoints déjà en place. Une lecture
// API en échec dégrade en « à faire ».
import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import stockApi from '../../api/stockApi'
import api from '../../api/axios'
import { useHasRole } from '../../hooks/useHasPermission'
import useDroitMetier from '../sav/useDroitMetier'

// ── État de la checklist de configuration ───────────────────────────────────
// « Profil entreprise renseigné » = les champs d'en-tête indispensables aux PDF
// (nom + adresse + au moins un moyen de contact) sont remplis.
export function isCompanyProfileComplete(profile) {
  if (!profile) return false
  const filled = (v) => typeof v === 'string' && v.trim().length > 0
  return filled(profile.nom)
    && filled(profile.adresse)
    && (filled(profile.email) || filled(profile.telephone))
}

// Compte robuste d'une réponse liste DRF (paginée { count, results } ou brute).
export function countFromListResponse(data) {
  if (!data) return 0
  if (typeof data.count === 'number') return data.count
  const arr = data.results ?? data
  return Array.isArray(arr) ? arr.length : 0
}

// ── VX36 — Étapes de prise en main PARTAGÉES (hook) ─────────────────────────
// Le hook `useOnboardingSteps()` centralise la dérivation des 3 étapes (profil
// entreprise / premier produit / premier coéquipier) pour que la barre
// latérale ET l'onglet « Prise en main » parlent d'une seule source. Aucun
// nouvel endpoint serveur : mêmes lectures que la section historique.

// Construit les 3 étapes à partir des comptes/profil déjà connus. PURE (testable
// sans React) : les composants passent profile + les comptes bruts.
export function buildOnboardingSteps({ profile, produitCount, userCount }) {
  return [
    {
      key: 'profil',
      done: isCompanyProfileComplete(profile),
      title: "Complétez le profil de l'entreprise",
      desc: "Nom, adresse et contact — utilisés en en-tête de vos devis et factures.",
      to: '/parametres?onglet=societe',
      cta: 'Ouvrir Société & identité',
    },
    {
      key: 'produit',
      done: (produitCount ?? 0) > 0,
      title: 'Créez votre premier produit',
      desc: 'Ajoutez au catalogue un panneau, un onduleur ou un article de pompage.',
      to: '/stock',
      cta: 'Ouvrir le catalogue',
    },
    {
      // « Premier utilisateur invité » = au moins un compte au-delà du vôtre.
      key: 'equipe',
      done: (userCount ?? 0) > 1,
      title: 'Invitez un membre de votre équipe',
      desc: "Créez un compte collaborateur et attribuez-lui un rôle.",
      to: '/admin/users',
      cta: "Gérer l'équipe",
    },
  ]
}

// Les deux lectures de comptes (produits, utilisateurs) de l'onboarding — UN
// seul exemplaire, partagé par le hook ci-dessous et l'onglet « Prise en main ».
// Une lecture en échec (ou /users/ non lisible) donne `null` : l'étape reste
// « à faire », jamais d'erreur. ADRG110 — la lecture stock exige `stock_voir`
// (sans lui : 403 + erreur console à chaque page), rejetée comme /users/.
export function lireComptesOnboarding(peutLireUsers, peutLireStock) {
  return Promise.allSettled([
    peutLireStock
      ? stockApi.getProduits({ page_size: 1 })
      : Promise.reject(new Error('stock non lisible')),
    peutLireUsers
      ? api.get('/users/')
      : Promise.reject(new Error('users non lisibles')),
  ]).then(([prod, users]) => ({
    produitCount: prod.status === 'fulfilled'
      ? countFromListResponse(prod.value.data) : null,
    userCount: users.status === 'fulfilled'
      ? countFromListResponse(users.value.data) : null,
  }))
}

// Hook partagé : charge les comptes produits/utilisateurs (mêmes lectures que
// l'onglet « Prise en main ») et renvoie les étapes dérivées + agrégats. Le
// profil entreprise vient du store (déjà chargé par la coquille/Paramètres).
// Défensif : une lecture en échec laisse l'étape « à faire », jamais d'erreur.
export function useOnboardingSteps() {
  const profile = useSelector((s) => s.parametres?.profile)
  // /users/ est réservé aux paliers responsable/admin (ASEC10) : un compte
  // « normal » (Commercial…) ne l'appelle pas — sinon 403 sur chaque page.
  const peutLireUsers = useHasRole(['responsable', 'admin'])
  const peutLireStock = useDroitMetier('stock_voir')
  const [produitCount, setProduitCount] = useState(null)
  const [userCount, setUserCount] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    lireComptesOnboarding(peutLireUsers, peutLireStock).then((comptes) => {
      if (!alive) return
      setProduitCount(comptes.produitCount)
      setUserCount(comptes.userCount)
    }).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [peutLireUsers, peutLireStock])

  const steps = buildOnboardingSteps({ profile, produitCount, userCount })
  const doneCount = steps.filter((s) => s.done).length
  const allDone = doneCount === steps.length
  return { steps, doneCount, total: steps.length, allDone, loading }
}
