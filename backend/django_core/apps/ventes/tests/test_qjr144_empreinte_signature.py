"""QJR144 — l'empreinte du document signé couvre ce qui détermine le prix.

Constat ES12 de l'audit du 30/08/2026, vérifié en code. Le payload de
``DevisSignature.compute_content_hash`` portait ``reference|client|created|
tva(global)|remise|lignes(designation:quantite:prix_unitaire:remise)`` et ne
couvrait :

  · NI le ``taux_tva`` PAR LIGNE (``LigneDevis.taux_tva``, consommé par
    ``taux_tva_effectif`` et ``tva_par_taux``) — passer une ligne de 20 % à
    10 % change le TTC payé par le client SANS changer l'empreinte ;
  · NI ``optionnelle``, qui décide de l'entrée d'une ligne dans les totaux ;
  · NI ``option_acceptee``, qui détermine ce qui sera facturé.

Pire : une recherche sur tout ``apps/`` montrait que ``content_hash`` n'était
JAMAIS recalculé ni comparé — écrit une fois, relu seulement par des tests. Un
sceau qu'aucun code ne savait vérifier.

ATTÉNUATION VÉRIFIÉE (à préserver) : l'édition post-acceptation est déjà
refusée, donc c'était une lacune de VALEUR PROBANTE, pas une brèche ouverte.

Lancer :
    docker compose exec django_core python manage.py test \
        apps.ventes.tests.test_qjr144_empreinte_signature -v 2
"""
from decimal import Decimal

from django.test import TestCase
from django.utils import timezone

from apps.crm.models import Client
from apps.stock.models import Produit
from apps.ventes.domain.lignes import creer_ligne
from apps.ventes.models import Devis, DevisSignature
from apps.ventes.services import verifier_empreinte_signature
from authentication.models import Company


class _BaseEmpreinte(TestCase):
    slug = 'qjr144'

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug=self.slug, defaults={'nom': self.slug})
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='QJR144',
            email='qjr144-%s@example.com' % self.slug)
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-QJR144-%s' % self.slug[-3:],
            client=self.client_obj, statut=Devis.Statut.ENVOYE,
            taux_tva=Decimal('20'), etude_params={'devis_final': True})  # CADV132 — devis final
        produit = Produit.objects.create(
            company=self.company, nom='Panneau 710W',
            sku='QJR144-PAN-%s' % self.company.pk,
            prix_vente=Decimal('1000'), prix_achat=Decimal('1'),
            quantite_stock=50)
        self.ligne = creer_ligne(
            self.devis, produit=produit, designation='Panneau 710W',
            quantite=Decimal('10'), prix_unitaire=Decimal('1000'),
            remise=Decimal('0'), taux_tva=Decimal('20'))

    def _sceller(self, *, version=None):
        """Pose une signature dont l'empreinte est celle du contenu ACTUEL."""
        return DevisSignature.objects.create(
            company=self.company, devis=self.devis,
            signataire_nom='M. Client', consentement_explicite=True,
            content_hash=DevisSignature.compute_content_hash(
                self.devis, version=version),
            signed_at=timezone.now())


class LePayloadCouvreCeQuiDetermineLePrix(_BaseEmpreinte):
    """ES12 — les trois données manquantes."""

    slug = 'qjr144-payload'

    def test_le_taux_de_tva_de_ligne_change_l_empreinte(self):
        """Le cas le plus démonstratif : 20 % → 10 % change le TTC du client."""
        avant = DevisSignature.compute_content_hash(self.devis)
        self.ligne.taux_tva = Decimal('10')
        self.ligne.save(update_fields=['taux_tva'])
        self.assertNotEqual(
            DevisSignature.compute_content_hash(self.devis), avant)

    def test_le_caractere_optionnel_d_une_ligne_change_l_empreinte(self):
        avant = DevisSignature.compute_content_hash(self.devis)
        self.ligne.optionnelle = True
        self.ligne.save(update_fields=['optionnelle'])
        self.assertNotEqual(
            DevisSignature.compute_content_hash(self.devis), avant)

    def test_l_option_acceptee_change_l_empreinte(self):
        avant = DevisSignature.compute_content_hash(self.devis)
        self.devis.option_acceptee = 'sans_batterie'
        self.devis.save(update_fields=['option_acceptee'])
        self.assertNotEqual(
            DevisSignature.compute_content_hash(self.devis), avant)

    def test_le_payload_ne_porte_jamais_de_prix_d_achat(self):
        """Règle #4 — préservée mot pour mot par l'extension."""
        payload = DevisSignature._payload_content_hash(self.devis)
        self.assertNotIn('prix_achat', payload)
        self.assertNotIn('marge', payload)

    def test_l_empreinte_reste_reproductible_sans_requete(self):
        """NPLUS1 — les lignes déjà chargées donnent le MÊME hash, sans
        requête : une empreinte qui changerait selon la voie de lecture serait
        invérifiable."""
        attendu = DevisSignature.compute_content_hash(self.devis)
        lignes = list(self.devis.lignes.select_related('produit').all())[::-1]
        with self.assertNumQueries(0):
            obtenu = DevisSignature.compute_content_hash(
                self.devis, lignes=lignes)
        self.assertEqual(obtenu, attendu)


