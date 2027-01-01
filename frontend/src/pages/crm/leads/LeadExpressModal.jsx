/**
 * FG35 — Lead express quick capture.
 *
 * Formulaire minimal (nom + un moyen de contact + canal + owner=me) pour saisir
 * un lead rapidement (walk-in, salon, terrain mobile) sans ouvrir le lourd LeadForm.
 *
 * Comportement :
 *   - L5F-182 : nom ET téléphone ou e-mail, sinon le message est sous le champ.
 *   - Doublons (L5F-185) : dès 8 chiffres, ou sur l'e-mail, par `useDuplicateCheck`
 *     (le même que la fiche) — nom, « Ouvrir », jamais bloquant.
 *   - POST vers l'endpoint existant /crm/leads/ (identique au LeadForm).
 *   - Après création : appelle onSaved(lead) et se ferme.
 *   - XSAL8 — « Scanner une carte » (photo) pré-remplit le formulaire via
 *     l'OCR existant (503 douce sans clé configurée : message clair, aucune
 *     répétition automatique — l'utilisateur retombe sur la saisie manuelle).
 */
import { useState, useEffect, useId, useRef } from 'react'
import { AlertTriangle } from 'lucide-react'
import crmApi from '../../../api/crmApi'
import useCanaux from '../../../features/crm/useCanaux'
import { usePasteClean, parsePastedPhone } from '../../../hooks/usePasteClean'
import useCardPaste from '../../../features/crm/workspace/useCardPaste'
import PhoneHint from '../../../components/PhoneHint'
import { useDuplicateCheck } from '../../../hooks/useDuplicateCheck'
import { useServerFieldErrors } from '../../../hooks/useServerFieldErrors'
import {
  Button, Dialog, DialogContent, DialogHeader, DialogTitle,
  Form, FormField, FormActions, Input,
} from '../../../ui'
import { ecrireStockage } from '../../../lib/stockageBestEffort.js'
import { creerSoumission } from '../../../lib/soumission'

// Seuil du signalement de doublon (L5F-185) : les chiffres tapés.
const CHIFFRES_MIN_DOUBLON = 8
const compterChiffres = (raw) => (raw || '').replace(/\D/g, '').length

// L5F-183 — canal vide, ou le dernier CHOISI (jamais « Visite » d'office). Clé
// neuve : l'ancienne mémoire a pu retenir le `walk_in` posé par défaut.
const CLE_CANAL = 'l5f.lead.canal'
const lireLastCanal = () => {
  try { return window.localStorage.getItem(CLE_CANAL) || '' }
  catch { return '' }
}

const CHAMPS_FORMULAIRE = ['nom', 'telephone', 'societe', 'email', 'canal']
const NOM_REQUIS = 'Nom requis'
const CONTACT_REQUIS = 'Indiquez un moyen de contact : téléphone ou e-mail.'
const natureErreur = (msg) =>
  (msg === NOM_REQUIS || msg === CONTACT_REQUIS ? 'required' : 'format')

const envoyerAuServeur = (payload) => crmApi.createLead(payload)

