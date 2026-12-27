"""PEM13 — un geste de chantier se coche par SON auteur, en ligne ou rejoué
depuis la file hors réseau ; le fait d'un collègue ne coche rien."""
import uuid
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.test import TestCase
from django.utils import timezone

from apps.onboarding import preuves_prise_en_main as preuves
from apps.onboarding.models import (
    PriseEnMainAccord, PriseEnMainAvancement,
)
from apps.records.models import Attachment
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    DIRECTEUR_PERMISSIONS, TECHNICIEN_PERMISSIONS,
)
from core.events import intervention_completed
from core.models import ModuleToggle
from testkit.time import frozen

from . import field_services, intervention_activity
from .models import (
    Equipe,
    FicheInterventionChamp,
    FicheInterventionTemplate,
    Installation,
    Intervention,
)
from .prise_en_main import GESTES
from .tests_field_sync import auth, make_company, make_user

API = '/api/django/installations'
PEM = '/api/django/onboarding/prise-en-main'
SIG = 'data:image/png;base64,QUFB'
PAR_CLE = {g.cle: g for g in GESTES}
# Ouverts seulement sur SES interventions (hors ``GESTES_DE_TERRAIN``).
HORS_TERRAIN = ('noter_consommation', 'signaler_reserve')


@frozen('2026-03-10T10:00:00+00:00')
class GestesChantierTests(TestCase):
    def setUp(self):
        self.company = make_company('pem13-co')
        self.moi = make_user(self.company, 'responsable')
        self.collegue = make_user(self.company, 'responsable')
        self.api = auth(self.moi)
        inst = Installation.objects.create(
            company=self.company, reference='CH-PEM13')
        self.iv = Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention='pose', created_by=self.moi, technicien=self.moi)
        self.avant = timezone.now() - timedelta(days=2)
        Intervention.objects.filter(pk=self.iv.pk).update(
            date_creation=self.avant)

    def _post(self, action, corps=None):
        r = self.api.post(f'{API}/interventions/{self.iv.pk}/{action}/',
                          corps or {}, format='json')
        self.assertIn(r.status_code, (200, 201), r.data)
        return r

    def _rejouer(self, op_type, saisie=None, **payload):
        payload['intervention'] = self.iv.pk
        op = {'client_op_id': str(uuid.uuid4()), 'op_type': op_type,
              'payload': payload}
        if saisie:
            op['client_ts'] = saisie.isoformat()
        r = self.api.post(f'{API}/sync/', {'ops': [op]}, format='json')
        self.assertEqual(r.data['results'][0]['status'], 'applied', r.data)

    def assertCoche(self, cle):
        """Coché pour moi, pas pour le collègue, pas pour un fait plus tard."""
        lire = PAR_CLE[cle].lire
        auteur, le, texte = lire(self.moi, self.avant)
        self.assertEqual(auteur, self.moi)
        self.assertIn('CH-PEM13', texte)
        self.assertIsNone(lire(self.collegue, self.avant), cle)
        demain = timezone.now() + timedelta(days=1)
        self.assertIsNone(lire(self.moi, demain))
        return le

    def test_ouvrir_ma_journee(self):
        self.assertEqual(PAR_CLE['ouvrir_ma_journee'].preuve, 'ouverture')

    def test_cocher_materiel(self):
        self._post('confirmer-charge')
        self.assertCoche('cocher_materiel')

    def test_pointer_arrivee(self):
        self._post('checkin')
        self.assertCoche('pointer_arrivee')

    def test_signer_securite(self):
        signoff = self.api.get(f'{API}/interventions/{self.iv.pk}/safety/')
        for point in signoff.data['items']:
            self._post('cocher-safety', {'cle': point['cle']})
        self._post('signer-safety')
        self.assertCoche('signer_securite')

    def test_prendre_photos(self):
        photo = Attachment.objects.create(
            company=self.company, object_id=self.iv.pk, uploaded_by=self.moi,
            content_type=ContentType.objects.get_for_model(Intervention),
            filename='toit.jpg', file_key='attachments/toit.jpg')
        prise = timezone.now() - timedelta(hours=3)
        field_services.enregistrer_meta_photo_intervention(
            self.iv, photo, {'client_ts': prise.isoformat()})
        self.assertEqual(self.assertCoche('prendre_photos'), prise)

    def test_remplir_fiche(self):
        template = FicheInterventionTemplate.objects.create(
            company=self.company, nom='Pose', type_intervention='pose')
        FicheInterventionChamp.objects.create(
            company=self.company, template=template, cle='tension',
            libelle='Tension DC', type_champ='mesure', ordre=1)
        fiche = self.api.get(f'{API}/interventions/{self.iv.pk}/fiche/')
        valeur_id = fiche.data['valeurs'][0]['id']
        self._post('renseigner-fiche', {'valeur_id': valeur_id, 'valeur': ''})
        self.assertIsNone(PAR_CLE['remplir_fiche'].lire(self.moi, None))
        # K6 — une note libre qui imite la ligne de la fiche ne prouve rien :
        # aucune valeur n'a été saisie à ce moment-là.
        intervention_activity.log_note(self.iv, self.moi, 'Fiche : Tension DC = 9.')
        self.assertIsNone(PAR_CLE['remplir_fiche'].lire(self.moi, None))
        self._post('renseigner-fiche', {'valeur_id': valeur_id, 'valeur': '9'})
        self.assertCoche('remplir_fiche')

    def test_scanner_series(self):
        self._rejouer('intervention.serial', numero_serie='SN-PEM13')
        self.assertCoche('scanner_series')

    def test_scanner_series_sans_numero(self):
        # B5-03 — un relevé « Sans numéro » (écran : 0/17) ne prouve rien.
        self._post('ajouter-serial', {'designation': 'Panneau 550 W'})
        self._rejouer('intervention.serial', numero_serie='  ')
        lire = PAR_CLE['scanner_series'].lire
        self.assertIsNone(lire(self.moi, self.avant))
        # Le numéro saisi ensuite sur SON relevé prouve le geste.
        releve = self.iv.serials.order_by('pk').first()
        self._post('modifier-serial',
                   {'serial': releve.pk, 'numero_serie': 'SN-B503'})
        self.assertCoche('scanner_series')

    def _ligne_du_collegue(self):
        r = auth(self.collegue).post(
            f'{API}/interventions/{self.iv.pk}/ajouter-ligne-consommation/',
            {'designation': 'Câble 6 mm²', 'quantite_utilisee': 2,
             'justification': 'Rallonge en toiture'},
            format='json')
        self.assertEqual(r.status_code, 201, r.data)
        return r.data['id']

    def _coche_pour_moi(self):
        # Le collègue a ajouté la ligne : son geste à lui est fait aussi.
        lire = PAR_CLE['noter_consommation'].lire
        self.assertEqual(lire(self.moi, self.avant)[0], self.moi)

    # B3-02 — le technicien note, le bureau valide : la preuve est la ligne
    # qu'il enregistre, pas la validation.
    def test_noter_consommation(self):
        self._post('ajouter-ligne-consommation',
                   {'designation': 'Connecteurs MC4', 'quantite_utilisee': 4})
        self.assertCoche('noter_consommation')

    def test_noter_consommation_quantite(self):
        ligne = self._ligne_du_collegue()
        self._post('modifier-ligne-consommation',
                   {'ligne': ligne, 'quantite_utilisee': 3})
        self._coche_pour_moi()

    def test_noter_consommation_hors_reseau(self):
        ligne = self._ligne_du_collegue()
        self._rejouer('intervention.consommation_ligne',
                      ligne=ligne, quantite_utilisee=3)
        self._coche_pour_moi()

    def test_noter_consommation_d_un_autre(self):
        ligne = self._ligne_du_collegue()
        lire = PAR_CLE['noter_consommation'].lire
        # La même quantité renvoyée n'est pas une saisie.
        self._post('modifier-ligne-consommation',
                   {'ligne': ligne, 'quantite_utilisee': 2})
        self._rejouer('intervention.consommation_ligne',
                      ligne=ligne, quantite_utilisee=2)
        self._post('valider-consommation')
        self.assertIsNone(lire(self.moi, self.avant))
        self.assertEqual(lire(self.collegue, self.avant)[0], self.collegue)

    def test_signaler_reserve(self):
        self._post('ajouter-reserve', {'description': 'Joint à reprendre'})
        self.assertCoche('signaler_reserve')

    def test_signer_fin_journee(self):
        self._post('signer-client', {'signature_client': SIG})
        self.assertIsNone(PAR_CLE['signer_fin_journee'].lire(self.moi, None))
        self._post('retour')
        self.assertCoche('signer_fin_journee')

    def test_cloturer_chantier(self):
        lire = PAR_CLE['cloturer_chantier'].lire
        recus = []
        intervention_completed.connect(
            lambda **kw: recus.append(kw), weak=False, dispatch_uid='pem13')
        self.addCleanup(intervention_completed.disconnect,
                        dispatch_uid='pem13')
        self._post('confirmer-charge')
        self._rejouer('intervention.terminer')
        auteur, _le, texte = lire(**recus[0])
        self.assertEqual(auteur, self.moi)
        self.assertIn('CH-PEM13', texte)
        self.assertIsNone(lire(**{**recus[0], 'user': None}))

    def test_rejeu_hors_reseau(self):
        arrivee = timezone.now() - timedelta(hours=5)
        retour = arrivee + timedelta(hours=4)
        self._rejouer('intervention.checkin', arrivee)
        self._rejouer('intervention.signer_client', retour,
                      signature_client=SIG)
        self._rejouer('intervention.retour', retour)
        self._rejouer('intervention.reserve', description='Câble à fixer')
        # Mutant visé : l'heure de réception à la place de l'heure du geste.
        self.assertEqual(self.assertCoche('pointer_arrivee'), arrivee)
        self.assertEqual(self.assertCoche('signer_fin_journee'), retour)
        self.assertCoche('signaler_reserve')


