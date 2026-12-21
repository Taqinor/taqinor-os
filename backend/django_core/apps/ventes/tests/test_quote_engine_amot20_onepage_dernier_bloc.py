"""AMOT20 (C-AMOT-018) — le une-page prouve sa postcondition sur le DERNIER
bloc de la zone (ligne Validité/Acompte/TVA) et sur le HTML RENDU : une note
×60 et trois clauses ×20 ne font plus disparaître en silence les conditions ;
au-delà, note et clauses sont tronquées avec renvoi déclaré « texte intégral
sur la proposition en ligne ». La page reste unique.

Oracle = positions des boîtes composées par WeasyPrint RÉEL (sauté sans
WeasyPrint). Test-du-test : ré-ancrer la mesure sur ``_formes_total_ttc``
seul (retirer ``_bas_bloc_fin`` de ``_mesure_onepage``) ⇒
``test_conditions_visibles`` échoue (« Acompte » hors de la zone).
"""
import re
import unittest

from django.test import SimpleTestCase, TestCase, tag

from apps.ventes.models import Devis
from apps.ventes.quote_engine import generate_devis_premium as G
from apps.ventes.quote_engine.builder import build_quote_data, clean_pdf_options
from apps.ventes.tests._quote_engine_common import (
    make_client, make_company, make_devis, make_user,
)

try:
    __import__('weasyprint')
    _WEASY = True
except (ImportError, OSError):  # bibliothèques natives absentes
    _WEASY = False


def _plat(texte):
    """Espaces normalisées (fin de ligne, insécables) : un libellé se lit
    pareil qu'il tienne sur une ligne ou se coupe sur deux."""
    return ' '.join(texte.split())


def _donnees_onepage(devis, niveau, mode='onepage', **sur):
    """Les données du une-page au niveau de règles ``niveau``, sans ancrage (ni facture ni consommation) : l'aide de
    ``OnepageSansAncrageTests`` et du test de mesure de ``OnepageDernierBlocTests``."""
    Devis.objects.filter(pk=devis.pk).update(regles_calcul=niveau)
    devis.refresh_from_db()
    data = build_quote_data(devis, clean_pdf_options({'pdf_mode': mode}))
    # Le chiffre « sans ancrage » : tarif de repli, aucune donnée réelle.
    return {**data, 'savings_estimated': True, 'factures_reelles': None, 'conso_annuelle_kwh': None,
            'onepage_branche': data.get('onepage_branche') or 'sans', 'eco_s_ann': 7420, **sur}


def _html_onepage(data, mode='onepage'):
    with G._RENDER_LOCK:
        return G.render_html_for({**data, 'pdf_mode': mode})