class LeVerificateurDitLaVerite(_BaseEmpreinte):
    """Le sceau a enfin un lecteur."""

    slug = 'qjr144-verif'

    def test_un_contenu_inchange_est_conforme(self):
        self._sceller()
        rapport = verifier_empreinte_signature(self.devis)
        self.assertTrue(rapport['signee'])
        self.assertTrue(rapport['intacte'])
        # ADVS8 — la version COURANTE (v4 : identité client figée).
        self.assertEqual(rapport['version'], DevisSignature.CONTENT_HASH_V4)
        self.assertEqual(rapport['version'],
                         DevisSignature.CONTENT_HASH_VERSION)

    def test_un_taux_de_tva_de_ligne_modifie_rend_l_empreinte_ROUGE(self):
        self._sceller()
        self.ligne.taux_tva = Decimal('10')
        self.ligne.save(update_fields=['taux_tva'])

        rapport = verifier_empreinte_signature(self.devis)
        self.assertFalse(rapport['intacte'])
        self.assertIn('NE correspond PLUS', rapport['message'])

    def test_un_devis_sans_signature_le_dit(self):
        rapport = verifier_empreinte_signature(self.devis)
        self.assertFalse(rapport['signee'])
        self.assertIsNone(rapport['intacte'])

    def test_une_signature_sans_empreinte_nest_pas_declaree_falsifiee(self):
        """« On ne sait pas » n'est pas « falsifié »."""
        DevisSignature.objects.create(
            company=self.company, devis=self.devis,
            signataire_nom='M. Client', consentement_explicite=True,
            content_hash='', signed_at=timezone.now())
        rapport = verifier_empreinte_signature(self.devis)
        self.assertTrue(rapport['signee'])
        self.assertIsNone(rapport['intacte'])

    def test_renommer_le_client_ne_rompt_pas_le_sceau(self):
        """ADVS8 (C-ADVS-020) — le sceau porte l'identité FIGÉE à la signature : un
        renommage après coup ne le rompt pas ; une signature d'avant v4 le voit."""
        from apps.ventes.domain.cycle_vie import _create_esign_record
        _create_esign_record(devis=self.devis, nom='M. Client', ip='81.0.0.1')
        Client.objects.filter(pk=self.client_obj.pk).update(nom='BEX')
        devis = Devis.objects.select_related('client').get(pk=self.devis.pk)
        rapport = verifier_empreinte_signature(devis)
        self.assertTrue(rapport['intacte'], rapport)
        self.assertEqual(rapport['version'], DevisSignature.CONTENT_HASH_V4)

    def test_renommer_le_client_rompt_toujours_un_sceau_v3(self):
        """ADVS8 — signatures v1-v3 déjà posées : vérifiées comme hier."""
        self._sceller(version=DevisSignature.CONTENT_HASH_V3)
        self.assertEqual(verifier_empreinte_signature(self.devis)['version'],
                         DevisSignature.CONTENT_HASH_V3)
        Client.objects.filter(pk=self.client_obj.pk).update(nom='BEX')
        devis = Devis.objects.select_related('client').get(pk=self.devis.pk)
        self.assertFalse(verifier_empreinte_signature(devis)['intacte'])

    def test_la_raison_sociale_completee_est_scellee(self):
        """ADVS8 — C&I signé avec sa raison sociale : le Client est complété AVANT
        le sceau ; renommé ensuite, le sceau reste intact et l'exemplaire se rend."""
        from unittest import mock
        from apps.ventes.domain import pdf_signe
        from apps.ventes.services import accept_devis
        onduleur = Produit.objects.create(
            company=self.company, nom='Onduleur réseau Huawei 10kW Monophasé',
            sku='QJR144-OND-%s' % self.company.pk, prix_vente=Decimal('15000'),
            prix_achat=Decimal('1'), quantite_stock=5)
        creer_ligne(self.devis, produit=onduleur, designation=onduleur.nom,
                    quantite=Decimal('1'), prix_unitaire=Decimal('15000'), remise=Decimal('0'))
        Client.objects.filter(pk=self.client_obj.pk).update(
            nom='Karim Exemple', raison_sociale_a_confirmer=True)
        accept_devis(
            devis=Devis.objects.get(pk=self.devis.pk), user=None, nom='Karim Exemple',
            entreprise={'raison_sociale': 'Boulangerie Exemple SARL', 'signataire_qualite': 'Gérant',
                        'ice': '001234567000089', 'signataire_nom': 'Karim Exemple',
                        'signataire_email': 'karim@example.invalid', 'pouvoir_engager': True})
        signature = DevisSignature.objects.get(devis=self.devis)
        self.assertEqual(signature.client_scelle(),
                         'Boulangerie Exemple SARL|%s' % self.client_obj.email)
        Client.objects.filter(pk=self.client_obj.pk).update(nom='BEX')

        def _stocker(*, devis):
            DevisSignature.objects.filter(devis=devis).update(signed_pdf_key='cle__signe.pdf')

        with mock.patch('apps.ventes.domain.cycle_vie._store_signed_pdf', side_effect=_stocker):
            etat = pdf_signe.rendre_pdf_signe(self.devis.pk)
        self.assertEqual(etat, pdf_signe.PRET)
        rapport = verifier_empreinte_signature(Devis.objects.get(pk=self.devis.pk))
        self.assertTrue(rapport['intacte'], rapport)
        self.assertEqual(rapport['version'], DevisSignature.CONTENT_HASH_V4)


