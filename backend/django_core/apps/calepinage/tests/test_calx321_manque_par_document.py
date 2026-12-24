"""CALX321 — nommer, donnée par donnée, ce qui manque à chaque document.

Ce qui est prouvé ici, sur le contrat POSÉ SEUL (PACT10, CALX291)
``contract_samples/calepinage_documents.json`` :

* un calepinage VIDE (aucune conception) sert EXACTEMENT l'``exemple_vide``
  committé — les neuf codes, chacun ``disponible: false`` avec le motif ET
  le ``manque`` MOT POUR MOT de l'exemple ;
* chaque ``champ`` publié dans un ``manque`` est celui RÉELLEMENT levé par
  le service concerné — jamais un texte inventé pour l'occasion (le test
  déclenche un vrai refus, via une clé de coût interdite, et compare) ;
* les pièces dont la disponibilité dépend d'une donnée SPÉCIFIQUE
  (``rapport_ombrage`` : accès solaire ; ``plan_cablage`` : chaînage
  électrique + cheminements) sont départagées CORRECTEMENT quand la base
  (conception + résultat) est acquise mais que cette donnée précise manque
  encore ;
* l'ancien endpoint ``sorties/`` (CAL175) n'a pas bougé ;
* en base (CI) : ``GET …/documents/`` sert l'inventaire, borné société,
  et son échantillon « plein » reprend la forme de l'exemple committé.

UN CHOIX FONDATEUR DE PORTÉE, EXPLICITEMENT NOTÉ ICI
-----------------------------------------------------
Le texte de la tâche CALX321 (``docs/PLAN2.md``) mentionne une entrée
``schema_unifilaire_dxf`` distincte. Le contrat déjà COMMITTÉ par CALX291
(``calepinage_documents.json``) — posé SEUL et EN PREMIER, PACT10 — ne
déclare QUE neuf codes, et la tâche frontend qui le consomme (CALX320)
affirme littéralement « 9 documents servis ⇒ 9 lignes ». Le besoin réel
derrière ``schema_unifilaire_dxf`` (le schéma unifilaire chaîné, CALX235)
est COUVERT ici par ``plan_cablage`` (``manque`` nommant
``electrique.chainage``, RÉELLEMENT levé sur le résultat) — jamais par un
dixième code qui romprait le contrat déjà partagé avec la lane frontend.

Run (essais purs) :
    cd backend/django_core
    python -m pytest apps/calepinage/tests/test_calx321_manque_par_document.py -q
"""
from __future__ import annotations

import copy
import json
import pathlib
import unittest
from unittest import mock

from apps.calepinage.services.documents import inventaire_des_documents
from apps.calepinage.services.publics_pieces import publics_servis
from apps.calepinage.views.sorties import inventaire_des_sorties

from .acal_livrables_helpers import LAYOUT_SIMULABLE, patch_materiel
from .test_cal171_planche import LAYOUT
from apps.calepinage.models import Calepinage
from .test_api_liste import BaseApiCalepinage, url_detail
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

RACINE_APP = pathlib.Path(__file__).resolve().parents[1]
CONTRAT = json.loads(
    (RACINE_APP / 'contract_samples' / 'calepinage_documents.json')
    .read_text(encoding='utf-8'))

CODES_NEUF = tuple(d['code'] for d in CONTRAT['exemple']['documents'])


class FauxVide:
    """Un calepinage NU : aucune conception, aucun résultat, aucune base."""

    pk = 2
    devis_id = None
    roof_layout = None
    resultat = None
    company = None
    layout_hash = ''
    version_moteur = ''
    titre = 'Calepinage 2'

    def __str__(self):
        return self.titre


class FauxConceptionSansResultat:
    """Conception enregistrée, AUCUN résultat calculé (état intermédiaire)."""

    pk = 4
    devis_id = None
    roof_layout = {'zones': []}
    resultat = None
    company = None
    layout_hash = 'c' * 64
    version_moteur = 'calepinage-1.0.0'
    titre = 'Calepinage 4'

    def __str__(self):
        return self.titre


