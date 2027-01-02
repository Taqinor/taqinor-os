"""CALX296 — les documents techniques du module, en français ET en anglais.

Le constat
==========
La mécanique de langue de SORTIE existe et elle est partagée
(``apps.parametres.i18n_resolver.resolve_langue_sortie`` : langue explicite,
puis préférence du client, puis repli de la société, puis français), mais
AUCUN rendu du module ne l'appelait : la note de calcul code ses libellés en
français dans son HTML.

Ce que ce module fait
=====================
* ``LIBELLES`` — une table ``{code: {'fr': …, 'en': …}}`` des TITRES de section
  et des EN-TÊTES de colonne des documents du module, plus les quelques
  phrases fixes d'impression ; ``libelle(code, langue)`` la lit ;
* ``langue_du_document(calepinage, langue_explicite=None)`` DÉLÈGUE à
  ``resolve_langue_sortie`` — une seconde règle de langue serait une seconde
  vérité ;
* ``resolution_langue(...)`` dit, en plus de la langue SERVIE, celle qui a été
  DEMANDÉE et la mention de repli à poser dans le pied du document.

Ce qui n'est PAS traduit
========================
* l'ARABE n'est pas servi par ce lot (aucun gabarit droite-à-gauche ici) : une
  demande ``ar`` retombe sur le français EN LE DISANT dans le pied du document
  (décision fondateur 9 du 21/09/2026 : « l'arabe plus tard ») ;
* les MOTIFS et avertissements rédigés par le moteur et par le contrat des
  sections restent dans leur langue d'origine (le français) : seuls les
  titres, les en-têtes et les phrases fixes du gabarit sont traduits, et les
  phrases fixes que la synthèse reprend du moteur (:data:`TEXTES_SERVIS`) ;
* l'ATELIER reste en français (D10) — ce module ne concerne que les pièces.
"""
from __future__ import annotations

__all__ = [
    'LANGUES_SERVIES', 'LANGUE_DE_REPLI', 'LIBELLES', 'LibelleInconnu',
    'libelle', 'langue_servie', 'resolution_langue', 'langue_du_document',
    'libelles_de_garde', 'non_calcule', 'texte_servi',
]

#: Les langues RÉELLEMENT servies par les documents du module.
LANGUES_SERVIES = ('fr', 'en')

#: La langue servie quand la langue demandée ne l'est pas.
LANGUE_DE_REPLI = 'fr'

#: Le nom, en français, des langues qu'on peut DEMANDER sans qu'elles soient
#: servies — pour que la mention de repli nomme ce qui a été demandé.
_NOM_LANGUE_DEMANDEE = {'ar': 'arabe'}

