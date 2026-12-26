# Nouveau fichier car : goldens de figeage L5, jamais modifiés par une lane de correction
"""L5 visites — FIGEAGE (critère K10) : ce que le module sert à ``1a7cf659e``.

Deux familles de garde :

1. **Goldens statiques (sans base)** — ``tests/golden/*.json`` sont produits
   PAR LE CODE (:func:`produire`) puis comparés au code vivant : les trois
   gabarits de checklist (et leurs variantes ``ci``), les mesures, la table
   ``services.TRANSITIONS``, le vocabulaire de qualification, la table
   ``VisiteTerrainViewSet.PERMISSIONS_ECRITURE`` et ``gabarit_pour_lead``.
2. **Caractérisation des sélecteurs lus par d'autres modules** (avec base,
   rejouée par la CI) : ``visite_terrain_manquants``, ``releve_pour_calepinage``,
   ``releve_ci_pour_lead``, ``visite_feu_vert``, ``contexte_visite_terrain``
   (clés de premier niveau), ``ma_journee``.

RÈGLE : une lane de correction ne modifie JAMAIS ce fichier ni ``golden/``
en silence. Un écart voulu se nomme dans ``docs/audits/l5-visites/contrat.md``
(K10), puis les goldens se régénèrent explicitement :

    L5_GEL_REGENERER=1 python -c "import os,django;\
os.environ['DJANGO_SETTINGS_MODULE']='erp_agentique.settings.dev';\
django.setup();from apps.visites.tests import test_l5_gel as t;t.ecrire()"

(sans ``L5_GEL_REGENERER=1``, ``ecrire`` ne crée que les fichiers absents).
"""
import datetime
import json
import os
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase

from apps.visites import (qualification, selectors, services,
                          visite_checklist as checklist)
from apps.visites.models import VisiteMedia, VisiteTerrain
from apps.visites.tests.test_visite_terrain import (MESURES_COMPLETES,
                                                    VisiteTerrainBase)
from apps.visites.views import VisiteTerrainViewSet

DOSSIER = Path(__file__).resolve().parent / 'golden'

#: Le contexte ``ci`` simulé pour les goldens sans base (ce que
#: ``selectors.contexte_checklist`` rendrait pour ces leads).
CONTEXTE_CI_BASE = {'niveau': None, 'type_lead': 'commercial',
                    'locataire': False}
CONTEXTE_CI_COMPLET = {'niveau': 'mt', 'type_lead': 'commercial',
                       'locataire': True}

#: Mesures saisies d'un relevé du point d'eau (0 et False comptent, '' et
#: None non, une clé inconnue n'est pas servie).
MESURES_POINT_EAU = {
    'point_eau': {'source_eau': 'forage', 'niveau_statique_m': 0,
                  'niveau_non_mesurable': False, 'debit_mesure_m3h': '',
                  'hauteur_refoulement_m': 25.5, 'inconnu': 1},
    'pompe_existante': {'pompe_presente': False, 'tension_v': None},
}


class _Medias:
    """Un ``visite.medias`` vide, assez fidèle pour ``_medias_tries``."""

    def select_related(self, *_):
        return self

    def order_by(self, *_):
        return []


def _visite_vide(gabarit):
    return SimpleNamespace(gabarit=gabarit, mesures={}, medias=_Medias())


def _json(valeur):
    """Aller-retour JSON : tuples en listes, clés en chaînes — la forme du
    fichier golden."""
    return json.loads(json.dumps(valeur, ensure_ascii=False, sort_keys=False))


def _manquants_vide(gabarit, contexte=None):
    with mock.patch.object(selectors, 'contexte_checklist',
                           return_value=contexte or {}):
        return selectors.visite_terrain_manquants(_visite_vide(gabarit))


