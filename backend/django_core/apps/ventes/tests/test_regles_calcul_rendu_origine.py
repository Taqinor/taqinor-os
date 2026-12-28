"""Décision fondateur 08/10/2026 — « nouveaux rendus seulement » : PREUVE
qu'un devis aux règles d'origine (``Devis.regles_calcul = 1``) est rendu
EXACTEMENT comme avant les correctifs moteur de #898 (AMOT8…AMOT59, AMOT70).

Golden ``golden/regles_calcul_origine.json`` : sha256 du dict masqué de
``build_quote_data`` rendu par le code du merge-base ``02700c0fb`` (AVANT
#898) pour 18 fixtures × 9 jeux d'options (les 13 fixtures SPL160 + TVA 0 %,
onduleur réseau + batterie, étude saisie, variante d'un devis signé,
échéancier à deux tranches, remise 2,5 % ; options dont ``variante_option``).
Ce test rend les MÊMES fixtures avec ``regles_calcul = 1`` sur le code
courant et compare. Seules quatre clés sont retirées des deux côtés : trois
ajouts sans chiffre (``entreprise.capital_social`` / ``forme_juridique``,
APDF21 ; le libellé ``agr_base_besoin_agronomique``, AMOT44) et le drapeau
``regles_calcul_origine`` lui-même.

Temps figé, réseau coupé (PVGIS hors-ligne), transaction annulée par cas —
même harnais que SPL160. Un futur correctif de chiffres qui change ce
golden n'est PAS passé par ``domain.regles_calcul.calcul_corrige``.
"""
import datetime
import decimal
import hashlib
import json
import re
import uuid
from decimal import Decimal
from pathlib import Path
from unittest import mock

from django.db import transaction
from django.test import SimpleTestCase, TestCase, tag
from freezegun import freeze_time

from apps.ventes.models import Devis, LigneDevis, ShareLink
from apps.ventes.quote_engine import i18n_labels
from apps.ventes.tests._quote_engine_common import (
    DEUX_OPTIONS, make_client, make_company, make_devis, make_produit,
    make_user,
)

INSTANT = '2026-10-01T10:00:00+01:00'
CLES_IDS = {
    'id', 'pk', 'uuid', 'token', 'jeton', 'share_token', 'payment_token',
    'created_at', 'updated_at', 'date_creation', 'date_modification',
    'produit', 'produit_id', 'client', 'client_id', 'devis', 'devis_id',
    'lead', 'lead_id', 'ligne_id', 'company', 'company_id', 'user',
    'user_id', 'created_by', 'updated_by', '_company_id'}
_RE_UUID = re.compile(
    r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}')