#: ``code -> {'fr': …, 'en': …}``. Chaque code du contrat
#: ``contract_samples/rapport_etude.json`` y figure (garde par un test).
LIBELLES = {
    # ── Pièces ────────────────────────────────────────────────────────────
    'rapport_etude': {'fr': "Rapport d'étude", 'en': 'Design report'},
    'note_calcul': {'fr': 'Note de calcul', 'en': 'Calculation note'},
    # CALX317 — le rapport d'ombrage autonome (pièce séparée du rapport
    # d'étude, MÊME titre que le libellé du document CALX291/CALX321).
    'rapport_ombrage': {'fr': "Rapport d'ombrage", 'en': 'Shading report'},

    # ── Sections du rapport d'étude (codes de rapport_etude.json) ─────────
    'garde': {'fr': 'Page de garde', 'en': 'Cover page'},
    'synthese': {'fr': 'Synthèse', 'en': 'Summary'},
    'site_meteo': {'fr': 'Site et source météo',
                   'en': 'Site and weather source'},
    'photos_site': {'fr': 'Photos du site', 'en': 'Site photos'},
    'systeme': {'fr': 'Système', 'en': 'System'},
    'pertes': {'fr': 'Chaîne de pertes', 'en': 'Loss chain'},
    'production': {'fr': 'Production', 'en': 'Energy yield'},
    'consommation': {'fr': 'Consommation et hypothèses',
                     'en': 'Consumption and assumptions'},
    'hors_reseau': {'fr': 'Hors réseau', 'en': 'Off-grid'},
    'autoconsommation': {'fr': 'Autoconsommation et batterie',
                         'en': 'Self-consumption and battery'},
    'pompage': {'fr': 'Pompage', 'en': 'Pumping'},
    'ombrage': {'fr': 'Ombrage', 'en': 'Shading'},
    'electrique': {'fr': 'Électrique', 'en': 'Electrical'},
    'nomenclature': {'fr': 'Nomenclature', 'en': 'Bill of materials'},
    'preuve': {'fr': 'Régime de preuve',
               'en': 'Proof regime'},
    'validation': {'fr': 'Note de validation', 'en': 'Validation note'},
    'hypotheses': {'fr': 'Hypothèses, sources et omissions',
                   'en': 'Assumptions, sources and omissions'},

    # ── Page de garde ─────────────────────────────────────────────────────
    'garde_titre_defaut': {'fr': 'Document technique du calepinage',
                           'en': 'Layout technical document'},
    'garde_societe': {'fr': 'Société', 'en': 'Company'},
    'garde_projet': {'fr': 'Projet', 'en': 'Project'},
    'garde_client': {'fr': 'Client', 'en': 'Customer'},
    'garde_adresse': {'fr': 'Adresse du site', 'en': 'Site address'},
    'garde_ville': {'fr': 'Ville', 'en': 'City'},
    'garde_produit_le': {'fr': 'Date de production',
                         'en': 'Date of issue'},
    'non_renseigne': {'fr': 'non renseigné', 'en': 'not provided'},
    # D107-14 — l'instant où la pose dessinée a été enregistrée.
    'version_enregistree': {'fr': 'Version enregistrée le {date} à {heure}',
                            'en': 'Version saved on {date} at {heure}'},
    'version_du': {'fr': 'Version du {date} à {heure}',
                   'en': 'Version of {date} at {heure}'},

    # ── Phrases fixes du rapport ──────────────────────────────────────────
    'donnee_manquante': {'fr': 'Donnée manquante', 'en': 'Missing data'},
    'source_non_renseignee': {'fr': 'source non renseignée',
                              'en': 'source not provided'},

    # ── Chaîne de pertes (en-têtes de colonne) ────────────────────────────
    'col_etape': {'fr': 'Étape', 'en': 'Step'},
    'col_poste': {'fr': 'Poste', 'en': 'Loss item'},
    'col_part': {'fr': 'Part (%)', 'en': 'Share (%)'},
    'col_kwh_avant': {'fr': 'Énergie avant (kWh)',
                      'en': 'Energy in (kWh)'},
    'col_kwh_apres': {'fr': 'Énergie après (kWh)',
                      'en': 'Energy out (kWh)'},
    'col_source': {'fr': 'Source', 'en': 'Source'},
    'total_chaine': {'fr': 'Total de la chaîne', 'en': 'Chain total'},
    'irradiance_incidente': {'fr': 'Irradiance incidente',
                             'en': 'Incident irradiance'},
    'energie_livree': {'fr': 'Énergie livrée', 'en': 'Delivered energy'},
    'poste_omis': {'fr': 'omis', 'en': 'omitted'},
    'gain': {'fr': 'gain', 'en': 'gain'},

    # ── ACAL772 — table IAM de la section pertes ──────────────────────────
    'iam_titre': {'fr': "Facteur d'incidence (IAM)",
                  'en': 'Incidence angle modifier (IAM)'},
    'iam_col_angle': {'fr': 'Angle (°)', 'en': 'Angle (°)'},
    'iam_col_facteur': {'fr': 'Facteur', 'en': 'Factor'},
    'iam_modele': {'fr': 'Modèle', 'en': 'Model'},
    'iam_indice_verre': {'fr': 'indice du verre', 'en': 'glass index'},

    # ── ACAL761 — schéma « où va l'énergie » ─────────────────────────────
    'energie_titre': {'fr': "Où va l'énergie", 'en': 'Where the energy goes'},
    'energie_titre_a': {'fr': "Du soleil à l'électricité",
                        'en': 'From the sun to electricity'},
    'energie_titre_b': {'fr': "De l'électricité aux usages",
                        'en': 'From electricity to uses'},
    'energie_soleil': {'fr': 'Soleil reçu', 'en': 'Sunlight received'},
    'energie_produite': {'fr': 'Électricité produite',
                         'en': 'Electricity produced'},
    'energie_production_brute': {'fr': 'Production brute',
                                 'en': 'Gross production'},
    'energie_sur_place': {'fr': 'Consommée sur place',
                          'en': 'Used on site'},
    'energie_injectee': {'fr': 'Injectée au réseau',
                         'en': 'Exported to the grid'},
    'energie_ecretee': {'fr': 'Écrêtée', 'en': 'Clipped'},
    'energie_importee': {'fr': 'Importée du réseau',
                         'en': 'Imported from the grid'},
    'energie_consommation': {'fr': 'Consommation', 'en': 'Consumption'},
    'energie_non_calcule': {'fr': 'non calculé', 'en': 'not calculated'},
    'energie_batterie': {'fr': 'dont par la batterie',
                         'en': 'of which through the battery'},
    'energie_pertes_batterie': {'fr': 'pertes de la batterie',
                                'en': 'battery losses'},
    'poste_non_compte': {'fr': 'poste non compté', 'en': 'item not counted'},

    # ── ACAL756 — lignes de la section « Synthèse » ───────────────────────
    'syn_kwc': {'fr': 'Puissance crête', 'en': 'Peak power'},
    'syn_modules': {'fr': 'Modules posés', 'en': 'Modules installed'},
    # ACAL1912 (reprise) — la phrase de l'écran (``EtapeResultats.jsx::
    # PanneauxNonRaccordes``) : le kWc COMPTÉ à côté du kWc posé.
    'syn_production_comptee': {
        'fr': 'Production comptée sur %s des %s panneaux posés (%s kWc sur %s kWc).',
        'en': 'Yield counted on %s of the %s modules installed (%s kWc of %s kWc).'},
    'syn_onduleurs': {'fr': 'Onduleurs', 'en': 'Inverters'},
    'syn_p50': {'fr': 'Production annuelle P50',
                'en': 'Annual yield P50'},
    'syn_p90': {'fr': 'Production annuelle P90',
                'en': 'Annual yield P90'},
    'syn_specifique': {'fr': 'Productible spécifique',
                       'en': 'Specific yield'},
    'syn_pr': {'fr': 'Ratio de performance (PR)',
               'en': 'Performance ratio (PR)'},
    'syn_pertes': {'fr': 'Pertes totales', 'en': 'Total losses'},
    'syn_controles': {'fr': 'Contrôles électriques non conformes',
                      'en': 'Non-compliant electrical checks'},
    'syn_aucun_controle': {'fr': 'aucun contrôle non conforme',
                           'en': 'no non-compliant check'},
    'syn_ecart': {'fr': 'Écart avec PVGIS', 'en': 'Difference from PVGIS'},
    'syn_couverture': {'fr': 'Couverture des besoins',
                       'en': 'Demand coverage'},
    'syn_autoconso': {'fr': 'Autoconsommation', 'en': 'Self-consumption'},
    'syn_non_calculee': {'fr': 'non calculée', 'en': 'not calculated'},
    # Les trois autres accords de « non calculé » : un libellé masculin ou
    # pluriel ne s'écrit pas « non calculée » (voir ``non_calcule``).
    'syn_non_calcule': {'fr': 'non calculé', 'en': 'not calculated'},
    'syn_non_calcules': {'fr': 'non calculés', 'en': 'not calculated'},
    'syn_non_calculees': {'fr': 'non calculées', 'en': 'not calculated'},
    'syn_debit': {'fr': 'Débit au point de fonctionnement',
                  'en': 'Flow at the operating point'},
    'syn_hmt': {'fr': 'Hauteur manométrique totale (HMT)',
                'en': 'Total dynamic head (TDH)'},
    'syn_volume_jour': {'fr': 'Volume pompé par jour',
                        'en': 'Pumped volume per day'},
    'syn_volume': {'fr': 'Volume pompé', 'en': 'Pumped volume'},
    'syn_plafond_atteint': {'fr': 'plafond du forage atteint : ',
                            'en': 'borehole limit reached: '},
    'syn_renvoi_volumes': {
        'fr': 'voir les volumes mensuels de la section Pompage',
        'en': 'see the monthly volumes in the Pumping section'},
    'syn_verdict_dans_la_tolerance': {'fr': 'dans la tolerance',
                                      'en': 'within tolerance'},
    'syn_verdict_hors_tolerance': {'fr': 'hors tolerance',
                                   'en': 'outside tolerance'},
    'syn_sans_onduleur': {'fr': 'aucun onduleur désigné',
                          'en': 'no inverter selected'},
    'syn_sans_chaine': {'fr': 'aucune chaîne calculée',
                        'en': 'no string calculated'},
    'syn_sans_pompage': {'fr': 'aucun dimensionnement de pompage enregistré',
                         'en': 'no pumping sizing recorded'},
    # R58 obs. 6 — pourquoi un P75 / P90 / P95 n'est pas calculé, dit AU LECTEUR
    # du rapport (le motif servi est une consigne d'installateur : il reste à l'atelier).
    'syn_quantile_sans_incertitude': {
        'fr': "l'incertitude de cette étude n'est pas renseignée",
        'en': 'the uncertainty of this study is not documented'},
    'syn_quantile_sans_p50': {
        'fr': "la production P50 de cette étude n'est pas calculée",
        'en': 'the P50 yield of this study is not calculated'},
    'syn_quantile_p50_nul': {
        'fr': 'la production P50 de cette étude est nulle',
        'en': 'the P50 yield of this study is zero'},

    # ── ACAL756 — section « Production » du rapport d'étude ────────────────
    'prod_non_publie': {'fr': 'non publié', 'en': 'not published'},
    'prod_resultat_incomplet': {'fr': 'résultat incomplet',
                                'en': 'incomplete result'},
    'prod_p50_annuel': {'fr': 'Production annuelle P50 (kWh)',
                        'en': 'Annual yield P50 (kWh)'},
    'prod_specifique': {'fr': 'Productible spécifique (kWh/kWc)',
                        'en': 'Specific yield (kWh/kWp)'},
    'prod_co2': {'fr': 'CO₂ évité la première année',
                 'en': 'CO₂ avoided in the first year'},
    'prod_co2_detail': {'fr': '%s t (facteur %s kg/kWh, source %s%s)',
                        'en': '%s t (factor %s kg/kWh, source %s%s)'},
    'prod_co2_date': {'fr': 'date', 'en': 'date'},
    'prod_mois': {'fr': 'Mois', 'en': 'Month'},
    'prod_p50_mensuel': {'fr': 'Production P50 (kWh)',
                         'en': 'P50 yield (kWh)'},
    'prod_irradiation_plan': {'fr': 'Irradiation dans le plan (kWh/m²)',
                              'en': 'In-plane irradiation (kWh/m²)'},
    'prod_irradiation_horizontale': {
        'fr': 'Irradiation horizontale (kWh/m²)',
        'en': 'Horizontal irradiation (kWh/m²)'},
    'prod_temperature': {'fr': 'Température ambiante (°C)',
                         'en': 'Ambient temperature (°C)'},
    'prod_pr': {'fr': 'PR', 'en': 'PR'},
    'prod_irradiation_absente': {
        'fr': 'Irradiation mensuelle non publiée par cette simulation : '
              'relancez-la.',
        'en': 'Monthly irradiation not published by this simulation: '
              'run it again.'},
    'prod_pan': {'fr': 'Pan', 'en': 'Roof plane'},
    'prod_modules': {'fr': 'Modules', 'en': 'Modules'},
    'prod_puissance': {'fr': 'Puissance (kWc)', 'en': 'Power (kWp)'},
    'prod_annee_par_annee': {'fr': 'Production année par année',
                             'en': 'Year-by-year yield'},
    'prod_annee': {'fr': 'Année', 'en': 'Year'},
    'prod_facteur': {'fr': 'Facteur', 'en': 'Factor'},
    'prod_garantie': {'fr': 'Garantie du fabricant (%)',
                      'en': 'Manufacturer warranty (%)'},
    'prod_annee_rang': {'fr': "L'année est un rang, pas un millésime.",
                        'en': 'The year is a rank, not a calendar year.'},
    'prod_source_absente': {'fr': 'source non renseignée',
                            'en': 'source not provided'},
    'prod_annees': {'fr': 'années', 'en': 'years'},
    'prod_nature_pvgis': {'fr': 'mesurée sur la série météo',
                          'en': 'measured on the weather series'},
    'prod_nature_societe': {'fr': 'hypothèse saisie par la société',
                            'en': 'assumption entered by the company'},
    'prod_nature_texte': {'fr': 'publication citée',
                          'en': 'cited publication'},
    'prod_p75': {'fr': 'P75 (kWh)', 'en': 'P75 (kWh)'},
    'prod_p90': {'fr': 'P90 (kWh)', 'en': 'P90 (kWh)'},
    'prod_p95': {'fr': 'P95 (kWh)', 'en': 'P95 (kWh)'},
    'prod_p50': {'fr': 'P50 (kWh)', 'en': 'P50 (kWh)'},
    'prod_variabilite': {'fr': 'Variabilité interannuelle',
                         'en': 'Inter-annual variability'},
    'prod_quantiles_annuels': {
        'fr': "Les valeurs P50, P75 et P90 ci-dessus sont des quantiles "
              "annuels : elles décrivent la variabilité d'une année "
              "d'exploitation, pas une garantie sur la durée de vie de "
              "l'installation.",
        'en': 'The P50, P75 and P90 values above are ANNUAL quantiles: they '
              'describe the variability of one year of operation, not a '
              'guarantee over the lifetime of the installation.'},
    'prod_devis_et_simulation': {
        'fr': 'Production — devis %s et simulation de la pose (kWh/an)',
        'en': 'Yield — quote %s and layout simulation (kWh/year)'},
    'prod_devis_remis': {
        'fr': 'Production retenue par le devis %s, déjà remise au client '
              '(kWh/an)',
        'en': 'Yield used by quote %s, already given to the client '
              '(kWh/year)'},
    'prod_devis_brouillon': {
        'fr': 'Production inscrite au devis %s, encore en brouillon (kWh/an)',
        'en': 'Yield entered in quote %s, still a draft (kWh/year)'},
    # Lot 22 (réponse n° 1, 06/12) — le même mot que l'écran Résultats.
    'prod_simulee': {
        'fr': 'Production la première année (kWh/an)',
        'en': 'First-year production (kWh/year)'},
    # Rejeu 27 (ACAL2035, cas 1) — le devis ENVOYÉ d'une autre conception : les deux
    # chiffres nommés comme l'étape Résultats, et pourquoi, sans mot interne.
    'prod_de_la_conception': {
        'fr': 'Production de la conception (kWh/an)',
        'en': 'Design yield (kWh/year)'},
    'prod_devis_envoye_le': {
        'fr': 'Devis %s envoyé le %s%s (kWh/an)',
        'en': 'Quote %s sent on %s%s (kWh/year)'},
    'prod_devis_envoye': {
        'fr': 'Devis %s envoyé%s (kWh/an)',
        'en': 'Quote %s sent%s (kWh/year)'},
    # Lot 90, A58 — la production du devis reçu et d'où elle vient, quand aucun tableau ne la dit.
    'prod_devis_retenue': {
        'fr': "Production retenue par le devis %s : %s kWh par an, lue dans %s.",
        'en': 'Yield used by quote %s: %s kWh per year, read from %s.'},
    'prod_devis_retenue_egale': {
        'fr': "Production retenue par le devis %s : %s kWh par an, le même chiffre que cette étude ; lue dans %s.",
        'en': 'Yield used by quote %s: %s kWh per year, the same figure as this study; read from %s.'},
    'prod_devis_source': {
        'fr': 'La production du devis est lue dans %s.', 'en': "The quote's yield is read from %s."},
    'prod_source_etude_horaire': {'fr': 'son étude heure par heure', 'en': 'its hour-by-hour study'},
    'prod_source_etude_ci': {'fr': "son étude d'autoconsommation", 'en': 'its self-consumption study'},
    'prod_source_enregistree': {'fr': 'le chiffre enregistré avec lui', 'en': 'the figure saved with it'},
    'prod_option_sans': {'fr': ', option sans batterie', 'en': ', option without battery'},
    'prod_option_avec': {'fr': ', option avec batterie', 'en': ', option with battery'},
    'prod_devis_envoye_autre_conception': {
        'fr': "Le devis envoyé a été chiffré sur une autre conception que cette pose : il "
              "n'est pas modifié. « Réviser le devis » en crée une nouvelle version.",
        'en': 'The sent quote was priced on a different design than this layout: it is '
              'not changed. "Revise the quote" creates a new version.'},
    'prod_version_plus_recente': {
        'fr': 'Le devis envoyé n\'est pas modifié. Une version plus récente de ce devis existe déjà : %s.',
        'en': 'The sent quote is not changed. A newer version of this quote already exists: %s.'},
    # R28-3 (ACAL1956) — pourquoi la pose ne donne pas la production du devis envoyé, en mots
    # simples ; LA source de la phrase servie (``devis_envoye.raison_ecart``) et du rapport.
    'prod_raison_ecart_pose': {
        'fr': 'Pourquoi les chiffres diffèrent : le devis envoyé compte %s panneaux, votre pose en compte %s.',
        'en': 'Why the figures differ: the sent quote has %s panels, your layout has %s.'},
    'prod_raison_ecart_conception': {
        'fr': 'Pourquoi les chiffres diffèrent : le devis envoyé compte %s panneaux, la conception du '
              'lead en compte %s.',
        'en': "Why the figures differ: the sent quote has %s panels, the lead's design has %s."},
    'prod_devis_lie_autre_conception': {
        'fr': 'Écart au devis non calculé : le devis lié a été chiffré sur une autre '
              'conception que cette pose.',
        'en': 'Difference with the quote not calculated: the linked quote was priced on a '
              'different design than this layout.'},
    'prod_ecart_devis': {'fr': 'Écart simulation / devis',
                         'en': 'Simulation / quote difference'},
}