@unittest.skipUnless(_WEASY, "WeasyPrint absent : mesure impossible")
@tag('pdf')
class OnepageDernierBlocTests(TestCase):
    def setUp(self):
        self.company = make_company(slug='amot20-co', nom='AMOT20')
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)
        self.devis = make_devis(
            self.company, self.user, self.client_obj, [
                ('Panneau mono 550W', '10', '1100'),
                ('Onduleur réseau Huawei 5kW', '1', '8000'),
                ('Structure acier', '10', '300'),
                ('Installation et mise en service', '1', '4000'),
            ], reference='DEV-AMOT20-1')
        Devis.objects.filter(pk=self.devis.pk).update(
            note=('Note longue du commercial pour le client. ' * 60).strip(),
            clauses_appliquees=[
                {'type': 'clause', 'nom': f'Clause {i}',
                 'corps_texte': ('Texte contractuel de la clause. ' * 20)}
                for i in (1, 2, 3)])
        self.devis.refresh_from_db()

    def _rendu(self, langue):
        from weasyprint import HTML
        with G._RENDER_LOCK:
            data = build_quote_data(self.devis, clean_pdf_options(
                {'pdf_mode': 'onepage', 'langue_sortie': langue}))
            html = G.render_html_for({**data, 'pdf_mode': 'onepage'})
            formes_fin = G._formes_bloc_fin()
            formes_ttc = G._formes_total_ttc()
            renvoi = G._renvoi_texte_integral()
        pages = HTML(string=html).render().pages
        return html, pages, formes_fin, formes_ttc, renvoi

    def _boites_visibles(self, page):
        limite = page.height - G.ONEPAGE_FOOTER_PX
        return [b for b in G._boites_texte_onepage(page)
                if b.position_y + b.height <= limite + 0.5]

    def test_conditions_visibles(self):
        for langue in ('fr', 'en', 'ar'):
            with self.subTest(langue=langue):
                html, pages, formes_fin, formes_ttc, renvoi = self._rendu(
                    langue)
                self.assertEqual(len(pages), 1)
                # Boîtes jointes par une ESPACE (ordre de composition) : un
                # libellé de plusieurs mots coupé en fin de ligne reste
                # visible. Nocturnes 25→28/10/2026 : depuis le titre des CGV
                # en tête de ligne (ERR-APDF48, acb748acd), la puce arabe se
                # compose « · 10% بعد » / « التشغيل » sur deux lignes, toutes
                # deux DANS la zone — la jointure « | » y voyait une absence.
                # Chaque boîte reste filtrée sur la zone visible.
                visibles = _plat(' '.join(
                    b.text for b in self._boites_visibles(pages[0])))
                for forme in formes_fin:
                    if forme in html:
                        self.assertIn(_plat(forme), visibles, (langue, forme))
                self.assertTrue(any(f in visibles for f in formes_ttc))

    def test_renvoi_declare(self):
        # Nocturne 38870650403 (12→16/10) : avec la note ×60, le une-page FR
        # tient désormais sans rien tronquer (ligne de conditions mesurée à
        # 928 px pour une limite de 1 050 px) — la troncature déclarée n'était
        # plus exercée. Le cas « au-delà » du module est donc rejoué avec une
        # note ×200 : elle NE PEUT PAS tenir, le renvoi doit être déclaré.
        Devis.objects.filter(pk=self.devis.pk).update(
            note=('Note longue du commercial pour le client. ' * 200).strip())
        self.devis.refresh_from_db()
        html, pages, _f, _t, renvoi = self._rendu('fr')
        self.assertEqual(len(pages), 1)
        visibles = ' | '.join(b.text for b in self._boites_visibles(pages[0]))
        # La clause 2 est imprimée dans la zone visible, ou le texte long a
        # été remplacé par le renvoi déclaré.
        self.assertTrue('Clause 2' in visibles
                        or 'proposition en ligne' in visibles, visibles)
        self.assertIn('texte int&#233;gral sur la proposition en ligne', html)
        # Garde : l'ajustement ne laisse pas l'état tronqué derrière lui.
        self.assertFalse(G.ONEPAGE_TEXTES_TRONQUES)

    def test_acal1220_une_seule_page_sans_trou_ni_titre_orphelin(self):
        import tempfile
        from pathlib import Path
        import fitz
        data = _donnees_onepage(self.devis, 14)
        self.assertIs(data.get('une_page_sans_economie'), True)
        avant = {k: v for k, v in data.items() if k != 'une_page_sans_economie'}
        cellule = '<div style="flex:1;text-align:center;">'
        html, html_avant = _html_onepage(data), _html_onepage(avant)
        self.assertIn('economie_annuelle', html_avant)
        self.assertNotIn('conomie annuelle', html)
        # Le bloc retiré est une cellule entière de la rangée du résumé : ni
        # cellule vide, ni libellé sans valeur.
        self.assertEqual(html.count(cellule), html_avant.count(cellule) - 1)
        with tempfile.TemporaryDirectory() as dossier, G._RENDER_LOCK:
            chemin = G.generate_premium_pdf({**data, 'pdf_mode': 'onepage'}, Path(dossier) / 'une-page.pdf')
            with fitz.open(chemin) as pdf:
                self.assertEqual(len(pdf), 1)
                texte = _plat(''.join(page.get_text() for page in pdf)).lower()
        self.assertNotIn('conomie annuelle', texte)
        self.assertIn('puissance', texte)