class LesSignaturesDejaPoseesRestentValides(_BaseEmpreinte):
    """Le sceau est VERSIONNÉ : étendre le payload n'invalide rien."""

    slug = 'qjr144-legacy'

    def test_une_empreinte_v1_se_verifie_encore(self):
        self._sceller(version=DevisSignature.CONTENT_HASH_V1)
        rapport = verifier_empreinte_signature(self.devis)
        self.assertTrue(rapport['intacte'])
        self.assertEqual(rapport['version'], DevisSignature.CONTENT_HASH_V1)
        self.assertIn("sceau d'origine", rapport['message'])

    def test_la_portee_reduite_du_sceau_v1_est_DITE(self):
        """Une signature d'hier reste authentique — avec la portée qui était la
        sienne : son empreinte ne bouge pas quand le taux de TVA d'une ligne
        change, et le message le NOMME au lieu de laisser croire le contraire.
        """
        self._sceller(version=DevisSignature.CONTENT_HASH_V1)
        self.ligne.taux_tva = Decimal('10')
        self.ligne.save(update_fields=['taux_tva'])

        rapport = verifier_empreinte_signature(self.devis)
        self.assertTrue(rapport['intacte'])
        self.assertEqual(rapport['version'], DevisSignature.CONTENT_HASH_V1)
        self.assertIn('ne couvre ni le taux de TVA par ligne',
                      rapport['message'])

    def test_les_deux_versions_de_payload_sont_distinctes(self):
        """Un préfixe de version : deux payloads de versions différentes ne
        peuvent pas produire la même chaîne — donc jamais la même empreinte
        par accident."""
        v1 = DevisSignature.compute_content_hash(
            self.devis, version=DevisSignature.CONTENT_HASH_V1)
        v2 = DevisSignature.compute_content_hash(
            self.devis, version=DevisSignature.CONTENT_HASH_V2)
        self.assertNotEqual(v1, v2)

    def test_une_empreinte_v2_se_verifie_encore(self):
        """ADEV96 — une signature d'avant v3 se vérifie toujours, dans SA
        version (sa portée ne couvrait pas l'étude)."""
        self._sceller(version=DevisSignature.CONTENT_HASH_V2)
        rapport = verifier_empreinte_signature(self.devis)
        self.assertTrue(rapport['intacte'])
        self.assertEqual(rapport['version'], DevisSignature.CONTENT_HASH_V2)
        v3 = DevisSignature.compute_content_hash(
            self.devis, version=DevisSignature.CONTENT_HASH_V3)
        self.assertNotEqual(v3, DevisSignature.compute_content_hash(
            self.devis, version=DevisSignature.CONTENT_HASH_V2))

    def test_le_sceau_v3_couvre_l_etude_ci(self):
        """ADEV96 — une correction de l'étude C&I SEULE change le sceau v3,
        jamais le v2 (portée d'hier)."""
        from unittest import mock
        from apps.ventes.domain.modifiabilite import figures_sceau
        cible = 'apps.ventes.domain.modifiabilite.synthese_ci_lue'
        etude = {'systeme': {'kwc': 55, 'production_kwh_an': 95425},
                 'energie': {'taux_autoconso_pct': 72.8}}
        with mock.patch(cible, return_value=etude):
            figures = figures_sceau(self.devis)
        v3_avant = DevisSignature.compute_content_hash(
            self.devis, figures=figures)
        v2_avant = DevisSignature.compute_content_hash(
            self.devis, version=DevisSignature.CONTENT_HASH_V2)
        etude['energie']['taux_autoconso_pct'] = 80
        with mock.patch(cible, return_value=etude):
            figures = figures_sceau(self.devis)
        self.assertNotEqual(DevisSignature.compute_content_hash(
            self.devis, figures=figures), v3_avant)
        self.assertEqual(DevisSignature.compute_content_hash(
            self.devis, version=DevisSignature.CONTENT_HASH_V2,
            figures=figures), v2_avant)

    def test_le_sceau_v3_se_reproduit_depuis_les_chiffres_stockes(self):
        """C (revue du 24/10/2026) — les chiffres de l'étude lus À LA
        SIGNATURE sont stockés (``figures_scellees``) ; la vérification les
        rejoue au lieu de relancer le moteur : une étude relue AUTREMENT
        aujourd'hui (évolution du moteur) ne rend pas le sceau rouge."""
        import copy
        from unittest import mock
        from apps.ventes.domain.cycle_vie import _create_esign_record
        from apps.ventes.domain.modifiabilite import figures_etude_scellees
        cible = 'apps.ventes.domain.modifiabilite.synthese_ci_lue'
        etude = {'systeme': {'kwc': 55, 'production_kwh_an': 95425},
                 'energie': {'taux_autoconso_pct': 72.8}}
        with mock.patch(cible, return_value=etude):
            _create_esign_record(
                devis=self.devis, nom='M. Client', ip='81.0.0.1',
                user_agent='pytest', consentement=True, lignes=None)
        signature = DevisSignature.objects.get(devis=self.devis)
        self.assertEqual(signature.figures_scellees['etude'], DevisSignature.figures_canoniques(
            figures_etude_scellees(etude)))
        autre = copy.deepcopy(etude)
        autre['energie']['taux_autoconso_pct'] = 80
        with mock.patch(cible, return_value=autre):
            rapport = verifier_empreinte_signature(self.devis)
            intacte, version = DevisSignature.objects.get(
                pk=signature.pk).verifier_contenu()
        self.assertTrue(rapport['intacte'], rapport)
        self.assertEqual(rapport['version'], DevisSignature.CONTENT_HASH_V4)
        self.assertEqual((intacte, version),
                         (True, DevisSignature.CONTENT_HASH_V4))

    def test_le_pdf_signe_porte_son_empreinte_sha256(self):
        """ADEV96 — ``_store_signed_pdf`` pose le SHA-256 des octets remis ;
        le reçu et le certificat ERP l'exposent."""
        import hashlib
        from unittest import mock
        from apps.ventes.domain.cycle_vie import _store_signed_pdf
        from apps.ventes.public.signature_views import recu_signature
        from apps.ventes.serializers import DevisSerializer
        signature = self._sceller()
        octets = b'%PDF-1.7 exemplaire signe ADEV96'
        with mock.patch('apps.ventes.quote_engine.generate_premium_devis_pdf',
                        return_value='devis/x/DEV.pdf'), \
                mock.patch('apps.ventes.utils.pdf._upload_pdf'), \
                mock.patch('apps.ventes.utils.pdf.download_pdf',
                           return_value=octets):
            _store_signed_pdf(devis=self.devis)
        signature.refresh_from_db()
        attendu = hashlib.sha256(octets).hexdigest()
        self.assertEqual(signature.signed_pdf_sha256, attendu)
        self.assertEqual(recu_signature(self.devis)['empreinte_pdf'], attendu)
        info = DevisSerializer(Devis.objects.get(pk=self.devis.pk)).data[
            'signature_info']
        self.assertEqual(info['empreinte_pdf'], attendu)
        self.assertEqual(info['empreinte_contenu'], signature.content_hash)

    def test_le_sceau_couvre_ce_que_ce_lien_a_montre(self):
        """ADEV104 — signé depuis un lien « sans économies », le sceau v3 est
        l'empreinte de l'étude que CE lien a montrée : l'``argent`` caché n'y
        entre pas ; le niveau du lien est gardé avec les chiffres scellés, et
        les deux suffisent à le recalculer (test-du-test : sceller sans le
        lien rend ce test rouge)."""
        import copy
        from unittest import mock
        from apps.ventes.domain.cycle_vie import _create_esign_record
        from apps.ventes.domain.modifiabilite import figures_sceau
        from apps.ventes.models import ShareLink
        etude = {'systeme': {'kwc': 55, 'production_kwh_an': 95425},
                 'energie': {'taux_autoconso_pct': 72.8},
                 'argent': {'base': 'ht',
                            'economie_annee1': {'total_mad': 98933.48},
                            'indicateurs': {'retour_ans': 3}}}
        self.devis.mode_installation = 'commercial'
        self.devis.save(update_fields=['mode_installation'])
        lien = ShareLink.objects.create(
            company=self.company, devis=self.devis,
            niveau=ShareLink.NIVEAU_CONFIANCE, sections={'economies': False})
        moteur = (mock.patch('apps.ventes.quote_engine.builder.build_quote_data',
                             return_value={}),
                  mock.patch('apps.ventes.quote_engine.ci.synthese.synthese_ci',
                             side_effect=lambda _d: copy.deepcopy(etude)))
        with moteur[0], moteur[1]:
            _create_esign_record(
                devis=self.devis, nom='M. Client', ip='81.0.0.1',
                user_agent='pytest', consentement=True, lignes=None,
                lien=lien)
            complet = DevisSignature.figures_canoniques(
                figures_sceau(self.devis))
            stocke = DevisSignature.objects.get(
                devis=self.devis).figures_scellees
            relu = ShareLink(devis=self.devis, niveau=stocke['lien']['niveau'],
                             sections={c: False for c in
                                       stocke['lien']['sections_masquees']})
            recalcule = DevisSignature.figures_canoniques(
                figures_sceau(self.devis, link=relu))
        signature = DevisSignature.objects.get(devis=self.devis)
        self.assertEqual(stocke['lien'], {'niveau': 'confiance',
                                          'sections_masquees': ['economies']})
        self.assertIsNone(stocke['etude']['economie_annee1']['ht'])
        self.assertEqual(stocke['etude']['indicateurs'], {})
        self.assertNotEqual(stocke['etude'], complet)
        self.assertEqual(recalcule, stocke['etude'])
        self.assertEqual(signature.content_hash, DevisSignature.compute_content_hash(
            self.devis, figures=stocke['etude']))
        self.assertNotEqual(signature.content_hash,
                            DevisSignature.compute_content_hash(
                                self.devis, figures=complet))
        self.assertEqual(signature.verifier_contenu(),
                         (True, DevisSignature.CONTENT_HASH_V4))

    def test_accept_devis_scelle_avec_le_lien_de_la_signature(self):
        """ADEV104 — ``accept_devis`` passe le lien signé au sceau
        (``_create_esign_record(lien=…)``) ; sans lien (portail, ERP), rien."""
        from unittest import mock
        from apps.ventes.models import ShareLink
        from apps.ventes.services import accept_devis
        lien = ShareLink.objects.create(company=self.company, devis=self.devis)
        cible = 'apps.ventes.domain.cycle_vie.%s'
        with mock.patch(cible % '_create_esign_record') as sceau:
            with mock.patch(cible % '_store_signed_pdf'):
                accept_devis(devis=self.devis, user=None, nom='M. Client',
                             lien=lien)
        self.assertEqual(sceau.call_args.kwargs['lien'], lien)

    def test_une_signature_neuve_est_scellee_dans_la_version_courante(self):
        """Le chemin d'acceptation ne demande aucune version : il doit sceller
        dans la version courante (v3, ADEV96) sans avoir à le savoir."""
        from apps.ventes.domain.cycle_vie import _create_esign_record

        _create_esign_record(
            devis=self.devis, nom='M. Client', ip='81.0.0.1',
            user_agent='pytest', consentement=True, signature_image='',
            signed_at_client=None, on_behalf_of='', lignes=None)
        signature = DevisSignature.objects.get(devis=self.devis)
        intacte, version = signature.verifier_contenu()
        self.assertTrue(intacte)
        self.assertEqual(version, DevisSignature.CONTENT_HASH_V4)
