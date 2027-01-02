"""ADEV30 (C-ADEV-041, D-ASTK-1) — un devis ENVOYÉ ne suit plus le barème du
jour sur une retouche qui ne change pas son nombre de panneaux : seules les
lignes d'un BROUILLON suivent le catalogue.

Rejoue la sonde VB r3 : envoyé, barème « par panneau » relevé, PATCH de la
seule désignation d'une AUTRE ligne → la ligne forfait était re-tarifée
(TTC +1 200).

Test-du-test : remettre l'appel inconditionnel de la re-tarification dans
``views/ligne_devis.py`` ⇒ ``test_retouche_sans_rapport_ttc_inchange``
échoue ; retirer le test de statut dans ``domain/lignes.py`` ⇒
``test_catalogue_event_ignore_envoye`` échoue. Source réelle (aucun mock).
"""
from decimal import Decimal

from rest_framework.test import APIClient

from apps.ventes.domain.catalogue import prix_forfait_ht
from apps.ventes.domain.lignes import retarifer_forfaits_par_panneau
from apps.ventes.models import Devis, DevisActivity
from apps.ventes.services import sync_devis_from_layout
from apps.ventes.tests import test_qjr220_retarification_reconcilier as q220
from apps.ventes.tests.test_pv18_sync_layout import layout

URL = '/api/django/ventes/devis-lignes/'


class EnvoyeNeSuitPasCatalogueTests(q220._Base):

    def setUp(self):
        super().setUp()
        self.api = APIClient()
        self.api.force_authenticate(user=self.user)

    def _devis_envoye(self):
        devis = self._devis(9, pose_a=9)
        Devis.objects.filter(pk=devis.pk).update(statut=Devis.Statut.ENVOYE)
        devis.refresh_from_db()
        return devis

    def _relever_bareme(self):
        self.pose.prix_par_panneau_ht += Decimal('100')
        self.pose.save(update_fields=['prix_par_panneau_ht'])

    def test_retouche_sans_rapport_ttc_inchange(self):
        devis = self._devis_envoye()
        fige = self._prix_pose(devis)
        self._relever_bareme()
        onduleur = devis.lignes.get(designation=q220.RESEAU)
        resp = self.api.patch('%s%s/' % (URL, onduleur.pk),
                              {'designation': 'Onduleur réseau 5 kW'},
                              format='json')
        self.assertEqual(resp.status_code, 200, getattr(resp, 'data', resp))
        # CLAUSE PERSISTANCE — relu en base.
        self.assertEqual(self._prix_pose(devis), fige)

    def test_resync_envoye_bareme_fige(self):
        devis = self._devis_envoye()
        fige = self._prix_pose(devis)
        self._relever_bareme()
        # Même nombre de panneaux : aucune re-tarification.
        sync_devis_from_layout(devis, layout(panels=9, kwc=4.95),
                               user=self.user)
        self.assertEqual(self._prix_pose(devis), fige)

    def test_envoye_compte_change_retarife(self):
        devis = self._devis_envoye()
        panneau = devis.lignes.get(designation=q220.PANNEAU)
        resp = self.api.patch('%s%s/' % (URL, panneau.pk),
                              {'quantite': '20'}, format='json')
        self.assertEqual(resp.status_code, 200, getattr(resp, 'data', resp))
        self.assertEqual(self._prix_pose(devis),
                         prix_forfait_ht(self.pose, 20))
        self.assertTrue(DevisActivity.objects.filter(
            devis=devis, field='correction_apres_envoi').exists())

    def test_catalogue_event_ignore_envoye(self):
        devis = self._devis_envoye()
        fige = self._prix_pose(devis)
        self._relever_bareme()
        # Un événement catalogue (aucun compte « avant » : le nombre de
        # panneaux ne change pas) ne re-tarife jamais un envoyé.
        retarifer_forfaits_par_panneau(devis)
        self.assertEqual(self._prix_pose(devis), fige)

    def test_brouillon_suit_catalogue(self):
        devis = self._devis(9, pose_a=9)
        self._relever_bareme()
        onduleur = devis.lignes.get(designation=q220.RESEAU)
        resp = self.api.patch('%s%s/' % (URL, onduleur.pk),
                              {'designation': 'Onduleur réseau 5 kW'},
                              format='json')
        self.assertEqual(resp.status_code, 200)
        self.pose.refresh_from_db()
        self.assertEqual(self._prix_pose(devis),
                         prix_forfait_ht(self.pose, 9))


