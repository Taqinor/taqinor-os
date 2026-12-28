"""L5S-273 — les FONCTIONS qui fabriquent une phrase ne disent ni « touche »
ni « cadence ».

Complète les deux gardes existantes (constantes de ``cadence_temps`` dans
``tests_ciq_fixe_email``, réponses des routes du suivi dans
``tests_suivi_e8_touche_deja_traitee``) : ici on APPELLE chaque fabricant avec
des données réelles et l'on parcourt ce qu'il rend. Les clés d'API et les codes
internes ne sont pas des phrases.

Restent hors du parcours : les lignes d'historique dont la tête est un repère
relu sur le stocké (``AUTRES_ECRIVAINS``, « Touche « … ») et
``assistant_touches``.

Données inventées, horloge fixe (mercredi 23/09/2026).
"""
import datetime

from core.conflit_etat import ConflitEtat
from testkit.time import frozen

from apps.crm import agent_actions, horaires, stages
from apps.crm.cadence_initialisation import (
    CadenceActiveConflit, CadenceRemplacementAConfirmer,
    _message_remplacement_cadence)
from apps.crm.cadence_messages import garde_rendu_whatsapp
from apps.crm.cadence_placement import (
    PLACEMENT_DECISIONS, PlacementImpossible, _placer_un)
from apps.crm.cadence_plan import (
    SUITE_DEJA_CONTACTE, _garde_cadence_contact, arreter_cadence,
    initialiser_plan_relance)
from apps.crm.cadence_reveil_saison import _motif_de_refus
from apps.crm.cadence_selectors import journal_relance
from apps.crm.cadence_temps import conversion_numero
from apps.crm.cadence_touche import marquer_etape_relance
from apps.crm.chatter_views import ReportToucheEchoue
from apps.crm.file_suivi import phrases_par_etape
from apps.crm.geste_touche import (
    controler_perdu_junk, refus_deja_traitee, refus_tache_non_sautable)
from apps.crm.leads_socle import MOTIF_BULK_CADENCE_ACTIVE
from apps.crm.models import Lead, RelanceEtape
from apps.crm.selectors_libelles import _libelle_touche
from apps.crm.tests_suivi_e8_touche_deja_traitee import (
    AUTRES_ECRIVAINS, GEL, LUNDI_PASSE, MOTS_INTERDITS, _MotsServis, _textes)