# Les douze mois, une seule fois (production, consommation, hors réseau).
for _numero, _long_fr, _long_en, _court_fr, _court_en in (
        (1, 'Janvier', 'January', 'janv.', 'Jan.'),
        (2, 'Février', 'February', 'févr.', 'Feb.'),
        (3, 'Mars', 'March', 'mars', 'Mar.'),
        (4, 'Avril', 'April', 'avr.', 'Apr.'),
        (5, 'Mai', 'May', 'mai', 'May'),
        (6, 'Juin', 'June', 'juin', 'Jun.'),
        (7, 'Juillet', 'July', 'juil.', 'Jul.'),
        (8, 'Août', 'August', 'août', 'Aug.'),
        (9, 'Septembre', 'September', 'sept.', 'Sep.'),
        (10, 'Octobre', 'October', 'oct.', 'Oct.'),
        (11, 'Novembre', 'November', 'nov.', 'Nov.'),
        (12, 'Décembre', 'December', 'déc.', 'Dec.')):
    LIBELLES['mois_%d' % _numero] = {'fr': _long_fr, 'en': _long_en}
    LIBELLES['mois_court_%d' % _numero] = {'fr': _court_fr, 'en': _court_en}

# Libellés des sections Autoconsommation et Consommation (ACAL757, ACAL832).
for _code, _fr, _en in (
        ('gen_mois', 'Mois', 'Month'),
        # Lot 22 (R62) — un fichier météo de moins de douze mois.
        ('gen_note_periode',
         'Calculé sur la seule période couverte par le fichier météo : %s '
         '(%d mois) — ces chiffres ne valent pas une année.',
         'Computed over the period covered by the weather file only: %s '
         '(%d months) — these figures are not annual.'),
        ('cons_periode', 'Consommation sur la période couverte (kWh)',
         'Consumption over the covered period (kWh)'),
        ('gen_valeur', 'Valeur', 'Value'),
        ('gen_source', 'Source', 'Source'),
        ('gen_energie', 'Énergie', 'Energy'),
        ('gen_indicateur', 'Indicateur', 'Indicator'),
        ('auto_consommation', 'Consommation (kWh)', 'Consumption (kWh)'),
        ('auto_production', 'Production (kWh)', 'Production (kWh)'),
        ('auto_autoconsomme', 'Énergie autoconsommée (kWh)',
         'Self-consumed energy (kWh)'),
        ('auto_surplus', 'Surplus (kWh)', 'Surplus (kWh)'),
        ('auto_import', 'Import réseau (kWh)', 'Grid import (kWh)'),
        ('auto_export', 'Export réseau (kWh)', 'Grid export (kWh)'),
        ('auto_production_brute', 'Production brute (kWh)',
         'Gross production (kWh)'),
        ('auto_taux_autoconsommation', "Taux d'autoconsommation",
         'Self-consumption rate'),
        ('auto_taux_couverture', 'Taux de couverture', 'Coverage rate'),
        ('auto_taux_autonomie', "Taux d'autonomie", 'Autonomy rate'),
        ('auto_groupe', 'Groupe', 'Group'),
        ('auto_packs', 'Packs', 'Packs'),
        ('auto_capacite_utile', 'Capacité utile (kWh)', 'Usable capacity (kWh)'),
        ('auto_cycles', 'Cycles par an', 'Cycles per year'),
        ('auto_restituee', 'Énergie restituée (kWh)', 'Energy returned (kWh)'),
        ('auto_dod', 'Profondeur de décharge (%)', 'Depth of discharge (%)'),
        ('auto_apres_batterie', 'Bilan établi après la batterie.',
         'Balance established after the battery.'),
        ('auto_plafond_titre', "Plafond d'injection", 'Injection cap'),
        ('auto_plafond_kw', 'Plafond (kW)', 'Cap (kW)'),
        ('auto_ecretee', 'Énergie écrêtée (kWh)', 'Clipped energy (kWh)'),
        ('auto_heures_ecretees', 'Heures écrêtées', 'Clipped hours'),
        ('auto_mois_autoconsommee', 'Autoconsommée (kWh)',
         'Self-consumed (kWh)'),
        ('auto_mois_import', 'Import (kWh)', 'Import (kWh)'),
        ('auto_mois_export', 'Export (kWh)', 'Export (kWh)'),
        ('auto_batterie_totaux', 'Totaux de la batterie', 'Battery totals'),
        ('auto_stockee', 'Énergie stockée (kWh)', 'Stored energy (kWh)'),
        ('auto_pertes', 'Pertes de la batterie (kWh)',
         'Battery losses (kWh)'),
        ('auto_motif_absent',
         'Autoconsommation %s : lancez la simulation avec une courbe de '
         'charge.',
         'Self-consumption %s: run the simulation with a load curve.'),
        ('cons_origine', 'Origine de la courbe', 'Curve origin'),
        ('cons_origine_layout', 'saisie du calepinage', 'layout entry'),
        ('cons_origine_import_intervalle', 'relevé importé',
         'imported meter data'),
        ('cons_origine_profil_mensuel', 'profil mensuel saisi',
         'monthly profile entered'),
        ('cons_origine_profil_type', "profil type d'activité",
         'typical activity profile'),
        ('cons_origine_facture_lead', 'profil de la facture',
         'profile of the bill'),
        # Relecture lot 25 B1 — les kWh DÉCLARÉS de la fiche servent (origine
        # ``facture_lead``) : LA phrase de l'écran et des avertissements
        # (``courbe_charge.CONSO_DECLAREE_SUR_LA_FICHE`` la lit ici).
        ('cons_origine_kwh_declares',
         'consommation déclarée sur la fiche du lead',
         'consumption declared on the lead record'),
        ('cons_annuelle', 'Consommation annuelle (kWh)',
         'Annual consumption (kWh)'),
        ('cons_base', 'Part base (kWh)', 'Base share (kWh)'),
        ('cons_charges', 'Part charges ajoutées (kWh)',
         'Added loads share (kWh)'),
        ('cons_aucune_charge', 'Aucune charge ajoutée.', 'No load added.'),
        ('cons_charge', 'Charge ajoutée', 'Added load'),
        ('cons_kwh_an', 'kWh par an', 'kWh per year'),
        ('cons_methode', 'Méthode', 'Method'),
        ('cons_hypotheses', 'Hypothèses', 'Assumptions')):
    LIBELLES[_code] = {'fr': _fr, 'en': _en}