class FauxResultatCoute:
    """Conception + résultat PRÉSENTS, mais le résultat porte une clé de
    coût interdite — déclenche un vrai refus ``RapportRefuse`` PUR (aucune
    base, ``verifier_etancheite`` lève avant tout accès DB)."""

    pk = 3
    devis_id = None
    # ACAL219 - une conception REELLEMENT lisible : les huit autres cartes
    # lisent le resultat SERVI, qui se calcule sur le document.
    roof_layout = LAYOUT_SIMULABLE
    # ACAL942 - une simulation DÉPOSÉE (empreinte) : la base est acquise.
    resultat = {'prix_achat': 100, 'simulation': {'hash_entree': 'f' * 64}}
    company = None
    layout_hash = 'b' * 64
    version_moteur = 'calepinage-1.0.0'
    titre = 'Calepinage 3'

    def __str__(self):
        return self.titre


class FauxEnregistreSansCalcul:
    """ACAL942 - l'état réel après « Enregistrer » : conception ET un
    résultat stocké NON VIDE (l'entrée électrique) mais AUCUNE simulation
    déposée (pas d'empreinte ``simulation.hash_entree``)."""

    pk = 5
    devis_id = None
    roof_layout = LAYOUT_SIMULABLE
    resultat = {'entree_electrique': {'module_produit': 1}}
    company = None
    layout_hash = 'd' * 64
    version_moteur = 'calepinage-1.0.0'
    titre = 'Calepinage 5'

    def __str__(self):
        return self.titre


class SansBaseMixin:
    """Clôture M4 — ``_versions_pour`` (CALX322) ET ``_images_pour``
    (CALX302) lisent ``records.Attachment`` en BASE : les essais PURS de ce
    fichier les doublent par ``[]`` (le contenu de ``versions[]``/``images[]``
    appartient aux essais EnBase, pas à ceux-ci)."""

    def setUp(self):
        for cible in ('apps.calepinage.services.documents._versions_pour',
                      'apps.calepinage.services.documents._images_pour'):
            patcheur = mock.patch(cible, return_value=[])
            patcheur.start()
            self.addCleanup(patcheur.stop)


class InventaireVideTest(SansBaseMixin, unittest.TestCase):
    """Un calepinage nu sert EXACTEMENT ``exemple_vide`` (essai PUR)."""

    def test_neuf_codes_dans_l_ordre_du_contrat(self):
        servi = inventaire_des_documents(FauxVide())
        self.assertEqual([d['code'] for d in servi['documents']],
                         list(CODES_NEUF))

    def test_le_vide_ne_presume_pas_d_un_toit(self):
        """Sans conception, la surface (toit, sol, ombrière) est inconnue : aucune carte ne dit « toit »."""
        inventaire = inventaire_des_documents(FauxVide())
        # D107-9 — les publics servent des CODES de pièces (``plan_toiture_pdf``),
        # pas un texte d'écran : seuls leurs libellés sont lus.
        textes = json.dumps([
            {**i, 'publics': [p['libelle'] for p in i['publics']]}
            for i in (inventaire, CONTRAT['exemple_vide'])], ensure_ascii=False)
        self.assertNotIn('toit', textes.lower())

    def test_correspond_mot_pour_mot_a_l_exemple_vide_committe(self):
        servi = inventaire_des_documents(FauxVide())
        attendu = copy.deepcopy(CONTRAT['exemple_vide'])
        # ACAL220 sert les deux cartes réécrites par ACAL14 (contrat v2 :
        # fin de chantier en POST sans « .pdf », diagramme des pertes en SVG
        # serveur) : l'exemple vide committé est servi tel quel.
        self.assertEqual(servi['calepinage'], attendu['calepinage'])
        self.assertEqual(servi['layout_hash'], attendu['layout_hash'])
        self.assertEqual(servi['version_moteur'], attendu['version_moteur'])
        self.assertEqual(servi['langue'], attendu['langue'])
        self.assertEqual(servi['images'], attendu['images'])
        self.assertEqual(len(servi['documents']), len(attendu['documents']))
        for servie, attendue in zip(servi['documents'], attendu['documents']):
            self.assertEqual(servie['code'], attendue['code'])
            self.assertEqual(servie['libelle'], attendue['libelle'])
            self.assertEqual(servie['format'], attendue['format'])
            self.assertEqual(servie['endpoint'], attendue['endpoint'])
            self.assertEqual(servie['produit_par'], attendue['produit_par'])
            self.assertEqual(servie['disponible'], attendue['disponible'])
            self.assertEqual(servie['motif_indisponible'],
                             attendue['motif_indisponible'])
            self.assertEqual(servie['manque'], attendue['manque'])
            self.assertEqual(servie['versions'], attendue['versions'])
            # ACAL220 - contrat v2.
            for cle in ('methode', 'langues', 'apercu', 'autres_formats'):
                self.assertEqual(servie[cle], attendue[cle],
                                 '%s.%s' % (servie['code'], cle))

    def test_champ_roof_layout_en_premier_jamais_resultat(self):
        """Sans AUCUNE conception, c'est ``roof_layout`` qui est nommé —
        jamais ``resultat`` (il n'y a même pas de conception à calculer)."""
        servi = inventaire_des_documents(FauxVide())
        for document in servi['documents']:
            self.assertEqual(document['manque'][0]['champ'], 'roof_layout')


