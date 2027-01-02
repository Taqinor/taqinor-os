// NTI18N28 — onglet « Couverture i18n » de la page Paramètres.
//
// Écran LECTURE SEULE alimenté par le rapport JSON déjà produit par
// `scripts/extract_i18n_strings.py` (NTI18N1) — importé directement (Vite
// gère nativement l'import JSON), donc AUCUN nouvel endpoint backend, AUCUN
// nouveau moteur PDF (règle #4 : ce n'est jamais lié au PDF devis client).
// Le rapport reflète le dernier passage du script committé dans le repo ;
// NTI18N39 (hors périmètre de cette lane) planifiera son recalcul en tâche de
// fond — cet écran se contente d'AFFICHER ce qui existe déjà.
//
// Export CSV : réutilise le helper générique `utils/downloadBlob`
// (téléchargement de blob déjà utilisé par les autres exports tableur du
// repo) — pas de mécanisme d'export dédié inventé pour cet écran.
import { useMemo } from 'react'
import { Download } from 'lucide-react'
import coverageReport from '../../i18n/coverage-report.json'
import { Card, CardContent, Badge, Button } from '../../ui'
import { downloadBlob, stampedFilename } from '../../utils/downloadBlob'

const pct = (v) => `${Number(v ?? 0).toLocaleString('fr-FR')} %`

// Les noms d'écran de chaque partie (ceux de Paramètres → Applications), et
// non le nom de code du rapport. Une partie inconnue garde sa clé.
const NOMS = {
  admin: 'Administration', adminops: 'Maintenance de l’ERP', adsengine: 'Publicité',
  ao: 'Appels d’offres', assurances: 'Assurances', btp_chantier: 'BTP Chantier',
  compta: 'Comptabilité', contrats: 'Contrats', core: 'Données', cpq: 'CPQ',
  credit: 'Crédit client', crm: 'CRM', entites: 'Entités', esg: 'ESG / RSE',
  fiscal: 'Conformité fiscale', flotte: 'Flotte', fpa: 'FP&A', ged: 'GED',
  gestion_projet: 'Gestion de projet', ia: 'Intelligence', innovation: 'Innovation',
  installations: 'Chantiers', juridique: 'Juridique', kb: 'Base de connaissances',
  litiges: 'Réclamations & litiges', logistique: 'Logistique', magasin: 'Magasin',
  marketing: 'Marketing', migration: 'Migration', offlinesync: 'Mode hors ligne',
  paie: 'Paie', parametres: 'Paramètres', portail: 'Portail client',
  pos: 'Vente comptoir', qhse: 'QHSE', reporting: 'Rapports',
  rh: 'Ressources humaines', sav: 'Après-vente', scm: 'Planification supply chain',
  stock: 'Stock', tiers: 'Tiers', transport: 'Transport',
  veille_ao: 'Veille appels d’offres', ventes: 'Ventes', voip: 'Téléphonie',
  workflow: 'Circuits de validation',
}
const nomDe = (key) => NOMS[key] ?? key

export default function I18nCoverageSection() {
  const domains = useMemo(
    () => Object.entries(coverageReport.domains || {}).sort((a, b) => nomDe(a[0]).localeCompare(nomDe(b[0]), 'fr')),
    [],
  )

  const exportCsv = () => {
    const header = 'domaine;composants_migres;composants_total;pourcentage;chaines_en_dur_restantes'
    const lines = domains.map(([key, d]) =>
      `${nomDe(key)};${d.migrated};${d.total};${d.pct};${d.hardcoded_strings}`)
    // BOM UTF-8 en tête : Excel (cible principale d'un export « relecture
    // métier ») affiche sinon les accents FR/AR mal décodés.
    const csv = ['﻿' + header, ...lines].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    downloadBlob(blob, stampedFilename('couverture-i18n', 'csv'))
  }

  return (
    <>
      <div className="rounded-xl border border-border bg-muted/30 px-4 py-3 text-[12.5px] leading-relaxed text-muted-foreground">
        Part des écrans prêts pour l’arabe et l’anglais. Dernier
        calcul : <strong>{coverageReport.generated_at
          ? new Date(coverageReport.generated_at).toLocaleDateString('fr-FR') : 'inconnu'}</strong>.
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-4 sm:pt-5">
          <div>
            <div className="text-2xl font-semibold text-foreground">
              {pct(coverageReport.coverage_pct)}
            </div>
            <div className="text-sm text-muted-foreground">
              {coverageReport.migrated_components ?? 0} / {coverageReport.total_components ?? 0}{' '}
              écrans prêts
            </div>
          </div>
          <Button type="button" variant="outline" onClick={exportCsv}>
            <Download className="size-4" aria-hidden="true" /> Exporter en CSV
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-4 sm:pt-5">
          <div className="pe-grand-tableau">
          <table className="w-full text-[12.5px] sm:text-sm">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Partie</th>
                <th className="py-2 pr-3 text-right font-medium">Prêts</th>
                <th className="hidden py-2 pr-3 text-right font-medium sm:table-cell">Total</th>
                <th className="py-2 pr-3 text-right font-medium">Part</th>
                <th className="py-2 text-right font-medium">
                  <span className="sm:hidden">Textes</span>
                  <span className="hidden sm:inline">Textes restants</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {domains.map(([key, d]) => (
                <tr key={key} className="border-b border-border/60 last:border-0">
                  <td className="py-2 pr-3">{nomDe(key)}</td>
                  <td className="whitespace-nowrap py-2 pr-3 text-right">
                    {d.migrated}<span className="sm:hidden">/{d.total}</span>
                  </td>
                  <td className="hidden py-2 pr-3 text-right sm:table-cell">{d.total}</td>
                  <td className="py-2 pr-3 text-right">
                    <Badge className="whitespace-nowrap" tone={d.pct >= 60 ? 'success' : d.pct > 0 ? 'info' : 'neutral'}>
                      {pct(d.pct)}
                    </Badge>
                  </td>
                  <td className="py-2 text-right">{d.hardcoded_strings}</td>
                </tr>
              ))}
              {domains.length === 0 && (
                <tr><td colSpan={5} className="py-4 text-center text-muted-foreground">
                  Aucun calcul disponible.
                </td></tr>
              )}
            </tbody>
          </table>
          </div>
        </CardContent>
      </Card>
    </>
  )
}