class FicheSansModeleTests(TestCase):
    """B3-01 — « Remplir la fiche » n'est ni proposé ni compté quand aucun
    modèle de fiche ne permet de la remplir : l'écran répondrait « Aucune
    fiche à remplir » et le technicien ne pourrait jamais finir."""

    def setUp(self):
        self.company = make_company('pem-b301')
        ModuleToggle.objects.create(
            company=self.company, module=preuves.INTERRUPTEUR, actif=True)
        role = Role.objects.create(
            company=self.company, nom='Technicien',
            permissions=['intervention_gerer'])
        self.tech = get_user_model().objects.create_user(
            username='tech-b301', password='pw', company=self.company,
            role=role)
        self.accord = PriseEnMainAccord.objects.create(
            company=self.company, user=self.tech, accorde=True,
            accorde_le=timezone.now() - timedelta(days=1))

    def _intervention(self, type_intervention='pose', **champs):
        inst = Installation.objects.create(
            company=self.company, reference=f'CH-B301-{type_intervention}')
        champs.setdefault('technicien', self.tech)
        return Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention=type_intervention, **champs)

    def _modele(self, type_intervention, actif=True, champ=True):
        modele = FicheInterventionTemplate.objects.create(
            company=self.company, nom=type_intervention,
            type_intervention=type_intervention, actif=actif)
        if champ:
            FicheInterventionChamp.objects.create(
                company=self.company, template=modele, cle='tension',
                libelle='Tension DC', type_champ='mesure', ordre=1)

    def _palier(self):
        """(clés, total) de « Cette semaine », tel que « moi » le sert."""
        moi = preuves.prise_en_main_de(
            self.accord, preuves.masques_de(self.company))
        palier = next(
            p for p in moi['paliers'] if p['cle'] == 'cette_semaine')
        return [g['cle'] for g in palier['gestes']], palier['total']

    def assertFiche(self, proposee):
        attendu = [g.cle for g in GESTES if g.palier == 'cette_semaine']
        if not Intervention.objects.filter(technicien=self.tech).exists():
            attendu = [c for c in attendu if c not in HORS_TERRAIN]
        if not proposee:
            attendu.remove('remplir_fiche')
        self.assertEqual(self._palier(), (attendu, len(attendu)))

    def test_aucun_modele_ni_propose_ni_compte(self):
        self._intervention()
        self.assertFiche(False)

    def test_reapparait_des_qu_un_modele_existe(self):
        self._intervention()
        self._modele('pose')
        self.assertFiche(True)

    def test_un_modele_d_un_autre_type_ne_suffit_pas(self):
        self._intervention('pose')
        self._modele('maintenance')
        # Ni celle d'un collègue, ni une intervention annulée ne l'ouvrent.
        self._intervention('maintenance', technicien=None, annulee=True)
        self.assertFiche(False)

    def test_modele_eteint_ou_sans_champ(self):
        self._intervention('pose')
        self._modele('pose', actif=False)
        self.assertFiche(False)
        FicheInterventionTemplate.objects.all().delete()
        self._modele('pose', champ=False)
        self.assertFiche(False)

    def test_sans_intervention_un_modele_de_la_societe_suffit(self):
        self.assertFiche(False)
        self._modele('maintenance')
        self.assertFiche(True)