class OnepageSansAncrageTests(TestCase):
    """ACAL1033 (D-ACAL-45, D-ACAL-40) — au niveau 15, sans facture ni
    consommation, le une-page n'imprime plus la vignette « Économie annuelle »
    ni son ancre ; avec une consommation, il est inchangé ; au niveau 14 il n'a
    pas de clé ``regles_pose_reelle`` et suit la règle ACAL1220 ci-dessous
    (économie omise sans consommation, sauf devis accepté ou signé avant la
    mise en service de cette règle) ; depuis le 20/12/2026 le PDF complet suit
    la même règle. Mutants : retirer ``ECONOMIES_SANS_ANCRAGE`` de
    ``page_onepage`` ⇒ rouge ; ignorer le niveau ⇒ le cas « niveau 14 »
    rougit ; débrancher le drapeau de ``_sans_economies_publiees`` ⇒ le cas
    « PDF complet » rougit."""

    def setUp(self):
        self.company = make_company(slug='acal1033-co', nom='ACAL1033')
        self.user = make_user(self.company)
        self.devis = make_devis(
            self.company, self.user, make_client(self.company), [
                ('Panneau mono 550W', '10', '1100'),
                ('Onduleur réseau Huawei 5kW', '1', '8000'),
                ('Installation et mise en service', '1', '4000'),
            ], reference='DEV-ACAL1033-1')

    def _data(self, niveau, mode='onepage', **sur):
        return _donnees_onepage(self.devis, niveau, mode, **sur)

    def _html(self, data, mode='onepage'):
        return _html_onepage(data, mode)

    def test_niveau_15_sans_ancrage_aucune_economie_annuelle(self):
        data = self._data(15)
        self.assertTrue(data.get('regles_pose_reelle'))
        html = self._html(data)
        self.assertNotIn('economie_annuelle', html)
        for vignette in ('Puissance cr', 'Production annuelle', 'Prix par kWc', 'kWc'):
            self.assertIn(vignette, html)

    def test_niveau_15_avec_consommation_inchange(self):
        avec = self._html(self._data(15, conso_annuelle_kwh=6000))
        hier = self._html({k: v for k, v in self._data(15, conso_annuelle_kwh=6000).items()
                           if k != 'regles_pose_reelle'})
        self.assertIn('economie_annuelle', avec)
        self.assertEqual(avec, hier)

    def test_acal1033_douze_factures_reelles_html_inchange(self):
        """ACAL1033 — niveau 15 avec 12 factures réelles : le une-page est identique à celui sans niveau."""
        data = self._data(15, factures_reelles=[420.0] * 12)
        sans_niveau = {k: v for k, v in data.items() if k != 'regles_pose_reelle'}
        html = self._html(data)
        self.assertIn('economie_annuelle', html)
        self.assertEqual(html, self._html(sans_niveau))

    def test_niveau_14_brouillon_sans_consommation_aucune_economie(self):
        # ACAL1220 (D-AGNR-6, fondateur 15/12/2026) — réaligné : au niveau 14
        # aussi, un résidentiel sans consommation connue n'imprime plus la
        # vignette (drapeau de rendu du builder, jamais ``regles_pose_reelle``).
        data = self._data(14)
        self.assertNotIn('regles_pose_reelle', data)
        self.assertIs(data.get('une_page_sans_economie'), True)
        self.assertNotIn('economie_annuelle', self._html(data))

    def test_acal1220_rendre_deux_fois_meme_html_meme_apres_un_rendu_avec_economie(self):
        # ACAL1220 — persistance : rendre deux fois ⇒ même document, y compris
        # quand un devis AVEC consommation est rendu entre les deux.
        premier = self._html(self._data(14))
        self.assertIn('economie_annuelle', self._html(self._data(14, conso_annuelle_kwh=6000)))
        self.assertEqual(self._html(self._data(14)), premier)
        self.assertNotIn('economie_annuelle', premier)

    def test_acal1220_une_page_et_premium_du_meme_devis_meme_verdict(self):
        # ACAL1220 — « fini quand » : le une-page et le premium d'un même devis
        # sans facture ni consommation n'impriment ni l'un ni l'autre l'économie
        # estimée (7 420) ; avec une consommation, le une-page l'imprime.
        def montant(html):
            return re.search(r'7[\s\u00a0\u202f]?420', html) is not None
        self.assertFalse(montant(self._html(self._data(14))))
        from apps.ventes.quote_engine.residential import render, renderer
        premium = render.build_html(renderer._augment(self._data(14, mode='full')))
        self.assertIn('<div class="page">', premium)
        self.assertFalse(montant(premium))
        self.assertTrue(montant(self._html(self._data(14, conso_annuelle_kwh=6000))))

    def test_niveau_15_pdf_complet_sans_conso_sans_economie(self):
        """20/12/2026 (règle 5, D-ACAL-45 étendue au PDF complet : étude et
        rendus du moteur d'avant) — sans consommation connue, le PDF complet
        n'imprime plus l'économie non plus ; avec une consommation, il reste
        identique au rendu sans niveau."""
        self.assertNotIn('economie_annuelle', self._html(self._data(15, mode='full'), 'full'))
        data = self._data(15, mode='full', conso_annuelle_kwh=6000)
        sans_niveau = {k: v for k, v in data.items() if k != 'regles_pose_reelle'}
        html = self._html(data, 'full')
        self.assertIn('economie_annuelle', html)
        self.assertEqual(html, self._html(sans_niveau, 'full'))

    # ── ACAL1220 (D-AGNR-6 ; D-ACAL-181 : sans coupure datée ; D-ACAL-194 :
    # un devis accepté ou signé garde son rendu). Mutants : retirer le drapeau
    # de ``drapeaux_rendu`` ⇒ cas « brouillon » et « envoyé » rouges ; ne plus
    # le lire dans ``_economies_sans_ancrage`` ⇒ mêmes cas rouges ; retirer
    # l'exclusion accepté / signé ⇒ « accepté ou signé » rouge ; retirer le
    # marché ou le niveau ⇒ « hors cas » rouge ; retirer ``ancrage_reel_absent``
    # du drapeau ⇒ « avec consommation » rouge.
    def _statut(self, **champs):
        Devis.objects.filter(pk=self.devis.pk).update(**champs)
        self.devis.refresh_from_db()

    def test_acal1220_avec_consommation_rendu_inchange(self):
        self._statut(etude_params={'conso_annuelle': 6000})
        data = self._data(14, conso_annuelle_kwh=6000)
        self.assertNotIn('une_page_sans_economie', data)
        html = self._html(data)
        self.assertIn('economie_annuelle', html)
        # Garde au rendu : même une charge qui porterait le drapeau imprime
        # l'économie dès qu'une consommation est connue.
        self.assertEqual(self._html({**data, 'une_page_sans_economie': True}), html)

    def test_acal1220_envoye_non_signe_economie_retiree(self):
        from datetime import datetime
        from django.utils import timezone
        self._statut(statut='envoye', date_envoi=timezone.make_aware(datetime(2026, 10, 1, 9, 0)))
        data = self._data(14)
        self.assertIs(data.get('une_page_sans_economie'), True)
        self.assertNotIn('economie_annuelle', self._html(data))

    def test_acal1220_accepte_ou_signe_garde_son_rendu(self):
        from django.utils import timezone
        from apps.ventes.models import DevisSignature
        self._statut(statut='accepte')
        data = self._data(14)
        self.assertNotIn('une_page_sans_economie', data)
        self.assertIn('economie_annuelle', self._html(data))
        # Signé puis dés-accepté : la signature (D-ACAL-194) garde le rendu.
        self._statut(statut='envoye')
        DevisSignature.objects.create(company=self.company, devis=self.devis, signataire_nom='Signataire',
                                      consentement_explicite=True, signed_at=timezone.now())
        self.devis = Devis.objects.get(pk=self.devis.pk)
        data = self._data(14)
        self.assertNotIn('une_page_sans_economie', data)
        self.assertIn('economie_annuelle', self._html(data))

    def test_acal1220_drapeau_hors_cas(self):
        from types import SimpleNamespace as NS
        from apps.ventes.quote_engine.rib_devis_final import drapeaux_rendu
        sans_conso = {'pdf_mode': 'onepage', 'savings_estimated': True, 'factures_reelles': False,
                      'conso_annuelle_kwh': None, 'etude': {'kwc': 5}}

        def drapeau(devis, **sur):
            return drapeaux_rendu(devis, {**sans_conso, **sur}).get('une_page_sans_economie')
        brouillon = NS(statut='brouillon', date_envoi=None, regles_calcul=14, mode_installation=None)
        self.assertIs(drapeau(brouillon), True)
        self.assertIs(drapeau(NS(**{**vars(brouillon), 'mode_installation': 'residentiel'})), True)
        for marche in ('commercial', 'industriel', 'agricole'):
            with self.subTest(marche=marche):
                self.assertIsNone(drapeau(NS(**{**vars(brouillon), 'mode_installation': marche}),
                                          mode_installation=marche))
        self.assertIsNone(drapeau(NS(**{**vars(brouillon), 'regles_calcul': 15})))
        self.assertIsNone(drapeau(None))
        self.assertIsNone(drapeau(brouillon, pdf_mode='full'))
        self.assertIsNone(drapeau(brouillon, factures_reelles=True))
        self.assertIsNone(drapeau(NS(**{**vars(brouillon), 'statut': 'accepte'})))
        self.assertIsNone(drapeau(NS(**{**vars(brouillon), 'signature': object()})))

    # ── ACAL1220, reprise B1 — l'exclusion « accepté ou signé » est BORNÉE à
    # l'instant où le code de cette règle a commencé à servir (clé
    # ``en-service:`` de ``selectors_deploiement``, patron du lot 22, D-ACAL-194).
    # Avant la borne : le client a vu l'économie, il la garde. Après : il ne l'a
    # jamais vue, elle ne revient jamais. Mutant : retirer la borne (toute
    # acceptation ou signature garde l'économie) ⇒ « après la mise en service » rouge.
    CLE_EN_SERVICE = 'en-service:ventes.une_page_sans_economie'

    def _en_service(self, instant):
        from apps.ventes import selectors_deploiement as sd
        from core.models import IdempotencyKey
        sd.oublier_instant_retrait_coupures()
        self.addCleanup(sd.oublier_instant_retrait_coupures)
        IdempotencyKey.objects.create(cle=self.CLE_EN_SERVICE)
        self.assertEqual(IdempotencyKey.objects.filter(cle=self.CLE_EN_SERVICE).update(created_at=instant), 1)

    def _signer(self, quand):
        from apps.ventes.models import DevisSignature
        DevisSignature.objects.create(company=self.company, devis=self.devis, signataire_nom='Signataire',
                                      consentement_explicite=True, signed_at=quand)
        self.devis = Devis.objects.get(pk=self.devis.pk)

    def _sans_economie(self, attendu):
        data = self._data(14)
        if attendu:
            self.assertIs(data.get('une_page_sans_economie'), True)
            self.assertNotIn('economie_annuelle', self._html(data))
        else:
            self.assertNotIn('une_page_sans_economie', data)
            self.assertIn('economie_annuelle', self._html(data))
        return data

    def test_acal1220_b1_accepte_ou_signe_apres_la_mise_en_service_reste_sans_economie(self):
        from datetime import date, datetime, timedelta, timezone as tz
        instant = datetime(2026, 12, 10, 10, 0, tzinfo=tz.utc)
        self._en_service(instant)
        self._statut(statut='envoye', date_envoi=instant + timedelta(hours=1))
        self._sans_economie(True)
        for jour in (date(2026, 12, 11), date(2026, 12, 10)):  # lendemain ; jour même (prudence : omis)
            with self.subTest(accepte_le=jour):
                self._statut(statut='accepte', date_acceptation=jour)
                self._sans_economie(True)
        self._signer(instant + timedelta(days=1))
        self._sans_economie(True)

    def test_acal1220_b1_accepte_ou_signe_avant_la_mise_en_service_garde_son_rendu(self):
        from datetime import date, datetime, timedelta, timezone as tz
        instant = datetime(2026, 12, 10, 10, 0, tzinfo=tz.utc)
        self._statut(statut='accepte', date_acceptation=date(2026, 12, 9))
        reference = self._html(self._data(14))  # pas encore en service : rendu d'avant la règle
        self.assertIn('economie_annuelle', reference)
        self._en_service(instant)
        self._sans_economie(False)
        self.assertEqual(self._html(self._data(14)), reference)
        # Signé avant la borne : gardé, même si l'acceptation tombe le jour de la borne.
        self._statut(date_acceptation=date(2026, 12, 10))
        self._signer(instant - timedelta(minutes=5))
        self._sans_economie(False)

    def test_acal1220_b1_mise_en_service_posee_par_le_mecanisme_du_depot(self):
        from django.db.backends.signals import connection_created
        from apps.ventes import selectors_deploiement as sd
        from core.models import IdempotencyKey
        sd.oublier_instant_retrait_coupures()
        self.addCleanup(sd.oublier_instant_retrait_coupures)
        self.addCleanup(connection_created.disconnect, dispatch_uid=sd.UID_MISE_EN_SERVICE)
        self.assertTrue(self.CLE_EN_SERVICE.startswith('en-service:'))  # effacée par le retour arrière
        self.assertIsNone(sd.instant_une_page_sans_economie())
        sd.marquer_mise_en_service()
        sd.marquer_mise_en_service()
        self.assertEqual(IdempotencyKey.objects.filter(cle=self.CLE_EN_SERVICE).count(), 1)
        self.assertEqual(IdempotencyKey.objects.filter(cle=sd.CLE_RETRAIT_COUPURES).count(), 1)
        self.assertIsNotNone(sd.instant_une_page_sans_economie())


