"""ACAL226 - le rapport d'etude SERVI est pagine, sommaire, annexes.

ACAL227 - et il se termine (avant les fiches constructeur) par le schema
unifilaire NATIF du calepinage ; sans schema, aucune page vide et le motif
est dit dans la section electrique ; la piece schema du dossier
reglementaire sort de la MEME fonction (``bloc_schema_unifilaire``).

Un calepinage simule par les VRAIS ecrivains ; WeasyPrint et PyMuPDF REELS
(``@tag('pdf')``, hors du palier CI leger - meme regime que
``test_calx306_pages_rapport.py``). Les fiches constructeur sont injectees par
le seam DOCUMENTE de ``rendre_rapport_avec_annexes`` (``recuperer_pdf``) : le
stockage MinIO n'est pas l'objet de ces essais.

Run :
    python manage.py test apps.calepinage.tests.test_acal_rapport_etude_servi
"""
import copy
import importlib
import json
import pathlib
import unittest
from html import escape
from unittest import mock

from django.core.cache import cache
from django.test import tag

from apps.calepinage.models import Calepinage, ParametresCalepinage
from apps.calepinage.services.documents import mise_en_page
from apps.calepinage.services.rapport import (
    construire_rapport, html_du_rapport, rendre_rapport,
)
from apps.calepinage.services.rapport import systeme
from apps.calepinage.services.rapport.mise_en_page import _pages_attendues
from apps.calepinage.services.simulation import simuler_calepinage

from .acal_livrables_helpers import (
    calepinage_simule_reel, exiger_bibliotheques_pdf, patch_materiel,
)
from .test_acal_sld_conception_reelle import BaseConceptionReelle
from .test_api_liste import BaseApiCalepinage, url_detail
from .test_cal171_planche import LAYOUT
from .test_calx297_rapport_etude import PDF, resultat
from .test_calx5_simulation import (
    LAYOUT as LAYOUT_SIMULABLE, REGLAGES, _ClientRejoue,
)

OPTIONS = dict(site={}, identite={}, styles={}, etat={})
ANNEXE_AVEC_PDF = {'famille': 'onduleur', 'designation': 'ONDULEUR-ESSAI',
                   'pdf_key': 'fiches/onduleur.pdf', 'pdf_filename': 'o.pdf',
                   'motif': ''}
ANNEXE_SANS_PDF = {'famille': 'panneau', 'designation': 'MODULE-ESSAI',
                   'pdf_key': None, 'pdf_filename': '',
                   'motif': systeme.MENTION_PDF_ABSENT}


def _pdf_constructeur(texte, pages=2):
    import fitz

    document = fitz.open()
    for rang in range(pages):
        page = document.new_page()
        page.insert_text((72, 72), '%s page %d' % (texte, rang + 1))
    octets = document.tobytes()
    document.close()
    return octets


def _texte(octets):
    import fitz

    document = fitz.open(stream=octets, filetype='pdf')
    try:
        return [page.get_text() for page in document]
    finally:
        document.close()


