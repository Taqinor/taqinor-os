// Onglet « Société & identité » de la page Paramètres.
// Restylé sur le système de design (@/ui) ; champs, libellés et comportement
// identiques. Le champ Email reste <Input name="email" type="email"> (contrat
// e2e : input[name="email"]). La couleur d'accent (donnée utilisateur) pilote
// encore les aperçus de couleur via styles en ligne.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react'
import {
  uploadLogo, deleteLogo,
  uploadSignature, deleteSignature,
} from '../../features/parametres/store/parametresSlice'
import { useServerFieldErrors } from '../../hooks/useServerFieldErrors'
import { Card, CardContent, Input, Textarea } from '../../ui'
import { Ic, SectionTitle, Field, UploadZone } from './peComponents'
import { mediaUrl } from './peConstants'
import { PhrasePortee } from './SectionEnregistrement'

// L773 — indice de format des identifiants marocains affiché pendant la
// saisie (longueur en chiffres). APAR31 : l'ICE est NORMALISÉ par le serveur
// (espaces, tirets, points, préfixe « ICE » retirés) puis REFUSÉ s'il ne fait
// pas 15 chiffres — l'erreur s'affiche alors sous le champ. Les autres
// identifiants restent non bloquants. { len } = nombre de chiffres attendu.
const ID_FORMATS = {
  ice: { len: 15, nom: 'ICE' },
  identifiant_fiscal: { len: 8, nom: 'IF' },
  rc: { len: null, nom: 'RC' },
  patente: { len: 8, nom: 'Patente' },
  cnss: { len: 7, nom: 'CNSS' },
}
function idHint(field, value) {
  const f = ID_FORMATS[field]
  if (!f || !f.len) return null
  const digits = String(value || '').replace(/\D/g, '')
  if (!digits) return null
  if (digits.length !== f.len) {
    return `${f.nom} : ${f.len} chiffres attendus (${digits.length} saisi${digits.length > 1 ? 's' : ''}).`
  }
  return null
}

// TP-27 — où chaque identifiant paraît, relevé dans les gabarits PDF
// (templates/pdf et ligne légale des devis).
const IMPRIME_SUR = {
  ice: 'Imprimé sur : devis, factures, avoirs, bons et reçus.',
  identifiant_fiscal: 'Imprimé sur : factures, avoirs, bons, reçus et devis d’une page.',
  rc: 'Imprimé sur : devis, factures, avoirs, bons et reçus.',
  patente: 'Imprimé sur : factures, avoirs, bons de commande, reçus et devis d’une page.',
  cnss: 'Imprimé sur : factures, avoirs, notes de débit et bons de commande.',
}

