"""L5 Reporting (F7, D15) — le paquet du mois pour le comptable : aperçu, ZIP,
rapprochements, droits. HTTP réel et données en base ; seul le stockage des
PDF est simulé."""
import io
import zipfile
from datetime import date, datetime, timezone as dt_timezone
from decimal import Decimal
from unittest import mock

from botocore.exceptions import ClientError
from openpyxl import load_workbook

from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
from apps.ventes.models import (
    AffectationPaiement, Avoir, Facture, LigneAvoir, LigneFacture, Paiement, RetenueSubie,
)

from .tests_regard_matin import URL as MATIN, BaseChiffres, contrat

URL = '/api/django/reporting/paquet-comptable/'
DECEMBRE = {'mois': '2026-12'}


def _absent(cle):
    raise ClientError({'Error': {'Code': 'NoSuchKey'}}, 'GetObject')


class PaquetBase(BaseChiffres):
    def setUp(self):
        jour = mock.patch('apps.reporting.paquet_comptable.aujourd_hui_local',
                          return_value=date(2027, 1, 10))
        stockage = mock.patch(
            'apps.reporting.paquet_comptable.download_pdf',
            side_effect=lambda cle: _absent(cle) if 'perdu' in cle else b'%PDF ' + cle.encode())
        self.telecharge = stockage.start()
        jour.start()
        self.addCleanup(mock.patch.stopall)

    def pdf(self, facture, cle=None):
        Facture.objects.filter(pk=facture.pk).update(fichier_pdf=cle or f'factures/{facture.pk}.pdf')

    def avoir(self, facture, ht, jour):
        avoir = Avoir.objects.create(
            company=self.co, reference=self.ref('AV'), facture=facture, client=self.cli)
        LigneAvoir.objects.create(avoir=avoir, designation='Avoir', quantite=Decimal('1'),
                                  prix_unitaire=Decimal(ht))
        Avoir.objects.filter(pk=avoir.pk).update(date_emission=jour)
        return avoir

    def apercu(self, user=None, attendu=200, **params):
        return self.lire(user or self.direction, attendu=attendu, url=URL, **(params or DECEMBRE))

    def piece(self, corps, cle):
        return next(p for p in corps['pieces'] if p['cle'] == cle)

    def archive(self, user=None, attendu=200, **params):
        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user or self.direction)}')
        reponse = api.get(URL + 'fichier/', params or DECEMBRE)
        self.assertEqual(reponse.status_code, attendu, getattr(reponse, 'data', None))
        if attendu != 200:
            return reponse
        self.assertTrue(reponse.streaming)
        self.assertIn('paquet-comptable_2026-12.zip', reponse['Content-Disposition'])
        return zipfile.ZipFile(io.BytesIO(b''.join(reponse.streaming_content)))

    @staticmethod
    def feuille(archive, nom, titre=None):
        classeur = load_workbook(io.BytesIO(archive.read(nom)))
        ws = classeur[titre] if titre else classeur.active
        return [list(ligne) for ligne in ws.iter_rows(values_only=True)]