def normaliser(obj):
    if isinstance(obj, dict):
        return {str(k): ('<id>' if str(k) in CLES_IDS and v is not None
                         else normaliser(v)) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [normaliser(v) for v in obj]
    if isinstance(obj, (datetime.datetime, datetime.date, datetime.time)):
        return '<date>'
    if isinstance(obj, uuid.UUID):
        return '<uuid>'
    if isinstance(obj, decimal.Decimal):
        return str(obj)
    if isinstance(obj, str) and _RE_UUID.search(obj):
        return _RE_UUID.sub('<uuid>', obj)
    return obj


LIGNES_DEUX = [
    ('Panneau Canadien Solar 710W', '14', '1272.73', '10'),
    ('Onduleur réseau Huawei 10kW Triphasé', '1', '16666.67', '20'),
    ('Onduleur hybride Deye 10kW Triphasé', '1', '23333.33', '20'),
    ('Batterie Dyness 10 kWh', '1', '25000', '20'),
    ('Installation', '1', '4000', '20'),
]
LIGNES_SANS = [
    ('Panneau Canadien Solar 710W', '10', '1272.73', '10'),
    ('Onduleur réseau Huawei 8kW', '1', '14000', '20'),
    ('Installation', '1', '3000', '20'),
]
LIGNES_AVEC = [
    ('Panneau Canadien Solar 710W', '10', '1272.73', '10'),
    ('Onduleur hybride Deye 8kW', '1', '21000', '20'),
    ('Batterie Dyness 10 kWh', '1', '25000', '20'),
]
# AMOT8 : onduleur réseau + batterie sans hybride.
LIGNES_RESEAU_BATTERIE = [
    ('Panneau Canadien Solar 710W', '10', '1272.73', '10'),
    ('Onduleur réseau Huawei 8kW', '1', '14000', '20'),
    ('Batterie Dyness 10 kWh', '1', '25000', '20'),
]
ETUDE_INDUSTRIEL = {
    'kwc': 49.7, 'production_annuelle': 79520, 'conso_annuelle': 120000,
    'taux_autoconso': 92, 'taux_couverture': 61,
    'economies_annuelles': 98000, 'payback': 3.4, 'prix_kwc': 6100,
    'prod_mensuelle': [6627] * 12, 'conso_mensuelle': [10000] * 12,
}
LIGNES_CI = [
    ('Onduleur réseau Huawei 50kW Triphasé', '1', '60000', '20'),
    ('Panneau mono 550W', '100', '1100', '20'),
]
LIGNES_AGRICOLE = [
    ('Pompe immergée OSP 30/8 10 CV', '1', '18000', '20'),
    ('Variateur VEICHI 7,5 kW', '1', '9000', '20'),
    ('Panneau mono 550W', '20', '1100', '20'),
]
ETUDE_AGRICOLE = {
    'pompe_cv': '10', 'pompe_kw': 7.5, 'type_pompe': 'immergee',
    'alim': 'tri', 'hmt_m': '60', 'debit_hmt_m3h': 30,
    'heures_pompage': 7, 'm3_jour': 210, 'champ_kwc': 10.65,
}
OPTIONS = {
    'defaut': {},
    'onepage': {'pdf_mode': 'onepage'},
    'include_etude': {'include_etude': True},
    'include_annexe_technique': {'include_annexe_technique': True},
    'include_calepinage': {'include_calepinage': True,
                           '_embed_roof_render': True,
                           '_embed_calepinage_planche': True},
    'devis_final_mensuel': {'devis_final': True, 'show_monthly': True},
    'langue_en': {'langue_sortie': 'en'},
    'langue_ar': {'langue_sortie': 'ar'},
    'variante_sans': {'variante_option': 'sans'},
}


def _lignes_variantees(devis, company, lignes):
    for desig, qte, pu, taux, variante in lignes:
        LigneDevis.objects.create(
            devis=devis,
            produit=make_produit(company, desig,
                                 f'{devis.reference[-6:]}-{desig[:8]}-{variante}',
                                 pu),
            designation=desig, quantite=Decimal(qte),
            prix_unitaire=Decimal(pu), remise=Decimal('0'),
            taux_tva=Decimal(taux), variante=variante)


GOLDEN = Path(__file__).resolve().parent / 'golden' / 'regles_calcul_origine.json'
#: Clés sans chiffre ajoutées après le merge-base, retirées des deux côtés.
#: Lane APDF (APDF8/9/10/46, 10/10/2026) — 86 libellés de gabarit traduits
#: (préfixes res_/op_/lg_/cgv_/tva_ + clauses_particulieres, aucun n'existait
#: avant) : des TEXTES de ``libelles_document``, jamais un chiffre.
_LIBELLES_APDF = tuple(
    ('libelles_document', cle) for cle in i18n_labels.LIBELLES
    if cle.startswith(('res_', 'op_', 'lg_', 'cgv_', 'tva_'))
    or cle == 'clauses_particulieres')
#: AGQ (audit agricole du 23/10/2026) — libellés du document agricole ajoutés
#: après le merge-base (options du kit, étapes suivantes, unités, notes,
#: annexe) : des TEXTES de ``libelles_document``, jamais un chiffre.
_CLES_AGQ = frozenset((
    'agr_schema_distance_champ_coffret',
    # AGQ3 (D-AGQ-2) — mois de conception, plus bas, mois sous tolérance.
    'agr_heures_equivalentes_mois', 'agr_hero_mois_conception',
    'agr_au_plus_bas', 'agr_mois_sous_tolerance', 'agr_mois_couverture',
    # AMOT110 — même phrase, besoin agronomique plein.
    'agr_mois_couverture_agro',
    # AGQ12 — en-tête de la table des hypothèses de l'annexe.
    'agr_annexe_hyp_libelle', 'agr_annexe_hyp_valeur', 'agr_annexe_hyp_source',
    # AGQ38 — notes client issues des alertes du noyau.
    'agr_notes_titre', 'agr_note_ratio_champ_pompe', 'agr_note_variateur_suivant',
    'agr_note_site_inconnu', 'agr_note_irradiation_repli', 'agr_note_rendement_pompe',
    'agr_note_rendement_variateur', 'agr_note_plafond_forage',
    # AGQ31 — annexe FDA complétée.
    'agr_annexe_site_titre', 'agr_annexe_site', 'agr_annexe_cultures',
    'agr_annexe_besoin_livre_mois',
    'agr_annexe_besoin_debit_souhaite',
    # AGQ48 / AGQ50 (24/10) — mots du fermier reformulés et ligne SAV : des
    # TEXTES du catalogue, jamais un chiffre.
    'agr_charges_solaires', 'agr_remplacement', 'agr_indexation', 'agr_sav_delai',
    'agr_annexe_besoin_declare', 'agr_annexe_besoin_fao56', 'agr_annexe_irradiation_pvgis',
    'agr_annexe_irradiation_repli', 'agr_annexe_hmt_saisie', 'agr_annexe_ligne_besoin',
    'agr_annexe_ligne_livre', 'agr_annexe_ligne_couverture', 'agr_annexe_dimensionnement_titre',
    'agr_annexe_calage', 'agr_annexe_chaines', 'agr_annexe_chaines_non_verifiees',
    'agr_annexe_point', 'agr_annexe_debits_explique', 'agr_annexe_garanties', 'agr_annexe_cartouche',
    'agr_acompte_apres_fda', 'agr_au_dela_de_n_ans',
    'agr_controle_forage_depasse', 'agr_controle_forage_ok',
    'agr_cout_eau_solaire', 'agr_declares_par_vous_le',
    'agr_estimation_fao56', 'agr_etapes_suivantes',
    'agr_formule_m3_solaire', 'agr_gar_court_production',
    'agr_gar_court_produit', 'agr_heures_equivalentes', 'agr_mad_par_m3',
    'agr_mois_irrigation_phrase', 'agr_mois_sans_besoin',
    'agr_non_inclus_cable_dc', 'agr_non_inclus_installation',
    'agr_non_inclus_pompe', 'agr_non_inclus_structure',
    'agr_non_inclus_variateur', 'agr_option_afficheur_variateur',
    'agr_option_antivol', 'agr_option_bassin', 'agr_option_cable_descente',
    'agr_option_clapet', 'agr_option_cloture',
    'agr_option_colonne_refoulement', 'agr_option_compteur_eau',
    'agr_option_entretien_pompage', 'agr_option_mention_compteur_eau',
    'agr_option_protection_dc', 'agr_option_sonde_niveau',
    'agr_option_tuyauterie', 'agr_prix_sur_devis', 'agr_schema_ligne_eau',
    'agr_schema_ligne_energie', 'agr_selon_fiche_fournisseur', 'unite_cv',
    'unite_ha', 'unite_kwc', 'unite_m', 'unite_m3h', 'unite_m3j',
))
_LIBELLES_AGQ = tuple(('libelles_document', cle) for cle in i18n_labels.LIBELLES
                      if cle in _CLES_AGQ)
CLES_HORS_RENDU_ORIGINE = (
    # RPDF (27-28/10/2026) — libellés du PDF résidentiel (module
    # ``i18n_labels_residentiel``, préfixe ``rpdf_``) : des TEXTES du
    # catalogue servis à chaque devis, jamais un chiffre.
    *(('libelles_document', cle) for cle in i18n_labels.LIBELLES
      if cle.startswith('rpdf_')),
    ('entreprise', 'capital_social'), ('entreprise', 'forme_juridique'),
    ('regles_calcul_origine',),
    # D-ENF-ARRONDI-PDF (30/10/2026) — drapeau de GABARIT du niveau 6, posé
    # sur tout devis avant ce niveau (donc ici) ; aucun chiffre : l'arrondi
    # d'un devis aux règles d'origine reste ``round`` d'hier.
    ('regles_arrondi_historique',),
    # AGNR52 (01/11/2026) — drapeau de GABARIT du niveau 8, posé sur tout devis
    # avant ce niveau : son échéancier s'imprime comme hier (aucun chiffre).
    ('regles_echeancier_historique',),
    # AMOT115/AMOT116 (01/11/2026) — drapeau de GABARIT du niveau 9 (phrase
    # « non chiffré » et carte d'option TTC d'hier) : aucun chiffre.
    ('regles_ecarts_0111_historique',),
    # ERR-CADV83-COUVERTURES (03/11/2026) — drapeau de GABARIT du niveau 11 (la
    # pastille de validité reçue, sans la réserve) : aucun chiffre.
    ('regles_validite_historique',),
    # AMOT123/AMOT126 (04/11/2026) — drapeau de GABARIT du niveau 12 (carte
    # d'option C&I et une-page d'hier) : aucun chiffre.
    ('regles_0411_historique',),
    # D-SENS-1 (19/11/2026) — drapeau de GABARIT du niveau 14 (retour des
    # scénarios de sensibilité à l'entier servi d'hier) : aucun chiffre.
    ('regles_sensibilites_historique',),
    # D-ACAL-102 / D-ACAL-111 à 114 (25/11/2026) — drapeaux de RENDU du cas
    # ouvert (nouveaux rendus : un brouillon jamais envoyé les porte) et la
    # phrase approuvée sous la facture recalculée : des textes, aucun chiffre.
    ('phrases_profil_ouvertes',), ('phrases_pdf_2511',), ('echeancier_option_signee',),
    # Lot 8 (D-AMOT-9/10, D-ACAL-167, 26/11/2026) — drapeau de RENDU du cas ouvert et
    # libellé de la puce CGV : des textes ; l'économie unique (un chiffre) exige les
    # règles COURANTES, jamais posée sur ces devis au niveau 1.
    ('phrases_pdf_2611',), ('libelles_document', 'cgv_tarifs_bareme_national'),
    # SCHEL-B4 (26/11/2026) — drapeau de RENDU du cas ouvert de l'annexe : le
    # schéma électrique (nouveaux rendus seulement), un texte de dessin, aucun
    # chiffre de devis. Posé seulement quand l'annexe est demandée.
    ('schema_electrique_annexe',),
    # Fondateur 03/12/2026 — drapeau de RENDU du cas ouvert (la visite avant la
    # signature dans « Prochaines étapes ») et son sous-titre : des textes,
    # aucun chiffre ; un brouillon jamais envoyé les porte.
    ('visite_avant_signature',), ('libelles_document', 'res_visite_gratuite'),
    # R104-15 (23/12/2026) — drapeau de RENDU du cas ouvert (page « Étude » sans donnée
    # saisie, séparateur des nombres) : aucun chiffre.
    ('etude_saisie_requise',),
    # R104-14 — drapeau de RENDU du cas FERMÉ (accepté ou signé avant : sa page « Bon pour accord »), aucun chiffre.
    ('page_accord_d_avant',),
    # Lecteurs aval (lot 10) — drapeau de RENDU du cas ouvert : la classe d'une
    # ligne lue sur son rôle rangé ; un brouillon jamais envoyé le porte, aucun
    # chiffre (lignes sans rôle rangé : mots-clés d'hier). D-ACAL-194 : tout devis
    # non signé électroniquement avant la date le porte ; le test ci-dessous le vérifie.
    ('classe_par_role',),
    # ACAL1217 reprise (lot 11 ; coupure retirée par D-ACAL-181, 05/12/2026) — drapeau de RENDU :
    # une-page ou agricole à étude vide, tout devis (téléphone formaté, adresse sans ville
    # répétée), aucun chiffre.
    ('pdf_lot10_neuf',),
    ('libelles_document', 'res_facture_recalculee_tranches'),
    ('libelles_document', 'agr_base_besoin_agronomique'),
    # Libellé « suite » des CGV tronquées, ajouté au catalogue sans chiffre.
    ('libelles_document', 'ci_cgv_suite'),
    # Groupe ACI (AMOT80/82/83/84, 23/10/2026) — libellés du catalogue sans
    # chiffre : 22 ajoutés (ci_*, op_reserve_visite, op_unite_ans), 1 retiré
    # (lg_prix_onee_hausse, D-ACI-10=a) et 2 reformulés (ci_confirmer_etude_ci,
    # ci_etape_installation_s). Le catalogue entier est servi à CHAQUE devis :
    # ces clés sont retirées des deux côtés et le golden a été repris au code
    # d'origine (origin/main 07c1b78c9) avec ce masque — HEAD et origin/main
    # rendent les 162 cas à l'identique hors ces libellés (vérifié par dump).
    *(('libelles_document', cle) for cle in (
        'ci_dossier_raccordement', 'ci_ind_lcoe_non_actualise',
        'ci_ind_motif_invest', 'ci_ind_sens_motif_sans_charge',
        'ci_invest_non_chiffre', 'ci_invest_non_chiffre_1',
        'ci_invest_non_chiffre_n', 'ci_non_chiffre_sans_motif',
        'ci_reserve_profil', 'ci_reserve_puissance', 'ci_reserve_site_mt',
        'ci_reserve_surface', 'ci_reserve_tension', 'ci_retour_estime_base',
        'ci_src_economie', 'ci_src_horizon', 'ci_src_methode',
        'ci_src_onduleur', 'ci_src_production', 'ci_suivi_production_inclus',
        'op_reserve_visite', 'op_unite_ans', 'lg_prix_onee_hausse',
        'ci_confirmer_etude_ci', 'ci_etape_installation_s',
        # AMOT116 (01/11/2026) — motif « non chiffré » nommé (contrat, horaires).
        'ci_motif_argent_contrat', 'ci_motif_argent_horaires',
        # AMOT85 (rejeu humain) — « à compléter après la visite ».
        'ci_invest_apres_visite_1', 'ci_invest_apres_visite_n',
        # AMOT86-94 (lane document C&I, 24/10/2026) — libellés AJOUTÉS au
        # catalogue, sans chiffre ; aucun libellé existant n'est reformulé
        # (les nouveaux mots vivent sous de nouvelles clés) : le golden
        # d'origine reste valable avec ce masque, sans recapture.
        'ci_invest_hv', 'ci_invest_ht_hv', 'ci_invest_ttc_hv',
        'ci_a_chiffrer_apres_visite', 'ci_postes_hors_total',
        'ci_retour_prix_complet', 'ci_role_cable_dc', 'ci_role_cable_ac',
        'ci_role_structure_ci', 'ci_role_coffret_dc', 'ci_role_coffret_ac',
        'ci_role_protection_ac', 'ci_role_onduleur_string_tri',
        'ci_role_onduleur_string_mono',
        # AMOT88 — vocabulaire client (nouvelles clés, anciennes intactes).
        'ci_part_conso_couverte',
        'ci_a_chiffrer_hors_total', 'ci_ind_sous_titre_client',
        'ci_ind_conso_prod_titre', 'ci_ind_source_kwh_declares',
        'ci_ind_facture_non_communiquee_client', 'ci_ind_prix_ferme',
        'ci_ind_lead_client', 'ci_ind_delai_retour',
        'ci_hypotheses_estimation', 'ci_ind_methode_tri_client',
        'ci_ind_revente_hors_flux', 'ci_ind_motif_bt_client',
        'ci_ind_motif_invest_client', 'ci_src_reglage_societe',
        # AMOT89 — surplus chiffré (règle 82-21).
        'ci_surplus_non_valorise', 'ci_surplus_bt', 'ci_surplus_sans_revente',
        'ci_surplus_injecte_kwh', 'ci_surplus_reste',
        # AMOT90 — l'énergie mois par mois.
        'ci_gr_titre', 'ci_gr_consommation', 'ci_gr_autoconsommee',
        'ci_gr_surplus', 'ci_gr_note', 'ci_ind_energie_titre',
        # AMOT91 — tableau « Hypothèses de l'estimation ».
        'ci_h_prix_kwh', 'ci_h_valorisation', 'ci_h_base_production',
        'ci_h_base_calepinage', 'ci_h_base_pvgis', 'ci_h_plein_sud',
        'ci_h_azimut', 'ci_h_dimensionnement', 'ci_h_regle_taille',
        'ci_h_om', 'ci_h_om_deduite', 'ci_h_om_non_deduite',
        # AMOT92 — la couverture est le projet du client.
        'ci_kicker_autoconso_commerciale', 'ci_titre_projet',
        'ci_votre_interlocuteur', 'ci_prochaines_etapes',
        'ci_etape_suivante_visite', 'ci_etape_suivante_validation',
        'ci_etape_suivante_pose', 'ci_proposition_en_ligne',
        # AMOT93 — « Votre installation en bref ».
        'ci_inst_titre', 'ci_inst_modules', 'ci_inst_wc', 'ci_inst_kwc_total',
        'ci_inst_onduleurs', 'ci_inst_kw_ac', 'ci_inst_pose',
        'ci_inst_surface', 'ci_pose_toiture_inclinee', 'ci_pose_bac_acier',
        'ci_pose_toit_plat_leste', 'ci_pose_toit_plat_fixe',
        'ci_pose_ombriere', 'ci_pose_sol',
        # AMOT94 — tableau des 25 ans.
        'ci_fx_annee', 'ci_fx_production', 'ci_fx_economie', 'ci_fx_om',
        'ci_fx_remplacement', 'ci_fx_flux',
        # AMOT84 (lane l3-doc2) — textes servis sous un code stable.
        'ci_code_indexation_constante', 'ci_code_degradation_nrel_2012',
        'ci_code_methode_horaire_poste',
        # AMOT95-101 (lane amot-doc, 24/10/2026) — libellés AJOUTÉS, sans
        # chiffre ; aucun libellé existant reformulé ni retiré.
        'ci_tva_declaree_ht', 'ci_tva_non_declaree', 'ci_tva_inconnue',
        'ci_fx_entretien', 'ci_entretien_minimum', 'ci_entretien_non_chiffre',
        'ci_sens_central', 'ci_sens_scenario', 'ci_sens_cumul',
        'ci_sens_prudent', 'ci_tarif_sur_demande', 'ci_co2_evite',
        'ci_co2_facteur',
        # AMOT99 (fin, 24/10/2026) — source de la dégradation et méthode
        # d'autoconsommation : libellés AJOUTÉS, aucun existant reformulé.
        'ci_code_degradation_fiche_module',
        'ci_code_degradation_fiche_sans_annee1',
        'ci_code_degradation_defaut_fiche_muette',
        'ci_ind_h_degradation_annee1', 'ci_h_methode_autoconso',
        'ci_h_methode_8760', 'ci_h_methode_journees',
        # D-BATCYC-1 (19/11/2026, niveau 13) — « Durée de vie de la batterie » :
        # trois libellés AJOUTÉS au catalogue, sans chiffre, aucun existant reformulé.
        'ci_h_duree_batterie', 'ci_h_duree_batterie_aucun',
        'ci_h_duree_batterie_cycles')),
    # AMOT96 — clé AJOUTÉE au bloc ``economie_ci`` : jamais un chiffre sur un
    # devis aux règles d'origine (entretien jamais déduit).
    ('economie_ci', 'entretien'),
    *_LIBELLES_APDF, *_LIBELLES_AGQ)
_RE_NOMBRE = re.compile(r'\d+(?:[.,]\d+)?')


def _note_tva_d_origine(build, devis, opts, data):
    """APDF10 — un document en/ar porte sa note de TVA TRADUITE ; le golden,
    lui, a été pris quand elle restait en français. ``tva_note`` EXISTAIT
    déjà : la retirer d'un seul côté ne peut pas égaler le golden (seules
    des clés NOUVELLES se retirent ainsi). On compare donc la note française
    du MÊME devis rendu sans langue, après avoir exigé que la traduction
    porte exactement les mêmes nombres (taux) — aucun chiffre ne change."""
    if data.get('langue_sortie') in (None, 'fr'):
        return data
    fr = build(devis, {k: v for k, v in opts.items() if k != 'langue_sortie'})
    if _RE_NOMBRE.findall(data.get('tva_note') or '') != _RE_NOMBRE.findall(
            fr.get('tva_note') or ''):
        return data  # nombres différents : l'écart reste visible
    return dict(data, tva_note=fr.get('tva_note'))


def _empreinte(test, devis, data):
    """Même masque que le golden (ids, dates, jetons, pk en chemin), puis
    sha256 sans les clés hors rendu d'origine."""
    jetons = list(ShareLink.objects.filter(devis=devis)
                  .values_list('token', flat=True))
    texte = json.dumps(normaliser(data), sort_keys=True, default=str,
                       ensure_ascii=False, indent=1)
    for j in jetons:
        if j:
            texte = texte.replace(str(j), '<jeton>')
    pks = {devis.pk, devis.client_id, test.company.pk, test.user.pk}
    pks |= set(devis.lignes.values_list('pk', flat=True))
    pks |= set(devis.lignes.exclude(produit=None)
               .values_list('produit_id', flat=True))
    for pk in sorted(pks, reverse=True):
        texte = re.sub(r'(?<![0-9])/%d(?=[/._?#"])' % pk, '/<pk>', texte)
    d = json.loads(texte)
    for chemin in CLES_HORS_RENDU_ORIGINE:
        cible = d
        for k in chemin[:-1]:
            cible = cible.get(k) if isinstance(cible, dict) else None
        if isinstance(cible, dict):
            cible.pop(chemin[-1], None)
    return hashlib.sha256(json.dumps(d, sort_keys=True, ensure_ascii=False)
                          .encode('utf-8')).hexdigest()


class RenduReglesOrigineTests(TestCase):
    def setUp(self):
        self.freezer = freeze_time(INSTANT)
        self.freezer.start()
        self.addCleanup(self.freezer.stop)
        coupure = mock.patch('urllib.request.urlopen',
                             side_effect=OSError('hors réseau'))
        coupure.start()
        self.addCleanup(coupure.stop)
        self.company = make_company('diag-origine', 'Diag Origine SARL')
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)

    def _d(self, ref, lignes, **kw):
        etude = kw.pop('etude_params', None)
        devis = make_devis(self.company, self.user, self.client_obj, lignes,
                           remise_globale=kw.pop('remise_globale', '0'),
                           reference=ref, etude_params=etude)
        kw['regles_calcul'] = 1  # devis envoyé avant les correctifs
        if kw:
            Devis.objects.filter(pk=devis.pk).update(**kw)
            devis.refresh_from_db()
        return devis

    def _fixtures(self):
        fx = {}
        fx['residentiel_deux_options'] = self._d(
            'DEV-DIAG-001', LIGNES_DEUX, etude_params=dict(DEUX_OPTIONS))
        fx['mono_sans'] = self._d('DEV-DIAG-002', LIGNES_SANS)
        fx['mono_avec'] = self._d('DEV-DIAG-003', LIGNES_AVEC)
        var = self._d('DEV-DIAG-004', [], etude_params=dict(DEUX_OPTIONS))
        _lignes_variantees(var, self.company, [
            ('Panneau Canadien Solar 710W', '6', '1272.73', '10', 'sans'),
            ('Panneau Canadien Solar 710W', '8', '1272.73', '10', 'avec'),
            ('Onduleur réseau Huawei 5kW', '1', '9000', '20', 'sans'),
            ('Onduleur hybride Deye 6kW', '1', '15000', '20', 'avec'),
            ('Batterie Dyness 5 kWh', '1', '14000', '20', 'avec'),
        ])
        fx['variantes_divergentes'] = var
        div = self._d('DEV-DIAG-005', [])
        _lignes_variantees(div, self.company, [
            ('Panneau Canadien Solar 710W', '6', '1272.73', '10', 'sans'),
            ('Panneau Canadien Solar 710W', '8', '1272.73', '10', 'avec'),
            ('Onduleur réseau Huawei 5kW', '1', '9000', '20', ''),
        ])
        fx['panneaux_divergents_sans_deux_options'] = div
        fx['industriel_etude'] = self._d(
            'DEV-DIAG-006', LIGNES_CI, etude_params=dict(ETUDE_INDUSTRIEL),
            mode_installation='industriel')
        fx['commercial'] = self._d('DEV-DIAG-007', LIGNES_CI, etude_params={},
                                   mode_installation='commercial')
        fx['agricole'] = self._d('DEV-DIAG-008', LIGNES_AGRICOLE,
                                 etude_params=dict(ETUDE_AGRICOLE),
                                 mode_installation='agricole')
        fx['multivillas_x3'] = self._d(
            'DEV-DIAG-009', LIGNES_SANS, etude_params={'nombre_proprietes': 3})
        fx['accepte_signe'] = self._d(
            'DEV-DIAG-010', LIGNES_DEUX, etude_params=dict(DEUX_OPTIONS),
            statut='accepte', accepte_par_nom='Karim Alaoui',
            option_acceptee='avec_batterie')
        sec = self._d('DEV-DIAG-011', LIGNES_SANS)
        LigneDevis.objects.create(devis=sec, type_ligne='section',
                                  designation='Lot toiture', quantite=0,
                                  prix_unitaire=Decimal('0'), ordre=0)
        LigneDevis.objects.create(devis=sec, type_ligne='note',
                                  designation='Pose sous 3 semaines.',
                                  quantite=0, prix_unitaire=Decimal('0'),
                                  ordre=99)
        LigneDevis.objects.create(
            devis=sec, produit=make_produit(self.company, 'Monitoring 5 ans',
                                            'DIAG-OPT', '1500'),
            designation='Monitoring 5 ans', quantite=Decimal('1'),
            prix_unitaire=Decimal('1500'), remise=Decimal('0'),
            optionnelle=True)
        fx['sections_notes_optionnelles'] = sec
        fx['remise_globale'] = self._d('DEV-DIAG-012', LIGNES_SANS,
                                       remise_globale='2.5')
        fx['tva_mixte'] = self._d('DEV-DIAG-013', [
            ('Panneau Canadien Solar 710W', '10', '1272.73', '10'),
            ('Onduleur réseau Huawei 8kW', '1', '14000', '20'),
        ])
        # Cas ciblés des correctifs « nouveaux rendus seulement ».
        fx['tva_zero'] = self._d('DEV-DIAG-014', LIGNES_SANS,
                                 taux_tva=Decimal('0'))
        fx['reseau_batterie'] = self._d('DEV-DIAG-015',
                                        LIGNES_RESEAU_BATTERIE)
        fx['etude_saisie'] = self._d(
            'DEV-DIAG-016', LIGNES_DEUX, etude_params=dict(
                DEUX_OPTIONS, production_annuelle=14500,
                economies_annuelles=9800))
        fx['variante_signee'] = self._d(
            'DEV-DIAG-017', [], etude_params=dict(DEUX_OPTIONS),
            statut='accepte', accepte_par_nom='Karim Alaoui',
            option_acceptee='avec_batterie')
        _lignes_variantees(fx['variante_signee'], self.company, [
            ('Panneau Canadien Solar 710W', '8', '1272.73', '10', ''),
            ('Onduleur réseau Huawei 5kW', '1', '9000', '20', 'sans'),
            ('Onduleur hybride Deye 6kW', '1', '15000', '20', 'avec'),
            ('Batterie Dyness 5 kWh', '1', '14000', '20', 'avec'),
        ])
        fx['echeancier_deux_tranches'] = self._d(
            'DEV-DIAG-018', LIGNES_SANS, echeancier=[
                {'libelle': 'Acompte', 'type': 'pourcentage',
                 'pct_or_montant': 45},
                {'libelle': 'Solde', 'type': 'pourcentage',
                 'pct_or_montant': 55}])
        return fx

    def test_arrondi_moitie_haut_aux_seuls_nouveaux_rendus(self):
        """D-ENF-ARRONDI-PDF — un devis envoyé au niveau 5 pose le drapeau
        ``regles_arrondi_historique`` (son arrondi reste ``round``) ; un devis
        au niveau 6 ne porte aucune clé et arrondit moitié vers le haut."""
        from apps.ventes.coherence.contexte import rendu_sans_reseau
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine.montants import (
            arrondi_affichage, poser_regles_origine)
        self.addCleanup(poser_regles_origine, False)
        devis = self._d('DEV-DIAG-ARR', LIGNES_SANS)
        for niveau, historique, attendu in ((5, True, 12), (6, False, 13)):
            with self.subTest(niveau=niveau):
                Devis.objects.filter(pk=devis.pk).update(regles_calcul=niveau)
                frais = Devis.objects.get(pk=devis.pk)
                with rendu_sans_reseau():
                    data = build_quote_data(frais, {})
                self.assertEqual(bool(data.get('regles_arrondi_historique')), historique)
                self.assertEqual(arrondi_affichage(12.5), attendu)

    def test_devis_envoye_rendu_comme_avant_les_correctifs(self):
        from apps.ventes.coherence.contexte import rendu_sans_reseau
        from apps.ventes.quote_engine.builder import build_quote_data
        golden = json.loads(GOLDEN.read_text(encoding='utf-8'))['cas']
        from apps.ventes.models import DevisSignature
        from apps.ventes.quote_engine.lignes_classement import _drapeau_classe_par_role
        ecarts, envoyes_non_reclasses, envoyes, sans_economie = [], [], [], []
        for nom_fx, devis in self._fixtures().items():
            for nom_opt, opts in OPTIONS.items():
                cle = f'{nom_fx}__{nom_opt}'
                with transaction.atomic():
                    frais = Devis.objects.get(pk=devis.pk)
                    self.assertEqual(frais.regles_calcul, 1)
                    with rendu_sans_reseau():
                        data = _note_tva_d_origine(
                            build_quote_data, frais, opts,
                            build_quote_data(frais, dict(opts)))
                    # ACAL1220 (D-AGNR-6, D-ACAL-181) — seul écart voulu : le une-page résidentiel
                    # sans consommation connue omet l'économie estimée. Le drapeau est retiré ici et
                    # ses porteurs sont comptés plus bas : tout le reste est égal au golden.
                    if data.pop('une_page_sans_economie', False):
                        sans_economie.append(cle)
                    if _empreinte(self, frais, data) != golden.get(cle):
                        ecarts.append(cle)
                    # D-ACAL-194 (05/12/2026) — coupure ``classe_par_role`` retirée : un
                    # devis sorti du brouillon (créé le 01/10, avant la date) NON signé
                    # électroniquement porte la clé ; signé avant la date, jamais (plus bas).
                    # ``pdf_lot10_neuf`` n'est plus exclu : D-ACAL-181 (05/12/2026) retire sa
                    # coupure, un devis envoyé à étude vide (une-page ou agricole) la reçoit.
                    if frais.statut != 'brouillon':
                        envoyes.append(frais)
                        if 'classe_par_role' not in data:
                            envoyes_non_reclasses.append(cle)
                    transaction.set_rollback(True)
        self.assertTrue(envoyes)
        self.assertEqual(envoyes_non_reclasses, [])
        for frais in envoyes:
            frais.signature = DevisSignature()  # signé électroniquement avant la date
            self.assertEqual(_drapeau_classe_par_role(frais), {})
        self.assertEqual(len(golden), 18 * len(OPTIONS))
        self.assertEqual(len(sans_economie), 13, sans_economie)
        self.assertTrue(all(c.endswith('__onepage') for c in sans_economie), sans_economie)
        self.assertNotIn('variante_signee__onepage', sans_economie)  # accepté avant : rien ne change
        self.assertEqual(ecarts, [], 'devis aux règles d\'origine rendu '
                                     'autrement qu\'avant #898 : %s' % ecarts)

    def test_bascule_15_un_devis_envoye_rend_a_l_identique(self):
        """Bascule 15 (lot 12) — un devis ENVOYÉ au niveau 14 (avant et après
        la coupure du 28/11) et un devis envoyé aux règles d'origine rendent,
        par ``build_quote_data``, EXACTEMENT le même dict quand le niveau
        courant passe de 14 à 15 : le client garde ce qu'il a reçu."""
        from apps.ventes.coherence.contexte import rendu_sans_reseau
        from apps.ventes.domain import regles_calcul as RC
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine.montants import poser_regles_origine
        self.addCleanup(poser_regles_origine, False)
        fx = self._fixtures()
        utc = datetime.timezone.utc
        envois = (
            (RC.REGLES_SENSIBILITES_1911, datetime.datetime(2026, 11, 30, 10, tzinfo=utc)),
            (RC.REGLES_SENSIBILITES_1911, datetime.datetime(2026, 11, 20, 10, tzinfo=utc)),
            (RC.REGLES_ORIGINE, datetime.datetime(2026, 11, 20, 10, tzinfo=utc)),
        )
        noms = ('residentiel_deux_options', 'mono_sans', 'mono_avec', 'etude_saisie',
                'industriel_etude', 'commercial', 'agricole')
        ecarts = []
        with freeze_time('2026-12-03T10:00:00+01:00'):
            for niveau, envoi in envois:
                for nom in noms:
                    Devis.objects.filter(pk=fx[nom].pk).update(
                        statut='envoye', date_envoi=envoi, regles_calcul=niveau)
                    for nom_opt, opts in OPTIONS.items():
                        rendus = []
                        for courant in (RC.REGLES_SENSIBILITES_1911, RC.REGLES_POSE_REELLE_2111):
                            with mock.patch.object(RC, 'REGLES_COURANTES', courant):
                                frais = Devis.objects.get(pk=fx[nom].pk)
                                with rendu_sans_reseau():
                                    data = build_quote_data(frais, dict(opts))
                            rendus.append(json.dumps(normaliser(data), sort_keys=True,
                                                     default=str, ensure_ascii=False))
                        if rendus[0] != rendus[1]:
                            ecarts.append(f'{nom}__{nom_opt}@{niveau}/{envoi:%d%m}')
        self.assertEqual(ecarts, [], 'devis envoyé rendu autrement après la '
                                     'bascule 15 : %s' % ecarts)

    def test_nouveau_rendu_prend_les_correctifs(self):
        """Test-du-test : aux règles CORRIGÉES (2), les cas ciblés des
        correctifs (TVA 0 % AMOT11, réseau + batterie AMOT8, étude saisie
        AMOT15) ne rendent PLUS le dict d'avant #898."""
        from apps.ventes.coherence.contexte import rendu_sans_reseau
        from apps.ventes.quote_engine.builder import build_quote_data
        golden = json.loads(GOLDEN.read_text(encoding='utf-8'))['cas']
        fixtures = self._fixtures()
        for nom_fx in ('tva_zero', 'reseau_batterie', 'etude_saisie'):
            with transaction.atomic():
                Devis.objects.filter(pk=fixtures[nom_fx].pk).update(
                    regles_calcul=2)
                frais = Devis.objects.get(pk=fixtures[nom_fx].pk)
                with rendu_sans_reseau():
                    data = build_quote_data(frais, {})
                self.assertNotEqual(_empreinte(self, frais, data),
                                    golden[f'{nom_fx}__defaut'], nom_fx)
                transaction.set_rollback(True)