class InventaireEtatIntermediaireTest(SansBaseMixin, unittest.TestCase):
    """Conception seule, sans résultat : le champ nommé devient ``resultat``
    (essai PUR — ``company=None`` évite tout accès DB de résolution de
    langue)."""

    def test_champ_resultat_quand_la_conception_existe_seule(self):
        servi = inventaire_des_documents(FauxConceptionSansResultat())
        for document in servi['documents']:
            self.assertFalse(document['disponible'])
            self.assertEqual(document['manque'][0]['champ'], 'resultat')

    def test_motif_dit_qu_il_manque_le_calcul_pas_la_conception(self):
        """ACAL942 - « Conception enregistrée — il manque le calcul »."""
        servi = inventaire_des_documents(FauxConceptionSansResultat())
        for document in servi['documents']:
            self.assertTrue(document['motif_indisponible'].startswith(
                'Conception enregistrée'), document['code'])
            self.assertNotIn('Aucune conception',
                             document['motif_indisponible'])

    def test_rapport_etude_sans_simulation_dit_le_meme_motif(self):
        """R13/ACAL942 - conception + résultat stocké SANS simulation (une
        copie, un enregistrement jamais calculé) : la carte Rapport d'étude
        dit « il manque le calcul » comme la Note de calcul, jamais « Aucun
        résultat de moteur enregistré »."""
        from apps.calepinage.services.documents import (
            MOTIF_SANS_SIMULATION_DOCUMENT, _etat_du_document)
        from apps.calepinage.services.rapport import (
            SANS_RESULTAT, RapportRefuse)
        refus = RapportRefuse(SANS_RESULTAT, champ='resultat')
        disponible, motif, manque = _etat_du_document(
            'rapport_etude', FauxConceptionSansResultat(), {}, refus)
        self.assertFalse(disponible)
        self.assertEqual(motif, MOTIF_SANS_SIMULATION_DOCUMENT)
        self.assertEqual(manque[0]['champ'], 'resultat')

    def test_correspond_a_l_exemple_sans_calcul_committe(self):
        servi = inventaire_des_documents(FauxConceptionSansResultat())
        attendu = CONTRAT['exemple_sans_calcul']['documents']
        self.assertEqual(len(servi['documents']), len(attendu))
        for servie, attendue in zip(servi['documents'], attendu):
            self.assertEqual(servie['code'], attendue['code'])
            self.assertEqual(servie['motif_indisponible'],
                             attendue['motif_indisponible'])
            self.assertEqual(servie['manque'], attendue['manque'])

    def test_resultat_non_vide_sans_simulation_dit_il_manque_le_calcul(self):
        """ACAL942 - un résultat stocké NON VIDE mais jamais simulé (état
        après « Enregistrer ») : CHAQUE carte est indisponible, porte
        « Conception enregistrée — il manque le calcul » et nomme
        ``resultat`` — aucune ne se dit prête (as-built, export, aperçu),
        aucune ne donne un autre motif (câblage, ombrage)."""
        from apps.calepinage.services.documents import (
            MOTIF_SANS_SIMULATION_DOCUMENT)
        servi = inventaire_des_documents(FauxEnregistreSansCalcul())
        self.assertEqual(len(servi['documents']), len(CODES_NEUF))
        for document in servi['documents']:
            self.assertFalse(document['disponible'], document['code'])
            self.assertEqual(document['motif_indisponible'],
                             MOTIF_SANS_SIMULATION_DOCUMENT, document['code'])
            self.assertEqual(document['manque'][0]['champ'], 'resultat',
                             document['code'])

    def test_langue_et_empreintes_publiees_meme_sans_resultat(self):
        """``layout_hash``/``version_moteur``/``langue`` ne dépendent QUE de
        la conception — jamais du résultat (même discipline du null que
        ``sorties/``)."""
        servi = inventaire_des_documents(FauxConceptionSansResultat())
        self.assertEqual(servi['layout_hash'], 'c' * 64)
        self.assertEqual(servi['version_moteur'], 'calepinage-1.0.0')
        self.assertEqual(servi['langue'], 'fr')