class PhrasesDesFonctionsTests(_MotsServis):
    slug = 'mots-fonctions'

    def setUp(self):
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        super().setUp()

    def _dire(self, origine, *valeurs):
        textes = list(_textes(valeurs))
        self.assertTrue(textes, origine)
        self.fautes.update(f'{origine}: {t}' for t in textes
                           if MOTS_INTERDITS.search(t))

    def _fiche(self, **champs):
        self.rang += 1
        champs.setdefault('owner', self.acteur)
        return Lead.objects.create(
            company=self.company, nom=f'Essai phrase {self.rang:03d}',
            **champs)

    def test_les_gardes_du_demarrage(self):
        signe = self._fiche(telephone='+212661000101', stage=stages.SIGNED)
        jumeau = self._fiche(telephone='+212661000102')
        deja, _ = self._lead(telephone='+212661000103')
        fiches = [
            None,
            self._fiche(source=Lead.Source.ODOO_IMPORT_TEST),
            self._fiche(stage=stages.CONTACTED),
            self._fiche(perdu=True),
            self._fiche(),
            self._fiche(telephone=signe.telephone),
            self._fiche(telephone=jumeau.telephone),
            deja,
        ]
        refus = [_garde_cadence_contact(fiche) for fiche in fiches]
        self.assertEqual([code for code, _motif in refus], [
            'absent', 'miroir', 'deja_contacte', 'inactif', 'sans_numero',
            'deuxieme_affaire', 'doublon', 'deja_en_place'])
        self._dire('garde de démarrage', [motif for _code, motif in refus],
                   SUITE_DEJA_CONTACTE)

    def test_le_remplacement_et_le_conflit_de_deux_suivis(self):
        lead, _ = self._lead(telephone='+212661000111')
        with self.assertRaises(CadenceRemplacementAConfirmer) as confirmer:
            initialiser_plan_relance(
                lead, self.acteur, cadence='apres_devis',
                exiger_confirmation=True)
        self._dire('à confirmer', str(confirmer.exception),
                   _message_remplacement_cadence({
                       'cadence_libelle': 'Après devis',
                       'cadences_arretees_libelles': ['Contact', 'Réveil'],
                       'touches_ouvertes': 1}))
        initialiser_plan_relance(
            lead, self.acteur, cadence='apres_devis',
            motif_remplacement='Essai')
        with self.assertRaises(CadenceActiveConflit) as conflit:
            initialiser_plan_relance(lead, self.acteur, cadence='contact')
        self._dire('conflit', str(conflit.exception))
        autre, _ = self._lead(telephone='+212661000112')
        initialiser_plan_relance(autre, self.acteur, cadence='apres_devis')
        self._dire('motifs de remplacement', list(
            RelanceEtape.objects.filter(
                lead__in=[lead, autre], statut=RelanceEtape.Statut.ANNULEE)
            .values_list('note', flat=True)))

    def test_le_journal_et_la_phrase_des_etapes(self):
        lead, etapes = self._lead(telephone='+212661000121')
        marquer_etape_relance(
            etapes[0], self.acteur, RelanceEtape.Statut.FAIT,
            outcome='non_joint')
        marquer_etape_relance(
            etapes[1], self.acteur, RelanceEtape.Statut.SAUTEE)
        journal = journal_relance(self.company, self.acteur, lead.pk)
        ouvert = [journal['etat']['phrase']]
        arreter_cadence(lead, user=self.acteur, motif='Essai')
        journal = journal_relance(self.company, self.acteur, lead.pk)
        # Les lignes relues sur le stocké gardent leur tête d'origine.
        lignes = [ligne for ligne in journal['lignes']
                  if not ligne['titre'].startswith(AUTRES_ECRIVAINS)]
        self.assertTrue(lignes)
        self._dire('journal', lignes, journal['etat']['phrase'], ouvert)
        self._dire('file', phrases_par_etape(
            {}, list(lead.relance_etapes.all())))

    def test_le_reveil_de_saison(self):
        ete = datetime.datetime(2026, 7, 8, 10, tzinfo=horaires.CASABLANCA)
        dormant = self._fiche(stage=stages.COLD)
        motifs = [_motif_de_refus(dormant, maintenant=GEL.replace(month=1)),
                  _motif_de_refus(self._fiche(), maintenant=ete)]
        self._etape_libre(dormant)
        motifs.append(_motif_de_refus(dormant, maintenant=ete))
        self.assertTrue(all(motifs), motifs)
        self._dire('réveil de saison', motifs)

    def test_les_refus_des_gestes_et_les_libelles(self):
        lead, etapes = self._lead(telephone='+212661000131')
        etape = etapes[0]
        junk = controler_perdu_junk(
            etape, RelanceEtape.Statut.SAUTEE, '', True)
        self._dire('perdu junk', junk[1])
        RelanceEtape.objects.filter(pk=etape.pk).update(
            statut=RelanceEtape.Statut.ANNULEE, libelle='')
        etape.refresh_from_db()
        self._dire('geste', refus_deja_traitee(etape),
                   refus_tache_non_sautable(
                       self._etape_libre(lead, cle='preparer_devis'),
                       RelanceEtape.Statut.SAUTEE))
        with self.assertRaises(ConflitEtat) as message:
            garde_rendu_whatsapp(etape)
        self._dire('message refusé', message.exception.detail)
        self._dire('libellés', _libelle_touche(etape),
                   str(ReportToucheEchoue().detail), MOTIF_BULK_CADENCE_ACTIVE)

    def test_le_placement_des_anciens_leads(self):
        self._dire('décisions', [libelle for _, libelle, _ in
                                 PLACEMENT_DECISIONS])
        ancien = datetime.datetime(2025, 1, 6, 12, tzinfo=horaires.CASABLANCA)
        cas = (
            ('contact', 'contact_positionne', LUNDI_PASSE, {'perdu': True}),
            ('contact', 'contact_positionne', ancien, {}),
            ('reveil', 'dormant_devis', LUNDI_PASSE, {'perdu': True}),
        )
        for cadence, code, depart, champs in cas:
            lead = self._fiche(telephone='+212661000141', **champs)
            with self.assertRaises(PlacementImpossible) as impossible:
                _placer_un(
                    {'lead': lead, 'cadence': cadence, 'code': code,
                     'depart': depart, 'devis': None, 'positionne': True,
                     'historique': True, 'prochaine_touche': ''},
                    user=self.acteur, maintenant=GEL)
            self._dire(f'placement {code}', str(impossible.exception))

    def test_les_causes_et_les_etiquettes_de_lassistant(self):
        fixe = self._fiche(telephone='+212522000151')
        conversion = conversion_numero(fixe, 'identite')
        self._dire('cause du canal', conversion)
        self._dire('actions de l’assistant', [
            valeur.label for valeur in vars(agent_actions).values()
            if isinstance(valeur, agent_actions.AgentAction)])

    def test_les_refus_du_lancement_et_de_larret(self):
        lead = self._fiche(telephone='+212661000161')
        base = f'/api/django/crm/leads/{lead.pk}/relance/'
        for geste, corps in (
                ('initialiser', {'cadence': 'inconnue'}),
                ('arreter', {'motif': 'Essai', 'cadences': 'contact'})):
            resp = self.api.post(f'{base}{geste}/', corps, format='json')
            self.assertEqual(resp.status_code, 400, resp.data)
            self._dire(geste, resp.data)
        resp = self.api.post(
            f'/api/django/crm/leads/{lead.pk}/message-visite/ouvert/',
            {'cle': 'visite_confirmation', 'etape': 999999999},
            format='json')
        self._dire('message de visite', resp.data)