class SchemaElectriqueNouveauxRendusTests(SimpleTestCase):
    """SCHEL-B4 — l'annexe PV46 au schéma électrique. D-ACAL-194 (05/12/2026) :
    coupure retirée, seul un devis envoyé avant la coupure ET signé
    électroniquement avant le retrait garde l'annexe signée ; le niveau courant
    ne bouge pas ; le drapeau n'existe que dans le cas ouvert ET l'annexe."""

    def _devis(self, statut='envoye', envoi=None, creation=None, regles=1, signe=False):
        from types import SimpleNamespace
        return SimpleNamespace(statut=statut, date_envoi=envoi, signature=object() if signe else None,
                               date_creation=creation, regles_calcul=regles,
                               mode_installation='residentiel')

    def test_coupure_et_niveau_courant(self):
        from apps.ventes.domain import regles_calcul as rc
        self.assertEqual(rc.COUPURE_SCHEMA_ELECTRIQUE, (2026, 11, 27))
        self.assertEqual(rc.REGLES_COURANTES, rc.REGLES_POSE_REELLE_2111)  # bascule 15 (lot 12)

    def test_ouvert_a_tout_devis_sauf_signe_electroniquement_avant(self):
        from apps.ventes.domain.regles_calcul import schema_electrique_ouvert
        jour = datetime.datetime(2026, 11, 27, 9, 0)
        veille = datetime.datetime(2026, 11, 26, 18, 0)
        self.assertTrue(schema_electrique_ouvert(None))
        self.assertTrue(schema_electrique_ouvert(self._devis(statut='brouillon')))
        self.assertTrue(schema_electrique_ouvert(self._devis(envoi=jour)))
        # D-ACAL-194 : envoyé / accepté avant la date, non signé électroniquement : ouvert.
        self.assertTrue(schema_electrique_ouvert(self._devis(envoi=veille)))
        self.assertTrue(schema_electrique_ouvert(self._devis(statut='accepte', creation=veille)))
        # Signé électroniquement avant le retrait : l'annexe qu'il a signée.
        self.assertFalse(schema_electrique_ouvert(self._devis(envoi=veille, signe=True)))
        self.assertFalse(schema_electrique_ouvert(
            self._devis(statut='accepte', creation=veille, signe=True)))
        self.assertTrue(schema_electrique_ouvert(self._devis(envoi=jour, signe=True)))

    def test_02_12_ats_et_compteur_srm_ouverts_le_jour_meme_de_la_decision(self):
        """Fondateur 02/12/2026 — l'ATS et « Compteur SRM » : brouillon et envoi
        DU JOUR de la décision ouverts (les deux devis envoyés ce jour-là au
        client qui l'a soulevée) ; niveau courant inchangé. D-ACAL-194 : envoyé
        la veille non signé ouvert ; signé électroniquement avant le retrait fermé."""
        from apps.ventes.domain import regles_calcul as rc
        self.assertEqual(rc.COUPURE_SCHEMA_ATS_SRM, (2026, 12, 2))
        self.assertEqual(rc.REGLES_COURANTES, rc.REGLES_POSE_REELLE_2111)  # bascule 15 (lot 12)
        jour = datetime.datetime(2026, 12, 2, 8, 30)
        veille = datetime.datetime(2026, 12, 1, 18, 0)
        self.assertTrue(rc.schema_ats_srm_ouvert(None))
        self.assertTrue(rc.schema_ats_srm_ouvert(self._devis(statut='brouillon')))
        self.assertTrue(rc.schema_ats_srm_ouvert(self._devis(envoi=jour)))
        self.assertTrue(rc.schema_ats_srm_ouvert(self._devis(envoi=veille, regles=15)))
        self.assertTrue(rc.schema_ats_srm_ouvert(self._devis(envoi=veille)))
        self.assertTrue(rc.schema_ats_srm_ouvert(self._devis(statut='accepte', creation=veille)))
        self.assertFalse(rc.schema_ats_srm_ouvert(self._devis(envoi=veille, signe=True)))
        self.assertFalse(rc.schema_ats_srm_ouvert(
            self._devis(statut='accepte', creation=veille, signe=True)))
        self.assertTrue(rc.schema_ats_srm_ouvert(self._devis(envoi=jour, signe=True)))

    def test_retrait_du_schema_a_l_instant_reel_du_deploiement(self):
        """Fondateur 06/12/2026 (lot 22, réponse n° 2) — #4 et #7 sont retirées à
        l'instant RÉEL où leur code commence à servir (``selectors_deploiement``),
        pas au lot 20 ni à une date écrite d'avance : un devis envoyé avant la
        coupure du schéma et signé électroniquement ENTRE le retrait du lot 20 et
        cet instant garde l'ancien schéma qu'il a signé. L'instant est POSÉ par le
        test (doublure du sélecteur) : rien ne dépend de l'heure réelle."""
        from types import SimpleNamespace

        from apps.ventes.domain import regles_calcul as rc
        # Envoyé la veille de la PREMIÈRE coupure du schéma (#4, 27/11) : avant #4 et #7.
        veille_schema = datetime.datetime(2026, 11, 26, 18, 0)
        instant = datetime.datetime(2026, 12, 7, 10, 0, tzinfo=datetime.timezone.utc)

        def signe_le(quand):
            return SimpleNamespace(statut='accepte', date_envoi=veille_schema, date_creation=veille_schema,
                                   regles_calcul=1, mode_installation='residentiel',
                                   signature=SimpleNamespace(signed_at=quand))
        entre_les_deux = rc.RETRAIT_COUPURES_LE + datetime.timedelta(days=1)
        self.assertLess(entre_les_deux, instant)
        lu = 'apps.ventes.selectors_deploiement.instant_retrait_coupures'
        for predicat, coupure in ((rc.schema_electrique_ouvert, rc.COUPURE_SCHEMA_ELECTRIQUE),
                                  (rc.schema_ats_srm_ouvert, rc.COUPURE_SCHEMA_ATS_SRM)):
            with self.subTest(predicat=predicat.__name__):
                # L'ancienne règle datée fermait ce devis : seule la signature peut le rouvrir.
                self.assertFalse(rc._ouvert_aux_nouveaux_rendus(
                    signe_le(entre_les_deux), rc.REGLES_POSE_REELLE_2111, coupure))
                with mock.patch(lu, return_value=instant):
                    self.assertFalse(predicat(signe_le(entre_les_deux)))
                    self.assertFalse(predicat(signe_le(instant - datetime.timedelta(seconds=1))))
                    self.assertTrue(predicat(signe_le(instant)))
                    self.assertTrue(predicat(signe_le(instant + datetime.timedelta(days=3))))
                    # Un horodatage naïf est lu à l'heure de Casablanca : UTC+0 depuis le 20/09/2026
                    # (décret 2.26.530, tzdata épinglée, requirements.txt), donc 10:00 naïf = l'instant.
                    self.assertEqual(rc.FUSEAU_SIGNATURE.utcoffset(datetime.datetime(2026, 12, 7, 10, 0)),
                                     datetime.timedelta(0))
                    self.assertTrue(predicat(signe_le(datetime.datetime(2026, 12, 7, 10, 0))))
                    self.assertFalse(predicat(signe_le(datetime.datetime(2026, 12, 7, 9, 59))))
                # Code du retrait pas encore en service : pas encore retiré, toute signature datée est antérieure.
                with mock.patch(lu, return_value=None):
                    self.assertFalse(predicat(signe_le(instant + datetime.timedelta(days=3))))
                # Sans signature datée, l'instant n'est jamais lu (aucune requête) : D-ACAL-181.
                with mock.patch(lu, side_effect=AssertionError('instant lu sans signature datée')) as lecture:
                    self.assertTrue(predicat(SimpleNamespace(statut='accepte', date_envoi=veille_schema,
                                                             regles_calcul=1, signature=None)))
                    self.assertFalse(predicat(signe_le(None)))
                    self.assertTrue(predicat(None))
                lecture.assert_not_called()

    def test_signe_avant_retrait_reel_predicat_public_du_moteur_pdf(self):
        """Lot 22 — le prédicat PUBLIC que lit le moteur PDF (critique 0612,
        n° 10 : plus d'import du nom privé) : devis accepté signé avant l'instant
        réel, ou instant pas encore posé ; jamais un devis non accepté."""
        from types import SimpleNamespace

        from apps.ventes.domain import regles_calcul as rc
        instant = datetime.datetime(2026, 12, 7, 10, 0, tzinfo=datetime.timezone.utc)
        lu = 'apps.ventes.selectors_deploiement.instant_retrait_coupures'

        def devis(statut, quand):
            return SimpleNamespace(statut=statut, signature=SimpleNamespace(signed_at=quand))
        with mock.patch(lu, return_value=instant):
            self.assertTrue(rc.signe_avant_retrait_reel(devis('accepte', instant - datetime.timedelta(seconds=1))))
            self.assertFalse(rc.signe_avant_retrait_reel(devis('accepte', instant)))
            self.assertFalse(rc.signe_avant_retrait_reel(SimpleNamespace(statut='accepte', signature=None)))
        with mock.patch(lu, return_value=None):
            self.assertTrue(rc.signe_avant_retrait_reel(devis('accepte', instant)))
        with mock.patch(lu, side_effect=AssertionError('instant lu pour un devis non accepté')):
            self.assertFalse(rc.signe_avant_retrait_reel(devis('envoye', instant)))

    def test_drapeau_seulement_dans_le_cas_ouvert_et_avec_l_annexe(self):
        from apps.ventes.domain.regles_calcul import (
            drapeaux_nouveaux_rendus, drapeaux_schema_electrique)
        ouvert = self._devis(statut='brouillon')
        ferme = self._devis(envoi=datetime.datetime(2026, 11, 20, 9, 0), signe=True)
        self.assertEqual(drapeaux_schema_electrique(self._devis(envoi=datetime.datetime(2026, 11, 20, 9, 0))),
                         {'schema_electrique_annexe': True})
        self.assertEqual(drapeaux_schema_electrique(ouvert),
                         {'schema_electrique_annexe': True})
        self.assertEqual(drapeaux_schema_electrique(ferme), {})
        self.assertNotIn('schema_electrique_annexe', drapeaux_nouveaux_rendus(ouvert))
        self.assertIn('schema_electrique_annexe',
                      drapeaux_nouveaux_rendus(ouvert, annexe=True))
        self.assertNotIn('schema_electrique_annexe',
                         drapeaux_nouveaux_rendus(ferme, annexe=True))

    def test_r104_15_page_etude_sans_saisie_un_envoye_avant_garde_la_sienne(self):
        from types import SimpleNamespace

        from apps.ventes import selectors_deploiement
        from apps.ventes.domain import regles_calcul as RC

        self.assertIn(selectors_deploiement.CLE_ETUDE_SANS_SAISIE, selectors_deploiement.CLES_MISE_EN_SERVICE)
        envoi = datetime.datetime(2026, 12, 20, 10, tzinfo=datetime.timezone.utc)
        avant, apres = envoi - datetime.timedelta(days=1), envoi + datetime.timedelta(days=1)
        page = {'include_etude': True, 'etude': {'production_annuelle': 9609}}
        ouvert = {'etude_saisie_requise': True}

        def devis(statut, date_envoi=None, mode='residentiel'):
            return SimpleNamespace(statut=statut, date_envoi=date_envoi, date_creation=avant, mode_installation=mode)
        with mock.patch.object(RC, 'instant_etude_sans_saisie', return_value=None):
            for neuf in (None, devis('brouillon'), devis('brouillon', mode='')):
                self.assertEqual(RC.drapeau_etude_sans_saisie(neuf, page), ouvert)
            self.assertEqual(RC.drapeau_etude_sans_saisie(devis('brouillon', mode='industriel'), page), {})
            self.assertEqual(RC.drapeau_etude_sans_saisie(devis('brouillon'), dict(page, include_etude=False)), {})
        for statut in ('envoye', 'accepte'):
            for instant, attendu in ((None, {}), (apres, {}), (avant, ouvert)):
                with self.subTest(statut=statut, instant=instant), \
                        mock.patch.object(RC, 'instant_etude_sans_saisie', return_value=instant):
                    self.assertEqual(RC.drapeau_etude_sans_saisie(devis(statut, envoi), page), attendu)

    def test_r104_14_page_accord_seul_un_accepte_avant_garde_la_sienne(self):
        from types import SimpleNamespace

        from apps.ventes.domain import regles_calcul as RC

        service = datetime.datetime(2026, 12, 24, 10, tzinfo=datetime.timezone.utc)
        garde = {'page_accord_d_avant': True}

        def devis(statut, accepte_le=None):
            return SimpleNamespace(statut=statut, date_acceptation=accepte_le, pk=None)
        cas = ((None, service, {}), (devis('brouillon'), service, {}), (devis('envoye'), service, {}),
               (devis('accepte', datetime.date(2026, 12, 20)), service, garde),
               (devis('accepte'), service, garde),  # acceptation sans date : donnée ancienne
               (devis('accepte', datetime.date(2026, 12, 26)), service, {}),  # a lu la page neuve
               (devis('accepte', datetime.date(2026, 12, 26)), None, garde))  # pas encore en service
        for objet, instant, attendu in cas:
            with self.subTest(devis=objet, instant=instant), \
                    mock.patch.object(RC, 'instant_etude_sans_saisie', return_value=instant), \
                    mock.patch.object(RC, '_signe_electroniquement_avant_retrait', return_value=False):
                self.assertEqual(RC.drapeau_page_accord_d_avant(objet), attendu)

    def test_lot93_la_planche_plus_large_que_la_page_est_ramenee_a_la_colonne(self):
        """K1 (fiche ACAL2060) — 876 points de dessin pour une page de 595 : toute l'annexe était élargie et coupée.
        Un devis signé avant le retrait garde sa planche, octet pour octet."""
        from apps.ventes.quote_engine import artefacts_rendu
        large = '<svg viewBox="0 0 1168 600" width="1168" height="600"><g/></svg>'
        opts = {'include_calepinage': False, 'include_annexe_technique': True}
        ouvert = self._devis(statut='brouillon')
        signe = self._devis(envoi=datetime.datetime(2026, 11, 20, 9, 0), signe=True)
        for devis, attendu in ((ouvert, '<svg viewBox="0 0 1168 600" width="680" height="349"><g/></svg>'),
                               (signe, large)):
            devis.electrical_design, devis.roof_image = {'materiel': {'nb_modules': 1}}, None
            data = {}
            with mock.patch.object(artefacts_rendu, '_sld_svg', return_value=large), \
                    mock.patch.object(artefacts_rendu, '_schema_electrique', return_value={}):
                artefacts_rendu.ajouter_artefacts_rendu(data, devis, opts, {}, False, [])
            self.assertEqual(data['sld_svg'], attendu)

    def test_l_annexe_d_un_devis_signe_avant_garde_la_planche_d_hier(self):
        from apps.ventes.quote_engine import artefacts_rendu
        ferme = self._devis(envoi=datetime.datetime(2026, 11, 20, 9, 0), signe=True)
        ferme.electrical_design = {'materiel': {'nb_modules': 1}}
        ferme.roof_image = None
        data = {}
        opts = {'include_calepinage': False, 'include_annexe_technique': True}
        with mock.patch.object(artefacts_rendu, '_sld_svg', return_value='<svg>hier</svg>'), \
                mock.patch.object(artefacts_rendu, '_schema_electrique',
                                  return_value={'sld_svg': '<svg>neuf</svg>'}) as neuf:
            artefacts_rendu.ajouter_artefacts_rendu(data, ferme, opts, {}, False, [])
        self.assertEqual(data['sld_svg'], '<svg>hier</svg>')
        self.assertNotIn('schema_electrique_annexe', data)
        neuf.assert_not_called()
        # Brouillon, et (D-ACAL-194) envoyé avant la date sans signature électronique : le neuf.
        for ouvert in (self._devis(statut='brouillon'),
                       self._devis(envoi=datetime.datetime(2026, 11, 20, 9, 0))):
            ouvert.electrical_design, ouvert.roof_image = ferme.electrical_design, None
            data = {}
            with mock.patch.object(artefacts_rendu, '_sld_svg', return_value='<svg>hier</svg>'), \
                    mock.patch.object(artefacts_rendu, '_schema_electrique',
                                      return_value={'sld_svg': '<svg>neuf</svg>'}):
                artefacts_rendu.ajouter_artefacts_rendu(data, ouvert, opts, {}, False, [])
            self.assertEqual(data['sld_svg'], '<svg>neuf</svg>')
            self.assertTrue(data['schema_electrique_annexe'])

    def test_annexe_avant_et_apres_la_pose_de_l_instant_reel(self):
        """ACAL2060 — l'annexe rendue d'un devis envoyé non signé et d'un devis signé
        électroniquement APRÈS ``RETRAIT_COUPURES_LE`` mais avant l'instant réel :
        instant non posé ⇒ rendu d'aujourd'hui inchangé (non signé neuf, signé
        ancien) ; instant posé ⇒ le non signé garde le neuf, le signé avant garde
        l'ancien dessin à l'octet, un signé à partir de l'instant prend le neuf.
        Mutant : une date écrite dans le code au lieu de l'instant lu ⇒ rouge."""
        from types import SimpleNamespace

        from apps.ventes.domain import regles_calcul as rc
        from apps.ventes.quote_engine import artefacts_rendu
        envoi = datetime.datetime(2026, 11, 20, 9, 0)
        instant = rc.RETRAIT_COUPURES_LE + datetime.timedelta(days=3)

        def devis(signe_le=None, statut='envoye'):
            d = self._devis(statut=statut, envoi=envoi)
            d.signature = SimpleNamespace(signed_at=signe_le) if signe_le else None
            d.electrical_design, d.roof_image = {'materiel': {'nb_modules': 1}}, None
            return d

        def annexe(d):
            data = {}
            with mock.patch.object(artefacts_rendu, '_sld_svg', return_value='<svg>hier</svg>'), \
                    mock.patch.object(artefacts_rendu, '_schema_electrique',
                                      return_value={'sld_svg': '<svg>neuf</svg>'}):
                artefacts_rendu.ajouter_artefacts_rendu(
                    data, d, {'include_calepinage': False, 'include_annexe_technique': True}, {}, False, [])
            return data['sld_svg']
        non_signe = devis()
        signe_avant = devis(rc.RETRAIT_COUPURES_LE + datetime.timedelta(days=1), 'accepte')
        signe_apres = devis(instant, 'accepte')
        lu = 'apps.ventes.selectors_deploiement.instant_retrait_coupures'
        with mock.patch(lu, return_value=None):
            self.assertEqual([annexe(non_signe), annexe(signe_avant), annexe(signe_apres)],
                             ['<svg>neuf</svg>', '<svg>hier</svg>', '<svg>hier</svg>'])
        with mock.patch(lu, return_value=instant):
            self.assertEqual([annexe(non_signe), annexe(signe_avant), annexe(signe_apres)],
                             ['<svg>neuf</svg>', '<svg>hier</svg>', '<svg>neuf</svg>'])
            # Relire : identique (l'instant posé ne bouge pas d'un rendu à l'autre).
            self.assertEqual(annexe(signe_avant), '<svg>hier</svg>')


