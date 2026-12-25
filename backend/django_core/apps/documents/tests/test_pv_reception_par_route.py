"""ACHT1428 — le PV de réception ne se (ré)émet pas avant l'étape « Installé »,
par CHAQUE route qui (ré)émet : émettre, régénérer, modifier un acte déjà
émis. 409 en clair, marqué passable outre pour le Directeur seul ; le
passe-outre du Directeur est joué par la route et inscrit au journal."""
from unittest import mock

from django.test import TestCase

from apps.documents.contrats import services as S
from apps.documents.contrats import types as T
from apps.documents.tests.test_contrats_api import (
    ACTE, DOSSIER, PASSE_OUTRE, Vente, api, directeur_de, figer, lignes_passe_outre,
)
from apps.installations.models import Installation, Reserve


class PvReceptionParRouteTests(TestCase):

    def setUp(self):
        self.v = Vente(self)
        self.api = api(self.v.user)  # Responsable (rôle hérité)
        self.dir = api(directeur_de(self.v.company))

    def _patch(self, acte, surcharges, client, **extra):
        return client.patch(ACTE.format(acte.pk), {'surcharges': surcharges},
                            format='json', **extra)

    def _pv_emis_puis_chantier_recule(self):
        """Un PV émis à « Installé », puis le chantier reculé d'étape."""
        acte = figer(self.v.acte(T.RECEPTION), T.EMIS)
        Installation.objects.filter(pk=self.v.chantier.pk).update(
            statut='signe')
        return acte

    def _refus_d_etape(self, appel, acte):
        """Responsable : 409 nu ; Directeur sans en-tête : 409 marqué ;
        en-tête d'un Responsable : 409 nu. Rien ne bouge, rien au journal."""
        version = acte.version
        for client, extra, marque in ((self.api, {}, False),
                                      (self.dir, {}, True),
                                      (self.api, PASSE_OUTRE, False)):
            r = appel(client, **extra)
            self.assertEqual((r.status_code, r.data['code']),
                             (409, T.CODE_ETAT), r.data)
            self.assertIn('« Installé »', r.data['detail'])
            self.assertEqual(r.data.get('passe_outre'),
                             'directeur' if marque else None)
        frais = self.v.acte(T.RECEPTION)
        self.assertEqual((frais.statut, frais.version), (acte.statut, version))
        self.assertFalse(lignes_passe_outre().exists())

    def _passe_par_le_directeur(self, appel):
        """Avec l'en-tête, le Directeur n'est plus arrêté par l'étape ; si le
        geste aboutit, le passe-outre d'étape est au journal du chantier."""
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=b'%PDF-1.4 essai'), \
                mock.patch.object(S, '_deposer_langue', return_value=[]):
            r = appel(self.dir, **PASSE_OUTRE)
        self.assertNotIn('« Installé »', str(r.data.get('detail', '')))
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(lignes_passe_outre().filter(
            detail__contains="avant l'étape « Installé »",
            object_id=str(self.v.chantier.pk)).exists())

    def test_acht1428_emettre_le_pv_avant_installe_par_la_route(self):
        acte = self.v.acte(T.RECEPTION)
        Installation.objects.filter(pk=self.v.chantier.pk).update(
            statut='signe')
        url = ACTE.format(acte.pk) + 'emettre/'
        self._refus_d_etape(lambda c, **e: c.post(url, **e), acte)
        # Décision du 25/12/2026 — motif facultatif : l'en-tête seul émet, et
        # la ligne du journal ne porte aucun motif.
        self._passe_par_le_directeur(lambda c, **e: c.post(url, **e))
        self.assertEqual(self.v.acte(T.RECEPTION).statut, T.EMIS)
        self.assertFalse(lignes_passe_outre().filter(
            detail__contains='motif :').exists())

    def test_acht1428_emettre_le_pv_avant_installe_motif_au_journal(self):
        acte = self.v.acte(T.RECEPTION)
        Installation.objects.filter(pk=self.v.chantier.pk).update(
            statut='signe')
        url = ACTE.format(acte.pk) + 'emettre/'
        self._passe_par_le_directeur(lambda c, **e: c.post(
            url, {'motif_passe_outre': 'Client absent en janvier'}, format='json', **e))
        self.assertTrue(lignes_passe_outre().filter(
            detail__contains='— motif : Client absent en janvier').exists())

    def _emettables(self, client):
        r = client.get(DOSSIER.format(self.v.chantier.pk))
        self.assertEqual(r.status_code, 200, r.data)
        return {a['type'] for a in r.data['actes'] if a['peut_emettre']}

    def test_f9_la_reception_n_est_proposee_qu_a_partir_d_installe(self):
        """Tour 5, F-9 — ROUGE sans la correction : « Émettre » était servi
        sur la réception d'un chantier « En cours », puis refusé. La livraison
        reste émettable ; le Directeur garde le geste (passe-outre)."""
        for statut, proposee in (('signe', False), ('en_cours', False),
                                 ('installe', True), ('receptionne', True)):
            Installation.objects.filter(pk=self.v.chantier.pk).update(statut=statut)
            with self.subTest(statut=statut):
                equipe = self._emettables(self.api)
                self.assertEqual(T.RECEPTION in equipe, proposee)
                self.assertIn(T.LIVRAISON, equipe)
                self.assertIn(T.RECEPTION, self._emettables(self.dir))

    def test_acht1428_regenerer_le_pv_d_un_chantier_recule(self):
        """ROUGE AVANT : le PV émis était réémis sans garde ni passe-outre."""
        acte = self._pv_emis_puis_chantier_recule()
        url = ACTE.format(acte.pk) + 'regenerer/'
        self._refus_d_etape(lambda c, **e: c.post(url, **e), acte)
        self._passe_par_le_directeur(lambda c, **e: c.post(url, **e))

    def test_acht1428_modifier_le_pv_emis_d_un_chantier_recule(self):
        """Modifier un acte émis le réémet : même garde, par la route."""
        acte = self._pv_emis_puis_chantier_recule()
        corps = {'delai_levee_reserves': '15 jours'}
        self._refus_d_etape(
            lambda c, **e: self._patch(acte, {'reception': corps}, c, **e),
            acte)
        self._passe_par_le_directeur(
            lambda c, **e: self._patch(acte, {'reception': corps}, c, **e))

    def test_b1_le_pv_emis_par_le_directeur_ne_porte_pas_le_montant_d_une_reserve(self):
        """Critique finale lot 3 (B1) — ROUGE AVANT : émis par un Directeur (ou
        un Responsable), le PV remis au client portait « 4 500 DH ». Le défaut
        reste écrit, le montant part, en français comme en arabe ; un acte
        enregistré avec la ligne brute ne la réimprime pas."""
        from apps.documents.contrats import contenu as K
        Reserve.objects.create(
            company=self.v.company, installation=self.v.chantier,
            description='Goulotte fendue, retenue de 4 500 DH sur le sous-traitant')
        Installation.objects.filter(pk=self.v.chantier.pk).update(statut='installe')
        acte = self.v.acte(T.RECEPTION)
        brute = K.Lecture(acte.chantier).reserves_ouvertes()[0][0]
        self.assertIn('4 500 DH', brute)
        type(acte).objects.filter(pk=acte.pk).update(surcharges={'reserves': [brute]})

        def verifier(contenu):
            for cle in ('reserves', 'reserves_chantier'):
                self.assertEqual(len(contenu[cle]), 1, contenu[cle])
                self.assertIn('Goulotte fendue', contenu[cle][0])
                self.assertNotIn('500', contenu[cle][0])
                self.assertNotIn('DH', contenu[cle][0])
            self.assertEqual(contenu['reserves_ecrites'], [])
            self.assertIs(contenu['reception']['avec_reserves'], True)
        for client in (self.dir, self.api):
            for langue in ('fr', 'ar'):
                r = client.get(ACTE.format(acte.pk), {'langue': langue})
                self.assertEqual(r.status_code, 200, r.data)
                verifier(r.data['contenu'])
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=b'%PDF-1.4 essai'), \
                mock.patch.object(S, '_deposer_langue', return_value=[]):
            r = self.dir.post(ACTE.format(acte.pk) + 'emettre/')
        self.assertEqual(r.status_code, 200, r.data)
        fige = self.v.acte(T.RECEPTION)
        self.assertEqual(fige.statut, T.EMIS)
        verifier(K.contenu_de(fige))

    def _reserve_a_montant(self):
        """Une réserve à montant, le chantier installé, et la ligne BRUTE
        qu'un acte d'avant le retrait des montants gardait."""
        from apps.documents.contrats import contenu as K
        reserve = Reserve.objects.create(
            company=self.v.company, installation=self.v.chantier,
            description='Goulotte fendue, retenue de 4 500 DH sur le sous-traitant')
        Installation.objects.filter(pk=self.v.chantier.pk).update(statut='installe')
        brute = K.Lecture(self.v.chantier).reserves_ouvertes()[0][0]
        self.assertIn('4 500 DH', brute)
        return reserve, brute

    def _lever(self, reserve):
        Reserve.objects.filter(pk=reserve.pk).update(statut=Reserve.Statut.RESOLUE)

    def _servi(self, acte, langue):
        """Les réserves du détail et celles confiées au rendu du PDF."""
        r = self.api.get(ACTE.format(acte.pk), {'langue': langue})
        self.assertEqual(r.status_code, 200, r.data)
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=b'%PDF-1.4 essai') as rendu, \
                mock.patch.object(S, 'document_ged', return_value=None), \
                mock.patch.object(S, '_deposer_langue', return_value=[]):
            pdf = self.api.get(ACTE.format(acte.pk) + 'pdf/', {'langue': langue})
        self.assertEqual(pdf.status_code, 200)
        return r.data['contenu']['reserves'], rendu.call_args[0][0]['reserves']

    def test_brouillon_reserve_levee_ou_corrigee_l_ancien_montant_ne_sort_plus(self):
        """ROUGE AVANT : la réserve levée ou corrigée, la ligne brute gardée
        par l'acte passait pour écrite à la main et sortait avec « 4 500 DH »."""
        reserve, brute = self._reserve_a_montant()
        acte = self.v.acte(T.RECEPTION)
        type(acte).objects.filter(pk=acte.pk).update(
            surcharges={'reserves': [brute]}, surcharges_ar={'reserves': [brute]})

        def corriger():
            Reserve.objects.filter(pk=reserve.pk).update(description='Goulotte à refixer')
        for geste, attendues in ((corriger, 2), (lambda: self._lever(reserve), 1)):
            geste()
            for langue in ('fr', 'ar'):
                with self.subTest(attendues=attendues, langue=langue):
                    for lignes in self._servi(acte, langue):
                        self.assertEqual(len(lignes), attendues, lignes)
                        self.assertIn('Goulotte fendue', lignes[-1])
                        self.assertNotIn('500', ' '.join(lignes))
                        self.assertNotIn('DH', ' '.join(lignes))

    def test_reserve_corrigee_en_otant_le_montant_dite_une_seule_fois(self):
        reserve, brute = self._reserve_a_montant()
        acte = self.v.acte(T.RECEPTION)
        type(acte).objects.filter(pk=acte.pk).update(surcharges={'reserves': [brute]})
        propre = self._servi(acte, 'fr')[0][0]
        Reserve.objects.filter(pk=reserve.pk).update(
            description=propre.partition(' (signalée le ')[0])
        for lignes in self._servi(acte, 'fr'):
            self.assertEqual(lignes, [propre])

    def _figer_brut(self, statut, brute):
        """Un PV figé AVANT le retrait des montants : la ligne brute dedans."""
        acte = figer(self.v.acte(T.RECEPTION), statut)
        brut = {'reserves': [brute], 'reserves_chantier': [brute], 'reserves_ecrites': []}
        type(acte).objects.filter(pk=acte.pk).update(
            contenu={**acte.contenu, **brut}, contenu_ar={**acte.contenu_ar, **brut})
        return self.v.acte(T.RECEPTION)

    def test_emis_non_signe_l_ancien_montant_ne_sort_plus_et_ne_se_signe_pas(self):
        """ROUGE AVANT : détail, PDF, puis contenu signé portaient « 4 500 DH »."""
        reserve, brute = self._reserve_a_montant()
        acte = self._figer_brut(T.EMIS, brute)
        self._lever(reserve)
        for langue in ('fr', 'ar'):
            for lignes in self._servi(acte, langue):
                self.assertEqual(len(lignes), 1, lignes)
                self.assertIn('Goulotte fendue', lignes[0])
                self.assertNotIn('500', lignes[0])
        lu = self._servi(acte, 'fr')[0]
        with mock.patch.object(S, 'deposer_pdfs', return_value=[]):
            r = self.api.post(ACTE.format(acte.pk) + 'marquer-signe/',
                              {'signataire_nom': 'Youssef EXEMPLE',
                               'version': acte.version}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        signe = self.v.acte(T.RECEPTION)
        self.assertEqual(signe.statut, T.SIGNE)
        self.assertEqual(signe.contenu['reserves'], lu)
        self.assertNotIn('4 500', str(signe.contenu_ar['reserves']))

    def test_acte_signe_reste_identique_quand_la_reserve_est_levee(self):
        reserve, brute = self._reserve_a_montant()
        acte = self._figer_brut(T.SIGNE, brute)
        self._lever(reserve)
        for lignes in self._servi(acte, 'fr'):
            self.assertEqual(lignes, [brute])
        frais = self.v.acte(T.RECEPTION)
        self.assertEqual((frais.contenu, frais.contenu_ar), (acte.contenu, acte.contenu_ar))

    def test_reserve_tapee_a_la_main_avec_un_montant_refusee_a_l_emission(self):
        """``montants_figes`` contrôle aussi les réserves écrites à la main."""
        self._reserve_a_montant()
        acte = self.v.acte(T.RECEPTION)
        for champ, nom in (('surcharges', 'La liste des réserves cite'),
                           ('surcharges_ar', 'La liste des réserves (traduction arabe)')):
            type(acte).objects.filter(pk=acte.pk).update(**{
                'surcharges': {}, 'surcharges_ar': {},
                champ: {'reserves': ['Portail rayé, retenue de 900 DH']}})
            with self.subTest(champ=champ):
                r = self.dir.post(ACTE.format(acte.pk) + 'emettre/')
                self.assertEqual((r.status_code, r.data['code']),
                                 (409, T.CODE_MONTANT_FIGE), r.data)
                self.assertIn(nom, r.data['detail'])
                self.assertEqual(self.v.acte(T.RECEPTION).statut, T.BROUILLON)

    def test_acht1428_a_installe_le_pv_se_regenere_sans_passe_outre(self):
        acte = figer(self.v.acte(T.RECEPTION), T.EMIS)
        Installation.objects.filter(pk=self.v.chantier.pk).update(
            statut='installe')
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=b'%PDF-1.4 essai'), \
                mock.patch.object(S, '_deposer_langue', return_value=[]):
            r = self.api.post(ACTE.format(acte.pk) + 'regenerer/')
        self.assertNotIn('« Installé »', str(r.data.get('detail', '')))
        self.assertFalse(lignes_passe_outre().exists())