def produire():
    """Calcule, DEPUIS LE CODE, tous les goldens statiques."""
    ci = checklist.GABARIT_CI
    media = SimpleNamespace  # photos retenues d'une visite toiture
    photos = selectors._releve_photos_retenues([
        media(slot_code='toiture_vue_generale', attachment_id=11,
              a_refaire=False),
        media(slot_code='general_facade', attachment_id=12, a_refaire=False),
        media(slot_code='tableau_ouvert', attachment_id=13, a_refaire=True),
    ])
    return {
        'checklist_toiture': _json(checklist.categories('toiture')),
        'checklist_point_eau': _json(checklist.categories('point_eau')),
        'checklist_ci': {
            'socle': _json(checklist.categories(ci)),
            'commerce_requise': _json(checklist.categories(
                ci, type_lead='commercial')),
            'commerce_facultative': _json(checklist.categories(
                ci, type_lead='industriel')),
            'mt': _json(checklist.categories(ci, niveau='mt')),
            'commerce_requise_locataire': _json(checklist.categories(
                ci, type_lead='commercial', locataire=True)),
            'complet_mt_locataire': _json(checklist.categories(
                ci, niveau='mt', type_lead='commercial', locataire=True)),
        },
        'checklist_constantes': _json({
            'natures': [checklist.NOMBRE, checklist.BOOLEEN, checklist.TEXTE,
                        checklist.CHOIX, checklist.LISTE, checklist.ENTIER,
                        checklist.OBJET, checklist.PIECE, checklist.DATE],
            'manques': [checklist.MANQUE_PHOTO,
                        checklist.MANQUE_PHOTO_A_REFAIRE,
                        checklist.MANQUE_MESURE],
            'gabarits': [checklist.GABARIT_TOITURE,
                         checklist.GABARIT_POINT_EAU, checklist.GABARIT_CI],
            'categories_commerciales': checklist.CATEGORIES_COMMERCIALES,
            'circuits_critiques': checklist.CIRCUITS_CRITIQUES,
            'cle_non_releves': checklist.CLE_NON_RELEVES,
            'motifs_non_releve': checklist.MOTIFS_NON_RELEVE,
            'correspondance_toiture_lead':
                checklist.CORRESPONDANCE_TOITURE_LEAD,
            'codes_slots': {
                'toiture': sorted(checklist.codes_slots('toiture')),
                'point_eau': sorted(checklist.codes_slots('point_eau')),
                'ci_complet': sorted(checklist.codes_slots(
                    ci, **CONTEXTE_CI_COMPLET)),
            },
        }),
        'services_tables': _json({
            'transitions': {action: sorted(statuts) for action, statuts
                            in services.TRANSITIONS.items()},
            'messages_transition': services.MESSAGES_TRANSITION,
            'permissions_ecriture': VisiteTerrainViewSet.PERMISSIONS_ECRITURE,
            'gabarit_pour_lead': {
                type_lead: services.gabarit_pour_lead(
                    SimpleNamespace(type_installation=type_lead))
                for type_lead in ('agricole', 'commercial', 'industriel',
                                  'residentiel', 'autre', '', None)},
        }),
        'qualification': _json({
            'choix': qualification.CHOIX,
            'libelles': qualification.LIBELLES,
            'devis_a_reprendre': qualification.DEVIS_A_REPRENDRE,
            'max_devis_details': qualification.MAX_DEVIS_DETAILS,
            'max_conseil': qualification.MAX_CONSEIL,
            'champs_libres': qualification.CHAMPS_LIBRES,
            'noms': qualification.NOMS,
            'exemple_valider': qualification.valider({
                'temperature': 'chaud', 'devis': 'a_modifier',
                'devis_details': 'plus de panneaux', 'decideur': 'seul',
                'frein': 'prix', 'declencheur': 'economies',
                'rappel': 'cette_semaine', 'conseil_closing': 'relancer'}),
            'exemple_incomplet': qualification.valider(
                {'temperature': 'chaud'}),
            'exemple_phrase': qualification.phrase({
                'temperature': 'chaud', 'devis': 'nouveau',
                'devis_details': 'x', 'decideur': 'seul', 'frein': 'aucun',
                'declencheur': 'ecologie', 'rappel': 'demain_soir'}),
            'jours_avant_rappel': {
                code: qualification.jours_avant_rappel({'rappel': code})
                for code in qualification.CHOIX['rappel']},
        }),
        'manquants_visite_vide': _json({
            'toiture': _manquants_vide('toiture'),
            'point_eau': _manquants_vide('point_eau'),
            'ci_commercial_bt': _manquants_vide('ci', CONTEXTE_CI_BASE),
            'ci_complet_mt_locataire': _manquants_vide(
                'ci', CONTEXTE_CI_COMPLET),
        }),
        'releves_purs': _json({
            'mesures_toiture': selectors._releve_mesures_saisies(
                MESURES_COMPLETES),
            'photos_retenues': photos,
            'mesures_point_eau': selectors.mesures_point_eau_pour_lead(
                SimpleNamespace(gabarit='point_eau',
                                mesures=MESURES_POINT_EAU)),
            'mesures_point_eau_sur_toiture':
                selectors.mesures_point_eau_pour_lead(
                    SimpleNamespace(gabarit='toiture',
                                    mesures=MESURES_POINT_EAU)),
        }),
    }