class ToitPlatNouveauxRendusTests(SimpleTestCase):
    """D-ACAL-149 — la pente d'un toit plat lue 0, NOUVEAUX RENDUS seulement.
    Les instants viennent de la constante : seule sa date épinglée bouge."""

    def _devis(self, statut='envoye', envoi=None, creation=None, regles=1, signe=False):
        from types import SimpleNamespace
        # ``signature`` : la ``DevisSignature`` d'un devis signé électroniquement.
        return SimpleNamespace(statut=statut, date_envoi=envoi, signature=object() if signe else None,
                               date_creation=creation, regles_calcul=regles)

    def _instants(self):
        from apps.ventes.domain import regles_calcul as rc
        jour = datetime.datetime(*rc.COUPURE_TOIT_PLAT, 9, 0)
        return jour, jour - datetime.timedelta(hours=15)

    def test_coupure_et_niveau_courant(self):
        from apps.ventes.domain import regles_calcul as rc
        self.assertEqual(rc.COUPURE_TOIT_PLAT, (2026, 11, 28))
        self.assertEqual(rc.REGLES_COURANTES, 15)  # bascule 15 (lot 12)

    def test_ouvert_aux_brouillons_et_aux_envois_depuis_la_coupure(self):
        from apps.ventes.domain.regles_calcul import toit_plat_ouvert
        jour, veille = self._instants()
        self.assertTrue(toit_plat_ouvert(None))
        self.assertTrue(toit_plat_ouvert(self._devis(statut='brouillon')))
        self.assertTrue(toit_plat_ouvert(self._devis(envoi=jour)))
        self.assertTrue(toit_plat_ouvert(self._devis(envoi=veille, regles=15)))
        # D-ACAL-194 (05/12/2026) — coupure retirée : envoyé / accepté avant, non
        # signé électroniquement : ouvert ; signé électroniquement avant : fermé.
        self.assertTrue(toit_plat_ouvert(self._devis(envoi=veille)))
        # D-ACAL-62 (fondateur 15/12/2026) : accepté (même non signé) ou signé : fermé.
        self.assertFalse(toit_plat_ouvert(self._devis(statut='accepte', creation=veille)))
        self.assertFalse(toit_plat_ouvert(self._devis(statut='accepte', envoi=veille, signe=True)))
        self.assertFalse(toit_plat_ouvert(
            self._devis(statut='accepte', creation=veille, signe=True)))
        self.assertTrue(toit_plat_ouvert(self._devis(statut='accepte', envoi=jour, signe=True)))

    def test_devis_accepte_non_signe_garde_son_calcul(self):
        """ACAL1250 (D-ACAL-62) : accepté avant le retrait, même non signé ⇒ garde la
        pente du pan ; accepté depuis ⇒ le rendu neuf vu par le client ne bouge pas."""
        from apps.ventes.domain.regles_calcul import RETRAIT_COUPURES_LE, toit_plat_ouvert
        jour, veille = self._instants()
        retrait = RETRAIT_COUPURES_LE.date()

        def accepte(le, envoi=veille):
            devis = self._devis(statut='accepte', envoi=envoi)
            devis.date_acceptation = le
            return devis
        self.assertFalse(toit_plat_ouvert(accepte(None)))
        self.assertFalse(toit_plat_ouvert(accepte(retrait - datetime.timedelta(days=1))))
        self.assertTrue(toit_plat_ouvert(accepte(retrait)))
        # Devis neuf : même rendu avant et après l'acceptation.
        self.assertTrue(toit_plat_ouvert(self._devis(statut='envoye', envoi=jour)))
        self.assertTrue(toit_plat_ouvert(accepte(retrait - datetime.timedelta(days=1), envoi=jour)))
        self.assertTrue(toit_plat_ouvert(self._devis(statut='brouillon')))
        self.assertTrue(toit_plat_ouvert(self._devis(statut='envoye', envoi=veille)))
        self.assertTrue(toit_plat_ouvert(self._devis(statut='envoye', envoi=jour)))
        self.assertFalse(toit_plat_ouvert(self._devis(statut='envoye', envoi=veille, signe=True)))

    def test_la_planche_du_pdf_suit_la_coupure(self):
        """La planche du PDF /proposal d'un devis SIGNÉ électroniquement avant la
        coupure est demandée avec la lecture d'avant ; un brouillon, un envoi
        depuis la coupure ou un envoi d'avant non signé (D-ACAL-194) avec la
        pente 0 (conception courante et conception figée)."""
        from apps.calepinage import selectors as cal_selectors
        from apps.calepinage import services as cal_services
        from apps.ventes.quote_engine import artefacts_rendu
        jour, veille = self._instants()
        calepinage = mock.Mock(layout_hash='c' * 64, version_moteur='v1')
        figees = (None, {'roof_layout': {'zones': []}, 'layout_hash': 'f' * 64})
        for figee in figees:
            for devis, attendu in ((self._devis(envoi=veille, signe=True), False),
                                   (self._devis(envoi=veille), True),
                                   (self._devis(envoi=jour), True),
                                   (self._devis(statut='brouillon'), True)):
                devis.pk, devis.company, devis.roof_layout = 7, None, None
                with mock.patch.object(cal_selectors, 'calepinage_du_devis', return_value=calepinage), \
                        mock.patch.object(cal_selectors, 'conception_figee_du_devis', return_value=figee), \
                        mock.patch('apps.ventes.selectors_calepinage.surfaces_chiffrees_du_devis',
                                   return_value=None), \
                        mock.patch.object(cal_services, 'rendre_planche_svg', return_value='') as rendu:
                    artefacts_rendu._planche_calepinage(devis)
                self.assertIs(rendu.call_args.kwargs['toit_plat_corrige'], attendu)