class ChampReellementLeveTest(unittest.TestCase):
    """Chaque ``champ`` publié correspond au champ RÉELLEMENT levé par le
    service — jamais un texte inventé (essai PUR, ``verifier_etancheite``
    lève avant tout accès base).

    Trois des neuf codes sortent ``disponible`` sur ce fixture : leur
    ``versions[]`` (CALX322) lit alors ``records.Attachment`` en BASE — hors
    du périmètre de CET essai (qui porte sur ``manque``, pas sur les
    versions). ``_versions_pour`` est donc doublé par ``[]``, sans quoi cet
    essai PUR échouerait au premier accès base."""

    def setUp(self):
        SansBaseMixin.setUp(self)
        self.materiel = patch_materiel()
        self.materiel.start()
        self.addCleanup(self.materiel.stop)
        self.servi = inventaire_des_documents(FauxResultatCoute())
        self.par_code = {d['code']: d for d in self.servi['documents']}

    def test_rapport_etude_nomme_la_cle_de_cout_reellement_levee(self):
        document = self.par_code['rapport_etude']
        self.assertFalse(document['disponible'])
        self.assertEqual(document['manque'][0]['champ'], 'resultat.prix_achat')
        self.assertIn('prix_achat', document['motif_indisponible'])

    def test_rapport_ombrage_nomme_l_acces_solaire_manquant(self):
        document = self.par_code['rapport_ombrage']
        self.assertFalse(document['disponible'])
        self.assertEqual(
            document['manque'][0]['champ'],
            'roof_layout.zones[].geometry.solarAccess.values')

    def test_consigne_ombrage_sans_bouton_calculer(self):
        # ACAL732 - aucun bouton « Calculer » n'existe : la consigne dit
        # de saisir une ombre ou un obstacle avec sa hauteur, puis
        # d'enregistrer.
        ligne = self.par_code['rapport_ombrage']['manque'][0]
        self.assertNotIn('Calculer', ligne['ou_saisir'])
        self.assertNotIn('bouton', ligne['ou_saisir'])
        self.assertIn('hauteur', ligne['ou_saisir'])
        self.assertIn('enregistrer', ligne['ou_saisir'])
        self.assertIsNone(ligne['onglet'])

    def test_plan_cablage_nomme_le_seul_chainage(self):
        # ACAL219 - le rendu ne lit jamais ``troncons`` : seul le chainage
        # servi conditionne la carte (``test_acal_inventaire_vrai`` prouve
        # le cas disponible sur la chaine reelle).
        # Sans chainage = AUCUN matériel désigné : la même conception lue
        # SANS le matériel injecté du ``setUp`` ne publie aucun chaînage (le
        # cas chaîné, lui, rend la carte disponible — voir
        # ``test_plan_cablage_disponible_avec_le_materiel``).
        self.materiel.stop()
        servi = inventaire_des_documents(FauxResultatCoute())
        document = {d['code']: d for d in servi['documents']}['plan_cablage']
        self.assertFalse(document['disponible'])
        champs = {ligne['champ'] for ligne in document['manque']}
        self.assertEqual(champs, {'electrique.chainage'})

    def test_plan_cablage_disponible_avec_le_materiel(self):
        # ACAL219 — module et onduleur connus, la conception se chaîne : la
        # carte est disponible sans aucun manque.
        document = self.par_code['plan_cablage']
        self.assertTrue(document['disponible'])
        self.assertEqual(document['manque'], [])

    def test_plan_cablage_indisponible_si_l_affectation_porte_un_cout(self):
        # ACAL1721 — le DXF de pose écrit les chaînes de cette même table :
        # refusée par le pare-feu de montants, la carte ne se dit pas prête.
        from apps.calepinage.services.rapport import RapportRefuse

        with mock.patch(
                'apps.calepinage.services.rapport.verifier_etancheite',
                side_effect=RapportRefuse('coût', champ='electrique.affectation')):
            servi = inventaire_des_documents(FauxResultatCoute())
        document = {d['code']: d for d in servi['documents']}['plan_cablage']
        self.assertFalse(document['disponible'])
        self.assertEqual(document['manque'][0]['champ'], 'electrique.affectation')

    def test_les_pieces_sans_service_dedie_restent_disponibles(self):
        """La BASE (conception+résultat) suffit pour ``export_projet_json``
        et ``presentation_compacte`` : aucune donnée supplémentaire."""
        for code in ('export_projet_json', 'presentation_compacte'):
            self.assertTrue(self.par_code[code]['disponible'], code)
            self.assertEqual(self.par_code[code]['manque'], [])

    def test_asbuilt_et_dossier_disponibles_des_que_la_base_existe(self):
        """ACAL220 - le service as-built ne refuse jamais ; le dossier de
        fin de chantier se produit des qu'une piece fusionnable existe.
        Plus aucune « preuve terrain » n'est exigee (la porte d'images ne
        conditionne ni l'un ni l'autre)."""
        for code in ('document_asbuilt', 'dossier_fin_chantier'):
            self.assertTrue(self.par_code[code]['disponible'], code)
            self.assertEqual(self.par_code[code]['manque'], [])

    def test_manuel_indisponible_sans_gabarit_actif(self):
        """ACAL220 - sans gabarit « manuel » actif (ici : aucune societe),
        la carte le dit en nommant le champ ``gabarit``."""
        document = self.par_code['manuel_proprietaire']
        self.assertFalse(document['disponible'])
        self.assertEqual(document['manque'][0]['champ'], 'gabarit')

    def test_diagramme_de_pertes_suit_la_cascade_du_resultat(self):
        """Clôture M4 — le diagramme est rendu CÔTÉ SERVEUR depuis
        ``resultat['cascade']`` (CALX308) : sans cascade il est
        indisponible en NOMMANT ``cascade``, jamais une image."""
        document = self.par_code['diagramme_pertes']
        self.assertFalse(document['disponible'])
        self.assertEqual(document['manque'][0]['champ'], 'cascade')

    def test_diagramme_sans_simulation_dit_le_meme_motif_que_le_rapport(self):
        """Sans simulation lancee, le diagramme dit « lancez la simulation »
        (le motif du rapport d'etude), pas « aucune cascade calculee »."""
        from apps.calepinage.services.documents import (
            MOTIF_SANS_SIMULATION_DOCUMENT)
        document = self.par_code['diagramme_pertes']
        self.assertFalse(document['disponible'])
        self.assertEqual(document['motif_indisponible'], MOTIF_SANS_SIMULATION_DOCUMENT)
        self.assertNotIn('Aucune cascade', document['motif_indisponible'])