# Libellés des sections Hors réseau et Pompage (ACAL833, ACAL834).
for _code, _fr, _en in (
        ('hr_defaillance', 'Défaillance annuelle (kWh)',
         'Annual shortfall (kWh)'),
        ('hr_heures', 'Heures défaillantes', 'Shortfall hours'),
        ('hr_taux', 'Taux de défaillance', 'Shortfall rate'),
        ('hr_soc', 'État de charge minimal (%)', 'Minimum state of charge (%)'),
        ('hr_pire_mois', ' (mois le plus défavorable)', ' (worst month)'),
        ('hr_defaillance_mois', 'Défaillance (kWh)', 'Shortfall (kWh)'),
        ('hr_capacite_nominale', 'Capacité nominale (kWh)',
         'Nominal capacity (kWh)'),
        ('hr_jours_autonomie', "Jours d'autonomie", 'Days of autonomy'),
        ('pmp_hmt_saisie', 'HMT saisie (m)', 'Entered TDH (m)'),
        ('pmp_debit_souhaite', 'Débit souhaité (m³/h)', 'Desired flow (m³/h)'),
        ('pmp_heures', 'Heures de pompage par jour', 'Pumping hours per day'),
        ('pmp_reservoir', 'Réservoir (m³)', 'Tank (m³)'),
        ('pmp_besoin', 'Besoin (m³/jour)', 'Demand (m³/day)'),
        ('pmp_niveau_dynamique', 'Niveau dynamique (m)', 'Dynamic level (m)'),
        ('pmp_denivele', 'Dénivelé (m)', 'Elevation difference (m)'),
        ('pmp_pertes_lineaires', 'Pertes linéaires (m)', 'Linear losses (m)'),
        ('pmp_pertes_singulieres', 'Pertes singulières (m)', 'Minor losses (m)'),
        ('pmp_pression', 'Pression de service (m)', 'Service pressure (m)'),
        ('pmp_hmt_retenue', 'HMT retenue (m)', 'Selected TDH (m)'),
        ('pmp_hmt_source', 'Source de la HMT', 'TDH source'),
        ('pmp_pompe', 'Pompe', 'Pump'),
        # D-ACAL-322 — le devis vend une autre pompe que celle du calcul.
        ('pmp_pompe_du_devis', 'Pompe du devis', 'Pump in the quote'),
        ('pmp_autre_pompe_au_devis',
         'Le devis vend la pompe « %s ». Le point de fonctionnement et les volumes de cette étude sont '
         'calculés avec la pompe « %s ».',
         'The quote sells the pump "%s". The operating point and the volumes in this study are '
         'calculated with the pump "%s".'),
        ('pmp_pompe_kw', 'Puissance de la pompe (kW)', 'Pump power (kW)'),
        ('pmp_point_debit', 'Point de fonctionnement : débit (m³/h)',
         'Operating point: flow (m³/h)'),
        ('pmp_point_hmt', 'Point de fonctionnement : HMT (m)',
         'Operating point: TDH (m)'),
        ('pmp_variateur', 'Variateur', 'Drive'),
        # Lot 69 — un point de fonctionnement au-dessus du débit souhaité, une couverture au-dessus de 100 % : ce
        # que cela veut dire (règle de choix de ``core/pompage/selection.py::selection_pompe``).
        ('pmp_point_au_dessus',
         'La pompe retenue est la plus petite pompe compatible dont la courbe atteint au moins le débit '
         'souhaité à cette HMT : à cette hauteur, elle débite davantage, c’est son point de fonctionnement.',
         'The selected pump is the smallest compatible pump whose curve reaches at least the '
         'desired flow at this head: at this head it delivers more, which is its operating point.'),
        ('pmp_couverture_au_dessus',
         'Une couverture au-dessus de 100 % veut dire que le volume calculé du mois dépasse le besoin déclaré.',
         "A coverage above 100% means the month's calculated volume exceeds the declared demand."),
        ('pmp_volumes_absents', 'Volumes mensuels : non calculés.',
         'Monthly volumes: not calculated.'),
        ('pmp_volumes_non_calcules', 'Volumes mensuels : non calculés — %s.',
         'Monthly volumes: not calculated — %s.'),
        ('pmp_volume', 'Volume (m³)', 'Volume (m³)'),
        ('pmp_couverture', 'Couverture du besoin (%)', 'Demand coverage (%)'),
        ('pmp_source_irradiation', "Source d'irradiation : %s.",
         'Irradiation source: %s.'),
        # Lot 22 (reprise restes) — la source d'irradiation EN MOTS, jamais le
        # code servi (``pvgis_live``, ``pvgis_ville:<ville>``,
        # ``pvgis_ville_proche:<ville>~<n>km``) ; mêmes mots que l'écran
        # (PompagePanel.jsx::sourceIrradiation).
        ('pmp_src_pvgis', 'PVGIS', 'PVGIS'),
        ('pmp_src_pvgis_live', 'PVGIS, calculée au point du site',
         'PVGIS, computed at the site location'),
        ('pmp_src_pvgis_ville', 'PVGIS, table de la ville du site',
         "PVGIS, table for the site's town"),
        ('pmp_src_pvgis_ville_proche_km',
         'PVGIS, ville de référence la plus proche (à %s km)',
         'PVGIS, nearest reference town (%s km away)'),
        ('pmp_src_pvgis_ville_proche',
         'PVGIS, ville de référence la plus proche',
         'PVGIS, nearest reference town'),
        ('pmp_autonomie', 'Autonomie (jours)', 'Autonomy (days)'),
        ('pmp_dimensionnement', 'Dimensionnement du %s.', 'Sizing of %s.')):
    LIBELLES[_code] = {'fr': _fr, 'en': _en}