class BaremeGeleEnvoiTests(q220._Base):
    """ADEV30 — sur un ENVOYÉ dont le nombre de panneaux change, le forfait
    est recalculé avec le barème GELÉ à l'envoi (``mark_devis_sent``), jamais
    avec le barème du jour. Test-du-test : retirer
    ``figer_baremes_forfaits(devis)`` de ``mark_devis_sent`` ⇒
    ``test_compte_change_bareme_fige`` échoue."""

    def setUp(self):
        super().setUp()
        self.api = APIClient()
        self.api.force_authenticate(user=self.user)

    def _envoyer(self, devis):
        from apps.ventes.domain.envoi import mark_devis_sent
        mark_devis_sent(devis=devis, user=self.user)
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ENVOYE)
        return devis

    def test_gel_pose_a_l_envoi(self):
        from apps.ventes.domain.envoi import baremes_forfaits_geles
        devis = self._envoyer(self._devis(9, pose_a=9))
        # Le gel lit le barème EN BASE (DecimalField → '2000.00') : relire
        # la fixture, créée en mémoire avec Decimal('2000').
        self.pose.refresh_from_db()
        self.assertEqual(
            baremes_forfaits_geles(devis),
            {str(self.pose.pk): {
                'prix_fixe_ht': str(self.pose.prix_fixe_ht),
                'prix_par_panneau_ht': str(self.pose.prix_par_panneau_ht)}})

    def test_compte_change_bareme_fige(self):
        from types import SimpleNamespace
        devis = self._envoyer(self._devis(9, pose_a=9))
        ancien = SimpleNamespace(
            prix_fixe_ht=self.pose.prix_fixe_ht,
            prix_par_panneau_ht=self.pose.prix_par_panneau_ht)
        self.pose.prix_par_panneau_ht += Decimal('100')
        self.pose.save(update_fields=['prix_par_panneau_ht'])
        panneau = devis.lignes.get(designation=q220.PANNEAU)
        resp = self.api.patch('%s%s/' % (URL, panneau.pk),
                              {'quantite': '20'}, format='json')
        self.assertEqual(resp.status_code, 200, getattr(resp, 'data', resp))
        # CLAUSE PERSISTANCE — relu en base : barème GELÉ, pas celui du jour.
        self.assertEqual(self._prix_pose(devis), prix_forfait_ht(ancien, 20))
        self.assertNotEqual(self._prix_pose(devis),
                            prix_forfait_ht(self.pose, 20))

    def test_gel_jamais_imprime_comme_clause(self):
        from apps.ventes.quote_engine.builder import build_quote_data
        devis = self._envoyer(self._devis(9, pose_a=9))
        data = build_quote_data(devis)
        self.assertFalse(data.get('clauses_cgv'))

    def _devis_a_figer(self):
        from apps.parametres.models import CompanyProfile
        from apps.parametres.models_tariff import TariffSettings
        profil = CompanyProfile.get(self.company)
        profil.productible_kwh_kwc = None
        profil.save()
        tarif = TariffSettings.get(company=self.company)
        tarif.redevance_compteur_mad_mois = Decimal('95')
        tarif.save()
        self.panneau.garantie = '25 ans'
        self.panneau.garantie_mois = 300
        self.panneau.save()
        return self._devis(9, pose_a=9), profil, tarif

    def test_reglages_et_fiches_figes_a_l_envoi(self):
        """ADVS2 — rouge sans l'appel dans ``geler_document_engage``."""
        import json
        from pathlib import Path

        from apps.ventes.domain.reglages_figes_lecture import reglages_figes
        devis, profil, tarif = self._devis_a_figer()
        self.assertEqual(reglages_figes(devis), {})
        devis = self._envoyer(devis)
        fige = reglages_figes(devis)
        exemple = json.loads(
            (Path(__file__).resolve().parents[1] / 'contract_samples'
             / 'reglages_figes_envoi.json').read_text(encoding='utf-8')
        )['exemple']
        self.assertEqual(set(fige), set(exemple))
        self.assertEqual(set(fige['tarif']), set(exemple['tarif']))
        self.assertIsNone(fige['tarif']['productible_kwh_kwc'])
        self.assertEqual(fige['redevance_compteur_mad_mois'], 95.0)
        fiche = fige['produits'][str(self.panneau.pk)]
        self.assertEqual(set(fiche), set(exemple['produits']['412']))
        self.assertEqual(fiche['garantie'], '25 ans')
        self.assertEqual(fiche['garantie_mois'], 300)

        profil.productible_kwh_kwc = 1200
        profil.save()
        tarif.redevance_compteur_mad_mois = Decimal('120')
        tarif.save()
        self.panneau.garantie = '10 ans'
        self.panneau.garantie_mois = 120
        self.panneau.save()
        # CLAUSE PERSISTANCE — relu en base : l'instantané de l'envoi.
        devis.refresh_from_db()
        self.assertEqual(reglages_figes(devis), fige)
        # Gel interne : jamais imprimé comme clause particulière.
        from apps.ventes.quote_engine.builder import build_quote_data
        self.assertFalse(build_quote_data(devis).get('clauses_cgv'))

    def test_echeancier_fige_a_l_envoi(self):
        """ASOC95 (C-ASOC-040, D-ASOC-1) — jalons société 30/60/10 figés à
        l'envoi : passés à 40/50/10 ensuite, le devis lit encore 30 % ; un
        échéancier négocié reste tel quel ; un renouvellement n'hérite pas du
        gel automatique. Mutant : retirer l'appel ⇒ 40 %."""
        from apps.parametres.models import CompanyProfile
        from apps.ventes.domain.revision import renouveler_devis
        from apps.ventes.utils.echeancier import tranches_normalisees
        profil = CompanyProfile.get(self.company)
        mode = 'residentiel'
        profil.payment_terms = {mode: {'acompte': 30, 'materiel': 60, 'solde': 10}}
        profil.save(update_fields=['payment_terms'])
        devis = self._devis(9, pose_a=9)
        devis.mode_installation = mode
        devis.save(update_fields=['mode_installation'])
        devis = self._envoyer(devis)
        self.assertTrue(devis.echeancier)
        self.assertTrue(all(e.get('fige_le') for e in devis.echeancier))
        profil.payment_terms = {mode: {'acompte': 40, 'materiel': 50, 'solde': 10}}
        profil.save(update_fields=['payment_terms'])
        devis.refresh_from_db()  # CLAUSE PERSISTANCE
        self.assertEqual([float(t['valeur']) for t in tranches_normalisees(devis)], [30.0, 60.0, 10.0])
        Devis.objects.filter(pk=devis.pk).update(statut=Devis.Statut.EXPIRE)
        devis.refresh_from_db()  # seul un expiré se renouvelle (NTCPQ13)
        copie = renouveler_devis(devis, user=self.user)
        copie.refresh_from_db()
        self.assertFalse(copie.echeancier)
        negocie = [{'libelle': 'Acompte', 'type': 'acompte', 'pct_or_montant': 50},
                   {'libelle': 'Solde', 'type': 'solde', 'pct_or_montant': 50}]
        autre = self._devis(9, pose_a=9)
        autre.echeancier = negocie
        autre.save(update_fields=['echeancier'])
        self.assertEqual(self._envoyer(autre).echeancier, negocie)

    def test_identite_vendeur_figee_a_l_envoi(self):
        """ASOC42 (C-ASOC-042) — raison sociale et ICE changés après l'envoi :
        la page publique sert encore l'émetteur de l'envoi ; un brouillon lit le
        profil du jour. Mutant : lire ``company_identity`` vivant ⇒ ICE v2."""
        from apps.parametres.models import CompanyProfile
        from apps.ventes.domain.reglages_figes_lecture import reglages_figes
        from apps.ventes.models import ShareLink
        from apps.ventes.public_views import _emetteur_public

        from .test_adev50_cumul_25_ans_servi import lire
        profil = CompanyProfile.get(self.company)
        profil.nom, profil.ice = 'SOLAIRE ANCIEN SARL', '001111111000011'
        profil.save()
        devis = self._envoyer(self._devis(9, pose_a=9))
        brouillon = self._devis(9, pose_a=9)
        profil.nom, profil.ice = 'SOLAIRE NOUVEAU SA', '002222222000022'
        profil.save()
        devis.refresh_from_db()  # CLAUSE PERSISTANCE — l'instantané v1
        self.assertEqual(reglages_figes(devis)['identite']['ice'], '001111111000011')
        lien = ShareLink.objects.create(company=self.company, devis=devis)
        resp = lire(lien.token)
        self.assertEqual(resp.status_code, 200, resp.content[:300])
        self.assertEqual((resp.json()['emetteur']['nom'], resp.json()['emetteur']['ice']),
                         ('SOLAIRE ANCIEN SARL', '001111111000011'))
        self.assertEqual(_emetteur_public(brouillon)['ice'], '002222222000022')

    def test_moteur_imprime_l_identite_figee_a_l_envoi(self):
        """ASOC96 (C-ASOC-042) — le moteur ``/proposal`` d'un devis envoyé puis
        accepté imprime l'identité de l'envoi ; brouillon et envoyé d'avant le
        gel (instantané sans ``identite``) : le profil du jour. Mutant : relire
        ``company_identity`` ⇒ ICE v2. (Ici et non dans test_quote_engine_builder.py,
        déjà à 1 998 lignes : mur des 2 000 lignes.)"""
        from apps.parametres.models import CompanyProfile
        from apps.ventes.quote_engine.builder import build_quote_data
        profil = CompanyProfile.get(self.company)
        profil.nom, profil.ice = 'SOLAIRE ANCIEN SARL', '001111111000011'
        profil.save()
        devis = self._envoyer(self._devis(9, pose_a=9))
        Devis.objects.filter(pk=devis.pk).update(statut=Devis.Statut.ACCEPTE)
        ancien = self._devis(9, pose_a=9)
        profil.nom, profil.ice = 'SOLAIRE NOUVEAU SA', '002222222000022'
        profil.save()
        devis.refresh_from_db()
        entreprise = build_quote_data(devis)['entreprise']
        self.assertEqual((entreprise['nom'], entreprise['ice']), ('SOLAIRE ANCIEN SARL', '001111111000011'))
        self.assertEqual(build_quote_data(ancien)['entreprise']['ice'], '002222222000022')
        Devis.objects.filter(pk=ancien.pk).update(statut=Devis.Statut.ENVOYE)
        ancien.refresh_from_db()  # envoyé sans instantané : le profil du jour
        self.assertEqual(build_quote_data(ancien)['entreprise']['ice'], '002222222000022')

    def test_v2_refigee_a_son_propre_envoi(self):
        from apps.ventes.domain.reglages_figes_lecture import (
            TYPE_REGLAGES_FIGES, reglages_figes)
        devis, _profil, tarif = self._devis_a_figer()
        devis = self._envoyer(devis)
        # V2 : brouillon qui a hérité de l'entrée de la V1.
        v2 = self._devis(9, pose_a=9)
        v2.clauses_appliquees = list(devis.clauses_appliquees)
        v2.save(update_fields=['clauses_appliquees'])
        self.assertEqual(reglages_figes(v2), {})
        tarif.redevance_compteur_mad_mois = Decimal('120')
        tarif.save()
        v2 = self._envoyer(v2)
        self.assertEqual(
            reglages_figes(v2)['redevance_compteur_mad_mois'], 120.0)
        self.assertEqual(
            [c.get('type') for c in v2.clauses_appliquees].count(
                TYPE_REGLAGES_FIGES), 1)

    def test_page_publique_garde_sa_conso_apres_nouveaux_reglages(self):
        """ADVS45 (D-ADVS-1, C-ADVS-VER1-101) — la page publique d'un envoyé
        lit les tranches et la redevance de SON envoi, comme ``/proposal``.
        Mutant : remettre ``_reglages_tarifaires`` dans
        ``conso_publique_du_devis`` ⇒ échec (838 → 465 à la sonde)."""
        from apps.crm.models import Lead
        from apps.parametres.models_tariff import TariffSettings
        from apps.ventes.models import ShareLink
        from apps.ventes.public.payload_horaire import conso_publique_du_devis

        from .test_adev50_cumul_25_ans_servi import lire

        lead = Lead.objects.create(
            company=self.company, nom='Public', prenom='Fige',
            telephone='+212600450045', ville='Casablanca',
            type_installation='residentiel', facture_hiver=Decimal('1500'))
        devis = self._devis(9, pose_a=9)
        devis.lead = lead
        devis.save(update_fields=['lead'])
        brouillon = self._devis(9, pose_a=9)
        brouillon.lead = lead
        brouillon.save(update_fields=['lead'])
        devis = self._envoyer(devis)
        lien = ShareLink.objects.create(company=self.company, devis=devis)

        avant = lire(lien.token)
        self.assertEqual(avant.status_code, 200, avant.content[:300])
        avant = avant.json()
        self.assertTrue(avant['monthly_consumption'])
        conso_brouillon = conso_publique_du_devis(brouillon)

        tarif = TariffSettings.get(company=self.company)
        tarif.redevance_compteur_mad_mois = Decimal('120')
        tarif.residential_tiers = [
            {'max_kwh': 100, 'prix_kwh_ttc': '1.50'},
            {'max_kwh': 200, 'prix_kwh_ttc': '1.90'},
            {'max_kwh': None, 'prix_kwh_ttc': '2.80'}]
        tarif.save()

        apres = lire(lien.token)
        self.assertEqual(apres.status_code, 200, apres.content[:300])
        apres = apres.json()
        self.assertEqual(apres['monthly_consumption'],
                         avant['monthly_consumption'])
        self.assertEqual(apres.get('courbes_journalieres'),
                         avant.get('courbes_journalieres'))
        # Brouillon : pas d'instantané, les réglages du jour.
        self.assertNotEqual(conso_publique_du_devis(brouillon), conso_brouillon)

    # ── Portée des réglages annoncée à côté du bouton « Enregistrer »
    # (table ``porteeReglages.js``) : une phrase affichée = un test.

    def _profil(self, **valeurs):
        from apps.parametres.models import CompanyProfile
        profil = CompanyProfile.get(self.company)
        for champ, valeur in valeurs.items():
            setattr(profil, champ, valeur)
        profil.save()
        return profil

    def test_portee_logo_change_aussi_le_devis_envoye(self):
        """« Un nouveau logo paraît aussi sur les devis déjà envoyés. »
        Mutant : ``_entreprise_avec_logo`` garde l'ancienne clé ⇒ rouge."""
        from unittest import mock

        from apps.ventes.quote_engine.builder import build_quote_data

        def logo_imprime(devis):
            with mock.patch('apps.ventes.utils.pdf._download',
                            side_effect=lambda _seau, cle: cle.encode()):
                data = build_quote_data(devis, {'_embed_roof_render': True})
            return data['entreprise']['logo_uri']

        self._profil(logo_key='logos/ancien.png')
        devis = self._envoyer(self._devis(9, pose_a=9))
        avant = logo_imprime(devis)
        self._profil(logo_key='logos/nouveau.png')
        devis.refresh_from_db()
        self.assertNotEqual(logo_imprime(devis), avant)
        self.assertEqual(logo_imprime(devis),
                         logo_imprime(self._devis(9, pose_a=9)))

    def test_portee_rib_actuel_apres_signature_en_ligne(self):
        """« Après une signature en ligne, le client reçoit toujours votre RIB
        actuel. » : l'écran de succès ET l'e-mail de confirmation. Mutant :
        lire ``reglages_figes(devis)['identite']`` ⇒ rouge."""
        from apps.ventes.domain.cycle_vie import _acceptance_deposit_block
        from apps.ventes.domain.reglages_figes_lecture import reglages_figes
        from apps.ventes.public.paiement_views import _deposit_success_payload
        ancien, nouveau = '011 780 0000111111 11', '022 780 0000222222 22'
        self._profil(rib=ancien)
        devis = self._envoyer(self._devis(9, pose_a=9))
        self._profil(rib=nouveau)
        devis.refresh_from_db()
        self.assertEqual(reglages_figes(devis)['identite']['rib'], ancien)
        self.assertEqual(_deposit_success_payload(devis, 'jeton')['rib'],
                         nouveau)
        courriel = _acceptance_deposit_block(devis)
        self.assertIn(nouveau, courriel)
        self.assertNotIn(ancien, courriel)

    def _devis_residentiel(self):
        """Brouillon résidentiel chiffré (facture du lead) : ses économies
        dépendent du tarif, des tranches et de la redevance."""
        from apps.crm.models import Lead
        devis = self._devis(9, pose_a=9)
        devis.lead = Lead.objects.create(
            company=self.company, nom='Portee', prenom='Reglages',
            telephone='+212600450046', ville='Casablanca',
            type_installation='residentiel', facture_hiver=Decimal('1500'))
        devis.mode_installation = 'residentiel'
        devis.save(update_fields=['lead', 'mode_installation'])
        return devis

    def _trois_ages(self):
        """``(envoyé, brouillon, envoyé sans instantané)`` : le dernier est un
        devis parti avant que l'envoi ne garde les réglages du jour."""
        ancien = self._devis_residentiel()
        Devis.objects.filter(pk=ancien.pk).update(statut=Devis.Statut.ENVOYE)
        ancien.refresh_from_db()
        return (self._envoyer(self._devis_residentiel()),
                self._devis_residentiel(), ancien)

    @staticmethod
    def _imprime(devis):
        """Ce que le moteur imprimerait, relu en base."""
        import json

        from apps.ventes.quote_engine.builder import build_quote_data
        data = build_quote_data(Devis.objects.get(pk=devis.pk))
        return json.loads(json.dumps(data, default=str))

    def _ecarts(self, devis, avant):
        apres = self._imprime(devis)
        return sorted(c for c in set(avant) | set(apres)
                      if avant.get(c) != apres.get(c))

    def _page(self, lien):
        from .test_adev50_cumul_25_ans_servi import lire
        resp = lire(lien.token)
        self.assertEqual(resp.status_code, 200, resp.content[:300])
        return resp.json()

    def _verifier_garde_a_l_envoi(self, changer, cle):
        """Après ``changer()`` : l'envoyé garde son document ET sa page ; le
        brouillon et l'envoyé sans instantané suivent (``cle`` a changé)."""
        from apps.ventes.models import ShareLink
        envoye, brouillon, ancien = self._trois_ages()
        lien = ShareLink.objects.create(company=self.company, devis=envoye)
        avants = [self._imprime(d) for d in (envoye, brouillon, ancien)]
        page = self._page(lien)
        changer()
        self.assertEqual(self._ecarts(envoye, avants[0]), [])
        self.assertEqual(self._page(lien), page)
        self.assertIn(cle, self._ecarts(brouillon, avants[1]))
        self.assertIn(cle, self._ecarts(ancien, avants[2]))

    def test_portee_identite_de_la_societe(self):
        """« Un devis déjà envoyé garde vos coordonnées du jour de son envoi
        […]. Seuls les plus anciens peuvent encore suivre vos changements. »
        Mutant : retirer ``figer_reglages_rendu`` ⇒ rouge."""
        self._profil(nom='Avant', telephone='0522000000')
        self._verifier_garde_a_l_envoi(
            lambda: self._profil(nom='Après', telephone='0522999999'),
            'entreprise')

    def test_portee_echeancier_et_validite(self):
        """« Échéancier et validité : […] Un devis déjà envoyé garde ceux du
        jour de son envoi. » Mutants : retirer ``figer_echeancier``, ou
        ``poser_validite_devis`` qui ne pose rien ⇒ rouge."""
        def jalons(acompte):
            return {'residentiel': {'acompte': acompte, 'solde': 10,
                                    'materiel': 90 - acompte}}
        self._profil(payment_terms=jalons(30), quote_validity_days=30)
        self._verifier_garde_a_l_envoi(
            lambda: self._profil(payment_terms=jalons(40)), 'payment_terms')
        self._verifier_garde_a_l_envoi(
            lambda: self._profil(quote_validity_days=12), 'valid_until')

    def test_portee_tarif_et_productible(self):
        """« Tarif moyen et productible : […] » (Avancé) et « Barème
        résidentiel […] » (Tarification). Mutant : retirer
        ``figer_reglages_rendu`` ⇒ rouge. La redevance est prouvée par
        ``test_page_publique_garde_sa_conso_apres_nouveaux_reglages``."""
        from apps.parametres.models_tariff import TariffSettings

        def nouveau_bareme():
            tarif = TariffSettings.get(company=self.company)
            tarif.residential_tiers = [
                {'max_kwh': 100, 'prix_kwh_ttc': '1.50'},
                {'max_kwh': None, 'prix_kwh_ttc': '2.80'}]
            tarif.save()
        for changer, cle in (
                (lambda: self._profil(onee_tarif_kwh=Decimal('3.5')),
                 'tarif_kwh'),
                (lambda: self._profil(productible_kwh_kwc=1100), 'prod_kwh'),
                (nouveau_bareme, 'eco_s_ann')):
            with self.subTest(cle=cle):
                self._verifier_garde_a_l_envoi(changer, cle)

    def test_portee_delais_changent_aussi_le_devis_envoye(self):
        """« Délais de visite et d'installation : le changement se voit aussi
        sur les devis déjà envoyés. » Mutant : lire des délais figés ⇒ rouge."""
        from apps.ventes.models import ShareLink
        self._profil(delai_visite_technique='2 jours',
                     delai_installation='10 jours')
        devis = self._envoyer(self._devis_residentiel())
        lien = ShareLink.objects.create(company=self.company, devis=devis)
        self._profil(delai_visite_technique='5 jours',
                     delai_installation='90 jours')
        for delais in (self._imprime(devis)['delais'],
                       self._page(lien)['quote']['delais']):
            self.assertEqual((delais['visite_technique'],
                              delais['installation']), ('5 jours', '90 jours'))

    def test_portee_tva_des_prochaines_lignes(self):
        """« TVA : vaut pour les prochains devis et les prochaines lignes, sauf
        les articles qui ont leur propre taux. Un taux déjà inscrit sur un
        devis ne change pas. » Mutant : ``_fallback_taux_tva`` rend 20 ⇒ rouge."""
        from apps.stock.models import Produit
        self._profil(tva_standard=Decimal('20'), tva_panneaux=Decimal('10'))
        envoye = self._envoyer(self._devis_residentiel())
        brouillon = self._devis_residentiel()
        avants = [self._imprime(d) for d in (envoye, brouillon)]
        self._profil(tva_standard=Decimal('14'), tva_panneaux=Decimal('7'))
        for devis, avant in zip((envoye, brouillon), avants):
            self.assertEqual(self._ecarts(devis, avant), [])
        attendus = {('Câble', None): '14.00', ('Panneau 550 W', None): '7.00',
                    ('Coffret', Decimal('20')): '20.00'}
        for (nom, propre), attendu in attendus.items():
            produit = Produit.objects.create(
                company=self.company, nom=nom, sku='PORTEE-%s' % nom[:4],
                prix_vente=Decimal('100'), tva=propre)
            resp = self.api.post(URL, {
                'devis': brouillon.pk, 'produit': produit.pk,
                'designation': nom, 'quantite': '1', 'prix_unitaire': '100'},
                format='json')
            self.assertEqual(resp.status_code, 201, resp.content[:300])
            self.assertEqual(
                str(brouillon.lignes.get(produit=produit).taux_tva), attendu)
        resp = self.api.post('/api/django/ventes/devis/',
                             {'client': brouillon.client_id}, format='json')
        self.assertEqual(resp.status_code, 201, resp.content[:300])
        self.assertEqual(
            Devis.objects.get(pk=resp.json()['id']).taux_tva, Decimal('14'))