class SortiesInchangeTest(unittest.TestCase):
    """``sorties/`` (CAL175) continue de servir sa forme d'ORIGINE — cette
    tâche ne l'a pas touché."""

    def test_inventaire_des_sorties_sert_toujours_ses_douze_codes(self):
        class FauxSortie:
            pk = 9
            roof_layout = None
            resultat = None
            layout_hash = ''
            version_moteur = ''
            company = None
            titre = 'Sortie'
            roof_image = None

            def __str__(self):
                return self.titre

        servi = inventaire_des_sorties(FauxSortie())
        self.assertEqual(
            [s['code'] for s in servi['sorties']],
            ['planche_pdf', 'planche_svg', 'planche_png', 'plan_pose_pdf',
             'plan_toiture_pdf', 'plan_masse_pdf', 'note_calcul_pdf', 'dxf',
             'tableur_xlsx', 'tableur_csv', 'image_3d', 'pack_technique',
             'plan_lestage_pdf'])
        # Lot 69 — une sortie neuve doit dire à qui elle est destinée.
        classes = {c for p in publics_servis() for c in p['codes']}
        self.assertEqual([s['code'] for s in servi['sorties']
                          if s['code'] not in classes], [])


if __name__ == '__main__':  # pragma: no cover
    unittest.main()