# Libellés des sections Ombrage et Note de validation (CALX302, ACAL475).
for _code, _fr, _en in (
        ('omb_pan', 'Pan', 'Roof plane'),
        ('omb_acces', 'Accès solaire moyen (%)', 'Average solar access (%)'),
        ('omb_titre_electrique', 'Ombrage électrique des chaînes',
         'Electrical shading of the strings'),
        ('omb_non_calcule', 'non calculé : %s', 'not calculated: %s'),
        ('omb_bornes_non_publiees',
         'bornes par pan non publiées : l’ombrage électrique n’est pas '
         'détaillé pour un toit à plusieurs pans.',
         'per-plane bounds not published: electrical shading is not '
         'detailed for a roof with several planes.'),
        ('omb_bornes',
         'Borne basse (retenue) : %s %% de perte de chaîne ; borne haute : '
         '%s %% ; écart des deux excédents : %s points ; granularité « %s ». '
         'Seuil de dérivation : %s (source : %s). %s',
         'Lower bound (retained): %s %% string loss; upper bound: %s %%; '
         'difference between the two excesses: %s points; granularity '
         '"%s". Derivation threshold: %s (source: %s). %s'),
        ('omb_non_releve', 'non relevé', 'not surveyed'),
        ('omb_ciel_horizon',
         '%s — inclut l’horizon, non appliqué (l’horizon a son propre poste)',
         '%s — includes the horizon, not applied (the horizon has its own '
         'loss item)'),
        ('omb_direct_lue', 'lue : %d hauteurs × %d azimuts',
         'read: %d heights × %d azimuths'),
        ('omb_direct_illisible', 'illisible — la matrice 12 × 24 sert',
         'unreadable — the 12 × 24 matrix is used'),
        ('omb_direct_absente', 'absente — la matrice 12 × 24 sert',
         'absent — the 12 × 24 matrix is used'),
        ('omb_titre_diffus', 'Ombrage du diffus et du direct par pan',
         'Diffuse and direct shading per roof plane'),
        ('omb_facteur_ciel', 'Facteur de vue du ciel', 'Sky view factor'),
        ('omb_table_directe', 'Table d’ombrage direct',
         'Direct shading table'),
        ('omb_aucun_acces',
         'Aucun accès solaire par module mesuré : ni accès solaire moyen, ni '
         'TOF, ni TSRF ne sont publiés pour ce toit.',
         'No solar access measured per module: neither average solar access, '
         'TOF nor TSRF is published for this roof.'),
        ('omb_titre_matrice', 'Matrice d’ombrage horaire (12 mois × 24 h)',
         'Hourly shading matrix (12 months × 24 h)'),
        ('omb_matrice_absente',
         'Matrice d’ombrage horaire (12 × 24) non disponible : aucune ombre '
         'n’a été tracée sur ce toit, ou la matrice enregistrée est '
         'incomplète.',
         'Hourly shading matrix (12 × 24) not available: no shadow was drawn '
         'on this roof, or the saved matrix is incomplete.'),
        ('omb_titre_carte', 'Carte de chaleur (déposée depuis l’atelier)',
         'Heat map (uploaded from the workshop)'),
        ('val_methode',
         'Méthode : la production de notre chaîne (%s) est rejouée sur des '
         'sites marocains et comparée aux réponses PVGIS enregistrées '
         '(PVcalc) et à pvlib ; mesure du %s.',
         'Method: the output of our calculation chain (%s) is replayed on '
         'Moroccan sites and compared with the recorded PVGIS answers '
         '(PVcalc) and with pvlib; measured on %s.'),
        ('val_site', 'Site', 'Site'),
        ('val_ecart_pvcalc', 'Écart annuel contre PVcalc (%)',
         'Annual difference vs PVcalc (%)'),
        ('val_ecart_pvlib', 'Écart annuel contre pvlib (%)',
         'Annual difference vs pvlib (%)'),
        ('val_total_moteur', 'Total de notre calcul (kWh)', 'Our calculation total (kWh)'),
        ('val_ecart_mensuel', 'Écart mensuel contre PVcalc (%)',
         'Monthly difference vs PVcalc (%)'),
        ('val_informatif',
         "Ces écarts sont informatifs : ils mesurent la distance entre notre "
         "chaîne de calcul et un outil de référence sur des sites types, ils "
         "ne garantissent pas la production d'une installation donnée. "
         "Aucune validation indépendante n'est revendiquée.",
         'These differences are informative: they measure the distance '
         'between our calculation chain and a reference tool on typical '
         'sites, they do not guarantee the output of a given installation. '
         'No independent validation is claimed.'),
        ('val_non_calcule', 'non calculé — lancez la simulation',
         'not calculated — run the simulation'),
        ('val_sans_motif', 'écart non calculé (aucun motif servi)',
         'difference not calculated (no reason served)'),
        ('val_cette_etude', 'Cette étude : %s.', 'This study: %s.'),
        ('val_tolerance_absente', 'tolérance non saisie',
         'tolerance not entered'),
        ('val_tolerance', 'tolérance %s %% (source : %s)',
         'tolerance %s %% (source: %s)'),
        ('val_ligne_etude', 'Cette étude : écart de %s %% contre PVcalc, %s.',
         'This study: difference of %s %% vs PVcalc, %s.')):
    LIBELLES[_code] = {'fr': _fr, 'en': _en}

