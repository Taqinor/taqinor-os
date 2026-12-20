"""ACAL34 (C-ACAL-109) — UNE enveloppe ventes ``resynchroniser_conception``
(resynchro + quatre études) appelée par ``sync-layout`` ET par
« Resynchroniser le devis » du module calepinage.

* après la resynchro depuis le MODULE, l'étude horaire et les profils
  comparatifs décrivent les lignes (16 panneaux, plus 12) ;
* parité : le JSON public de la proposition (économies, retour) est le même
  par la voie module et par la voie ventes, pour un jumeau ;
* un renvoi identique (``inchange``) ne rafraîchit rien : ``etude_params``
  octet-identique.

Fixtures calquées sur ``test_l_pcmp_profils_comparatifs`` (Casablanca, table
de référence PVGIS, aucun accès réseau) ; ``rafraichir_etudes_du_devis`` et
``sync_devis_from_layout`` RÉELS, jamais mockés.

Run:
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.ventes.tests.test_acal_resync_parite"
"""
import json
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.calepinage.models import Calepinage
from apps.crm.models import Client, Lead
from apps.roles.models import Role
from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
from apps.stock.models import Produit
from apps.ventes.domain.etudes import rafraichir_etudes_du_devis
from apps.ventes.domain.geometrie import layout_hash
from apps.ventes.models import Devis, LigneDevis, ShareLink
from authentication.models import Company
from apps.ventes.tests.test_acal_layout_enrichi import en_tete_jeton

User = get_user_model()
MONTH = timezone.now().strftime('%Y%m')
WATT = 710


def _layout(panneaux):
    return {
        'scenario': 'reseau',
        'panelWatt': WATT,
        'result': {'panels': panneaux, 'kwc': round(panneaux * WATT / 1000,
                                                    2),
                   'annualKwh': 14000, 'savings': 12000},
    }


def _quote(data):
    bloc = data.get('quote')
    return bloc if isinstance(bloc, dict) else data