# ═══════════════════════════════════════════════════════════════════════
# EN BASE (CI) — câblage réel, société, permission
# ═══════════════════════════════════════════════════════════════════════
#
# Écrit ici mais NON EXÉCUTÉ localement (pas de Postgres sur ce poste de
# lane) : la CI valide. Utilise le même patron que
# ``test_calx308_diagramme_pertes_svg.py::EndpointDiagrammeEnBaseTest``.


class EndpointDocumentsEnBaseTest(BaseApiCalepinage):
    """``GET …/documents/`` — câblage, société, forme de l'inventaire."""

    def setUp(self):
        super().setUp()
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Villa Anfa',
            roof_layout=copy.deepcopy(LAYOUT), layout_hash='a' * 64,
            version_moteur='calepinage-1.0.0',
            resultat={'prix_achat_absent': True})
        self.etranger = Calepinage.objects.create(
            company=self.autre, lead_id=7, titre='Voisine',
            roof_layout=copy.deepcopy(LAYOUT), resultat={'ok': True})
        self.vide = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Vide')

    def test_neuf_documents_sont_servis(self):
        reponse = self.api.get(f'{url_detail(self.calepinage.pk)}documents/')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(len(reponse.data['documents']), len(CODES_NEUF))
        self.assertEqual([d['code'] for d in reponse.data['documents']],
                         list(CODES_NEUF))

    def test_calepinage_vide_sert_l_exemple_vide(self):
        reponse = self.api.get(f'{url_detail(self.vide.pk)}documents/')
        self.assertEqual(reponse.status_code, 200)
        for document in reponse.data['documents']:
            self.assertFalse(document['disponible'])
            self.assertEqual(document['manque'][0]['champ'], 'roof_layout')

    def test_route_resultat_non_simule_dit_il_manque_le_calcul(self):
        """ACAL942 - le chemin de l'écran (``views/documents.py``) :
        résultat stocké non vide, jamais simulé ⇒ les neuf cartes disent
        « il manque le calcul »."""
        from apps.calepinage.services.documents import (
            MOTIF_SANS_SIMULATION_DOCUMENT)
        reponse = self.api.get(f'{url_detail(self.calepinage.pk)}documents/')
        self.assertEqual(reponse.status_code, 200)
        for document in reponse.data['documents']:
            self.assertFalse(document['disponible'], document['code'])
            self.assertEqual(document['motif_indisponible'],
                             MOTIF_SANS_SIMULATION_DOCUMENT, document['code'])

    def test_co2_omis_nomme_le_reglage_tant_que_le_facteur_est_nu(self):
        """D-ACAL-374 — l'écran dit quel réglage renseigner quand le
        rapport d'étude n'imprime pas le CO₂ évité."""
        self.calepinage.resultat = {'simulation': {'hash_entree': 'h'}}
        self.calepinage.save(update_fields=['resultat'])
        url = f'{url_detail(self.calepinage.pk)}documents/'
        complet = {'g_kwh': 630, 'kg_kwh': 0.63, 'source': 'Essai',
                   'date': '2026-01-15'}
        cible = 'apps.parametres.selectors.facteur_co2_reseau'
        for facteur in (None, dict(complet, date=None)):
            with mock.patch(cible, return_value=facteur):
                motif = self.api.get(url).data['co2_omis']['motif']
            for reglage in ('Facteur d’émission du réseau', 'source', 'date'):
                self.assertIn(reglage, motif)
        with mock.patch(cible, return_value=complet):
            self.assertIsNone(self.api.get(url).data['co2_omis'])

    def test_une_autre_societe_est_introuvable(self):
        reponse = self.api.get(f'{url_detail(self.etranger.pk)}documents/')
        self.assertEqual(reponse.status_code, 404)

    def test_technicien_sans_droit_est_refuse_403(self):
        reponse = self.api_sans.get(
            f'{url_detail(self.calepinage.pk)}documents/')
        self.assertEqual(reponse.status_code, 403)