# ACAL380 — l'annexe « hypothèses, sources et omissions » : ses titres, ses
# en-têtes et ses libellés fixes suivent la langue du rapport (le français
# est IDENTIQUE à ce qui s'imprimait avant).
for _code, _fr, _en in (
        ('hyp_employees', 'Hypothèses employées', 'Assumptions used'),
        ('hyp_coefficients_norme', 'Coefficients de la norme électrique',
         'Electrical standard coefficients'),
        ('hyp_non_calcule', 'Non calculé', 'Not calculated'),
        ('hyp_grandeur', 'Grandeur', 'Quantity'),
        ('hyp_unite', 'Unité', 'Unit'),
        ('hyp_date_saisie', 'Date de saisie', 'Entry date'),
        ('hyp_motif', 'Motif', 'Reason'),
        ('hyp_coefficient', 'Coefficient', 'Coefficient'),
        ('hyp_reference', 'Référence', 'Reference'),
        ('hyp_aucune', 'aucune', 'none'),
        ('hyp_une_donnee', 'une donnée', 'a data item'),
        ('hyp_source_non_renseignee', 'source non renseignée',
         'source not provided'),
        ('hyp_source_societe', 'saisi par la société',
         'entered by the company'),
        ('hyp_source_noyau', 'jeu du moteur (calcul électrique)',
         'default value of the electrical calculation'),
        ('hyp_sans_norme',
         "aucune norme électrique applicable : aucun coefficient de section "
         "ni de chute n'a été employé",
         'no applicable electrical standard: no section or voltage-drop '
         'coefficient was used'),
        ('hyp_coefficient_inconnu', 'Coefficient de la norme',
         'Standard coefficient'),
        ('hyp_coef_chute_dc_cible_pct', 'Chute de tension DC visée (%)',
         'Target DC voltage drop (%)'),
        ('hyp_coef_chute_dc_max_pct', 'Chute de tension DC maximale (%)',
         'Maximum DC voltage drop (%)'),
        ('hyp_coef_chute_ac_cible_pct', 'Chute de tension AC visée (%)',
         'Target AC voltage drop (%)'),
        ('hyp_coef_chute_ac_max_pct', 'Chute de tension AC maximale (%)',
         'Maximum AC voltage drop (%)'),
        ('hyp_coef_coeff_isc_dimensionnement',
         'Coefficient de courant de court-circuit pour dimensionner les '
         'câbles DC',
         'Short-circuit current coefficient for sizing the DC cables'),
        ('hyp_coef_section_min_dc_mm2', 'Section minimale des câbles DC (mm²)',
         'Minimum DC cable cross-section (mm²)'),
        ('photos_sans_photo',
         'Aucune photo du site déposée pour ce calepinage.',
         'No site photo uploaded for this layout.'),
        ('photos_image_indisponible', 'Image indisponible.',
         'Image unavailable.'),
        ('photos_defaut', 'photo', 'photo'),
        ('hyp_src_pvgis', 'PVGIS', 'PVGIS'),
        ('hyp_src_fichier', 'fichier météo déposé', 'uploaded weather file'),
        ('hyp_src_fiche', 'fiche produit', 'product datasheet'),
        ('hyp_src_mesure', 'mesure', 'measurement'),
        ('hyp_src_hypothese', 'hypothèse société', 'company assumption'),
        ('hyp_src_saisie', 'saisie société', 'company input'),
        ('hyp_src_trace', 'tracé', 'drawn layout'),
        ('hyp_src_texte', 'page publiée', 'published page'),
        ('hyp_src_societe', 'réglage société', 'company setting'),
        ('hyp_src_document', 'document du calepinage', 'layout document'),
        ('hyp_src_materiel', 'matériel du calepinage', 'layout equipment')):
    LIBELLES[_code] = {'fr': _fr, 'en': _en}