@tag('pdf')
class RapportEtudeServiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        try:
            importlib.import_module('fitz')
            importlib.import_module('weasyprint')
        except Exception:  # bibliotheques natives absentes
            raise unittest.SkipTest('WeasyPrint ou PyMuPDF indisponible')
        cls.pivot = calepinage_simule_reel()

    def setUp(self):
        materiel = patch_materiel()
        materiel.start()
        self.addCleanup(materiel.stop)

    def test_pdf_servi_contient_sommaire_et_annexes(self):
        octets = rendre_rapport(self.pivot, **OPTIONS)
        pages = _texte(octets)
        self.assertIn('Sommaire', pages[1])           # sommaire en page 2
        rapport = construire_rapport(self.pivot, **OPTIONS)
        attendues = _pages_attendues(rapport)
        self.assertEqual(len(pages), sum(attendues.values()))

        annexe = _pdf_constructeur('FICHE-CONSTRUCTEUR')
        with mock.patch.object(systeme, 'annexes_pdf',
                               return_value=[ANNEXE_AVEC_PDF]):
            fusionne, manques = systeme.rendre_rapport_avec_annexes(
                self.pivot, octets,
                recuperer_pdf=lambda cle: (annexe, None))
        textes = _texte(fusionne)
        self.assertEqual(manques, [])
        # une page separatrice + les deux pages du PDF constructeur
        self.assertEqual(len(textes), len(pages) + 1 + 2)
        self.assertTrue(any('FICHE-CONSTRUCTEUR page 1' in t for t in textes))

    def test_fiche_sans_pdf_n_ajoute_aucune_page(self):
        octets = rendre_rapport(self.pivot, **OPTIONS)
        with mock.patch.object(systeme, 'annexes_pdf',
                               return_value=[ANNEXE_SANS_PDF]):
            fusionne, manques = systeme.rendre_rapport_avec_annexes(
                self.pivot, octets)
        self.assertEqual(len(_texte(fusionne)), len(_texte(octets)))
        self.assertEqual(len(manques), 1)
        self.assertIn(systeme.MENTION_PDF_ABSENT, manques[0])
        # ... et elle est DITE dans la section systeme du rapport.
        with mock.patch(
                'apps.calepinage.services.rapport._annexes_du_calepinage',
                return_value=[ANNEXE_SANS_PDF]):
            html = html_du_rapport(self.pivot, paginer=False, **OPTIONS)
        self.assertIn(systeme.MENTION_PDF_ABSENT, html)

    def test_apercu_html_et_pdf_partagent_la_meme_mise_en_page(self):
        self.assertIs(mise_en_page('rapport_etude'), html_du_rapport)
        import core.pdf

        with mock.patch.object(core.pdf, 'render_pdf',
                               wraps=core.pdf.render_pdf) as rendu:
            rendre_rapport(self.pivot, **OPTIONS)
        html_pdf = rendu.call_args_list[-1].kwargs['html']
        self.assertEqual(html_pdf, html_du_rapport(self.pivot, **OPTIONS))
        self.assertIn('Sommaire', html_pdf)


def _pages(octets):
    from apps.calepinage.services.pack_technique import compter_pages

    return compter_pages(octets)


def _sans_espaces(texte):
    return ' '.join(str(texte).split())