class AnnexeParOptionTests(SimpleTestCase):
    """D-ACAL-166 (fondateur, 26/11/2026) — l'annexe technique d'un devis à deux
    options dont les DEUX conceptions sont rangées (D-ACAL-158) : une page par
    option, chacune avec SON schéma, SA nomenclature et SES repères ; tout
    autre devis garde l'annexe d'une page, octet pour octet."""

    DESIGN_SANS = {'chaines': [{'pan': 1, 'mppt': 1, 'nb_modules': 7}],
                   'parametres': {'phases': 1, 'regime': 'TT'},
                   'conformite': {'conforme': True, 'bloquants': [], 'alertes': []},
                   'bom': [{'designation': 'Composant SANS', 'quantite': 1, 'spec': 'réseau'}]}
    DESIGN_AVEC = {'chaines': [{'pan': 1, 'mppt': 1, 'nb_modules': 7}, {'pan': 1, 'mppt': 2, 'nb_modules': 7}],
                   'parametres': {'phases': 3, 'regime': 'TN'},
                   'conformite': {'conforme': True, 'bloquants': [], 'alertes': []},
                   'bom': [{'designation': 'Composant AVEC', 'quantite': 1, 'spec': 'hybride'}]}

    def _options(self):
        return [{'option': 'sans_batterie', 'electrical_design': self.DESIGN_SANS, 'sld_svg': '<svg>SANS</svg>'},
                {'option': 'avec_batterie', 'electrical_design': self.DESIGN_AVEC, 'sld_svg': '<svg>AVEC</svg>'}]

    def _donnees(self, **sur):
        from apps.ventes.tests import _moteur_fixtures as F
        return F.donnees_legacy(pdf_mode='full', electrical_design=self.DESIGN_AVEC,
                                include_annexe_technique=True, sld_svg='<svg>AVEC</svg>', **sur)

    @tag('pdf')
    def test_lot93_l_annexe_ne_deborde_jamais_et_n_oublie_aucune_ligne(self):
        """K1 (fiche ACAL2060) — une nomenclature longue sortait de la page de hauteur fixe : des lignes n'étaient sur
        aucune page. Elle passe sur une page de plus, comptée ; une annexe qui tient reste la page d'hier."""
        from weasyprint import HTML
        from apps.ventes.quote_engine import generate_devis_premium as G
        from apps.ventes.tests import _moteur_fixtures as F

        def rendre(n, **cles):
            spec = '32 A' + ' ; organes de protection réunis dans une enveloppe adaptée aux conditions' * 3
            design = {'bom': [{'designation': 'Composant%02d' % i, 'quantite': 1, 'spec': spec} for i in range(n)]}
            dessin = '<svg width="620" height="400" xmlns="http://www.w3.org/2000/svg"></svg>'
            html = G.render_html_for(F.donnees_legacy(pdf_mode='full', electrical_design=design, sld_svg=dessin,
                                                      include_annexe_technique=True, **cles))
            return html, HTML(string=html).render().pages

        for n in (5, 14, 22, 60):
            with self.subTest(lignes=n):
                html, pages = rendre(n, schema_electrique_annexe=True)
                self.assertEqual(len(pages), G.PAGES_TOTAL)
                vues = set()
                for page in pages:
                    boites = [(b.text, b) for b in G._boites_texte_onepage(page) if getattr(b, 'text', '')]
                    pied = min((b.position_y for t, b in boites if t.startswith('Annexe technique — R')), default=None)
                    for texte, b in boites:
                        if texte.startswith('Composant'):
                            vues.add(texte)
                            self.assertLess(b.position_y + b.height, pied)
                            self.assertLessEqual(b.position_x + b.width, page.width)
                self.assertEqual(len(vues), n)
                self.assertNotIn('autres composants', html)
        self.assertEqual(len(rendre(5, schema_electrique_annexe=True)[1]), 4)
        # Devis signé avant le retrait (sans la clé) : son document ne change pas, une seule page d'annexe.
        self.assertEqual(len(rendre(60)[1]), 4)

    def test_le_builder_ne_sert_les_pages_par_option_qu_aux_nouveaux_rendus(self):
        from types import SimpleNamespace
        from apps.ventes.quote_engine import artefacts_rendu
        opts = {'include_calepinage': False, 'include_annexe_technique': True}
        # D-ACAL-194 : un envoyé avant la coupure non signé est servi ; seul le signé
        # électroniquement avant le retrait garde l'annexe d'une page.
        avant = datetime.datetime(2026, 11, 20, 9, 0)
        for statut, envoi, signature, servi in (('envoye', avant, object(), False),
                                                ('envoye', avant, None, True),
                                                ('brouillon', None, None, True)):
            devis = SimpleNamespace(statut=statut, date_envoi=envoi, date_creation=None, regles_calcul=1,
                                    signature=signature, mode_installation='residentiel', roof_image=None,
                                    electrical_design={'materiel': {'nb_modules': 1}})
            for retour in ([], self._options()):
                data = {}
                with mock.patch.object(artefacts_rendu, '_sld_svg', return_value='<svg>hier</svg>'), \
                        mock.patch.object(artefacts_rendu, '_schema_electrique',
                                          return_value={'sld_svg': '<svg>neuf</svg>'}), \
                        mock.patch('apps.ventes.electrical_service.annexes_par_option', return_value=retour):
                    artefacts_rendu.ajouter_artefacts_rendu(data, devis, opts, {}, False, [])
                self.assertEqual('annexes_options' in data, servi and bool(retour), (statut, retour))

    def test_une_page_par_option_chacune_avec_sa_nomenclature_et_ses_reperes(self):
        from apps.ventes.quote_engine import annexe_options
        from apps.ventes.quote_engine import generate_devis_premium as G
        G.apply_quote_data(self._donnees(annexes_options=self._options()))
        pages = annexe_options.pages_annexe_technique(G).split('<div class="page">')[1:]
        self.assertEqual(len(pages), 2)
        sans, avec = pages
        self.assertIn('Annexe technique — Sans batterie', sans)
        self.assertIn('Annexe technique — Avec batterie', avec)
        self.assertIn('<svg>SANS</svg>', sans)
        self.assertIn('Composant SANS', sans)
        self.assertNotIn('Composant AVEC', sans)
        self.assertIn('Composant AVEC', avec)
        self.assertIn('TT', sans)
        self.assertIn('TN', avec)
        self.assertEqual(annexe_options.nombre_pages_annexe(self._options()), 2)
        self.assertEqual(G.render_html_for(self._donnees(annexes_options=self._options()))
                         .count('<div class="page">') - G.render_html_for(self._donnees())
                         .count('<div class="page">'), 1)
        self.assertEqual(G.PAGES_TOTAL, 4)

    def test_sans_l_entree_rangee_l_annexe_est_octet_pour_octet_celle_d_hier(self):
        from apps.ventes.quote_engine import annexe_options
        from apps.ventes.quote_engine import generate_devis_premium as G
        hier = G.render_html_for(self._donnees())
        self.assertEqual(G.render_html_for(self._donnees(annexes_options=self._options()[1:])), hier)
        G.apply_quote_data(self._donnees())
        self.assertEqual(annexe_options.pages_annexe_technique(G), G.page_annexe_technique())
        self.assertEqual(G.page_annexe_technique(), G.page_annexe_technique(None, None, ''))

    @tag('pdf')  # rendu WeasyPrint réel (WOW5) : release-verify, hors gate PR
    def test_deux_options_et_l_annexe_font_une_page_de_plus(self):
        """Compte de pages WeasyPrint (CI) : 4 avec l'annexe d'aujourd'hui, 5 avec
        une page par option (le compte d'aujourd'hui, 3 / 4, est épinglé par
        ``test_quote_engine_formats``)."""
        from weasyprint import HTML
        from apps.ventes.quote_engine import generate_devis_premium as G
        for options, attendu in (([], 4), (self._options(), 5)):
            html = G.render_html_for(self._donnees(annexes_options=options))
            self.assertEqual(len(HTML(string=html).render().pages), attendu)
            self.assertEqual(G.PAGES_TOTAL, attendu)