export default function SocieteSection({ accent, profile, form, set, uploading, dispatch }) {
  // L772 — bloc « Champs hérités (France) » (SIRET / TVA intra) replié par défaut.
  const [showLegacyFr, setShowLegacyFr] = useState(false)

  // ERR-QAH-PARAMETRES-CHAMP-ERREUR-GENERIQUE — une erreur 400 du serveur
  // (ex. Téléphone > 30 caractères) doit s'afficher SOUS le champ fautif, pas
  // seulement dans le bandeau générique de ParametresEntreprise.jsx (règle
  // fondateur « erreurs → le champ fautif »). `ParametresEntreprise.jsx` ne
  // fait pas suivre l'erreur de sauvegarde par prop (elle sert son propre
  // bandeau) : on la lit directement dans le store, via le même mapping DRF
  // que les autres formulaires (`useServerFieldErrors`).
  const saveError = useSelector((s) => s.parametres.error)
  // Le mode présentation se change dans l'onglet « Démo & Onboarding » : ici,
  // sa valeur seulement, sur une société de démonstration.
  const user = useSelector((s) => s.auth.user)
  const { errors: fieldErrors, setFromResponse, clearField } = useServerFieldErrors()
  useEffect(() => {
    if (saveError) setFromResponse(saveError)
  }, [saveError, setFromResponse])
  const setTelephone = (e) => { clearField('telephone'); set(e) }
  // ERR-QAH-PARAMETRES-EMAIL-ERREUR-HORS-CHAMP — idem pour l'e-mail.
  const setEmail = (e) => { clearField('email'); set(e) }
  // APAR31 — toute erreur 400 du profil s'affiche SOUS son champ (ICE, RIB,
  // IF…), plus seulement e-mail/téléphone ; la frappe efface le rouge.
  const onField = (e) => { clearField(e.target.name); set(e) }
  const errProps = (name) => ({
    invalid: !!fieldErrors[name],
    'aria-describedby': fieldErrors[name] ? `pe-${name}-error` : undefined,
  })
  const fieldErr = (name) => (fieldErrors[name] ? (
    <p id={`pe-${name}-error`} role="alert" className="text-[11px] text-destructive">
      {fieldErrors[name]}
    </p>
  ) : null)

  return (
    <>
      {/* NTDMO7/10 — sociétés démo seules. */}
      {user?.company_est_demo && (
        <p className="text-[12px] text-muted-foreground">
          <span>
            Mode présentation : {user.company_mode_presentation_actif ? 'activé' : 'désactivé'}
          </span>{' · '}
          <Link
            className="font-medium text-primary underline"
            to="/parametres?onglet=demo_onboarding"
          >
            Modifier dans Démo &amp; Onboarding
          </Link>
        </p>
      )}
      {/* ── Carte d'aperçu en direct ── */}
      <div
        className="overflow-hidden rounded-xl border shadow-ui-sm"
        style={{ borderColor: `${accent}30` }}
      >
        <div
          className="flex flex-wrap items-center gap-4 border-b px-6 py-4"
          style={{
            background: `linear-gradient(135deg, ${accent}12 0%, ${accent}06 100%)`,
            borderColor: `${accent}20`,
          }}
        >
          {/* Logo ou initiale */}
          <div
            className="flex size-[52px] shrink-0 items-center justify-center overflow-hidden rounded-xl border"
            style={{ background: profile?.logo_url ? 'transparent' : `${accent}20`, borderColor: `${accent}30` }}
          >
            {mediaUrl(profile?.logo_url)
              ? <img src={mediaUrl(profile.logo_url)} alt="logo" className="size-full object-contain p-1" />
              : <span className="text-xl font-extrabold" style={{ color: accent }}>
                  {(form.nom || '?')[0].toUpperCase()}
                </span>
            }
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="font-display text-[1.05rem] font-extrabold tracking-tight" style={{ color: accent }}>
              {form.nom || 'Nom de votre entreprise'}
            </h3>
            <p dir="ltr" className="mt-0.5 text-xs text-muted-foreground">
              {[form.adresse, form.email, form.telephone].filter(Boolean).join(' · ') || 'Adresse · Email · Téléphone'}
            </p>
          </div>

          {/* Aperçu de la couleur */}
          <div className="flex shrink-0 items-center gap-2">
            <div className="size-[22px] rounded-full" style={{ background: accent, boxShadow: `0 0 0 3px ${accent}30` }} />
            <span className="font-mono text-[11.5px] text-muted-foreground">{accent}</span>
          </div>

          <div
            className="rounded-full border px-2.5 py-1 text-[11px] font-semibold"
            style={{ background: `${accent}20`, borderColor: `${accent}30`, color: accent }}
          >
            Aperçu PDF
          </div>
        </div>
      </div>

      <div className="pe-main">
        {/* ─── Champs du formulaire ─── */}
        <div className="flex flex-col gap-[1.1rem]">

          {/* Identité */}
          <Card>
            <CardContent className="pt-4 sm:pt-5">
              <SectionTitle label="Identité" icon={<><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></>}/>
              <div className="flex flex-col gap-3">
                <Field label="Nom de l'entreprise" required htmlFor="pe-nom">
                  <Input id="pe-nom" name="nom" value={form.nom} onChange={onField} {...errProps('nom')} required placeholder="TAQINOR SARL"/>
                  {fieldErr('nom')}
                </Field>
                <Field label="Adresse" htmlFor="pe-adresse">
                  <Textarea id="pe-adresse" className="min-h-[68px] resize-y" name="adresse" value={form.adresse} onChange={onField} {...errProps('adresse')} placeholder="12 rue Mohammed V, Casablanca" rows={2}/>
                  {fieldErr('adresse')}
                </Field>
              </div>
            </CardContent>
          </Card>

          {/* Coordonnées */}
          <Card>
            <CardContent className="pt-4 sm:pt-5">
              <SectionTitle label="Coordonnées" icon={<><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12 19.79 19.79 0 0 1 1.61 3.5 2 2 0 0 1 3.6 1.32h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 9a16 16 0 0 0 6 6l1.27-.95a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></>}/>
              <div className="pe-grid-2">
                <Field label="Email" htmlFor="pe-email">
                  <Input
                    id="pe-email" dir="ltr" name="email" type="email" value={form.email} onChange={setEmail}
                    invalid={!!fieldErrors.email}
                    aria-describedby={fieldErrors.email ? 'pe-email-error' : undefined}
                    placeholder="contact@entreprise.ma"
                  />
                  {fieldErrors.email && (
                    <p id="pe-email-error" role="alert" className="text-[11px] text-destructive">
                      {fieldErrors.email}
                    </p>
                  )}
                </Field>
                <Field label="Téléphone" htmlFor="pe-telephone">
                  <Input
                    id="pe-telephone" dir="ltr" name="telephone" value={form.telephone} onChange={setTelephone}
                    invalid={!!fieldErrors.telephone}
                    aria-describedby={fieldErrors.telephone ? 'pe-telephone-error' : undefined}
                    placeholder="+212 6 XX XX XX XX"
                  />
                  {fieldErrors.telephone && (
                    <p id="pe-telephone-error" role="alert" className="text-[11px] text-destructive">
                      {fieldErrors.telephone}
                    </p>
                  )}
                </Field>
              </div>
            </CardContent>
          </Card>

          {/* Légal — coordonnées bancaires (Maroc) + champs hérités France repliés */}
          <Card>
            <CardContent className="pt-4 sm:pt-5">
              <SectionTitle label="Informations légales" icon={<><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></>}/>
              <div className="pe-grid-2">
                <Field label="RIB / IBAN" htmlFor="pe-rib">
                  <Input id="pe-rib" dir="ltr" name="rib" value={form.rib} onChange={onField} {...errProps('rib')} placeholder="RIB 24 chiffres / IBAN"/>
                  {fieldErr('rib')}
                </Field>
                <Field label="Banque" htmlFor="pe-banque">
                  <Input id="pe-banque" name="banque" value={form.banque} onChange={onField} {...errProps('banque')} placeholder="CIH, Attijariwafa…"/>
                  {fieldErr('banque')}
                </Field>
                {/* APDF22 (D-APDF-1) — identité légale imprimée sur la bande légale du devis. */}
                <Field label="Capital social" htmlFor="pe-capital_social">
                  <Input id="pe-capital_social" name="capital_social" value={form.capital_social ?? ''} onChange={onField} {...errProps('capital_social')} placeholder="100 000,00 MAD"/>
                  {fieldErr('capital_social')}
                </Field>
                <Field label="Forme juridique" htmlFor="pe-forme_juridique">
                  <Input id="pe-forme_juridique" name="forme_juridique" value={form.forme_juridique ?? ''} onChange={onField} {...errProps('forme_juridique')} placeholder="SARLAU, SARL, SA…"/>
                  {fieldErr('forme_juridique')}
                </Field>
              </div>
              {/* L772 — SIRET & TVA intra (inutiles au Maroc) repliés par défaut. */}
              <button type="button"
                      onClick={() => setShowLegacyFr(v => !v)}
                      className="mt-3 flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground hover:text-foreground">
                {showLegacyFr
                  ? <ChevronDown className="size-3.5" aria-hidden="true" />
                  : <ChevronRight className="size-3.5" aria-hidden="true" />}
                Champs hérités (France)
              </button>
              {showLegacyFr && (
                <div className="pe-grid-2 mt-2.5">
                  <Field label="SIRET" htmlFor="pe-siret">
                    <Input id="pe-siret" name="siret" value={form.siret} onChange={onField} {...errProps('siret')} placeholder="14 chiffres"/>
                    {fieldErr('siret')}
                  </Field>
                  <Field label="N° TVA intracommunautaire" htmlFor="pe-tva-intra">
                    <Input id="pe-tva-intra" name="tva_intra" value={form.tva_intra} onChange={onField} {...errProps('tva_intra')} placeholder="FR12345678901"/>
                    {fieldErr('tva_intra')}
                  </Field>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Paiement & conditions (factures) — Feature B */}
          <Card>
            <CardContent className="pt-4 sm:pt-5">
              <SectionTitle label="Paiement & conditions (factures)" icon={<><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></>}/>
              <p className="mb-3.5 text-[11.5px] text-muted-foreground">
                Texte libre affiché sur vos factures, juste sous le RIB. Tant qu'un champ est vide, rien ne s'affiche : vos factures restent identiques jusqu'à ce que vous les renseigniez. (Ces blocs ne concernent que les factures, pas les devis premium.)
              </p>
              <div className="flex flex-col gap-3">
                <Field label="Instructions de paiement" htmlFor="pe-instructions-paiement">
                  <Textarea
                    id="pe-instructions-paiement" className="min-h-[68px] resize-y"
                    name="instructions_paiement" value={form.instructions_paiement} onChange={set}
                    placeholder="Ex : Acompte de 30 % à la commande, solde à la mise en service. Paiement par virement ou chèque."
                    rows={3}
                  />
                </Field>
                <Field label="Conditions générales" htmlFor="pe-conditions-generales">
                  <Textarea
                    id="pe-conditions-generales" className="min-h-[88px] resize-y"
                    name="conditions_generales" value={form.conditions_generales} onChange={set}
                    placeholder="Ex : Garantie 10 ans sur les panneaux, 5 ans onduleur. Réclamations sous 8 jours…"
                    rows={4}
                  />
                </Field>
              </div>
            </CardContent>
          </Card>

          {/* Identifiants légaux (Maroc) */}
          <Card>
            <CardContent className="pt-4 sm:pt-5">
              <SectionTitle label="Identifiants légaux (Maroc)" icon={<><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></>}/>
              <p className="mb-2.5 text-[11.5px] text-muted-foreground">
                Un champ vide ne s'imprime pas.
              </p>
              {/* L771 — ICE obligatoire pour la facturation : bannière non bloquante. */}
              {!String(form.ice || '').trim() && (
                <div className="mb-3.5 flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                  <p className="text-[11.5px] leading-relaxed text-warning">
                    L'ICE est <strong>obligatoire au Maroc</strong> sur les
                    factures. Renseignez-le pour des factures conformes (vous
                    pouvez tout de même enregistrer sans).
                  </p>
                </div>
              )}
              <div className="pe-grid-2">
                <Field label="ICE" required htmlFor="pe-ice" aide={IMPRIME_SUR.ice}>
                  <Input id="pe-ice" dir="ltr" name="ice" value={form.ice} onChange={onField} {...errProps('ice')} placeholder="000000000000000"/>
                  {fieldErr('ice')}
                  {idHint('ice', form.ice) && (
                    <p className="text-[11px] text-muted-foreground">{idHint('ice', form.ice)}</p>
                  )}
                </Field>
                <Field label="IF (Identifiant Fiscal)" htmlFor="pe-if" aide={IMPRIME_SUR.identifiant_fiscal}>
                  <Input id="pe-if" name="identifiant_fiscal" value={form.identifiant_fiscal} onChange={onField} {...errProps('identifiant_fiscal')} placeholder="00000000"/>
                  {fieldErr('identifiant_fiscal')}
                  {idHint('identifiant_fiscal', form.identifiant_fiscal) && (
                    <p className="text-[11px] text-muted-foreground">{idHint('identifiant_fiscal', form.identifiant_fiscal)}</p>
                  )}
                </Field>
                <Field label="RC (Registre de Commerce)" htmlFor="pe-rc" aide={IMPRIME_SUR.rc}>
                  <Input id="pe-rc" name="rc" value={form.rc} onChange={onField} {...errProps('rc')} placeholder="N° RC"/>
                  {fieldErr('rc')}
                </Field>
                <Field label="Patente / Taxe professionnelle" htmlFor="pe-patente" aide={IMPRIME_SUR.patente}>
                  <Input id="pe-patente" name="patente" value={form.patente} onChange={onField} {...errProps('patente')} placeholder="00000000"/>
                  {fieldErr('patente')}
                  {idHint('patente', form.patente) && (
                    <p className="text-[11px] text-muted-foreground">{idHint('patente', form.patente)}</p>
                  )}
                </Field>
                <Field label="CNSS" htmlFor="pe-cnss" aide={IMPRIME_SUR.cnss}>
                  <Input id="pe-cnss" name="cnss" value={form.cnss} onChange={onField} {...errProps('cnss')} placeholder="N° affiliation CNSS"/>
                  {fieldErr('cnss')}
                  {idHint('cnss', form.cnss) && (
                    <p className="text-[11px] text-muted-foreground">{idHint('cnss', form.cnss)}</p>
                  )}
                </Field>
              </div>
            </CardContent>
          </Card>

          {/* Couleur PDF */}
          <Card>
            <CardContent className="pt-4 sm:pt-5">
              <SectionTitle label="Apparence PDF" icon={<><circle cx="12" cy="12" r="10"/><path d="M8 12h.01M12 12h.01M16 12h.01"/></>}/>
              <Field label="Couleur principale" htmlFor="pe-couleur-hex">
                <div className="flex items-center gap-2.5">
                  <input
                    type="color" name="couleur_principale" value={form.couleur_principale} onChange={set}
                    aria-label="Sélecteur de couleur principale"
                    className="size-[42px] w-[46px] shrink-0 cursor-pointer rounded-md border border-input bg-card p-[3px]"
                  />
                  <Input
                    id="pe-couleur-hex" className="w-[130px] font-mono"
                    name="couleur_principale" value={form.couleur_principale} onChange={set}
                    placeholder="#1d4ed8"
                  />
                  <div
                    className="flex h-[42px] flex-1 items-center justify-center rounded-md border"
                    style={{ background: `linear-gradient(135deg, ${accent}, ${accent}99)`, borderColor: `${accent}40` }}
                  >
                    <span className="text-[11.5px] font-semibold text-white drop-shadow">Aperçu</span>
                  </div>
                </div>
              </Field>
            </CardContent>
          </Card>
        </div>

        {/* ─── Médias ─── */}
        <div className="flex flex-col gap-[1.1rem]">

          {/* Logo */}
          <Card id="pe-logo" tabIndex={-1}>
            <CardContent className="pt-4 sm:pt-5">
              <SectionTitle label="Logo de l'entreprise" icon={<><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></>}/>
              <UploadZone
                label="Affiché en en-tête du PDF"
                hint="PNG, JPEG, WebP — max 2 Mo"
                currentUrl={profile?.logo_url}
                onUpload={f => dispatch(uploadLogo(f))}
                onDelete={() => dispatch(deleteLogo())}
                uploading={uploading}
              />
              <PhrasePortee section="logo" className="mt-2" />
            </CardContent>
          </Card>

          {/* Signature */}
          <Card>
            <CardContent className="pt-4 sm:pt-5">
              <SectionTitle label="Signature électronique" icon={<><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></>}/>
              <UploadZone
                label="Apposée en bas du PDF"
                hint="PNG, JPEG, WebP — max 2 Mo"
                currentUrl={profile?.signature_url}
                onUpload={f => dispatch(uploadSignature(f))}
                onDelete={() => dispatch(deleteSignature())}
                uploading={uploading}
              />
              <PhrasePortee section="signature" className="mt-2" />
            </CardContent>
          </Card>

          {/* Info PDF */}
          <div
            className="flex items-start gap-2.5 rounded-xl border p-3.5"
            style={{ background: `linear-gradient(135deg, ${accent}08, ${accent}14)`, borderColor: `${accent}25` }}
          >
            <Ic size={16} color={accent} sw={1.8}>
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="16" x2="12" y2="12"/>
              <line x1="12" y1="8" x2="12.01" y2="8"/>
            </Ic>
            <p className="text-[12.5px] leading-relaxed" style={{ color: accent }}>
              <strong>Aperçu PDF :</strong> le logo, la signature et les informations ci-contre apparaissent automatiquement dans l'en-tête et le pied de page de tous vos devis et factures.
            </p>
          </div>
        </div>
      </div>
    </>
  )
}