@tag('pdf')
class SchemaJointAuRapportTest(BaseConceptionReelle):
    """ACAL227 - calepinage reel (Produit et fiches en base, aucune
    doublure du schema ni du materiel)."""

    def setUp(self):
        exiger_bibliotheques_pdf()
        super().setUp()
        self._norme_francaise()
        # ACAL2041 - le rapport ne se rend que d'un calcul qui a eu lieu
        # (ACAL111 / ACAL959) : la simulation est ecrite par le vrai ecrivain,
        # sur les reglages SAISIS de la societe (mode et fenetre meteo) et
        # une pose simulable ; la meteo est REJOUEE, le materiel reste reel.
        ParametresCalepinage.objects.filter(company=self.company).update(
            simulation=copy.deepcopy(REGLAGES['simulation']))
        self.calepinage.roof_layout = copy.deepcopy(LAYOUT_SIMULABLE)
        self.calepinage.save(update_fields=['roof_layout'])
        self._simuler(self.calepinage)

    def _simuler(self, calepinage):
        simuler_calepinage(calepinage, client=_ClientRejoue(),
                           enregistrer=True)
        calepinage.refresh_from_db()

    def _corps_seul(self, calepinage):
        import core.pdf

        return core.pdf.render_pdf(
            html=html_du_rapport(calepinage, **OPTIONS),
            company=calepinage.company)

    def test_schema_unifilaire_joint_au_rapport(self):
        from apps.calepinage.services.rapport.electrique import (
            bloc_schema_unifilaire,
        )

        schema, motif = bloc_schema_unifilaire(self.calepinage)
        self.assertIsNone(motif)
        octets = rendre_rapport(self.calepinage, **OPTIONS)
        self.assertEqual(
            _pages(octets),
            _pages(self._corps_seul(self.calepinage)) + _pages(schema))
        # Le schema FERME le rapport (aucune fiche constructeur ici).
        nombre = _pages(schema)
        self.assertEqual(_texte(octets)[-nombre:], _texte(schema))

    def test_un_seul_rendu_du_corps_donne_le_meme_pdf_qu_avant(self):
        """ACAL1307 — le corps rendu UNE fois porte les mêmes pages, le même
        sommaire et le même « page X / N » que l'enchaînement d'avant (corps
        natif, jonction du schéma, second rendu au vrai total)."""
        import core.pdf
        from apps.calepinage.services.rapport import _total_apres_jonction
        from apps.calepinage.services.rapport.electrique import (
            rendre_rapport_avec_schema,
        )

        company = self.calepinage.company
        with mock.patch.object(core.pdf, 'render_pdf',
                               wraps=core.pdf.render_pdf) as rendu:
            octets = rendre_rapport(self.calepinage, **OPTIONS)
        self.assertEqual(rendu.call_count, 2)  # le schéma, puis le corps
        html = html_du_rapport(self.calepinage, **OPTIONS)
        corps = core.pdf.render_pdf(html=html, company=company)
        joints, _motif = rendre_rapport_avec_schema(
            self.calepinage, corps, company=company)
        avant = _total_apres_jonction(html, corps, joints, company=company)
        self.assertGreater(_pages(avant), _pages(corps))
        self.assertEqual(_texte(octets), _texte(avant))

    def test_sans_schema_aucune_page_vide_et_motif_dit(self):
        from apps.calepinage.models import Calepinage
        from apps.calepinage.services.electrique import enregistrer_entree
        from apps.calepinage.services.rapport.electrique import (
            MOTIF_SCHEMA_INDISPONIBLE,
        )

        # Module designe, onduleur NON designe : le schema ne se dessine pas.
        muet = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Sans onduleur',
            roof_layout=self.calepinage.roof_layout)
        entree = {'module_produit': self.module.pk,
                  'temperature_min_c': -5.0, 'temperature_max_c': 70.0}
        # La simulation exige les deux appareils ; l'onduleur est ensuite
        # retire (le resultat enregistre reste celui d'un calcul qui a eu lieu).
        enregistrer_entree(muet, dict(entree,
                                      onduleur_produit=self.onduleur.pk))
        self._simuler(muet)
        enregistrer_entree(muet, dict(entree, onduleur_produit=None))
        muet.refresh_from_db()
        octets = rendre_rapport(muet, **OPTIONS)
        self.assertEqual(_pages(octets), _pages(self._corps_seul(muet)))
        html = html_du_rapport(muet, paginer=False, **OPTIONS)
        debut = html.index('data-section="electrique"')
        section = html[debut:html.index('</section>', debut)]
        self.assertIn('data-motif="schema_unifilaire"', section)
        # Le HTML échappe l'apostrophe du motif (``html.escape``) : on le
        # cherche tel que la section l'émet.
        self.assertIn(escape(MOTIF_SCHEMA_INDISPONIBLE[:-1]), section)
        self.assertIn(MOTIF_SCHEMA_INDISPONIBLE[:-1],
                      _sans_espaces(' '.join(_texte(octets))))

    def test_dossier_reglementaire_reutilise_la_meme_piece_schema(self):
        from apps.calepinage.services.rapport import electrique
        from apps.calepinage.services.reglementaire import _rendus_du_module

        with mock.patch.object(electrique, 'bloc_schema_unifilaire',
                               wraps=electrique.bloc_schema_unifilaire) as fn:
            octets = rendre_rapport(self.calepinage, **OPTIONS)
            piece = _rendus_du_module(
                self.calepinage, self.company)['schema_unifilaire']()
        self.assertEqual(fn.call_count, 2)
        nombre = _pages(piece)
        self.assertEqual(_texte(octets)[-nombre:], _texte(piece))