def ecrire():
    """Écrit les goldens ABSENTS (tous si ``L5_GEL_REGENERER=1``)."""
    DOSSIER.mkdir(exist_ok=True)
    force = os.environ.get('L5_GEL_REGENERER') == '1'
    for nom, donnees in produire().items():
        chemin = DOSSIER / f'{nom}.json'
        if chemin.exists() and not force:
            continue
        chemin.write_text(
            json.dumps(donnees, ensure_ascii=False, indent=2) + '\n',
            encoding='utf-8')


def golden(nom):
    return json.loads((DOSSIER / f'{nom}.json').read_text(encoding='utf-8'))


class GoldensStatiques(SimpleTestCase):
    """Le code vivant sert EXACTEMENT ce que le golden a enregistré."""

    maxDiff = None

    def test_chaque_golden_egale_la_sortie_du_code(self):
        produits = produire()
        for nom, donnees in produits.items():
            with self.subTest(golden=nom):
                self.assertEqual(
                    golden(nom), donnees,
                    f'golden {nom} divergent : voir docstring du module')

    def test_aucun_golden_orphelin(self):
        fichiers = {p.stem for p in DOSSIER.glob('*.json')}
        self.assertEqual(fichiers, set(produire()))

    def test_les_trois_gabarits_sont_ceux_enregistres(self):
        # visite_checklist::_PAR_GABARIT — trois gabarits, ni plus ni moins.
        self.assertEqual(sorted(checklist._PAR_GABARIT),
                         ['ci', 'point_eau', 'toiture'])


# ── Sélecteurs avec base : valeurs dérivées de la lecture du code ────────────

#: ``selectors.contexte_visite_terrain`` — clés de premier niveau, dans
#: l'ordre de construction de ``agregat`` (selectors.py::contexte_visite_terrain).
CLES_CONTEXTE = [
    # K10 (correction nommée, 26/12/2026) — A3-08 ajoute « exemple ».
    'id', 'lead', 'commercial', 'exemple', 'statut', 'gabarit', 'date_prevue',
    'date_realisee', 'notes', 'retour_terrain', 'modifiable',
    'raison_lecture_seule', 'photo_toit', 'checklist', 'mesures',
    'completude', 'client_panel', 'devis', 'en_route_le', 'arrivee_le',
    'qualification', 'updated_at',
    # K10 (correction nommée, 05/12/2026) — AVIS2 ajoute le créneau et les liens.
    'heure_debut', 'duree_minutes', 'fin_prevue', 'liens',
    # K10 (correction nommée, 05/12/2026) — AVIS29 ajoute la signature du client.
    'signature',
    # K10 (correction nommée, 12/12/2026) — CADV123 ajoute le devis final proposé.
    'devis_final_propose']
#: Ajoutées pour le gabarit ``ci`` (même fonction, bloc ``if gabarit == 'ci'``).
CLES_CONTEXTE_CI = ['_non_releves', 'releve_ci', 'declare']