class ResyncParite(TestCase):

    def setUp(self):
        self.company = Company.objects.create(nom='ACAL34 Co',
                                              slug='acal34-co')
        role = Role.objects.create(company=self.company, nom='Directeur',
                                   permissions=list(DIRECTEUR_PERMISSIONS))
        self.user = User.objects.create_user(
            username='acal34', password='x', company=self.company,
            role=role, role_legacy='responsable')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.client_obj = Client.objects.create(company=self.company,
                                                nom='Client ACAL34')
        self.panneau = Produit.objects.create(
            company=self.company, nom='Panneau Canadien Solar 710W',
            sku='A34-PAN', prix_vente=Decimal('1166.67'),
            prix_achat=Decimal('700'), quantite_stock=100)
        self.onduleur = Produit.objects.create(
            company=self.company, nom='Onduleur réseau Huawei 10kW Monophasé',
            sku='A34-OND', prix_vente=Decimal('14000'),
            prix_achat=Decimal('9000'), quantite_stock=100)
        self.n = 0

    def _devis(self):
        """Un brouillon de 12 panneaux dont les études sont CALCULÉES."""
        self.n += 1
        lead = Lead.objects.create(
            company=self.company, nom='Lead', prenom='ACAL34-%d' % self.n,
            telephone='+21260000034%d' % self.n, ville='Casablanca',
            facture_hiver=1800, ete_differente=False)
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-{MONTH}-34{self.n:02d}',
            client=self.client_obj, lead=lead, statut='brouillon',
            taux_tva=Decimal('20'), mode_installation='residentiel',
            etude_params={}, created_by=self.user,
            roof_layout=_layout(12), layout_hash=layout_hash(_layout(12)))
        LigneDevis.objects.create(
            devis=devis, produit=self.panneau, designation=self.panneau.nom,
            quantite=Decimal('12'), prix_unitaire=Decimal('1166.67'),
            remise=Decimal('0'))
        # Un devis réel porte son onduleur : la resynchro ne POSE jamais un
        # onduleur absent (elle l'accorde au scénario), et la proposition
        # publique refuse un document sans onduleur (règle de sécurité du
        # moteur) — sans cette ligne, AUCUNE des deux voies n'est rendable.
        LigneDevis.objects.create(
            devis=devis, produit=self.onduleur,
            designation=self.onduleur.nom, quantite=Decimal('1'),
            prix_unitaire=Decimal('14000'), remise=Decimal('0'), ordre=1)
        rafraichir_etudes_du_devis(devis)
        devis.refresh_from_db()
        self.assertIsNotNone((devis.etude_params or {}).get('etude_horaire'))
        return devis

    def _sync_module(self, devis, panneaux):
        layout = _layout(panneaux)
        calepinage = Calepinage.objects.filter(devis=devis).first()
        if calepinage is None:
            calepinage = Calepinage.objects.create(
                company=self.company, lead_id=devis.lead_id, devis=devis,
                titre='ACAL34', roof_layout=layout,
                layout_hash=layout_hash(layout))
        return self.api.post(
            f'/api/django/calepinage/calepinages/{calepinage.pk}/sync-devis/',
            {}, format='json')

    def _sync_ventes(self, devis, panneaux):
        return self.api.post(
            f'/api/django/ventes/devis/{devis.id}/sync-layout/',
            _layout(panneaux), format='json',
            **en_tete_jeton(devis.id))

    def test_resync_module_rafraichit_etude_horaire_et_profils(self):
        devis = self._devis()
        r = self._sync_module(devis, 16)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertFalse(r.data['inchange'])
        devis.refresh_from_db()
        self.assertEqual(
            int(devis.lignes.get(produit=self.panneau).quantite), 16)
        attendu = round(16 * WATT / 1000, 2)
        etude = devis.etude_params or {}
        self.assertAlmostEqual(float(etude['etude_horaire']['kwc']), attendu,
                               places=2)
        profils = etude.get('profils_comparatifs')
        self.assertIsInstance(profils, dict)
        self.assertAlmostEqual(float(profils['kwc_devis']), attendu,
                               places=2)

    def test_rejeu24_ecran_perime_ne_reecrit_pas_le_devis_resynchronise(self):
        # Rejeu 24 — le générateur a chargé le devis (jeton = son updated_at), la resynchro du MODULE le réécrit :
        # l'enregistrement des anciennes lignes avec l'ancien jeton est refusé (409), jamais posé par-dessus.
        devis = self._devis()
        jeton = Devis.objects.get(pk=devis.pk).updated_at.isoformat()
        self.assertEqual(self._sync_module(devis, 16).status_code, 200)
        r = self.api.post(f'/api/django/ventes/devis/{devis.id}/replace-lines/', {'lignes': [
            {'produit': self.panneau.id, 'designation': self.panneau.nom, 'quantite': '12',
             'prix_unitaire': '1166.67'}],
            'expected_updated_at': jeton}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(int(devis.lignes.get(produit=self.panneau).quantite), 16)

    def test_rejeu25_apercu_du_generateur_lit_la_pose_du_calepinage_du_devis(self):
        # Rejeu 25 — le générateur d'un brouillon resynchronisé demande son aperçu AVEC le calepinage du devis :
        # le moteur reçoit ce calepinage (la production de la pose simulée, le chiffre de la fiche du lead et
        # de la page du client), jamais l'aperçu sans la pose. Un calepinage d'un autre lead : introuvable.
        from apps.ventes.conception import moteur
        from apps.ventes.conception.porte_calepinage import MESSAGE_SIMULATION_EN_COURS, SimulationEnCours
        devis, autre = self._devis(), self._devis()
        cal = Calepinage.objects.create(company=self.company, lead_id=devis.lead_id, devis=devis, titre='Rejeu 25')
        etranger = Calepinage.objects.create(company=self.company, lead_id=autre.lead_id, devis=autre, titre='Autre')
        url, corps = '/api/django/ventes/conception/apercu/', {'lead': devis.lead_id, 'calepinage': cal.pk}
        with mock.patch.object(moteur, 'calculer_conception', wraps=moteur.calculer_conception) as espion:
            r = self.api.post(url, corps, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(espion.call_args.kwargs.get('calepinage_id'), cal.pk)
        self.assertEqual(self.api.post(url, dict(corps, calepinage=etranger.pk), format='json').status_code, 404)
        # La pose pas encore simulée : la phrase du moteur, en clair, jamais une erreur serveur.
        with mock.patch.object(moteur, 'calculer_conception',
                               side_effect=SimulationEnCours(MESSAGE_SIMULATION_EN_COURS, field='calepinage')):
            r = self.api.post(url, corps, format='json')
        self.assertEqual((r.status_code, r.data['detail'], r.data['champ']),
                         (409, MESSAGE_SIMULATION_EN_COURS, 'calepinage'))

    def test_parite_voie_module_voie_ventes_json_public(self):
        module = self._devis()
        ventes = self._devis()
        reponses = {}
        reponses[module.pk] = self._sync_module(module, 16)
        reponses[ventes.pk] = self._sync_ventes(ventes, 16)
        for reponse in reponses.values():
            self.assertEqual(reponse.status_code, 200, reponse.data)
        publics = []
        for devis in (module, ventes):
            # ADEV11 : un brouillon n'est plus servi sur le jeton client.
            Devis.objects.filter(pk=devis.pk).update(statut='envoye')
            lien = ShareLink.for_devis(devis)
            pub = APIClient().get(f'/api/django/ventes/proposal/{lien.token}/')
            # Diagnostic : la resynchro et les lignes RÉELLES du devis.
            self.assertEqual(pub.status_code, 200, (
                pub.content, reponses[devis.pk].data,
                list(devis.lignes.values_list('designation', 'quantite',
                                              'variante'))))
            publics.append(_quote(pub.data))
        q_module, q_ventes = publics
        for cle in ('eco_s_ann', 'roi_s'):
            with self.subTest(cle=cle):
                self.assertIsNotNone(q_ventes.get(cle), cle)
                self.assertEqual(q_module.get(cle), q_ventes.get(cle))

    def test_acal912_resync_avec_surface_de_pose_retire_la_production_du_toit(self):
        """ACAL912 — un devis porteur de ``production_annuelle`` (toit seul),
        resynchronisé avec un champ au sol pavé : les trois clés sont RETIRÉES,
        jamais laissées de la synchro précédente. Mutant : ``etude.update`` des
        clés du ``result`` racine ⇒ 14 000 reste ⇒ rouge."""
        devis = self._devis()
        Devis.objects.filter(pk=devis.pk).update(etude_params=dict(
            devis.etude_params, production_annuelle=14000,
            production_source='calepinage', economies_annuelles=12000))
        layout = dict(_layout(12), poseSurfaces=[{
            'kind': 'sol', 'id': 'TERRAIN', 'label': 'Champ au sol',
            'moduleWc': WATT, 'engine': {'modules': 4}}])
        r = self.api.post(f'/api/django/ventes/devis/{devis.id}/sync-layout/',
                          layout, format='json', **en_tete_jeton(devis.id))
        self.assertEqual(r.status_code, 200, r.data)
        devis.refresh_from_db()
        for cle in ('production_annuelle', 'production_source', 'economies_annuelles'):
            self.assertNotIn(cle, devis.etude_params or {}, cle)

    def test_acal2054_brouillon_ancien_niveau_releve_avant_les_etudes(self):
        """ACAL2054 / ACAL1709 — « Resynchroniser le devis » (voie du MODULE,
        celle de l'écran) sur un brouillon resté sous le niveau 15 le porte au
        niveau courant AVANT les études, écrit en base, tracé ; « Un seul
        chiffre » lit alors ``regles_a_jour`` vrai. Un ENVOYÉ garde son niveau.
        Mutant : retirer l'écriture ⇒ rouge."""
        from unittest import mock

        from apps.ventes.domain import etudes
        from apps.ventes.domain.regles_calcul import (
            REGLES_COURANTES, REGLES_POSE_REELLE_2111)
        from apps.ventes.domain.resynchronisation import (
            resynchroniser_conception)
        from apps.ventes.models import DevisActivity
        from apps.ventes.selectors_calepinage import (
            production_annoncee_du_devis)

        ancien = REGLES_POSE_REELLE_2111 - 1
        brouillon, envoye = self._devis(), self._devis()
        Devis.objects.filter(pk__in=(brouillon.pk, envoye.pk)).update(
            regles_calcul=ancien)
        Devis.objects.filter(pk=envoye.pk).update(statut='envoye')
        vu = []
        origine = etudes.rafraichir_etudes_du_devis

        def _espion(devis, *a, **k):
            vu.append(Devis.objects.get(pk=devis.pk).regles_calcul)
            return origine(devis, *a, **k)

        with mock.patch.object(etudes, 'rafraichir_etudes_du_devis', _espion):
            r = self._sync_module(brouillon, 16)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertFalse(r.data['inchange'])
        self.assertEqual(vu[:1], [REGLES_COURANTES])
        brouillon.refresh_from_db()
        self.assertEqual(brouillon.regles_calcul, REGLES_COURANTES)
        self.assertTrue(DevisActivity.objects.filter(
            devis=brouillon, field='regles_calcul',
            old_value=str(ancien), new_value=str(REGLES_COURANTES)).exists())
        self.assertTrue(production_annoncee_du_devis(
            brouillon.pk, self.company)['regles_a_jour'])

        envoye.refresh_from_db()
        resynchroniser_conception(envoye, _layout(16), self.user, emettre=False)
        envoye.refresh_from_db()
        self.assertEqual(envoye.regles_calcul, ancien)

        # Reprise (critique) — envoyé puis REPASSÉ en brouillon (``date_envoi``
        # posée) : le client a reçu ce rendu, le niveau reste. Mutant : ne pas
        # lire ``date_envoi`` ⇒ rouge.
        from django.utils import timezone
        repasse = self._devis()
        Devis.objects.filter(pk=repasse.pk).update(
            regles_calcul=ancien, date_envoi=timezone.now())
        repasse.refresh_from_db()
        self.assertEqual(self._sync_module(repasse, 16).status_code, 200)
        repasse.refresh_from_db()
        self.assertEqual(repasse.regles_calcul, ancien)
        self.assertFalse(DevisActivity.objects.filter(
            devis=repasse, field='regles_calcul').exists())

    def test_acal2054_accepte_et_signe_gardent_leur_niveau(self):
        """ACAL2054 — « sur un devis SORTI du brouillon (envoyé, accepté, signé)
        le niveau ne bouge pas » : un ACCEPTÉ et un devis SIGNÉ électroniquement
        (``DevisSignature``) gardent leur niveau, sans trace au chatter, que ce
        soit par le relèvement direct ou par la resynchro (refusée). Ni l'un ni
        l'autre n'a de ``date_envoi`` : seul le statut les protège. Mutant :
        ``statut == 'envoye'`` dans ``brouillon_a_relever`` ⇒ rouge."""
        from apps.ventes.domain.regles_calcul import REGLES_POSE_REELLE_2111
        from apps.ventes.domain.resynchronisation import (
            SyncLayoutError, _relever_regles_du_brouillon, brouillon_a_relever,
            resynchroniser_conception)
        from apps.ventes.models import DevisActivity, DevisSignature

        ancien = REGLES_POSE_REELLE_2111 - 1
        for cas in ('accepte', 'signe'):
            with self.subTest(cas=cas):
                devis = self._devis()
                Devis.objects.filter(pk=devis.pk).update(
                    regles_calcul=ancien, statut='accepte')
                if cas == 'signe':
                    DevisSignature.objects.create(
                        company=self.company, devis=devis,
                        signataire_nom='Signataire test',
                        consentement_explicite=True, ip_address='10.0.0.1',
                        signed_at=timezone.now())
                devis.refresh_from_db()
                self.assertFalse(brouillon_a_relever(devis))
                self.assertFalse(_relever_regles_du_brouillon(devis))
                # La resynchro d'un accepté est refusée (calepinage figé) :
                # le refus ne relève rien au passage.
                with self.assertRaises(SyncLayoutError):
                    resynchroniser_conception(devis, _layout(16), self.user,
                                              emettre=False)
                devis.refresh_from_db()
                self.assertEqual(devis.regles_calcul, ancien)
                self.assertFalse(DevisActivity.objects.filter(
                    devis=devis, field='regles_calcul').exists())

    def test_acal2054_voie_sync_layout_releve_aussi_le_brouillon(self):
        """ACAL2054 — jumeau : ``POST /ventes/devis/{id}/sync-layout/`` (même
        enveloppe ``resynchroniser_conception``) relève un brouillon resté sous
        le niveau courant, écrit en base et tracé. Mutant : retirer l'appel au
        relèvement ⇒ rouge."""
        from apps.ventes.domain.regles_calcul import (
            REGLES_COURANTES, REGLES_POSE_REELLE_2111)
        from apps.ventes.models import DevisActivity

        ancien = REGLES_POSE_REELLE_2111 - 1
        brouillon = self._devis()
        Devis.objects.filter(pk=brouillon.pk).update(regles_calcul=ancien)
        r = self._sync_ventes(brouillon, 16)
        self.assertEqual(r.status_code, 200, r.data)
        brouillon.refresh_from_db()
        self.assertEqual(brouillon.regles_calcul, REGLES_COURANTES)
        self.assertTrue(DevisActivity.objects.filter(
            devis=brouillon, field='regles_calcul',
            old_value=str(ancien), new_value=str(REGLES_COURANTES)).exists())

    def test_acal2054_un_seul_chiffre_passe_au_vert_apres_le_releve(self):
        """ACAL2054 — « la ligne "Un seul chiffre de production" de "Prêt à
        envoyer ?" passe au vert » : avant « Resynchroniser le devis », le
        brouillon de niveau 14 n'est pas vert ; après, le contrôle RÉEL
        ``controle_un_seul_chiffre`` rend ``ok``. Seul le productible servi du
        calepinage est doublé (la simulation de la pose, hors sujet ici).
        Mutant : retirer l'écriture du niveau ⇒ rouge."""
        from unittest import mock

        from apps.calepinage.services.pret_a_envoyer import (
            controle_un_seul_chiffre)
        from apps.ventes.domain.regles_calcul import REGLES_POSE_REELLE_2111

        servi = {'pertes_et_ombrage_inclus': True, 'kwh_kwc_annuel': 1650,
                 'kwh_kwc_mensuel': [137.5] * 12}
        brouillon = self._devis()
        Devis.objects.filter(pk=brouillon.pk).update(
            regles_calcul=REGLES_POSE_REELLE_2111 - 1)
        with mock.patch('apps.calepinage.selectors_devis.productible_pose_servi',
                        return_value=servi):
            avant = controle_un_seul_chiffre(Calepinage.objects.create(
                company=self.company, lead_id=brouillon.lead_id,
                devis=brouillon, titre='ACAL2054', roof_layout=_layout(16),
                layout_hash=layout_hash(_layout(16))))
            self.assertNotEqual(avant['etat'], 'ok')
            self.assertEqual(self._sync_module(brouillon, 16).status_code, 200)
            apres = controle_un_seul_chiffre(
                Calepinage.objects.get(devis=brouillon))
        self.assertEqual((apres['code'], apres['etat']), ('un_seul_chiffre', 'ok'),
                         apres)

    def test_acal1709_brouillon_inchange_passe_au_niveau_courant(self):
        """ACAL1709 (décision du 15/12/2026, « Passer au vert ») — « Resynchroniser le
        devis » sur un BROUILLON resté sous le niveau 15 dont aucune ligne ne change
        (``inchange``) le porte au niveau courant et refait ses études à ce niveau :
        « Un seul chiffre » lit ``regles_a_jour`` vrai. Un ENVOYÉ inchangé garde son
        niveau et ses études. Rouge sur la tête : ``inchange`` rendait avant le relèvement."""
        from unittest import mock

        from apps.ventes.domain import etudes
        from apps.ventes.domain.regles_calcul import (
            REGLES_COURANTES, REGLES_POSE_REELLE_2111)
        from apps.ventes.domain.resynchronisation import resynchroniser_conception
        from apps.ventes.selectors_calepinage import production_annoncee_du_devis

        ancien = REGLES_POSE_REELLE_2111 - 1
        brouillon = self._devis()
        self.assertEqual(self._sync_module(brouillon, 16).status_code, 200)
        Devis.objects.filter(pk=brouillon.pk).update(regles_calcul=ancien)
        vu = []
        origine = etudes.rafraichir_etudes_du_devis

        def _espion(devis, *a, **k):
            vu.append(Devis.objects.get(pk=devis.pk).regles_calcul)
            return origine(devis, *a, **k)

        from apps.ventes.domain.resynchronisation import (
            MESSAGE_REGLES_A_RELEVER, MESSAGE_REGLES_RELEVEES)

        # Critique M (B1) — le CHEMIN de l'atelier : l'aperçu d'abord (BoutonDevis s'arrête sur
        # ``inchange``). Il dit que le brouillon sera relevé : pas « rien à changer », aucune ligne
        # ne bouge, et rien n'est écrit par l'aperçu.
        calepinage = Calepinage.objects.get(devis=brouillon)
        apercu = self.api.get(f'/api/django/calepinage/calepinages/{calepinage.pk}/apercu-resync/')
        self.assertEqual(apercu.status_code, 200, apercu.data)
        self.assertFalse(apercu.data['inchange'])
        self.assertEqual((apercu.data['ajouts'], apercu.data['retraits'], apercu.data['changements']), ([], [], []))
        self.assertIn(MESSAGE_REGLES_A_RELEVER, apercu.data['avertissements'])
        self.assertEqual(Devis.objects.get(pk=brouillon.pk).regles_calcul, ancien)
        # Puis le geste confirmé : la réponse n'annonce plus « inchangé » (l'écran recharge) et le dit.
        with mock.patch.object(etudes, 'rafraichir_etudes_du_devis', _espion):
            r = self._sync_module(brouillon, 16)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertFalse(r.data['inchange'])
        self.assertIn(MESSAGE_REGLES_RELEVEES, r.data['avertissements'])
        self.assertEqual(vu, [REGLES_COURANTES])
        # Au niveau courant, l'aperçu suivant redit « rien à changer ».
        self.assertTrue(self.api.get(
            f'/api/django/calepinage/calepinages/{calepinage.pk}/apercu-resync/').data['inchange'])
        brouillon.refresh_from_db()
        self.assertEqual(brouillon.regles_calcul, REGLES_COURANTES)
        self.assertTrue(production_annoncee_du_devis(
            brouillon.pk, self.company)['regles_a_jour'])
        # ACAL2054 / D-ACAL-262 — aucun chiffre ne change et la ligne « Un seul chiffre de
        # production » passe au VERT (contrôle réel ; seul le productible servi de la pose est doublé).
        from apps.calepinage.services.pret_a_envoyer import controle_un_seul_chiffre
        servi = {'pertes_et_ombrage_inclus': True, 'kwh_kwc_annuel': 1650, 'kwh_kwc_mensuel': [137.5] * 12}
        with mock.patch('apps.calepinage.selectors_devis.productible_pose_servi', return_value=servi):
            ligne = controle_un_seul_chiffre(Calepinage.objects.get(devis=brouillon))
        self.assertEqual((ligne['etat'], ligne['valeur_texte']),
                         ('ok', 'Le devis imprimera la production de cette pose'), ligne)

        envoye = self._devis()
        resynchroniser_conception(envoye, _layout(16), self.user, emettre=False)
        Devis.objects.filter(pk=envoye.pk).update(regles_calcul=ancien, statut='envoye')
        envoye.refresh_from_db()
        avant = json.dumps(envoye.etude_params, sort_keys=True, default=str)
        rendu = resynchroniser_conception(envoye, _layout(16), self.user, emettre=False)
        self.assertTrue(rendu['inchange'])
        envoye.refresh_from_db()
        self.assertEqual(envoye.regles_calcul, ancien)
        self.assertEqual(json.dumps(envoye.etude_params, sort_keys=True, default=str), avant)

    def test_resync_inchange_ne_rafraichit_rien(self):
        devis = self._devis()
        self.assertEqual(self._sync_module(devis, 16).status_code, 200)
        devis.refresh_from_db()
        avant = json.dumps(devis.etude_params, sort_keys=True, default=str)
        r = self._sync_module(devis, 16)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data['inchange'])
        devis.refresh_from_db()
        self.assertEqual(
            json.dumps(devis.etude_params, sort_keys=True, default=str),
            avant)