class SocleParcours(TestCase):
    """Un technicien accordé, son référent, le Directeur, par l'API."""

    def setUp(self):
        self.company = make_company(f'pem-z19-{uuid.uuid4().hex[:8]}')
        ModuleToggle.objects.create(
            company=self.company, module=preuves.INTERRUPTEUR, actif=True)
        self.roles = {
            nom: Role.objects.create(
                company=self.company, nom=nom, permissions=list(droits))
            for nom, droits in (('Technicien', TECHNICIEN_PERMISSIONS),
                                ('Directeur', DIRECTEUR_PERMISSIONS))}
        self.tech = self._compte('tech', 'Technicien')
        self.designe = self._compte('designe', 'Technicien')
        self.referent = self._compte('referent', 'Technicien')
        self.directeur = self._compte('directeur', 'Directeur')

    def _compte(self, nom, role):
        return get_user_model().objects.create_user(
            username=f'{nom}-{self.company.slug}', password='pw',
            company=self.company, role=self.roles[role])

    def _accorder(self):
        PriseEnMainAccord.objects.create(
            company=self.company, user=self.tech, accorde=True,
            referent=self.referent,
            accorde_le=timezone.now() - timedelta(days=1))

    def _intervention(self, company=None, **champs):
        company = company or self.company
        inst = Installation.objects.create(
            company=company, reference=f'CH-{uuid.uuid4().hex[:8]}')
        return Intervention.objects.create(
            company=company, installation=inst, type_intervention='pose',
            **champs)

    def _modele(self):
        modele = FicheInterventionTemplate.objects.create(
            company=self.company, nom='Pose', type_intervention='pose')
        FicheInterventionChamp.objects.create(
            company=self.company, template=modele, cle='tension',
            libelle='Tension DC', type_champ='mesure', ordre=1)

    def _etats(self, rendu=None):
        """``{clé: état}`` des gestes que « moi » sert au technicien."""
        if rendu is None:
            rendu = auth(self.tech).get(f'{PEM}/moi/').data
        return {g['cle']: g['etat']
                for p in rendu['paliers'] for g in p['gestes']}

    def _valider(self):
        """Règle tout ce qui est montré, puis le référent dit « vu faire »."""
        for cle in self._etats():
            PriseEnMainAvancement.objects.update_or_create(
                user=self.tech, cle=cle, defaults={
                    'company': self.company, 'etat': 'fait',
                    'fait_le': timezone.now(), 'preuve': 'vu'})
        r = auth(self.referent).post(
            f'{PEM}/employes/{self.tech.pk}/validation/',
            {'decision': 'vu_faire'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)


class MembreDEquipeTests(SocleParcours):
    """Z19 — la consommation et la réserve ne sont pas des gestes de terrain :
    l'équipe voit l'intervention dans sa journée mais les routes lui répondent
    404. Un geste qu'on ne peut pas faire n'est ni proposé ni compté."""

    def setUp(self):
        super().setUp()
        self._accorder()

    def assertProposes(self, proposes):
        etats = self._etats()
        self.assertEqual(
            [c for c in HORS_TERRAIN if c in etats],
            list(HORS_TERRAIN) if proposes else [], etats)

    def test_membre_de_l_equipe_seulement(self):
        equipe = Equipe.objects.create(company=self.company, nom='Toiture')
        equipe.membres.add(self.tech)
        for champs in ({'equipe_ref': equipe}, {}):
            iv = self._intervention(technicien=self.designe, **champs)
            if not champs:
                iv.equipe.add(self.tech)
            for action, corps in (
                    ('ajouter-ligne-consommation',
                     {'designation': 'Câble', 'quantite_utilisee': 2}),
                    ('ajouter-reserve', {'description': 'Joint'})):
                r = auth(self.tech).post(
                    f'{API}/interventions/{iv.pk}/{action}/', corps,
                    format='json')
                self.assertEqual(r.status_code, 404, action)
        self.assertProposes(False)
        self._valider()

    def test_technicien_designe(self):
        self._intervention(technicien=self.designe).equipe.add(self.tech)
        self._intervention(technicien=self.tech)
        self.assertProposes(True)

    def test_ni_annulee_ni_autre_societe(self):
        self._intervention(technicien=self.tech, annulee=True)
        autre = make_company(f'pem-z19-autre-{uuid.uuid4().hex[:8]}')
        self._intervention(company=autre, technicien=self.tech)
        self.assertProposes(False)


class GesteCacheTests(SocleParcours):
    """Z19 — un geste caché (pas de modèle de fiche) ne fait ni refuser
    l'accord, ni naître un retard après « Prêt »."""

    def test_sait_deja_d_un_geste_cache_garde_sans_refuser_l_accord(self):
        # Le compte vient d'être créé : ni intervention, ni modèle de fiche.
        def accorder(*sait_deja):
            return auth(self.directeur).post(
                f'{PEM}/employes/{self.tech.pk}/accord/',
                {'accorde': True, 'profil': 'debute',
                 'sait_deja': list(sait_deja)}, format='json')

        self.assertEqual(accorder('creer_devis').status_code, 400)
        self.assertFalse(PriseEnMainAccord.objects.exists())
        r = accorder('cocher_materiel', 'remplir_fiche', 'signaler_reserve')
        self.assertEqual(r.status_code, 200, r.data)
        etats = self._etats(r.data)
        self.assertEqual(etats['cocher_materiel'], 'sait_deja')
        self.assertNotIn('remplir_fiche', etats)
        self.assertNotIn('signaler_reserve', etats)
        # Le jour où le geste s'offre, la parole du Directeur vaut.
        self._modele()
        self._intervention(technicien=self.tech)
        etats = self._etats()
        self.assertEqual(
            (etats['remplir_fiche'], etats['signaler_reserve']),
            ('sait_deja', 'sait_deja'))

    def test_un_geste_offert_apres_pret_est_une_nouveaute(self):
        self._accorder()
        self._intervention(technicien=self.tech)
        self.assertNotIn('remplir_fiche', self._etats())
        self._valider()
        pret = auth(self.tech).get(f'{PEM}/moi/').data['pret']
        self._modele()
        moi = auth(self.tech).get(f'{PEM}/moi/').data
        self.assertEqual(self._etats(moi)['remplir_fiche'], 'nouveau')
        self.assertEqual(moi['pret'], pret)
        r = auth(self.referent).post(
            f'{PEM}/employes/{self.tech.pk}/relance/',
            {'cle': 'remplir_fiche'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)


class LuiMontrerSurLeChantierTests(SocleParcours):
    """Z32 — le suivi donne l'intervention d'aujourd'hui où montrer le geste
    bloqué : celle que l'employé et le lecteur ont tous deux ce jour."""

    def setUp(self):
        super().setUp()
        self._accorder()
        PriseEnMainAccord.objects.filter(user=self.tech).update(
            accorde_le=timezone.now() - timedelta(days=5))
        PriseEnMainAvancement.objects.create(
            company=self.company, user=self.tech, cle='ouvrir_ma_journee',
            etat='fait', fait_le=timezone.now() - timedelta(days=5),
            preuve='vu')

    def _blocage(self, lecteur):
        r = auth(lecteur).get(f'{PEM}/suivi/')
        self.assertEqual(r.status_code, 200, r.data)
        return next(e for e in r.data['employes']
                    if e['employe']['id'] == self.tech.pk)['blocage']

    def test_seulement_le_chantier_du_jour_partage_avec_le_lecteur(self):
        jour = timezone.localdate()
        self._intervention(
            technicien=self.tech, date_prevue=jour + timedelta(days=1))
        self._intervention(
            technicien=self.tech, date_prevue=jour, annulee=True)
        self._intervention(technicien=self.referent, date_prevue=jour)
        bloc = self._blocage(self.referent)
        self.assertEqual(bloc['geste'], 'cocher_materiel')
        self.assertIsNone(bloc['intervention_du_jour'])
        equipe = Equipe.objects.create(company=self.company, nom='Toiture')
        equipe.membres.add(self.tech)
        iv = self._intervention(
            technicien=self.designe, equipe_ref=equipe, date_prevue=jour)
        # Ni le référent ni le Directeur n'y sont : leur écran ne s'ouvre pas.
        self.assertIsNone(self._blocage(self.referent)['intervention_du_jour'])
        # Ni référent ni Directeur dessus : leur écran reste fermé.
        equipe.membres.add(self.referent)
        self.assertEqual(
            self._blocage(self.referent)['intervention_du_jour'], iv.pk)