// `creer` : l'écran qui affiche la liste des leads crée ET la tient à jour.
// `onOuvrirDoublon(lead)` / `onFormulaireComplet()` : facultatifs — sans eux,
// aucun bouton (jamais de bouton mort).
export default function LeadExpressModal({
  onClose, onSaved, creer = envoyerAuServeur, onOuvrirDoublon, onFormulaireComplet,
}) {
  const formId = useId()
  const nomRef = useRef(null)
  const telRef = useRef(null)
  const scanInputRef = useRef(null)

  const [nom, setNom] = useState('')
  const [telephone, setTelephone] = useState('')
  const [societe, setSociete] = useState('')
  const [email, setEmail] = useState('')
  const [canal, setCanal] = useState(lireLastCanal)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  // AERR104 — le refus du serveur se range SOUS son champ (400 `{email: […]}`).
  const { errors, setErrors, setFromResponse, clearField, clearAll } = useServerFieldErrors()
  // XSAL8 — scan de carte de visite : null | 'scanning' | { error } | { ok }
  const [scanState, setScanState] = useState(null)
  // Une fois l'OCR détecté indisponible (clé absente), on masque le bouton
  // pour le reste de la session — évite de retenter un appel voué à échouer.
  const [scanUnavailable, setScanUnavailable] = useState(false)
  // VX237 — carte de visite collée dans « Nom » : jamais répartie
  // silencieusement, un bandeau propose « Répartir » sur confirmation.
  const { cardPaste, onNomPaste, applyCardPaste, annuler: annulerCardPaste } = useCardPaste(
    ({ nom, telephone }) => {
      setNom(nom)
      setTelephone(telephone)
    })
  const onTelephonePaste = usePasteClean(parsePastedPhone, setTelephone)

  const { options: canauxOptions, loaded: canauxLoaded } = useCanaux()

  // Mise au point auto sur le champ nom à l'ouverture.
  useEffect(() => { nomRef.current?.focus() }, [])

  const handleScanFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = '' // permet de rescanner la même photo si besoin
    if (!file) return
    setScanState('scanning')
    try {
      const res = await crmApi.scanCarteVisite(file)
      const data = res.data || {}
      if (data.nom) setNom(data.nom + (data.prenom ? ` ${data.prenom}` : ''))
      if (data.telephone) setTelephone(data.telephone)
      if (data.societe) setSociete(data.societe)
      if (data.email) setEmail(data.email)
      const dups = data.doublons ?? []
      setScanState({
        ok: true,
        warning: dups.length
          ? `Doublon possible : ${dups.slice(0, 2).map((d) => d.nom || '?').join(', ')}.`
          : null,
      })
    } catch (err) {
      if (err?.response?.status === 503) {
        setScanUnavailable(true)
        setScanState(null)
        return
      }
      const detail =
        err?.response?.data?.detail || 'Lecture de la carte impossible — saisie manuelle.'
      setScanState({ error: detail })
    }
  }

  // L5F-185 — sous le seuil, le numéro n'est pas cherché (et la réponse
  // précédente n'est plus affichée).
  const telCherche = compterChiffres(telephone) >= CHIFFRES_MIN_DOUBLON ? telephone : ''
  const trouves = useDuplicateCheck(telCherche, email)
  const doublons = telCherche || email.trim() ? trouves : []

  // L5F-182 — « un moyen de contact » manquant : saisir l'un ou l'autre l'efface.
  const effacerDemandeContact = () => {
    if (errors.telephone === CONTACT_REQUIS) clearField('telephone')
  }

  const valider = () => {
    setError(null)
    clearAll()
    const manques = {}
    if (!nom.trim()) manques.nom = NOM_REQUIS
    if (!telephone.trim() && !email.trim()) manques.telephone = CONTACT_REQUIS
    if (Object.keys(manques).length === 0) return true
    setErrors(manques)
    const premier = manques.nom ? nomRef : telRef
    premier.current?.focus()
    return false
  }

  const envoyer = async () => {
    const payload = {
      nom: nom.trim(),
      telephone: telephone.trim() || null,
      societe: societe.trim() || null,
      email: email.trim() || null,
      canal: canal || null,
      // owner et company sont injectés côté serveur
    }
    const res = await creer(payload)
    // VX240(e) — mémorise le canal (ou son absence) pour le prochain lead express.
    ecrireStockage('local', CLE_CANAL, canal)
    onSaved?.(res.data)
    onClose?.()
  }

  // Le refus d'un champ va SOUS ce champ ; ce qui n'a pas de champ
  // (`detail`, `non_field_errors`) au bandeau. L'enveloppe `error` est ignorée.
  const surErreur = (err) => {
    const data = err?.response?.data
    const sansChamp = data?.detail || [data?.non_field_errors].flat()[0]
    if (data && typeof data === 'object' && CHAMPS_FORMULAIRE.some((c) => data[c])) {
      setFromResponse(Object.fromEntries(
        CHAMPS_FORMULAIRE.filter((c) => data[c]).map((c) => [c, data[c]])))
      setError(sansChamp || null)
      return
    }
    setError(sansChamp ||
      (typeof data === 'string' ? data : null) ||
      'Erreur lors de la création du lead.')
  }

  const handleSubmit = (e) => creerSoumission(valider, setBusy, envoyer, surErreur)(e)

  // Relie le champ à son message (`FormField` pose l'id `<champ>-error`).
  const ariaErreur = (champ, idChamp) => ({
    'aria-invalid': errors[champ] ? true : undefined,
    'aria-describedby': errors[champ] ? `${formId}-${idChamp}-error` : undefined,
  })

  return (
    // VX118(b) — les 23 références `lem-*` n'avaient AUCUN CSS depuis la
    // création de l'écran (HTML nu) ; migré sur Dialog+Form/FormField (le
    // langage des autres dialogues CRM), zéro CSS ajouté. Radix Dialog gère
    // nativement Echap/overlay-click (l'ancien handler manuel est retiré).
    <Dialog open onOpenChange={(o) => { if (!o) onClose?.() }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle id={`${formId}-title`}>⚡ Nouveau lead express</DialogTitle>
        </DialogHeader>

        <Form onSubmit={handleSubmit} className="gap-4" noValidate>
          {/* XSAL8 — Scan de carte de visite (photo) : masqué sans clé OCR
              configurée (503 rencontrée une fois → bouton retiré). */}
          {!scanUnavailable && (
            <div className="flex flex-col gap-1.5">
              <input
                ref={scanInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                capture="environment"
                onChange={handleScanFile}
                className="sr-only"
              />
              <Button
                type="button"
                variant="outline"
                className="w-fit"
                disabled={scanState === 'scanning'}
                onClick={() => scanInputRef.current?.click()}
              >
                {scanState === 'scanning' ? 'Lecture…' : '📇 Scanner une carte'}
              </Button>
              {scanState && scanState.error && (
                <p className="text-xs text-destructive" role="alert">{scanState.error}</p>
              )}
              {scanState && scanState.ok && scanState.warning && (
                <p className="flex items-center gap-1.5 text-xs text-warning" role="alert" aria-live="assertive">
                  <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" /> {scanState.warning}
                </p>
              )}
            </div>
          )}

          <FormField
            label="Nom"
            required
            htmlFor={`${formId}-nom`}
            error={errors.nom}
            errorKind={natureErreur(errors.nom)}
          >
            <Input
              id={`${formId}-nom`}
              ref={nomRef}
              type="text"
              placeholder="Nom du prospect"
              value={nom}
              onChange={(e) => { setNom(e.target.value); clearField('nom') }}
              onPaste={onNomPaste}
              required
              {...ariaErreur('nom', 'nom')}
              autoComplete="off"
            />
          </FormField>
          {cardPaste && (
            <div
              role="status"
              className="-mt-2 flex flex-wrap items-center gap-2 rounded-md border border-info/30 bg-info/5 px-2.5 py-1.5 text-xs text-foreground"
            >
              <span>Carte de visite détectée — {cardPaste.nom} · {cardPaste.telephone}</span>
              <Button type="button" variant="outline" size="sm" onClick={applyCardPaste}>
                Répartir
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={annulerCardPaste}>
                Ignorer
              </Button>
            </div>
          )}

          <FormField label="Société" htmlFor={`${formId}-societe`} error={errors.societe}>
            <Input
              id={`${formId}-societe`}
              type="text"
              placeholder="Société du prospect"
              value={societe}
              onChange={(e) => { setSociete(e.target.value); clearField('societe') }}
              {...ariaErreur('societe', 'societe')}
              autoComplete="off"
            />
          </FormField>

          <FormField
            label="Téléphone"
            htmlFor={`${formId}-tel`}
            error={errors.telephone}
            errorKind={natureErreur(errors.telephone)}
          >
            <Input
              id={`${formId}-tel`}
              ref={telRef}
              type="tel"
              placeholder="06 00 00 00 00"
              value={telephone}
              onChange={(e) => { setTelephone(e.target.value); clearField('telephone') }}
              onPaste={onTelephonePaste}
              {...ariaErreur('telephone', 'tel')}
              autoComplete="off"
            />
            {/* VX239 — <PhoneHint> extrait de ClientForm : aperçu de la forme
                normalisée uniquement. */}
            <PhoneHint value={telephone} testId="lem-tel-hint" />
          </FormField>
          {doublons.length > 0 && (
            <div className="-mt-2 flex flex-wrap items-center gap-1.5 text-xs text-warning" role="alert" aria-live="assertive">
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Doublon possible :</span>
              {doublons.slice(0, 3).map((d) => {
                const qui = `${d.nom || ''} ${d.prenom || ''}`.trim() || `#${d.id}`
                return (
                  <span key={d.id} className="inline-flex items-center gap-1">
                    <span>{qui}{d.is_archived ? ' (archivé)' : ''}</span>
                    {onOuvrirDoublon && (
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        aria-label={`Ouvrir ${qui}`}
                        onClick={() => onOuvrirDoublon(d)}
                      >
                        Ouvrir
                      </Button>
                    )}
                  </span>
                )
              })}
              {doublons.length > 3 && <span>+ {doublons.length - 3} autre(s)</span>}
            </div>
          )}

          <FormField label="E-mail" htmlFor={`${formId}-email`} error={errors.email}>
            <Input
              id={`${formId}-email`}
              type="email"
              placeholder="contact@exemple.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                clearField('email')
                effacerDemandeContact()
              }}
              {...ariaErreur('email', 'email')}
              autoComplete="off"
            />
          </FormField>

          <FormField label="Canal" htmlFor={`${formId}-canal`} error={errors.canal}>
            <select
              id={`${formId}-canal`}
              className="h-[var(--control-h)] rounded-md border border-input bg-card px-[var(--control-px)] text-sm"
              value={canal}
              onChange={(e) => { setCanal(e.target.value); clearField('canal') }}
              disabled={!canauxLoaded}
              {...ariaErreur('canal', 'canal')}
            >
              <option value="">— Choisir —</option>
              {canauxOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </FormField>

          {error && (
            <p className="text-sm text-destructive" role="alert">{error}</p>
          )}

          <FormActions sticky={false}>
            {onFormulaireComplet && (
              <Button type="button" variant="link" onClick={onFormulaireComplet} disabled={busy}>
                Formulaire complet
              </Button>
            )}
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Annuler
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Création…' : 'Créer le lead'}
            </Button>
          </FormActions>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