class OnepageAdresseTelephoneAcal1217Tests(SimpleTestCase):
    """ACAL1217 (C-ACAL-REC-R1-19) — le une-page d'un devis neuf imprime
    l'adresse jointe à la ville SANS la répéter (« Agadir, Agadir » du devis
    72 ⇒ « Agadir ») et le téléphone formaté comme le premium ; un devis
    ENVOYÉ (drapeau ``regles_pdf_historique_lot10`` de la migration 0164)
    garde l'adresse et le téléphone bruts reçus. Mutant : retirer
    ``theme.join_meta`` de ``ci_onepage.adresse`` ⇒ « Agadir, Agadir », échec."""

    def _html(self, adresse, historique=False):
        from apps.ventes.domain.regles_calcul import MARQUE_PDF_LOT10
        from apps.ventes.tests import _moteur_fixtures as F
        etude = dict(F.donnees_legacy('deux').get('etude') or {'kwc': 5.5})
        if historique:
            etude[MARQUE_PDF_LOT10] = True
        with G._RENDER_LOCK:
            return _plat(F.html_onepage(client_addr=adresse, client_city='Agadir', client_ville_libelle=None,
                                        client_phone='0612345678', etude=etude))

    def test_brouillon_adresse_sans_ville_repetee_et_telephone_formate(self):
        html = self._html('Agadir, Agadir')
        self.assertNotIn('Agadir, Agadir', html)
        self.assertIn('margin-top:2px;">Agadir</div>', html)
        self.assertIn('+212 6 12 34 56 78', html)
        self.assertNotIn('0612345678', html)
        self.assertIn('margin-top:2px;">Quartier Founty, Agadir</div>', self._html('Quartier Founty, Agadir'))

    def test_acal1217_adresse_une_fois_telephone_formate_et_envoye_marque_garde_son_texte(self):
        """ACAL1217 — le Given de la ligne, d'un trait : adresse « Quartier Founty, Agadir » + ville
        « Agadir » + téléphone « 0612345678 ». Brouillon : la ville n'est écrite qu'une fois (jamais
        « Agadir, Agadir ») et le téléphone est celui du premium (``couverture.format_telephone``) ;
        devis marqué par la migration 0164 : le texte reçu, tel quel."""
        from apps.ventes.quote_engine.ci.couverture import format_telephone
        for adresse in ('Quartier Founty, Agadir', 'Agadir, Agadir', 'Agadir'):
            with self.subTest(adresse=adresse):
                neuf = self._html(adresse)
                self.assertNotIn('Agadir, Agadir', neuf)
                attendue = adresse.replace('Agadir, Agadir', 'Agadir')
                self.assertEqual(neuf.count('margin-top:2px;">%s</div>' % attendue), 1)
                self.assertIn(format_telephone('0612345678'), neuf)
                self.assertNotIn('0612345678', neuf)
        self.assertEqual(format_telephone('0612345678'), '+212 6 12 34 56 78')
        for adresse in ('Quartier Founty, Agadir', 'Agadir, Agadir'):
            recu = self._html(adresse, historique=True)
            self.assertIn('margin-top:2px;">%s</div>' % adresse, recu)
            self.assertIn('margin-top:1px;">0612345678</div>', recu)
            self.assertNotIn('+212 6 12 34 56 78', recu)

    def test_acal1217_brouillon_rendu_deux_fois_meme_rendu(self):
        """ACAL1217 Persistance — un brouillon rendu deux fois donne le même une-page corrigé."""
        premier = self._html('Quartier Founty, Agadir')
        second = self._html('Quartier Founty, Agadir')
        self.assertEqual(premier, second)
        self.assertIn('+212 6 12 34 56 78', premier)
        self.assertIn('margin-top:2px;">Quartier Founty, Agadir</div>', second)
        self.assertNotIn('Agadir, Agadir', second)

    def test_envoye_flagge_garde_le_texte_recu(self):
        html = self._html('Agadir, Agadir', historique=True)
        self.assertIn('margin-top:2px;">Agadir, Agadir</div>', html)
        self.assertIn('margin-top:1px;">0612345678</div>', html)
        self.assertNotIn('+212 6 12 34 56 78', html)
        # Rendre deux fois ⇒ même texte.
        self.assertEqual(html, self._html('Agadir, Agadir', historique=True))

    def _html_par_le_builder(self, adresse, signe, marque=True):
        """ACAL2059 — la charge utile reçoit le drapeau du builder (``drapeau_pdf_lot10_rendu``) d'un
        devis avec ou sans signature électronique, puis le une-page est rendu."""
        from types import SimpleNamespace as NS
        from apps.ventes.domain.regles_calcul import MARQUE_PDF_LOT10
        from apps.ventes.quote_engine.ci.onepage import drapeau_pdf_lot10_rendu
        from apps.ventes.tests import _moteur_fixtures as F
        etude = dict(F.donnees_legacy('deux').get('etude') or {'kwc': 5.5})
        if marque:
            etude[MARQUE_PDF_LOT10] = True
        signature = NS(signed_at=signe) if hasattr(signe, 'tzinfo') else (object() if signe else None)
        devis = NS(mode_installation='residentiel', signature=signature)
        drapeau = drapeau_pdf_lot10_rendu(devis, {'etude': etude, 'pdf_mode': 'onepage'})
        with G._RENDER_LOCK:
            return _plat(F.html_onepage(client_addr=adresse, client_city='Agadir', client_ville_libelle=None,
                                        client_phone='0612345678', etude=etude, **drapeau))

    def test_acal2059_marque_non_signe_prend_la_mise_en_page_actuelle(self):
        """ACAL2059 — marqué par la migration 0164, SANS signature électronique : le une-page est
        celui d'un devis non marqué (mutant : un lecteur qui lit la marque sans la règle ⇒ rouge)."""
        marque = self._html_par_le_builder('Agadir, Agadir', signe=False)
        self.assertEqual(marque, self._html_par_le_builder('Agadir, Agadir', signe=False, marque=False))
        self.assertIn('+212 6 12 34 56 78', marque)
        self.assertNotIn('Agadir, Agadir', marque)

    def test_acal2059_marque_et_signe_garde_l_ancien_texte_a_l_octet(self):
        """ACAL2059 — marqué ET signé électroniquement : le texte reçu, à l'octet (charge utile sans
        drapeau, rendu identique à celui d'avant la tâche). Mutant : ignorer la signature ⇒ rouge."""
        signe = self._html_par_le_builder('Agadir, Agadir', signe=True)
        self.assertEqual(signe, self._html('Agadir, Agadir', historique=True))
        self.assertIn('margin-top:1px;">0612345678</div>', signe)

    def test_acal2059_signe_en_ligne_apres_la_mise_en_service_copie_signee_au_texte_lu(self):
        """Relecture lot 51, point 1 — marqué, envoyé, rendu après le déploiement (texte actuel), puis
        signé en ligne : la copie signée (``cycle_vie._store_signed_pdf``, même builder) garde le texte
        LU, jamais l'ancien. Seule une signature antérieure à l'instant RÉEL de mise en service
        (clé propre ``CLE_PDF_LOT10``) garde l'ancien texte ; instant non posé : toute signature
        compte comme antérieure. Mutant : signature sans date ⇒ le signé après reprend l'ancien, rouge."""
        from datetime import datetime, timedelta, timezone
        from unittest import mock
        from apps.ventes.domain import regles_calcul as rc
        instant = datetime(2026, 12, 21, 7, 0, tzinfo=timezone.utc)
        lu = self._html_par_le_builder('Agadir, Agadir', signe=False)
        ancien = self._html('Agadir, Agadir', historique=True)
        with mock.patch.object(rc, 'instant_pdf_lot10', return_value=instant):
            self.assertEqual(self._html_par_le_builder('Agadir, Agadir', signe=instant + timedelta(hours=2)), lu)
            self.assertEqual(self._html_par_le_builder('Agadir, Agadir', signe=instant - timedelta(days=3)), ancien)
        with mock.patch.object(rc, 'instant_pdf_lot10', return_value=None):
            self.assertEqual(self._html_par_le_builder('Agadir, Agadir', signe=instant + timedelta(hours=2)), ancien)

    def test_acal2059_double_controle_non_signe_aucun_nombre_lu_ne_change(self):
        """ACAL2059, double contrôle (D-ACAL-299 : retrait sans liste remontrée si « texte seul ») — marqué
        et NON signé : entre l'ancien texte (celui d'un signé, à l'octet) et la mise en page actuelle, les
        nombres lus par la liste à blanc (``acal_dryrun_pdf_lot10.nombres_lus``, hors adresse, ville et
        téléphone du client) sont les mêmes : verdict « texte seul ». Le relevé n'est pas aveugle : un
        nombre de plus dans le rendu neuf donne « chiffre changé ». Mutant : la marque ignorée change
        un nombre imprimé ⇒ rouge."""
        from apps.ventes.management.commands import acal_dryrun_pdf_lot10 as liste
        ancien = self._html_par_le_builder('Agadir, Agadir', signe=True)
        temoin = self._html_par_le_builder('Agadir, Agadir', signe=True)
        neuf = self._html_par_le_builder('Agadir, Agadir', signe=False)
        self.assertEqual(ancien, self._html('Agadir, Agadir', historique=True))  # signé : à l'octet
        self.assertNotEqual(ancien, neuf)  # non signé : le texte bouge bien
        client = liste.textes_du_client({'client_addr': 'Agadir, Agadir', 'client_city': 'Agadir',
                                         'client_phone': '0612345678', 'mode_installation': 'residentiel'})
        self.assertTrue(liste.nombres_lus(neuf, client))  # des nombres sont bien relevés
        self.assertEqual(liste.verdict(*liste.chiffres_changes(ancien, temoin, neuf, client)), 'texte seul')
        bouge = liste.verdict(*liste.chiffres_changes(ancien, temoin, neuf + '<p>9 999 kWh</p>', client))
        self.assertTrue(bouge.startswith('chiffre changé'), bouge)

    def test_acal2059_non_marque_inchange_et_signature_jamais_lue(self):
        """ACAL2059 — non marqué, signé ou non : charge utile inchangée (aucun drapeau) et rendu
        identique ; la signature n'est lue que pour un devis marqué (aucune requête de plus)."""
        from apps.ventes.quote_engine.ci.onepage import drapeau_pdf_lot10_rendu

        class SansLecture:
            mode_installation = 'residentiel'

            @property
            def signature(self):
                raise AssertionError('signature lue pour un devis non marqué')
        self.assertEqual(drapeau_pdf_lot10_rendu(SansLecture(), {'etude': {'kwc': 5}, 'pdf_mode': 'onepage'}), {})
        self.assertEqual(self._html_par_le_builder('Agadir, Agadir', signe=True, marque=False),
                         self._html('Agadir, Agadir'))

    def test_brouillon_sans_ligne_etude_vide_telephone_formate(self):
        """ACAL1217 (reprise) — un brouillon SANS ligne (étude vide) porte le drapeau de rendu
        ``pdf_lot10_neuf`` du builder : téléphone formaté, adresse sans ville répétée ; sans le
        drapeau (charge utile hors builder), l'étude vide rend le brut."""
        from apps.ventes.tests import _moteur_fixtures as F

        def rendre(**plus):
            with G._RENDER_LOCK:
                return _plat(F.html_onepage(client_addr='Agadir, Agadir', client_city='Agadir',
                                            client_ville_libelle=None, client_phone='0612345678',
                                            etude={}, **plus))
        neuf = rendre(pdf_lot10_neuf=True)
        self.assertIn('+212 6 12 34 56 78', neuf)
        self.assertNotIn('Agadir, Agadir', neuf)
        recu = rendre()
        self.assertIn('margin-top:1px;">0612345678</div>', recu)
        self.assertIn('Agadir, Agadir', recu)

    def test_drapeau_pdf_lot10_sans_coupure_datee(self):
        """D-ACAL-181 (fondateur 05/12/2026) — plus aucune coupure datée : ni constante ni
        prédicat daté ; un devis envoyé AVANT le 06/12/2026 reçoit le drapeau comme un brouillon."""
        from datetime import datetime
        from types import SimpleNamespace as NS
        from apps.ventes.quote_engine.ci import onepage
        self.assertFalse(hasattr(onepage, 'COUPURE_PDF_LOT10'))
        self.assertFalse(hasattr(onepage, 'drapeaux_pdf_lot10'))
        charge = {'etude': {}, 'pdf_mode': 'onepage'}
        for statut, envoi in (('brouillon', None), ('envoye', datetime(2026, 12, 1)),
                              ('accepte', datetime(2026, 10, 1)), ('envoye', datetime(2026, 12, 6))):
            with self.subTest(statut=statut, envoi=envoi):
                devis = NS(statut=statut, date_envoi=envoi, regles_calcul=14, mode_installation='residentiel')
                self.assertEqual(onepage.drapeau_pdf_lot10_rendu(devis, dict(charge)), {'pdf_lot10_neuf': True})

    def test_drapeau_pdf_lot10_dans_la_charge_seulement_si_le_rendu_change(self):
        """La clé n'entre dans la charge utile que si un lecteur la lit : étude vide ET une-page ou
        agricole ; un devis envoyé avant le 06/12/2026 la reçoit aussi (D-ACAL-181) : l'empreinte
        de ses données change, son PDF stocké est re-rendu avec le texte corrigé."""
        from datetime import datetime
        from types import SimpleNamespace as NS
        from apps.ventes.quote_engine.rib_devis_final import drapeaux_rendu
        brouillon = NS(statut='brouillon', date_envoi=None, mode_installation='residentiel')
        agricole = NS(statut='brouillon', date_envoi=None, mode_installation='agricole')
        envoye = NS(statut='envoye', date_envoi=datetime(2026, 12, 5), regles_calcul=14,
                    mode_installation='residentiel')
        neuf = {'pdf_lot10_neuf': True}
        for devis, data, attendu in (
                (brouillon, {'etude': {}, 'pdf_mode': 'onepage'}, neuf),
                (agricole, {'etude': {}, 'pdf_mode': 'full'}, neuf),
                (None, {'etude': {}, 'pdf_mode': 'onepage'}, neuf),
                (brouillon, {'etude': {'kwc': 5}, 'pdf_mode': 'onepage'}, {}),
                (brouillon, {'etude': {}, 'pdf_mode': 'full'}, {}),
                (brouillon, {}, {}),
                (envoye, {'etude': {}, 'pdf_mode': 'onepage'}, neuf),
                (envoye, {'etude': {'kwc': 5}, 'pdf_mode': 'onepage'}, {})):
            with self.subTest(devis=devis, data=data):
                self.assertEqual({k: v for k, v in drapeaux_rendu(devis, dict(data)).items()
                                  if k == 'pdf_lot10_neuf'}, attendu)

    def test_migration_0164_marque_les_etudes_non_vides_seulement(self):
        import importlib
        mod = importlib.import_module('apps.ventes.migrations.0164_acal1217_pdf_historique_lot10')
        self.assertTrue(mod.doit_marquer({'kwc': 5}))
        self.assertFalse(mod.doit_marquer({}))
        self.assertFalse(mod.doit_marquer(None))
        self.assertFalse(mod.doit_marquer({'kwc': 5, mod.DRAPEAU: True}))

    def test_migration_0164_ne_marque_que_les_non_brouillons(self):
        """ACAL1217 — « drapeau de rendu posé par migration sur les non-brouillons » : la migration
        écarte les brouillons jamais envoyés, et n'écrit que le drapeau sur une étude non vide."""
        import importlib
        from unittest import mock
        mod = importlib.import_module('apps.ventes.migrations.0164_acal1217_pdf_historique_lot10')
        Devis, apps = mock.MagicMock(), mock.MagicMock()
        apps.get_model.return_value = Devis
        non_brouillons = Devis.objects.exclude.return_value
        chaine = non_brouillons.exclude.return_value.only.return_value.order_by.return_value
        chaine.iterator.return_value = [mock.Mock(pk=7, etude_params={'kwc': 5}),
                                        mock.Mock(pk=8, etude_params={})]
        mod.marquer(apps, mock.MagicMock())
        Devis.objects.exclude.assert_called_once_with(statut='brouillon', date_envoi__isnull=True)
        Devis.objects.filter.assert_called_once_with(pk=7)
        Devis.objects.filter.return_value.update.assert_called_once_with(
            etude_params={'kwc': 5, mod.DRAPEAU: True})