class GelSelecteursTests(VisiteTerrainBase):
    """Caractérisation exacte, société et lead réels, aucun mock de lecture."""

    maxDiff = None

    def _visite(self, statut=VisiteTerrain.Statut.BROUILLON, lead=None,
                **champs):
        return VisiteTerrain.objects.create(
            company=self.company, lead=lead or self.lead, statut=statut,
            **champs)

    def _photo(self, visite, slot_code, a_refaire=False):
        from django.contrib.contenttypes.models import ContentType

        from apps.crm.models import Lead
        from apps.records.models import Attachment

        piece = Attachment.objects.create(
            company=visite.company,
            content_type=ContentType.objects.get_for_model(Lead),
            object_id=visite.lead_id,
            file_key='visites/%s.png' % slot_code,
            filename='%s.png' % slot_code, size=1, mime='image/png')
        VisiteMedia.objects.create(
            company=visite.company, visite=visite, attachment=piece,
            slot_code=slot_code, a_refaire=a_refaire)
        return piece

    # -- visite_terrain_manquants -------------------------------------------
    def test_manquants_visite_vide_par_gabarit(self):
        attendu = golden('manquants_visite_vide')
        # selectors.py::visite_terrain_manquants (gabarit par défaut toiture)
        self.assertEqual(
            selectors.visite_terrain_manquants(self._visite()),
            attendu['toiture'])
        agricole = Lead_agricole(self)
        self.assertEqual(
            selectors.visite_terrain_manquants(
                self._visite(lead=agricole, gabarit='point_eau')),
            attendu['point_eau'])
        # contexte_checklist : lead commercial, ownership ≠ locataire, aucune
        # mesure « comptage » → niveau None → socle + site_commerce requis.
        self.lead.type_installation = 'commercial'
        self.lead.ownership = 'proprietaire'
        self.lead.save()
        self.assertEqual(
            selectors.visite_terrain_manquants(self._visite(gabarit='ci')),
            attendu['ci_commercial_bt'])

    # -- releve_pour_calepinage ---------------------------------------------
    def test_releve_calepinage_sans_visite_puis_non_validee(self):
        # selectors.py::releve_pour_calepinage, dict ``vide``
        vide = {'visite_id': None, 'validee_le': None, 'mesures': None,
                'photos': None,
                'motif_absence': selectors.MOTIF_AUCUNE_VISITE}
        self.assertEqual(selectors.releve_pour_calepinage(self.lead), vide)
        self._visite(statut=VisiteTerrain.Statut.TERMINEE)
        self.assertEqual(
            selectors.releve_pour_calepinage(self.lead),
            dict(vide, motif_absence=selectors.MOTIF_VISITE_NON_VALIDEE))

    def test_releve_calepinage_visite_validee_toiture(self):
        purs = golden('releves_purs')
        validee_le = datetime.datetime(
            2026, 1, 15, 9, 30, tzinfo=datetime.timezone.utc)
        visite = self._visite(statut=VisiteTerrain.Statut.VALIDEE,
                              mesures=MESURES_COMPLETES,
                              validee_le=validee_le)
        a = self._photo(visite, 'toiture_vue_generale')
        b = self._photo(visite, 'general_facade')
        self._photo(visite, 'tableau_ouvert', a_refaire=True)
        photos = [dict(p) for p in purs['photos_retenues'][:2]]
        photos[0]['attachment_id'] = a.id
        photos[1]['attachment_id'] = b.id
        # selectors.py::releve_pour_calepinage (visite toiture : pas de
        # ``zones_toiture``) ; photo « à refaire » écartée.
        self.assertEqual(selectors.releve_pour_calepinage(self.lead), {
            'visite_id': visite.id,
            'validee_le': validee_le.isoformat(),
            'mesures': purs['mesures_toiture'],
            'photos': photos,
            'motif_absence': None,
        })

    # -- visite_feu_vert ----------------------------------------------------
    def test_feu_vert_suit_la_visite_de_reference(self):
        cid, lid = self.company.id, self.lead.id
        self.assertIsNone(selectors.visite_feu_vert(cid, lid))
        self.assertIsNone(selectors.visite_feu_vert(None, lid))
        validee_le = datetime.datetime(
            2026, 1, 15, 9, 30, tzinfo=datetime.timezone.utc)
        visite = self._visite(statut=VisiteTerrain.Statut.VALIDEE,
                              validee_le=validee_le, validee_par=self.bureau)
        # selectors.py::visite_feu_vert
        self.assertEqual(selectors.visite_feu_vert(cid, lid), {
            'visite_id': visite.id, 'validee_le': validee_le,
            'validee_par_id': self.bureau.id})
        # Société étrangère : jamais de feu vert.
        self.assertIsNone(selectors.visite_feu_vert(self.autre.id, lid))
        # Un brouillon plus récent ne retire pas le feu vert (ACVI64)…
        self._visite(statut=VisiteTerrain.Statut.BROUILLON)
        self.assertEqual(selectors.visite_feu_vert(cid, lid)['visite_id'],
                         visite.id)
        # …un renvoi plus récent (a_refaire) le retire.
        self._visite(statut=VisiteTerrain.Statut.A_REFAIRE)
        self.assertIsNone(selectors.visite_feu_vert(cid, lid))

    # -- releve_ci_pour_lead ------------------------------------------------
    def test_releve_ci_pour_lead(self):
        from decimal import Decimal

        self.lead.type_installation = 'industriel'
        self.lead.tension_raccordement = 'bt'
        self.lead.compteur_puissance_kva = Decimal('80')
        self.lead.type_toiture = 'terrasse_beton'
        self.lead.surface_toiture_m2 = Decimal('650')
        self.lead.ownership = 'proprietaire'
        self.lead.save()
        self.assertIsNone(selectors.releve_ci_pour_lead(self.lead))
        zone = {'id': 'z1', 'libelle': 'Atelier', 'longueur_m': 40,
                'largeur_m': 18, 'couverture': 'bac_acier'}
        trajet = {'libelle': 'a', 'longueur_dc_m': 45}
        validee_le = datetime.datetime(
            2026, 1, 15, 9, 30, tzinfo=datetime.timezone.utc)
        visite = self._visite(
            statut=VisiteTerrain.Statut.VALIDEE, gabarit='ci',
            validee_le=validee_le, mesures={
                'comptage': {'niveau_tension_constate': 'bt',
                             'puissance_souscrite_kva_constatee': 100,
                             'phases': 'triphase',
                             'mise_a_la_terre': 'conforme'},
                'toiture_ci': {'zones_toiture': [zone]},
                'cheminement': {'trajets': [trajet]},
                'site_commerce': {'besoin_continuite_service': True},
                'factures_mt': {'cos_phi_constate': 0.92,
                                'source_cos_phi': 'facture'},
                'reactif_secours': {'groupe_kva': 100},
            })
        # selectors.py::releve_ci_de_visite (déclaré = champs du lead ci-dessus,
        # constaté = mesures ci-dessus ; zone 40 × 18 = 720.0 ; bac_acier →
        # CORRESPONDANCE_TOITURE_LEAD 'bac_acier' ≠ déclaré 'terrasse_beton').
        self.assertEqual(selectors.releve_ci_pour_lead(self.lead), {
            'niveau_tension': {'declare': 'bt', 'constate': 'bt',
                               'ecart': False},
            'puissance_souscrite_kva': {'declare': 80.0, 'constate': 100.0,
                                        'ecart': True},
            'type_toiture': {'declare': 'terrasse_beton',
                             'constate': 'bac_acier', 'ecart': True},
            'surface_utile': {'declare': 650.0, 'constate': 720.0,
                              'ecart': True},
            'statut_occupation': {'declare': 'proprietaire',
                                  'constate': None, 'ecart': None},
            'validee_le': validee_le.isoformat(),
            'visite_id': visite.id,
            'zones_toiture': [zone],
            'trajets': [trajet],
            'non_releves': {},
            'poste_mt': None,
            'besoin_continuite_service': True,
            'cos_phi': {'constate': 0.92, 'source': 'facture'},
            'groupe_kva': {'constate': 100},
            'raccordement': {'constate': 'triphase'},
            'mise_a_la_terre': {'constate': 'conforme', 'motif': None},
        })

    # -- contexte_visite_terrain (clés de premier niveau) -------------------
    def test_contexte_toiture_cles_et_valeurs_de_depart(self):
        visite = self._visite()
        agregat = selectors.contexte_visite_terrain(visite)
        self.assertEqual(list(agregat), CLES_CONTEXTE)
        self.assertEqual(agregat['gabarit'], 'toiture')
        self.assertEqual(agregat['statut'], 'brouillon')
        self.assertTrue(agregat['modifiable'])
        self.assertEqual(agregat['raison_lecture_seule'], '')
        self.assertEqual(agregat['photo_toit'], {
            'assemblage_etat': 'aucun', 'assemblage_erreur': '',
            'url': None, 'texture_calage': None})
        self.assertEqual(agregat['devis'], [])
        # K10 (correction nommée, 05/12/2026) — AVIS2 ajoute pourcent / faits /
        # total ; `complet` et `manquants` restent figés.
        completude = dict(agregat['completude'])
        self.assertEqual(sorted(completude), [
            'complet', 'faits', 'manquants', 'pourcent', 'total'])
        self.assertEqual(
            {k: completude[k] for k in ('complet', 'manquants')}, {
                'complet': False,
                'manquants': golden('manquants_visite_vide')['toiture']})
        self.assertLess(completude['pourcent'], 100)
        self.assertEqual(
            agregat['client_panel'],
            {'lead_nom': 'Karim Bennani', 'telephone': '+212600000001',
             'whatsapp': '', 'adresse': 'Lotissement Démo',
             'ville': 'Bouskoura', 'gps_lat': None, 'gps_lng': None})
        self.assertIsNone(agregat['qualification'])

    def test_contexte_point_eau_et_ci_cles(self):
        agricole = Lead_agricole(self)
        pe = selectors.contexte_visite_terrain(
            self._visite(lead=agricole, gabarit='point_eau'))
        self.assertEqual(list(pe), CLES_CONTEXTE)
        self.assertIsNone(pe['photo_toit'])
        self.lead.ownership = 'proprietaire'
        self.lead.save()
        ci = selectors.contexte_visite_terrain(self._visite(gabarit='ci'))
        self.assertEqual(list(ci), CLES_CONTEXTE + CLES_CONTEXTE_CI)
        self.assertIsNone(ci['photo_toit'])
        self.assertEqual(ci['_non_releves'], {})

    # -- ma_journee ---------------------------------------------------------
    def test_ma_journee_forme_et_ordre(self):
        from apps.crm.models import Lead

        autre_lead = Lead.objects.create(
            company=self.company, nom='Alaoui', ville='Casablanca')
        jour = datetime.date(2026, 12, 7)
        retard = self._visite(statut=VisiteTerrain.Statut.EN_COURS,
                              date_prevue=datetime.date(2026, 12, 1))
        du_jour = self._visite(lead=autre_lead, date_prevue=jour)
        # Hors journée : terminée en retard, sans date, demain.
        self._visite(lead=Lead.objects.create(company=self.company, nom='T'),
                     statut=VisiteTerrain.Statut.TERMINEE,
                     date_prevue=datetime.date(2026, 12, 2))
        self._visite(lead=Lead.objects.create(company=self.company, nom='S'))
        self._visite(lead=Lead.objects.create(company=self.company, nom='D'),
                     date_prevue=datetime.date(2026, 12, 8))
        manquants = len(golden('manquants_visite_vide')['toiture'])
        visites = VisiteTerrain.objects.select_related(
            'lead', 'commercial').filter(company=self.company)
        # selectors.py::ma_journee + ligne_ma_journee : retards d'abord, puis
        # le jour ; ``en_retard_count`` hors statuts clos.
        resultat = selectors.ma_journee(visites, aujourdhui=jour)
        # K10 (correction nommée, 05/12/2026) — AVIS320 : le type de visite
        # et l'avancement en points ; mêmes nombres que ``completude`` de
        # l'agrégat (``manquants_count`` = total - faits).
        for ligne in resultat['visites']:
            self.assertEqual(ligne.pop('gabarit'), 'toiture')
            self.assertEqual(ligne.pop('points_faits'), 0)
            self.assertEqual(ligne.pop('points_total'), manquants)
        self.assertEqual(resultat, {
            'date': '2026-12-07',
            'en_retard_count': 1,
            'visites': [
                {'id': retard.id, 'lead_nom': 'Karim Bennani',
                 'ville': 'Bouskoura', 'adresse': 'Lotissement Démo',
                 'gps_lat': None, 'gps_lng': None,
                 'date_prevue': '2026-12-01', 'statut': 'en_cours',
                 'en_route_le': None, 'arrivee_le': None, 'complet': False,
                 'manquants_count': manquants,
                 # K10 (correction nommée, 05/12/2026) — AVIS47 : le créneau.
                 'heure_debut': None, 'duree_minutes': None,
                 'fin_prevue': None},
                {'id': du_jour.id, 'lead_nom': 'Alaoui',
                 'ville': 'Casablanca', 'adresse': '',
                 'gps_lat': None, 'gps_lng': None,
                 'date_prevue': '2026-12-07', 'statut': 'brouillon',
                 'en_route_le': None, 'arrivee_le': None, 'complet': False,
                 'manquants_count': manquants,
                 'heure_debut': None, 'duree_minutes': None,
                 'fin_prevue': None},
            ],
        })

    # -- AVIS320 : lignes courtes (QUI et QUAND) ----------------------------
    def _visite_tazi(self):
        from apps.crm.models import Lead

        lead = Lead.objects.create(
            company=self.company, nom='Tazi', prenom='Fatima',
            ville='Mohammedia')
        return self._visite(
            lead=lead, commercial=self.commercial,
            date_prevue=datetime.date(2026, 12, 7),
            heure_debut=datetime.time(15, 0), duree_minutes=60)

    def test_avis320_ligne_resume_nom_et_ville_en_fin(self):
        ligne = selectors.ligne_resume_visite(self._visite_tazi())
        self.assertEqual(list(ligne)[-2:], ['lead_nom', 'ville'])
        self.assertEqual(ligne['lead_nom'], 'Fatima Tazi')
        self.assertEqual(ligne['ville'], 'Mohammedia')
        self.assertEqual(list(ligne)[:5],
                         ['id', 'statut', 'statut_libelle', 'gabarit',
                          'date_prevue'])

    def test_avis320_ligne_liste_creneau_technicien_completude(self):
        visite = self._visite_tazi()
        ligne = selectors.ligne_visite_terrain(visite)
        self.assertEqual(list(ligne)[-4:], [
            'heure_debut', 'duree_minutes', 'technicien',
            'completude_pourcent'])
        self.assertEqual(ligne['heure_debut'], '15:00')
        self.assertEqual(ligne['duree_minutes'], 60)
        self.assertEqual(ligne['technicien']['id'], self.commercial.id)
        self.assertEqual(
            ligne['completude_pourcent'],
            selectors.ligne_resume_visite(visite)['completude_pourcent'])

    def test_avis320_ligne_lead_creneau_et_lien(self):
        visite = self._visite_tazi()
        ligne = selectors.ligne_visite_pour_lead(visite)
        self.assertEqual(list(ligne)[-3:],
                         ['heure_debut', 'duree_minutes', 'url'])
        self.assertEqual(ligne['heure_debut'], '15:00')
        self.assertEqual(ligne['url'], f'/visites/{visite.id}')

    def test_avis320_ligne_ma_journee_type_et_points(self):
        visite = self._visite_tazi()
        ligne = selectors.ligne_ma_journee(visite)
        self.assertEqual(list(ligne)[-3:],
                         ['gabarit', 'points_faits', 'points_total'])
        self.assertEqual(ligne['gabarit'], 'toiture')
        complet = selectors.contexte_visite_terrain(visite)['completude']
        self.assertEqual(ligne['points_faits'], complet['faits'])
        self.assertEqual(ligne['points_total'], complet['total'])
        sans_heure = selectors.ligne_ma_journee(self._visite())
        self.assertIsNone(sans_heure['heure_debut'])


def Lead_agricole(test):
    """Un lead agricole de la société du test (gabarit ``point_eau``)."""
    from apps.crm.models import Lead

    return Lead.objects.create(company=test.company, nom='Ferme',
                               type_installation='agricole')