class PreparationDuRapportEnBaseTest(BaseApiCalepinage):
    """ACAL2174 — la route sert un ÉTAT : en cours (202), prêt (200 PDF) ou
    échec (409 nommé). La tâche n'est lancée qu'une fois par préparation."""

    def setUp(self):
        super().setUp()
        # SQLite rend les mêmes ids après l'annulation d'un test : sans vidage,
        # un état resté en cache serait relu. PostgreSQL ne réémet jamais un id.
        cache.clear()
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk,
            titre='Villa Anfa', roof_layout=LAYOUT,
            layout_hash='a' * 64, resultat=resultat())
        self.url = f'{url_detail(self.calepinage.pk)}rapport-etude.pdf/'
        self.envois = []
        for patch in (
                mock.patch('celery.app.task.Task.delay', autospec=True,
                           side_effect=lambda tache, **kw:
                           self.envois.append((tache, kw))),
                mock.patch(
                    'apps.calepinage.services.electrique.resultat_calepinage',
                    return_value=resultat())):
            patch.start()
            self.addCleanup(patch.stop)

    def _travailler(self, **rendu):
        """Le travailleur exécute la dernière préparation envoyée."""
        tache, kwargs = self.envois[-1]
        with mock.patch('core.pdf.render_pdf', **rendu) as moteur:
            tache.apply(kwargs=kwargs)
        return moteur

    def _en_cours(self):
        reponse = self.api.get(self.url)
        self.assertEqual(reponse.status_code, 202, reponse.content[:300])
        attendu = self._preparation()['en_cours']
        self.assertEqual(reponse.status_code, attendu['statut'])
        self.assertEqual(reponse.json(), attendu['corps'])

    def _preparation(self):
        chemin = (pathlib.Path(__file__).resolve().parent.parent
                  / 'contract_samples' / 'rapport_etude.json')
        return json.loads(chemin.read_text(encoding='utf-8'))['preparation']

    def test_en_cours_puis_pret(self):
        with mock.patch('core.pdf.render_pdf') as moteur:
            self._en_cours()
            self._en_cours()
        moteur.assert_not_called()  # la requête ne met rien en page
        self.assertEqual(len(self.envois), 1)
        self.assertEqual(self.envois[0][1]['company_id'], self.company.pk)
        self._travailler(return_value=PDF)
        pret = self.api.get(self.url)
        self.assertEqual(pret.status_code, 200)
        self.assertEqual(pret['Content-Type'], 'application/pdf')
        self.assertEqual(pret.content, PDF)
        self.assertEqual(pret['Content-Disposition'],
                         'attachment; filename="rapport-etude-villa-anfa.pdf"')
        # L'issue se lit une fois : le geste suivant prépare à neuf.
        self._en_cours()
        self.assertEqual(len(self.envois), 2)

    def test_en_cours_puis_echec_en_clair_puis_relance(self):
        self._en_cours()
        self._travailler(side_effect=RuntimeError('cairo: boom'))
        echec = self.api.get(self.url)
        self.assertEqual(echec.status_code, 409)
        self.assertEqual(list(echec.json()), ['resultat'])
        self.assertEqual(echec.json(), self._preparation()['echec']['corps'])
        self.assertNotIn('cairo', echec.content.decode('utf-8'))
        self._en_cours()
        self.assertEqual(len(self.envois), 2)

    def test_une_preparation_sans_issue_finit_en_echec(self):
        from apps.calepinage.services.documents import preparation_rapport

        self._en_cours()
        with mock.patch.object(preparation_rapport, 'PERIME_S', -1):
            echec = self.api.get(self.url)
        self.assertEqual(echec.status_code, 409)
        self.assertIn('resultat', echec.json())

    def test_une_donnee_changee_ouvre_une_preparation_neuve(self):
        self._en_cours()
        self._travailler(return_value=PDF)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            titre='Villa Gauthier')
        self._en_cours()
        self.assertEqual(len(self.envois), 2)

    def test_l_etat_n_est_jamais_servi_a_une_autre_societe(self):
        self._en_cours()
        self._travailler(return_value=PDF)
        intrus = Calepinage.objects.create(
            company=self.autre, lead_id=7, titre='Voisine',
            roof_layout=LAYOUT, resultat=resultat())
        reponse = self.api.get(
            f'{url_detail(intrus.pk)}rapport-etude.pdf/?etat=pret')
        self.assertEqual(reponse.status_code, 404)
        self.assertEqual(len(self.envois), 1)