class PaquetTests(PaquetBase):
    def mois_rempli(self):
        multi = self.facture('1000', emise=date(2026, 12, 3))
        LigneFacture.objects.create(
            facture=multi, produit=self.produit, designation='Panneaux',
            quantite=Decimal('1'), prix_unitaire=Decimal('500'), taux_tva=Decimal('10'))
        simple = self.facture('2000', emise=date(2026, 12, 5))
        self.facture('999', emise=date(2026, 12, 6), statut='brouillon')
        self.pdf(multi)
        self.avoir(simple, '100', date(2026, 12, 8))
        recu = self.paiement(multi, '700', date(2026, 12, 9), escompte_montant=Decimal('10'))
        self.paiement(multi, '50', date(2026, 12, 10), statut=Paiement.Statut.REJETE)
        self.paiement(None, '150', date(2026, 12, 31))
        RetenueSubie.objects.create(
            company=self.co, facture=multi, paiement=recu, taux=Decimal('75'),
            base=Decimal('250'), montant=Decimal('187.50'))
        return Facture.objects.get(pk=multi.pk), Facture.objects.get(pk=simple.pk)

    def test_apercu_pieces_totaux_et_rapprochements(self):
        multi, simple = self.mois_rempli()
        corps = self.apercu()
        self.assertEqual((corps['mois'], corps['du'], corps['au'], corps['clos'], corps['vide']),
                         ('2026-12', '2026-12-01', '2026-12-31', True, False))
        journal = self.piece(corps, 'journal')
        ttc = multi.total_ttc + simple.total_ttc - Decimal('120')
        self.assertEqual((journal['lignes'], journal['ttc']), (4, f'{ttc:.2f}'))
        self.assertEqual(Decimal(journal['ht']) + Decimal(journal['tva']), ttc)
        self.assertIn('2 factures et 1 avoir', journal['controle']['phrase'])
        tva = self.piece(corps, 'resume_tva')
        self.assertEqual((tva['lignes'], tva['ttc']), (2, journal['ttc']))
        encaisse = self.piece(corps, 'encaissements')
        self.assertEqual((encaisse['lignes'], encaisse['ttc']), (2, '850.00'))
        tableau = self.lire(self.direction, url='/api/django/ventes/dashboard/',
                            start='2026-12-01', end='2026-12-31')
        # Quote-to-Cash ajoute encore l'escompte de 10 (L5F956).
        self.assertEqual(Decimal(tableau['factures']['montant_encaisse']) - 10,
                         Decimal(encaisse['ttc']))
        # Le CA du regard du matin est le HT du journal des ventes du mois.
        self.assertEqual(self.carte(self.direction, 'ca_facture', url=MATIN, du='2026-12-01',
                                    au='2026-12-31')['montant'], journal['ht'])
        self.assertEqual([(r['cle'], r['conforme'], r['ecart']) for r in corps['rapprochements']],
                         [('journal_tva', True, '0.00')])
        self.assertIn('à confirmer', corps['regime_tva'])
        self.assertEqual([f['reference'] for f in corps['factures_sans_pdf']], [simple.reference])
        self.assertFalse(self.piece(corps, 'factures_pdf')['controle']['conforme'])
        self.assertEqual(corps['statut'], {
            'conforme': False, 'phrase': 'À vérifier avant envoi : Factures du mois en PDF'})
        self.assertEqual(corps['rapprochements'][0]['phrase'], 'Totaux égaux')
        self.assertEqual(set(corps), set(contrat('paquet_comptable.json')['exemple']))
        self.assertEqual(set(journal), set(contrat('paquet_comptable.json')['exemple']['pieces'][0]))

    def test_archive_fichiers_et_rien_n_est_ecrit(self):
        multi, simple = self.mois_rempli()
        self.pdf(simple, 'factures/perdu.pdf')
        avant = list(Facture.objects.values_list('pk', 'fichier_pdf', 'pdf_render_meta'))
        with mock.patch('apps.ventes.utils.pdf.generate_facture_pdf') as rendu:
            archive = self.archive()
        rendu.assert_not_called()
        self.assertEqual(avant, list(Facture.objects.values_list('pk', 'fichier_pdf', 'pdf_render_meta')))
        jour = self.jour_production()
        self.assertEqual(sorted(archive.namelist()), sorted([
            'LISEZ-MOI.txt', 'journal-ventes_2026-12.xlsx', 'encaissements_2026-12.xlsx',
            'resume-tva_2026-12.xlsx', f'balance-agee_au-{jour}.xlsx',
            f'factures/{multi.reference}.pdf']))
        lignes = self.feuille(archive, 'encaissements_2026-12.xlsx')
        tete = next(i for i, li in enumerate(lignes) if li[0] == 'Date')
        self.assertIn('hors montant encaissé', lignes[tete][7])
        premier, avance, total = lignes[tete + 1:]
        self.assertEqual(premier[1:8], ['Ferme', 'sans ICE', 'Virement', multi.reference, 700, 10, 187.5])
        self.assertEqual(avance[4:6], ['avance', 150])
        self.assertEqual((total[0], total[5]), ('Total', 850))
        texte = archive.read('LISEZ-MOI.txt').decode('utf-8')
        self.assertIn('Régime de TVA (débits ou encaissements) : à confirmer avec votre comptable', texte)
        self.assertIn(simple.reference, texte)
        self.assertIn('Matin Co', texte)
        balance = self.feuille(archive, f'balance-agee_au-{jour}.xlsx')
        self.assertIn('jour de production', balance[0][0])
        tva = self.feuille(archive, 'resume-tva_2026-12.xlsx')
        self.assertEqual(tva[-1][0], 'TOTAL')

    def jour_production(self):
        from django.utils import timezone
        return timezone.now().date().isoformat()

    def test_ecart_dit_avec_son_montant(self):
        self.mois_rempli()
        from apps.reporting import paquet_comptable as paquet
        vrai = paquet._piece_tva

        def decale(*args):
            piece = vrai(*args)
            piece.ttc -= Decimal('12000')
            return piece
        with mock.patch.object(paquet, '_piece_tva', decale):
            rapprochement = self.apercu()['rapprochements'][0]
        self.assertEqual((rapprochement['conforme'], rapprochement['ecart']), (False, '12000.00'))
        self.assertIn('Ne pas envoyer', rapprochement['phrase'])

    def test_texte_client_ne_devient_pas_une_formule(self):
        self.cli.nom = '=HYPERLINK("x")'
        self.cli.save(update_fields=['nom'])
        facture = self.facture(emise=date(2026, 12, 3))
        self.paiement(facture, '10', date(2026, 12, 4))
        archive = self.archive()
        for nom in archive.namelist():
            if not nom.endswith('.xlsx'):
                continue
            for ws in load_workbook(io.BytesIO(archive.read(nom))):
                for cellule in (c for ligne in ws.iter_rows() for c in ligne):
                    self.assertNotEqual(cellule.data_type, 'f', (nom, cellule.value))

    def test_retenue_sans_paiement_est_dite(self):
        facture = self.facture(emise=date(2026, 12, 3))
        self.paiement(facture, '10', date(2026, 12, 4))
        retenue = RetenueSubie.objects.create(
            company=self.co, facture=facture, taux=Decimal('75'),
            base=Decimal('200'), montant=Decimal('150'))
        RetenueSubie.objects.filter(pk=retenue.pk).update(
            date_creation=datetime(2026, 12, 20, 12, tzinfo=dt_timezone.utc))
        phrase = self.piece(self.apercu(), 'encaissements')['controle']['phrase']
        self.assertIn('1 retenue à la source sans paiement rattaché, 150,00 MAD', phrase)
        novembre = self.piece(self.apercu(mois='2026-11'), 'encaissements')
        self.assertNotIn('retenue', novembre['controle']['phrase'])

    def test_avance_repartie_cite_ses_factures(self):
        facture = self.facture(emise=date(2026, 12, 3))
        avance = self.paiement(facture, '40', date(2026, 12, 4))
        type(avance).objects.filter(pk=avance.pk).update(facture=None, client=self.cli)
        AffectationPaiement.objects.create(
            company=self.co, paiement=avance, facture=facture, montant=Decimal('40'))
        phrase = self.piece(self.apercu(), 'encaissements')['controle']['phrase']
        self.assertIn('0 avance sans facture', phrase)
        lignes = self.feuille(self.archive(), 'encaissements_2026-12.xlsx')
        self.assertTrue(any(facture.reference in ligne for ligne in lignes), lignes)

    def test_avoir_seul(self):
        ancienne = self.facture(emise=date(2026, 11, 3))
        self.avoir(ancienne, '100', date(2026, 12, 8))
        corps = self.apercu()
        self.assertFalse(corps['vide'])
        self.assertEqual(self.piece(corps, 'journal')['ttc'], '-120.00')
        self.assertEqual(self.piece(corps, 'factures_pdf')['lignes'], 0)
        self.assertTrue(all(r['conforme'] for r in corps['rapprochements']))

    def fige(self, document, ht, tva, taux):
        """Un document à montants d'en-tête, au « taux mélangé » sans ventilation."""
        ht, tva = Decimal(ht), Decimal(tva)
        type(document).objects.filter(pk=document.pk).update(
            montant_ht=ht, montant_tva=tva, montant_ttc=ht + tva, taux_tva=Decimal(taux))

    def resume(self, archive):
        return [li[:4] for li in self.feuille(archive, 'resume-tva_2026-12.xlsx') if li[0]]

    def test_avoir_ventile_par_ses_lignes_jamais_au_taux_melange(self):
        """Écran du bureau (02/01/2027) : « 17.15 % » et « 18.05 % » écrits « Vérifié »."""
        facture = self.facture('20000', emise=date(2026, 11, 3))
        avoir = self.avoir(facture, '300', date(2026, 12, 8))
        avoir.lignes.update(taux_tva=Decimal('10'))
        LigneAvoir.objects.create(avoir=avoir, designation='Pose', quantite=Decimal('1'),
                                  prix_unitaire=Decimal('700'), taux_tva=Decimal('20'))
        self.fige(avoir, '1000', '170', '17')
        corps = self.apercu()
        tva = self.piece(corps, 'resume_tva')
        self.assertEqual(tva['controle'], {
            'conforme': True, 'phrase': '10 % : -30,00 MAD de TVA ; 20 % : -140,00 MAD de TVA'})
        self.assertEqual((tva['lignes'], tva['ht'], tva['tva'], tva['ttc']),
                         (2, '-1000.00', '-170.00', '-1170.00'))
        archive = self.archive()
        self.assertEqual(self.resume(archive), [
            ['Taux TVA', 'Base HT', 'Montant TVA', 'Total TTC'],
            ['10 %', -300, -30, -330], ['20 %', -700, -140, -840], ['TOTAL', -1000, -170, -1170]])
        journal = self.feuille(archive, 'journal-ventes_2026-12.xlsx', 'Journal des ventes')
        self.assertEqual([li[10:14] for li in journal[1:]],
                         [[-300, 10, -30, -330], [-700, 20, -140, -840]])

    def test_taux_non_ventile_dit_avec_son_numero(self):
        entete = self.facture(emise=date(2026, 12, 3))
        entete.lignes.all().delete()
        self.fige(entete, '69136.37', '12583.63', '18.20')
        saine = self.facture('1000', emise=date(2026, 12, 4))
        # Lignes toutes à 20 % sous une TVA d'en-tête à 17 % : elles se contredisent.
        avoir = self.avoir(saine, '1000', date(2026, 12, 8))
        avoir.lignes.update(taux_tva=Decimal('20'))
        self.fige(avoir, '1000', '170', '17')
        corps = self.apercu()
        tva, journal = self.piece(corps, 'resume_tva'), self.piece(corps, 'journal')
        for piece in (tva, journal):
            self.assertFalse(piece['controle']['conforme'], piece)
            for document in (entete, avoir):
                self.assertIn(document.reference, piece['controle']['phrase'])
        self.assertNotRegex(tva['controle']['phrase'], r'18[.,]2|17 %')
        self.assertIn('Taux non ventilé, à vérifier', tva['controle']['phrase'])
        self.assertEqual((tva['lignes'], tva['ttc']), (3, journal['ttc']))
        archive = self.archive()
        self.assertEqual(self.resume(archive)[1:-1], [
            ['20 %', 1000, 200, 1200],
            [f'Taux non ventilé, à vérifier ({entete.reference})', 69136.37, 12583.63, 81720],
            [f'Taux non ventilé, à vérifier ({avoir.reference})', -1000, -170, -1170]])
        feuille = self.feuille(archive, 'journal-ventes_2026-12.xlsx', 'Journal des ventes')
        self.assertEqual([li[11] for li in feuille[1:]], ['non ventilé', 20, 'non ventilé'])
        self.assertIn(entete.reference, archive.read('LISEZ-MOI.txt').decode('utf-8'))

    def test_taux_legal_ecrit_sur_une_tva_melangee(self):
        """Un en-tête « 20 % » dont la TVA n'est pas 20 % de la base n'est pas un taux."""
        facture = self.facture(emise=date(2026, 12, 3))
        facture.lignes.all().delete()
        self.fige(facture, '1000', '170', '20')
        tva = self.piece(self.apercu(), 'resume_tva')
        self.assertFalse(tva['controle']['conforme'])
        self.assertIn(facture.reference, tva['controle']['phrase'])

    def test_quantite_et_prix_unitaire_sont_des_nombres(self):
        facture = self.facture('1000', emise=date(2026, 12, 3))
        facture.lignes.update(quantite=Decimal('2.50'), prix_unitaire=Decimal('400'))
        self.cli.ice = '001234567000089'
        self.cli.save(update_fields=['ice'])
        ligne = self.feuille(self.archive(), 'journal-ventes_2026-12.xlsx', 'Journal des ventes')[1]
        self.assertEqual(ligne[6:8], [2.5, 400])
        self.assertTrue(all(isinstance(v, (int, float)) for v in ligne[6:8]), ligne)
        self.assertEqual(ligne[4], '001234567000089')  # un identifiant reste du texte

    def test_chaque_ligne_du_journal_se_refait(self):
        """N1 — Qté × P.U. HT − Remise HT − Arrondi HT = Total HT, partout."""
        remisee = self.facture('3333.33', emise=date(2026, 12, 3))
        remisee.lignes.update(quantite=Decimal('3'), remise=Decimal('7.5'))
        for prix, taux, remise in (('1234.57', '10', '0'), ('1234.57', '10', '12'),
                                   ('89.99', '20', '5')):
            LigneFacture.objects.create(
                facture=remisee, produit=self.produit, designation='Ligne',
                quantite=Decimal('7'), prix_unitaire=Decimal(prix),
                remise=Decimal(remise), taux_tva=Decimal(taux))
        Facture.objects.filter(pk=remisee.pk).update(
            remise_globale=Decimal('15'), arrondi_pas=100)
        simple = self.facture('1000', emise=date(2026, 12, 4))
        self.avoir(simple, '100', date(2026, 12, 8))
        self.assertTrue(self.piece(self.apercu(), 'journal')['controle']['conforme'])
        archive = self.archive()
        tete, *lignes = self.feuille(archive, 'journal-ventes_2026-12.xlsx', 'Journal des ventes')
        self.assertEqual(tete[6:11], ['Qté', 'P.U. HT', 'Remise HT', 'Arrondi HT', 'Total HT'])
        a_refaire = [li for li in lignes if li[6] not in (None, '')]
        self.assertEqual((len(a_refaire), len(lignes)), (5, 6))
        dec = [[Decimal(str(v)) for v in li[6:11]] for li in a_refaire]
        for qte, pu, remise, arrondi, total in dec:
            brut = (qte * pu).quantize(Decimal('0.01'))
            self.assertEqual(brut - remise - arrondi, total)
        # 3 × 3 333,33 à −7,5 % puis −15 % ; la facture sans remise n'en porte aucune.
        # (l'ordre des lignes d'une même facture n'est pas fixé : cherchée par sa quantité)
        self.assertEqual([li[2] for li in dec if li[0] == 3], [Decimal('2137.50')])
        self.assertEqual(dec[4][2:4], [0, 0])
        self.assertEqual(sum(li[4] for li in dec[:4]), Facture.objects.get(pk=remisee.pk).total_ht)
        self.assertIn('Qté × P.U. HT − Remise HT', archive.read('LISEZ-MOI.txt').decode('utf-8'))

    def test_facture_qui_ne_retombe_pas_sur_ses_lignes_est_dite(self):
        """N1 — un écart plus grand qu'un arrondi n'est jamais caché dans la colonne."""
        facture = self.facture('1000', emise=date(2026, 12, 3))
        self.fige(facture, '300', '60', '20')
        corps = self.apercu()
        controle = self.piece(corps, 'journal')['controle']
        self.assertFalse(controle['conforme'])
        self.assertIn(facture.reference, controle['phrase'])
        self.assertIn('Journal des ventes', corps['statut']['phrase'])

    def test_statut_du_paquet_juste_seulement_si_tout_l_est(self):
        self.pdf(self.facture('1000', emise=date(2026, 12, 3)))
        self.assertEqual(self.apercu()['statut'], {
            'conforme': True, 'phrase': 'Tous les contrôles sont justes'})

    def test_montant_des_pdf_est_celui_des_pdf_presents(self):
        avec = self.facture('1000', emise=date(2026, 12, 3))
        self.pdf(avec)
        self.facture('5000', emise=date(2026, 12, 4))
        piece = self.piece(self.apercu(), 'factures_pdf')
        self.assertEqual((piece['lignes'], piece['ttc']), (1, '1200.00'))
        self.assertIn('1 PDF pour 2 factures', piece['controle']['phrase'])
        self.assertIn('6 000,00 MAD TTC sans PDF', piece['controle']['phrase'])

    def test_mois_au_dela_du_plafond_refuse(self):
        for jour in (3, 4):
            self.facture(emise=date(2026, 12, jour))
        with mock.patch('apps.records.storage.export_row_threshold', return_value=1):
            self.assertIn('trop volumineux', str(self.apercu(attendu=409)))
            self.archive(attendu=409)

    def test_mois_vide_pas_de_zip(self):
        self.assertTrue(self.apercu()['vide'])
        refus = self.archive(attendu=409)
        self.assertIn('Rien ce mois', str(refus.data))

    def test_mois_defaut_en_cours_futur_illisible(self):
        self.assertEqual(self.lire(self.direction, url=URL)['mois'], '2026-12')
        self.assertFalse(self.apercu(mois='2027-01')['clos'])
        for mois in ('2027-02', '2026-13', 'decembre', '1900-01'):
            with self.subTest(mois=mois):
                self.assertIn('mois', self.apercu(attendu=400, mois=mois))
                self.archive(attendu=400, mois=mois)

    def test_autre_societe_roles_et_portee(self):
        facture = self.facture(emise=date(2026, 12, 3))
        self.paiement(facture, '100', date(2026, 12, 4))
        self.assertTrue(self.apercu(self.etranger)['vide'])
        self.archive(self.etranger, attendu=409)
        viewer = self.compte('p_vue', 'Viewer', dict(CANONICAL_SYSTEM_ROLES).get(
            'Viewer', ['ventes_voir', 'reporting_voir']))
        for user in (self.commercial, viewer, self.rh):
            with self.subTest(user=user.username):
                self.apercu(user, attendu=403)
                self.archive(user, attendu=403)
        directeur = dict(CANONICAL_SYSTEM_ROLES)['Directeur']
        for manquant in ('ventes_export', 'reporting_export'):
            sans = self.compte(f'p_{manquant}', f'Sans {manquant}',
                               [p for p in directeur if p != manquant])
            with self.subTest(manquant=manquant):
                self.assertIn(manquant, str(self.apercu(sans, attendu=403)))
                self.archive(sans, attendu=403)
        with mock.patch('apps.reporting.paquet_comptable.portee_du_role', return_value=[1]):
            self.assertIn('société entière', str(self.apercu(attendu=403)))
            self.archive(attendu=403)