class LibelleInconnu(KeyError):
    """Un code sans libellé : un défaut de CODE, jamais un blanc imprimé."""


def langue_servie(langue):
    """``langue`` si elle est servie par le module, sinon la langue de repli."""
    return langue if langue in LANGUES_SERVIES else LANGUE_DE_REPLI


def libelle(code, langue='fr'):
    """Le libellé de ``code`` dans la langue SERVIE (``ar`` → français)."""
    try:
        entree = LIBELLES[code]
    except KeyError:
        raise LibelleInconnu(
            "Libellé de document inconnu : « %s » — ajoutez-le à la table "
            "des libellés de document, en français ET en anglais." % code
        ) from None
    return entree[langue_servie(langue)]


#: L93K-1834-4 — les phrases FIXES servies par le moteur que la synthèse du rapport reprend, en anglais : les contrôles
#: électriques, ceux de l'écran, l'absence d'écart avec PVGIS, l'autoconsommation. Un test les compare à leur source.
TEXTES_SERVIS = {
    "Voc à froid sous la tension maximale admissible de l'onduleur":
        "Cold-weather Voc below the inverter's maximum input voltage",
    'Vmp à froid dans le haut de la plage MPPT': 'Cold-weather Vmp below the top of the MPPT range',
    'Vmp à chaud au-dessus du bas de la plage MPPT': 'Hot-weather Vmp above the bottom of the MPPT range',
    "Vmp à chaud au-dessus de la tension de démarrage de l'onduleur": 'Hot-weather Vmp above inverter start-up voltage',
    'Courant par entrée MPPT sous le courant admissible': 'Current per MPPT input below the allowed current',
    'Ratio DC/AC face à la borne du devis ou de la société': 'DC/AC ratio against the quote or company limit',
    'Courant des panneaux face à l’entrée de l’onduleur': 'Panel current against the inverter input',
    'Tension des chaînes par grand froid': 'String voltage in very cold weather',
    'Tension des chaînes par forte chaleur': 'String voltage in very hot weather',
    'Tension de démarrage de l’onduleur': 'Inverter start-up voltage',
    'Une seule orientation par entrée': 'A single orientation per input',
    'Chutes de tension des câbles': 'Cable voltage drops',
    'Terre et protections': 'Earthing and protection',
    "Aucune simulation lancée : aucun écart n'a été mesuré contre PVcalc.":
        'No simulation run: no difference was measured against PVcalc.',
    "Écart non mesuré : la série météo a été déposée, PVGIS n'a pas calculé la même installation.":
        'Difference not measured: the weather series was uploaded, PVGIS did not compute the same installation.',
    "Écart non mesuré : l'installation compte plusieurs orientations, PVcalc n'en décrit qu'une.":
        'Difference not measured: the installation has several orientations, PVcalc describes only one.',
    'Écart non mesuré : le délai de la simulation était atteint avant la réponse de PVcalc.':
        'Difference not measured: the simulation time limit was reached before PVcalc replied.',
    "Écart non mesuré : PVcalc n'a pas répondu, ou une donnée de la demande manque.":
        'Difference not measured: PVcalc did not reply, or an input is missing.',
    "L'autoconsommation n'est pas calculée : saisissez la consommation, ou relancez la simulation si elle l'est déjà.":
        'Self-consumption is not calculated: enter the consumption, or run the simulation again if already entered.',
}


def texte_servi(texte, langue='fr'):
    """La phrase FIXE servie par le moteur, dans la langue du document ; une phrase inconnue est rendue telle."""
    if langue_servie(langue) != 'en':
        return texte
    return TEXTES_SERVIS.get(texte, texte)


#: Le genre et le nombre des libellés dont une valeur peut s'imprimer « non
#: calculé » : ``m`` masculin, ``mp`` masculin pluriel, ``fp`` féminin pluriel.
#: Un libellé absent d'ici est féminin singulier (« non calculée »).
_ACCORD_NON_CALCULE = {
    'syn_modules': 'mp', 'syn_onduleurs': 'mp', 'syn_specifique': 'm',
    'syn_pr': 'm', 'syn_pertes': 'fp', 'syn_controles': 'mp',
    'syn_ecart': 'm', 'syn_debit': 'm', 'syn_volume_jour': 'm',
    'syn_volume': 'm',
    'auto_taux_autoconsommation': 'm', 'auto_taux_couverture': 'm',
    'auto_taux_autonomie': 'm', 'auto_surplus': 'm', 'auto_import': 'm',
    'auto_export': 'm', 'auto_mois_import': 'm', 'auto_mois_export': 'm',
    'auto_plafond_kw': 'm', 'auto_heures_ecretees': 'fp',
    'auto_groupe': 'm', 'auto_packs': 'mp', 'auto_cycles': 'mp',
    'auto_pertes': 'fp',
}
_FORME_NON_CALCULE = {'m': 'syn_non_calcule', 'mp': 'syn_non_calcules',
                      'fp': 'syn_non_calculees'}


def non_calcule(code=None, langue='fr'):
    """« non calculé » accordé avec le libellé ``code`` de la ligne ou de la
    colonne où la valeur manque ; sans ``code``, le féminin singulier."""
    return libelle(_FORME_NON_CALCULE.get(_ACCORD_NON_CALCULE.get(code),
                                          'syn_non_calculee'), langue)


def _mention_de_repli(resolution):
    """La phrase du pied quand la langue demandée n'est pas servie, ou ``''``.

    Elle est écrite dans la langue SERVIE (le français) : c'est celle que le
    lecteur a sous les yeux.
    """
    if not resolution or not resolution.get('repli'):
        return ''
    demandee = resolution.get('demandee') or ''
    nom = _NOM_LANGUE_DEMANDEE.get(demandee, demandee)
    return ('Document demandé en %s : servi en français — la version en %s '
            "n'est pas encore produite par ce module." % (nom, nom))


def _client_du_calepinage(calepinage):
    """Le client du calepinage, LU par le sélecteur du CRM (borné société)."""
    client_id = getattr(calepinage, 'client_id', None)
    company = getattr(calepinage, 'company', None)
    if not client_id or company is None:
        return None
    from apps.crm.selectors import get_company_client

    return get_company_client(company, client_id)


def resolution_langue(calepinage=None, langue_explicite=None):
    """``{langue, demandee, repli, mention}`` — la langue d'une pièce, DITE.

    ``demandee`` est celle que rend ``resolve_langue_sortie`` (langue
    explicite, préférence du client, repli société, français) ; ``langue`` est
    celle que le module SERT ; ``repli`` est vrai quand elles diffèrent, et
    ``mention`` porte alors la phrase du pied.
    """
    from apps.parametres.i18n_resolver import resolve_langue_sortie

    explicite = str(langue_explicite or '').strip().lower() or None
    demandee = resolve_langue_sortie(
        langue_explicite=explicite,
        client=_client_du_calepinage(calepinage),
        company=getattr(calepinage, 'company', None))
    langue = langue_servie(demandee)
    resolution = {'langue': langue, 'demandee': demandee,
                  'repli': langue != demandee}
    resolution['mention'] = _mention_de_repli(resolution)
    return resolution


def langue_du_document(calepinage, langue_explicite=None):
    """La langue SERVIE d'un document du calepinage (``fr`` ou ``en``)."""
    return resolution_langue(calepinage, langue_explicite)['langue']


def libelles_de_garde(langue):
    """La table de libellés de la page de garde (``page_de_garde_html``)."""
    return {
        'titre_defaut': libelle('garde_titre_defaut', langue),
        'societe': libelle('garde_societe', langue),
        'projet': libelle('garde_projet', langue),
        'client': libelle('garde_client', langue),
        'adresse': libelle('garde_adresse', langue),
        'ville': libelle('garde_ville', langue),
        'produit_le': libelle('garde_produit_le', langue),
        'non_renseigne': libelle('non_renseigne', langue),
    }
