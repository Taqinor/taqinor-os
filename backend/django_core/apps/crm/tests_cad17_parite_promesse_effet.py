"""CAD17 — LA GARDE : chaque promesse d'écran a un effet serveur correspondant.

La cause commune de CAD1, CAD3, CAD16 et CAD97 : les phrases « suite » du
panneau « Fait » étaient écrites PAR CADENCE, à l'écran, alors que le moteur
se comporte selon le LIBELLÉ de la touche, son RANG et l'état du devis — et
aucun test ne confrontait une promesse à l'effet réel. La promesse est
désormais DÉRIVÉE du moteur (``apps/crm/suite_touche.py``) et servie avec la
touche (``suites`` du contrat ``relance_etape_v2``) ; l'écran ne fait que
traduire chaque code en une phrase (``suite_phrases.json``).

Ce module verrouille trois choses :

1. **le vocabulaire est UN** : les codes du serveur, les phrases de l'écran
   et les vérificateurs de ce test sont le même ensemble ;
2. **le contrat committé est ce que le moteur annonce** (PACT10 — le test
   front ``suite.test.jsx`` IMPORTE ce même exemple) ;
3. **LA GARDE** : pour chaque cadence, chaque nature et chaque rang de touche,
   chaque réponse annoncée est REJOUÉE par l'API réelle, et l'effet de chaque
   code est constaté en base. Les codes conditionnels (« si le suivi d'un devis
   envoyé n'est pas allé au bout… », « si c'était la dernière relance
   ouverte… », « au-delà d'un mois… ») sont rejoués dans CHACUNE de leurs
   branches.

Un code sans effet correspondant — le cinquième mensonge d'écran — casse ce
test au prochain drain.

SUIVI-PARCOURS 30/09/2026 — les réponses servies suivent la TABLE du parcours
TYPE d'étape par TYPE d'étape (``suite_touche.cles_de_reponse(etape)``) : la
grille couvre donc chaque type de la table (les étapes « dernier essai »,
« rappel convenu » et « planifier la visite » y entrent), et l'exemple
committé est comparé au moteur sur TOUS ses états.

Temps gelé : mercredi 23/09/2026, 10 h à Casablanca (jour ouvré, fenêtre
d'appel ouverte ; « demain » est le jeudi 24/09, la date de rappel choisie le
lundi 28/09 à 11 h).
"""
import datetime
import itertools
import json
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from testkit.time import frozen

from apps.crm import cadence_config
from apps.crm import activity, horaires, stages
from apps.crm import suite_touche as st
from apps.crm.cadence_config import CLE_DEVIS, q_etape
from apps.crm.models import Client, Lead, LeadActivity, MotifPerte, RelanceEtape
from apps.crm.cadence_filet import assurer_prochaine_etape_apres_succes
from apps.crm.cadence_reperes import (
    CLE_INFOS_DEVIS,
    CLE_PIECES_RECUES,
    LIBELLE_CONFIRMER_SIGNATURE,
    _LIBELLES_VISITE,
    FILET_JOINT_LIBELLE,
    PASSATION_LIBELLE,
    QUESTION_PRIX_LIBELLE,
    VISITE_DEBRIEF_LIBELLE,
    VISITE_DEVIS_LIBELLE,
    VISITE_ORDRE_CONFIRMATION,
    VISITE_ORDRE_DEBRIEF,
    VISITE_ORDRE_FILET,
    _lead_porte_tag,
    q_visite,
    _LIBELLES_FILET_HORS_GABARIT,
)
from apps.crm.cadence_reponses import PASSATION_ORDRE, REPONSES_TOUCHE, TAG_DECISION_A_PLUSIEURS
from apps.crm.fiche_funnel import APPELS_MIN_INJOIGNABLE
from apps.parametres.models import CompanyProfile
from apps.parametres.models_relance import CADENCES_DEFAUT, CadenceRelanceEtape
from apps.ventes.models import Devis

(LIB_APPEL,) = cadence_config.libelles_par_defaut(
    cadence_config.CLE_APPEL_APRES_REPONSE)
(LIB_REFUS,) = cadence_config.libelles_par_defaut(
    cadence_config.CLE_DECIDER_SUITE)
(LIB_RAPPEL,) = cadence_config.libelles_par_defaut(
    cadence_config.CLE_RAPPEL_CONVENU)
(LIB_MESSAGE_CRENEAU,) = cadence_config.libelles_par_defaut(
    cadence_config.CLE_MESSAGE_CRENEAU)
(LIB_DERNIER_APPEL,) = cadence_config.libelles_par_defaut(
    cadence_config.CLE_DERNIER_APPEL)
(LIB_PLANIFIER,) = cadence_config.libelles_par_defaut(
    cadence_config.CLE_PLANIFIER)
(LIB_CONFIRMATION,) = cadence_config.libelles_par_defaut(
    cadence_config.CLE_CONFIRMATION)
LIBELLES_DE_FILET = (
    cadence_config.libelles_par_defaut(*cadence_config.CLES_APRES_CONTACT)
    | _LIBELLES_FILET_HORS_GABARIT)

User = get_user_model()

#: Mercredi 23 septembre 2026, 10 h à Casablanca.
GEL = datetime.datetime(2026, 9, 23, 10, 0, tzinfo=horaires.CASABLANCA)
AUJOURDHUI = datetime.date(2026, 9, 23)
DEMAIN = datetime.date(2026, 9, 24)
#: La date choisie dans « À rappeler le… » / « Plus tard » — un lundi, dans
#: la fenêtre d'appel : jamais recalée.
DATE_CHOISIE = datetime.date(2026, 9, 28)
HEURE_CHOISIE = '11:00'
#: « Plus tard » au-delà d'un mois (bascule en réveil daté) — un lundi.
DATE_LOINTAINE = datetime.date(2026, 11, 9)
#: SUIVI E2 — le motif ACTIF de la société choisi pour « Perdu ».
MOTIF_PERTE = 'Prix trop élevé'

RACINE = Path(__file__).resolve().parents[4]
TABLE_ECRAN = json.loads(
    (RACINE / 'frontend' / 'src' / 'features' / 'crm' / 'relances'
     / 'suite_phrases.json').read_text(encoding='utf-8'))
PHRASES = TABLE_ECRAN['effets']
#: CAD15 — les effets d'une issue journalisée depuis la fiche, tels que
#: l'écran du journal d'appel les annonce.
JOURNAL_ECRAN = TABLE_ECRAN['journal']
CONTRAT = json.loads(
    (Path(__file__).resolve().parent / 'contract_samples'
     / 'relance_etape_v2.json').read_text(encoding='utf-8'))

A_FAIRE = RelanceEtape.Statut.A_FAIRE
FAIT = RelanceEtape.Statut.FAIT
APPEL = RelanceEtape.Canal.APPEL
WHATSAPP = RelanceEtape.Canal.WHATSAPP

# ── La grille : chaque cadence, chaque nature, chaque rang ──────────────────

SIMPLE = 'simple'
#: Une touche posée À CÔTÉ du plan (visite, passation) : sa suite dépend de ce
#: qui reste ouvert à côté d'elle.
A_COTE = 'a_cote'


@dataclass(frozen=True)
class Scenario:
    nom: str
    cadence: str
    ordre: int
    canal: str
    libelle: str = ''         # '' : le libellé du barreau du gabarit
    devis: bool = False       # la touche porte-t-elle un devis ?
    stage: str = stages.CONTACTED
    famille: str = SIMPLE
    cle: str = ''             # étape du moteur hors gabarit


SCENARIOS = (
    # Prise de contact (8 barreaux, CADV23) : message, appel, dernière touche.
    Scenario('contact_message', 'contact', 1, WHATSAPP),
    Scenario('contact_appel', 'contact', 2, APPEL),
    Scenario('contact_derniere_message', 'contact', 8, WHATSAPP),
    Scenario('contact_derniere_appel', 'contact', 8, APPEL),
    # Suivi de proposition (9 barreaux jusqu'à l'ordre 11, CADV24), avec et sans
    # devis dans l'ERP.
    Scenario('apres_devis_message', 'apres_devis', 1, WHATSAPP,
             devis=True, stage=stages.QUOTE_SENT),
    Scenario('apres_devis_appel', 'apres_devis', 2, APPEL,
             devis=True, stage=stages.QUOTE_SENT),
    Scenario('apres_devis_derniere_message', 'apres_devis', 11, WHATSAPP,
             devis=True, stage=stages.QUOTE_SENT),
    Scenario('apres_devis_derniere_appel', 'apres_devis', 11, APPEL,
             devis=True, stage=stages.QUOTE_SENT),
    Scenario('apres_devis_sans_devis', 'apres_devis', 2, APPEL,
             stage=stages.QUOTE_SENT),
    Scenario('apres_devis_sans_devis_derniere', 'apres_devis', 11, WHATSAPP,
             stage=stages.QUOTE_SENT),
    # Les gestes de visite (cadence après-devis, hors protocole).
    Scenario('visite_confirmation', 'apres_devis', VISITE_ORDRE_CONFIRMATION,
             WHATSAPP, LIB_CONFIRMATION, devis=True,
             stage=stages.QUOTE_SENT, famille=A_COTE),
    Scenario('visite_debrief', 'apres_devis', VISITE_ORDRE_DEBRIEF, APPEL,
             VISITE_DEBRIEF_LIBELLE, devis=True, stage=stages.QUOTE_SENT,
             famille=A_COTE),
    # SUIVI-PARCOURS — « Planifier la visite technique convenue », une TÂCHE
    # de la table (aucun « Sauter »).
    Scenario('visite_planifier', 'apres_devis', VISITE_ORDRE_FILET, APPEL,
             LIB_PLANIFIER, devis=True, stage=stages.QUOTE_SENT,
             famille=A_COTE),
    # SUIVI E13 — « Préparer le devis modifié », une TÂCHE : « Fait » sans
    # issue vaut « devis modifié envoyé ».
    Scenario('visite_devis_modifie', 'apres_devis', VISITE_ORDRE_DEBRIEF,
             APPEL, VISITE_DEVIS_LIBELLE, devis=True, stage=stages.QUOTE_SENT,
             famille=A_COTE),
    # Réveils (2 barreaux, posés ensemble) : au Froid, et hors Froid (veille
    # de plus d'un mois basculée en réveil daté, CAD26).
    Scenario('reveil_appel', 'reveil', 1, APPEL, stage=stages.COLD),
    Scenario('reveil_dernier', 'reveil', 2, WHATSAPP, stage=stages.COLD),
    Scenario('reveil_dernier_hors_froid', 'reveil', 2, WHATSAPP),
    # Cadence générique : un barreau, le dernier, et les étapes de filet.
    Scenario('generique_barreau', 'generique', 1, APPEL),
    Scenario('generique_dernier', 'generique', 5, APPEL),
    Scenario('filet_envoi_devis', 'generique', 1, APPEL, FILET_JOINT_LIBELLE),
    Scenario('filet_appeler', 'generique', 1, APPEL, LIB_APPEL),
    Scenario('filet_creneau', 'generique', 1, WHATSAPP,
             LIB_MESSAGE_CRENEAU),
    # SUIVI-PARCOURS — les deux derniers types d'étape « après l'appel » de
    # la table.
    Scenario('filet_dernier_appel', 'generique', 1, APPEL,
             LIB_DERNIER_APPEL),
    Scenario('filet_rappel_convenu', 'generique', 1, APPEL,
             LIB_RAPPEL),
    # L5S-078 — les deux étapes du moteur reconnues par leur seule clé.
    Scenario('filet_pieces_recues', 'generique', 1, WHATSAPP,
             'Pièces reçues ?', cle=CLE_PIECES_RECUES),
    Scenario('filet_infos_devis', 'generique', 1, APPEL,
             'Compléter les informations', cle=CLE_INFOS_DEVIS),
    Scenario('filet_decider', 'generique', 1, APPEL, LIB_REFUS),
    Scenario('filet_question_prix', 'generique', 1, APPEL,
             QUESTION_PRIX_LIBELLE, stage=stages.QUOTE_SENT),
    # ERR-CADV-FILET-SIGNE — les deux appels de CADV36, le dossier est Signé.
    Scenario('filet_signe', 'generique', 1, APPEL, LIBELLE_CONFIRMER_SIGNATURE,
             stage=stages.SIGNED),
    Scenario('filet_passation', 'generique', PASSATION_ORDRE, WHATSAPP,
             PASSATION_LIBELLE, stage=stages.QUOTE_SENT, famille=A_COTE),
    # Deuxième affaire (2 barreaux) : un client déjà acquis qui revient.
    Scenario('deuxieme_message', 'deuxieme_affaire', 1, WHATSAPP,
             stage=stages.NEW),
    Scenario('deuxieme_appel', 'deuxieme_affaire', 2, APPEL,
             stage=stages.NEW),
)

#: Les branches rejouées pour chaque code CONDITIONNEL. Tout code absent ne
#: se rejoue qu'une fois (« base »).
BRANCHES_SUIVI = ('base', 'devis_ouvert', 'devis_epuise')
VARIANTES = {
    st.ETAPE_APPELER_SAUF_SUIVI: BRANCHES_SUIVI,
    st.ETAPE_DEVIS_DEMAIN_SAUF_SUIVI: BRANCHES_SUIVI,
    st.ETAPE_PIECES_RECUES_SAUF_SUIVI: BRANCHES_SUIVI,
    st.ETAPE_INFOS_DEVIS_SAUF_SUIVI: BRANCHES_SUIVI,
    st.FROID_APRES_REVEILS_SAUF_SUIVI: BRANCHES_SUIVI,
    # SUIVI E17 — `etape_devis_a_la_date_sauf_suivi` retiré : le dernier
    # réveil pose l'appel « rappel convenu » à la date choisie.
    # 24/09/2026 — `visite_froid_si_seule` retiré (une étape de visite ne
    # parque plus jamais le dossier au Froid) : ses branches sont rejouées
    # sous `suite_si_plus_rien_ouvert`, dont `seule_epuise` (plan servi
    # jusqu'au bout : l'étape de suite du filet, jamais le Froid).
    st.SUITE_SI_PLUS_RIEN_OUVERT: ('base', 'avec_autre', 'seule_epuise'),
    # SUIVI E4 — la visite abandonnée se vérifie dans chaque branche de ce
    # qui reste ouvert à côté d'elle.
    st.VISITE_ABANDONNEE: ('base', 'avec_autre', 'seule_epuise'),
    st.VEILLE_MEME_TOUCHE: ('base', 'loin'),
    # L5S-077 — un suivi de proposition ouvert À CÔTÉ de l'étape répondue.
    st.QUESTION_PRIX_ETAPE: ('base', 'avec_autre'),
    # CAD15 — le journal d'appel : la suite dépend de ce qui reste ouvert et
    # de l'étape du dossier (Froid ou non).
    st.JOURNAL_SUITE_SI_RIEN_OUVERT: ('base', 'avec_autre', 'froid'),
    st.JOURNAL_DECIDER_SI_RIEN_OUVERT: ('base', 'froid', 'generique_ouverte'),
}


def _cles_servies(scenario):
    """Les clés que le serveur annonce : les réponses de la table du parcours
    pour le TYPE de la touche, puis le geste « Sauter » (CAD47) quand l'étape
    le propose (SUIVI-PARCOURS)."""
    return st.cles_de_reponse(_etape_non_enregistree(scenario))


def _ordres_defaut(cadence):
    return frozenset(e['ordre'] for e in CADENCES_DEFAUT.get(cadence, []))


#: CADV22 — la fin de gabarit ne parque au Froid (la promesse jouée ici) que sur
#: un lead déjà touché : cinq appels pour « injoignable », une touche humaine
#: sinon, « Sauter » n'en étant pas une. Le scénario ne fabrique que la dernière
#: touche : ce sont les barreaux d'avant, faits, que ces lignes représentent.
_APPELS_TRACES_AVANT_LA_FIN = {'contact': APPELS_MIN_INJOIGNABLE,
                               'apres_devis': 1, 'deuxieme_affaire': 1}


def _libelle_du_gabarit(scenario):
    if scenario.libelle:
        return scenario.libelle
    for entree in CADENCES_DEFAUT.get(scenario.cadence, []):
        if entree['ordre'] == scenario.ordre:
            return entree['libelle']
    return ''


def _etape_non_enregistree(scenario):
    """La touche du scénario, SANS base : pour les contrôles purs."""
    etape = RelanceEtape(
        cadence=scenario.cadence, ordre=scenario.ordre, canal=scenario.canal,
        libelle=_libelle_du_gabarit(scenario), statut=A_FAIRE,
        cle=scenario.cle, devis_id=903 if scenario.devis else None)
    etape.lead = Lead(nom='témoin', stage=scenario.stage)
    return etape


# ── Les vérificateurs : un par code ─────────────────────────────────────────


@dataclass
class Constat:
    """Ce que le test constate APRÈS avoir rejoué une réponse."""
    test: TestCase
    scenario: Scenario
    variante: str
    lead: Lead
    etape: RelanceEtape       # None pour le journal d'appel (aucune touche)
    avant: frozenset          # les touches ouvertes AVANT, hors la touche
    donnees: dict             # la réponse de l'API

    def ouvertes(self, *q, **filtres):
        return self.lead.relance_etapes.filter(*q, statut=A_FAIRE, **filtres)

    def nouvelles(self, **filtres):
        qs = self.ouvertes(**filtres).exclude(pk__in=self.avant)
        if self.etape is not None:
            qs = qs.exclude(pk=self.etape.pk)
        return qs

    def barreaux(self, qs):
        return (qs.filter(ordre__lt=90)
                .exclude(libelle__in=tuple(LIBELLES_DE_FILET | _LIBELLES_VISITE)))

    def vrai(self, condition, message):
        self.test.assertTrue(
            condition,
            f'{self.scenario.nom} [{self.variante}] : {message} — touches '
            f'ouvertes : {list(self.ouvertes().values_list("cadence", "ordre", "libelle", "due_date"))}, '
            f'étape du lead : {self.lead.stage}')


def _touche_suivante(c):
    c.vrai(c.barreaux(c.ouvertes(cadence=c.etape.cadence,
                                 ordre__gt=c.etape.ordre)).exists(),
           'aucune touche suivante ouverte dans la cadence')


def _touche_suivante_a_la_date(c):
    c.vrai(c.barreaux(c.ouvertes(cadence=c.etape.cadence,
                                 ordre__gt=c.etape.ordre,
                                 due_date=DATE_CHOISIE)).exists(),
           'la touche suivante n’est pas à la date choisie')


def _derniere_froid_reveils(c):
    c.vrai(c.lead.stage == stages.COLD, 'le dossier n’est pas au Froid')
    # CADV25 — la promesse dit « s'il a déjà été joint ou chiffré » : le scénario
    # de prise de contact n'est ni l'un ni l'autre ; le suivi d'un devis et la
    # deuxième affaire ont un historique par construction.
    if c.etape.cadence == 'contact':
        c.vrai(not c.ouvertes(cadence='reveil').exists(),
               'un réveil est programmé pour un lead jamais joint ni chiffré')
    else:
        c.vrai(c.ouvertes(cadence='reveil').exists(), 'aucun réveil programmé')


def _etape_appel_avant_froid(c):
    # D-CADV22-PROMESSE — la promesse et l'effet : pas de Froid, pas de réveil,
    # pas d'étape devis, un autre appel de la MÊME cadence, et le refus au chatter.
    c.vrai(c.lead.stage != stages.COLD, 'le dossier est parti au Froid')
    c.vrai(not c.ouvertes(cadence='reveil').exists(), 'un réveil est programmé')
    c.vrai(not c.ouvertes(q_etape(CLE_DEVIS)).exists(), 'l’étape devis est posée')
    c.vrai(c.barreaux(c.ouvertes(cadence=c.etape.cadence, canal=APPEL,
                                 ordre__gt=c.etape.ordre)).exists(),
           'aucun autre appel n’est posé')
    c.vrai(c.lead.activites.filter(
        body__startswith='Mise au Froid refusée').exists(),
        'le refus ne se lit pas au chatter')


def _etape_appel_trimestriel(c):
    # CADV102 — ni Froid, ni réveil : le Standby daté et son appel.
    c.vrai(c.lead.stage != stages.COLD, 'le dossier est parti au Froid')
    c.vrai(c.lead.parc_etat == 'standby', 'le dossier n’est pas en Standby')
    c.vrai(not c.ouvertes(cadence='reveil').exists(), 'un réveil est programmé')
    c.vrai(c.barreaux(c.ouvertes(cadence=c.etape.cadence, libelle='Appel trimestriel',
                                 due_date=c.lead.parc_jusqu_au)).exists(),
           'aucun appel trimestriel à la date de reprise')


def _dernier_reveil(c):
    c.vrai(c.lead.stage == stages.COLD, 'le dossier n’est plus au Froid')
    c.vrai(not c.ouvertes().exists(), 'une relance reste programmée')


def _froid_apres_reveils_sauf_suivi(c):
    # Décision fondateur du 16/11/2026 — hors Froid, le dernier réveil sans
    # réponse : le suivi d'un devis reprend, sinon le Froid et RIEN d'ouvert.
    if c.variante == 'devis_ouvert':
        _suivi_repris(c)
        c.vrai(c.lead.stage != stages.COLD, 'le dossier est parti au Froid malgré le suivi')
        return
    c.vrai(c.lead.stage == stages.COLD, 'le dossier n’est pas au Froid')
    c.vrai(c.lead.parc_raison == 'pas_maintenant_sans_date', 'la raison de parcage manque')
    c.vrai(not c.ouvertes().exists(), 'une relance reste programmée')


def _reste_au_froid(c):
    c.vrai(c.lead.stage == stages.COLD, 'le dossier n’est plus au Froid')


def _sort_du_froid(c):
    c.vrai(c.lead.stage != stages.COLD, 'le dossier est resté au Froid')


def _contact_arretee(c):
    # SUIVI E15 — la deuxième affaire est la prise de contact d'un client
    # acquis : elle s'arrête de la même façon.
    c.vrai(not c.ouvertes(cadence__in=('contact', 'deuxieme_affaire'))
           .exists(), 'la prise de contact continue')


def _reveils_arretes(c):
    c.vrai(not c.ouvertes(cadence='reveil').exists(),
           'un réveil reste programmé')


def _relances_arretees(c):
    arretees = ('contact', 'apres_devis', 'reveil', 'deuxieme_affaire')
    c.vrai(not c.ouvertes(cadence__in=arretees).exists(),
           'une relance de contact, de proposition ou de réveil continue')


def _etape_appeler(c):
    c.vrai(c.ouvertes(libelle=LIB_APPEL).exists(),
           'aucune étape « appeler le client »')


def _etape_devis_demain(c):
    c.vrai(c.ouvertes(libelle=FILET_JOINT_LIBELLE, due_date=DEMAIN).exists(),
           'aucune étape « préparer et envoyer le devis » demain')


def _suivi_repris(c):
    c.vrai(c.barreaux(c.nouvelles(cadence='apres_devis')).exists(),
           'le suivi de proposition n’a pas repris')


def _etape_appeler_sauf_suivi(c):
    if c.variante == 'devis_ouvert':
        _suivi_repris(c)
        c.vrai(not c.ouvertes(libelle=LIB_APPEL).exists(),
               'une étape « appeler » est posée malgré le suivi repris')
    else:
        _etape_appeler(c)


def _etape_devis_demain_sauf_suivi(c):
    if c.variante == 'devis_ouvert':
        _suivi_repris(c)
        c.vrai(not c.ouvertes(libelle=FILET_JOINT_LIBELLE).exists(),
               'une étape « préparer le devis » est posée malgré le suivi')
    else:
        _etape_devis_demain(c)


def _etape_pieces_recues(c):
    # CADV29 — la prochaine touche du pro sans pièce, et aucune étape devis.
    c.vrai(c.ouvertes(cle=CLE_PIECES_RECUES).exists(),
           'aucune étape « Relancer le client pour ses pièces »')
    c.vrai(not c.ouvertes(libelle=FILET_JOINT_LIBELLE).exists(),
           'une étape « préparer le devis » est posée avant les pièces')


def _etape_pieces_recues_sauf_suivi(c):
    if c.variante == 'devis_ouvert':
        _suivi_repris(c)
        c.vrai(not c.ouvertes(cle=CLE_PIECES_RECUES).exists(),
               'une étape « Relancer le client pour ses pièces » est posée malgré le suivi')
    else:
        _etape_pieces_recues(c)


def _etape_infos_devis(c):
    # 15/12/2026 — fiche incomplète : l'appel d'information, et aucune étape devis.
    c.vrai(c.ouvertes(cle=CLE_INFOS_DEVIS, due_date=DEMAIN).exists(),
           'aucune étape « compléter les informations du devis » demain')
    c.vrai(not c.ouvertes(libelle=FILET_JOINT_LIBELLE).exists(),
           'une étape « préparer le devis » est posée sur une fiche incomplète')


def _etape_infos_devis_sauf_suivi(c):
    if c.variante == 'devis_ouvert':
        _suivi_repris(c)
        c.vrai(not c.ouvertes(cle=CLE_INFOS_DEVIS).exists(),
               'un appel d’information est posé malgré le suivi repris')
    else:
        _etape_infos_devis(c)


def _etape_devis_a_la_date(c):
    c.vrai(c.ouvertes(libelle=FILET_JOINT_LIBELLE,
                      due_date=DATE_CHOISIE).exists(),
           'aucune étape « préparer et envoyer le devis » à la date choisie')


def _etape_decider_suite(c):
    c.vrai(c.ouvertes(libelle=LIB_REFUS).exists(),
           'aucune étape « décider la suite »')
    # SUIVI E22 — « Décider la suite » EST la suite : jamais « Préparer et
    # envoyer le devis » ni « Appeler le client » posée à côté (sur la
    # dernière touche du suivi de proposition, le devis est déjà parti).
    c.vrai(not c.nouvelles(libelle__in=(FILET_JOINT_LIBELLE,
                                        LIB_APPEL)).exists(),
           'une étape « préparer le devis » ou « appeler » est posée à côté')


def _etape_deplacee_a_la_date(c):
    c.vrai(c.etape.statut == A_FAIRE, 'l’étape a été consommée')
    c.vrai(c.etape.due_date == DATE_CHOISIE,
           'l’étape n’est pas à la date choisie')


def _suivi_proposition_demarre(c):
    c.vrai(c.ouvertes(cadence='apres_devis').exists(),
           'le suivi de proposition n’a pas démarré')
    c.vrai(c.lead.stage == stages.QUOTE_SENT,
           'le dossier n’est pas « Devis envoyé »')


def _etape_planifier_visite(c):
    c.vrai(c.ouvertes(libelle=LIB_PLANIFIER,
                      due_date=AUJOURDHUI).exists(),
           'aucune étape « planifier la visite » aujourd’hui')
    c.vrai(not c.barreaux(c.nouvelles(cadence='apres_devis')).exists(),
           'une relance du protocole a été posée')


def _etape_message_creneau(c):
    c.vrai(c.ouvertes(libelle=LIB_MESSAGE_CRENEAU).exists(),
           'aucune étape « message pour convenir d’un créneau »')


def _etape_dernier_appel(c):
    c.vrai(c.ouvertes(libelle=LIB_DERNIER_APPEL,
                      due_date=DEMAIN).exists(),
           'aucun dernier appel demain')


def _rien_de_nouveau(c):
    c.vrai(not c.nouvelles().exists(), 'une touche a été ajoutée')


def _rien_apres_signature(c):
    _rien_de_nouveau(c)
    c.vrai(c.lead.stage == stages.SIGNED, 'le dossier n’est plus signé')


def _suite_si_plus_rien_ouvert(c):
    # 24/09/2026 — dans AUCUNE branche le dossier ne part au Froid (c'était
    # la promesse du code retiré `visite_froid_si_seule`).
    c.vrai(c.lead.stage != stages.COLD, 'le dossier est parti au Froid')
    if c.variante == 'avec_autre':
        _rien_de_nouveau(c)
    elif c.variante == 'seule_epuise':
        c.vrai(c.nouvelles(cadence='generique').exists(),
               'aucune étape de suite posée')
    else:
        _suivi_repris(c)


def _etiquette_decision(c):
    c.vrai(_lead_porte_tag(c.lead, TAG_DECISION_A_PLUSIEURS),
           'l’étiquette « Décision à plusieurs » manque')


def _ne_plus_contacter(c):
    c.vrai(c.lead.ne_plus_contacter, 'la case « ne plus contacter » manque')
    c.vrai(not c.ouvertes().exists(), 'une relance reste programmée')


def _lead_perdu(c):
    # SUIVI E2 — perdu avec SON motif, plus rien d'ouvert, rien de posé.
    c.vrai(c.lead.perdu, 'le lead n’est pas perdu')
    c.vrai(c.lead.motif_perte == MOTIF_PERTE, 'le motif de perte manque')
    c.vrai(not c.ouvertes().exists(), 'une relance reste programmée')


def _etape_rappel_convenu_a_la_date(c):
    # SUIVI E10/E17 — la touche est close, et l'APPEL « rappel convenu » est
    # posé à la date ET à l'heure convenues.
    c.vrai(c.etape.statut == FAIT, 'la touche n’est pas close')
    rappels = c.ouvertes(libelle=LIB_RAPPEL, due_date=DATE_CHOISIE,
                         canal=APPEL)
    c.vrai(rappels.exists(),
           'aucun « rappel convenu » à la date choisie')
    c.vrai(any(r.due_at.astimezone(horaires.CASABLANCA)
               .strftime('%H:%M') == HEURE_CHOISIE for r in rappels),
           'le « rappel convenu » n’est pas à l’heure convenue')
    # SUIVI E23 — close « à rappeler », et le rappel REMPLACE l'étape devis
    # (dernière touche de la prise de contact) : jamais les deux.
    c.vrai(c.etape.outcome == 'rappel', 'la touche n’est pas close « à rappeler »')
    c.vrai(not c.nouvelles(libelle=FILET_JOINT_LIBELLE).exists(),
           'une étape « préparer et envoyer le devis » est posée à côté')


def _etape_planifier_demain(c):
    # SUIVI E12 — l'appel compte, une NOUVELLE « planifier » est posée pour
    # demain ; jamais « préparer et envoyer le devis » à sa place.
    c.vrai(c.etape.statut == FAIT and c.etape.outcome == 'non_joint',
           'l’appel n’est pas noté « non joint »')
    c.vrai(c.nouvelles(libelle=LIB_PLANIFIER, due_date=DEMAIN)
           .exists(), 'aucune « planifier la visite » demain')
    c.vrai(not c.ouvertes(libelle=FILET_JOINT_LIBELLE).exists(),
           'une étape « préparer le devis » a été posée')


def _visite_abandonnee(c):
    # SUIVI E4 — plus aucun geste de visite ouvert, plus de date de visite
    # sur la fiche ; la touche est close « joint » (la proposition vit).
    c.vrai(not c.ouvertes(q_visite()).exists(),
           'un geste de visite reste ouvert')
    c.vrai(c.lead.visite_prevue_le is None, 'la date de visite reste')
    c.vrai(c.etape.statut == FAIT and c.etape.outcome == 'joint',
           'la touche n’est pas close « joint »')


def _veille_meme_touche(c):
    if c.variante == 'loin':
        c.vrai(c.etape.statut == RelanceEtape.Statut.ANNULEE,
               'la cadence n’est pas arrêtée')
        c.vrai(c.ouvertes(cadence='reveil').exists(), 'aucun réveil daté')
        return
    c.vrai(c.etape.statut == A_FAIRE, 'la touche a été consommée')
    c.vrai(c.etape.due_date == DATE_CHOISIE,
           'la touche n’est pas à la date convenue')
    c.vrai(not c.ouvertes(due_date__lt=DATE_CHOISIE).exists(),
           'une relance part avant la date convenue')


def _question_prix(c):
    c.vrai(c.ouvertes(libelle=QUESTION_PRIX_LIBELLE, due_date=DEMAIN).exists(),
           'aucune étape « question de prix » demain')
    c.vrai(not c.barreaux(c.ouvertes(
        cadence__in=('contact', 'apres_devis', 'reveil'))).exists(),
        'une relance continue pendant la question de prix')


def _question_prix_pause(c):
    _question_prix(c)
    c.vrai(set(c.nouvelles().values_list('libelle', flat=True))
           == {QUESTION_PRIX_LIBELLE}, 'une autre relance a été posée')


def _etape_devis_modifie(c):
    c.vrai(c.ouvertes(libelle=VISITE_DEVIS_LIBELLE, due_date=DEMAIN).exists(),
           'aucune étape « devis modifié » demain')
    c.vrai(set(c.nouvelles().values_list('libelle', flat=True))
           == {VISITE_DEVIS_LIBELLE}, 'une touche suivante est née')


# CAD15 — le journal d'appel de la fiche (aucune touche close).

def _journal_suite_si_rien_ouvert(c):
    c.vrai(c.lead.stage != stages.COLD, 'le dossier est resté au Froid')
    if c.variante == 'avec_autre':
        _rien_de_nouveau(c)
    else:
        c.vrai(c.nouvelles().exists(), 'aucune étape de suite posée')


def _journal_decider_si_rien_ouvert(c):
    if c.variante == 'base':
        _etape_decider_suite(c)
        return
    c.vrai(not c.ouvertes(libelle=LIB_REFUS).exists(),
           'une étape « décider la suite » est posée malgré tout')
    if c.variante == 'froid':
        _reste_au_froid(c)
    else:
        _rien_de_nouveau(c)


def _journal_sans_effet(c):
    c.vrai(set(c.ouvertes().values_list('pk', flat=True)) == set(c.avant),
           'une relance a été ajoutée ou arrêtée')


VERIFICATEURS = {
    st.TOUCHE_SUIVANTE: _touche_suivante,
    st.TOUCHE_SUIVANTE_A_LA_DATE: _touche_suivante_a_la_date,
    st.DERNIERE_FROID_REVEILS: _derniere_froid_reveils,
    st.ETAPE_APPEL_AVANT_FROID: _etape_appel_avant_froid,
    st.ETAPE_APPEL_TRIMESTRIEL: _etape_appel_trimestriel,
    st.DERNIER_REVEIL: _dernier_reveil,
    st.FROID_APRES_REVEILS_SAUF_SUIVI: _froid_apres_reveils_sauf_suivi,
    st.RESTE_AU_FROID: _reste_au_froid,
    st.SORT_DU_FROID: _sort_du_froid,
    st.CONTACT_ARRETEE: _contact_arretee,
    st.REVEILS_ARRETES: _reveils_arretes,
    st.RELANCES_ARRETEES: _relances_arretees,
    st.ETAPE_APPELER: _etape_appeler,
    st.ETAPE_DEVIS_DEMAIN: _etape_devis_demain,
    st.ETAPE_APPELER_SAUF_SUIVI: _etape_appeler_sauf_suivi,
    st.ETAPE_DEVIS_DEMAIN_SAUF_SUIVI: _etape_devis_demain_sauf_suivi,
    st.ETAPE_PIECES_RECUES: _etape_pieces_recues,
    st.ETAPE_PIECES_RECUES_SAUF_SUIVI: _etape_pieces_recues_sauf_suivi,
    st.ETAPE_INFOS_DEVIS: _etape_infos_devis,
    st.ETAPE_INFOS_DEVIS_SAUF_SUIVI: _etape_infos_devis_sauf_suivi,
    st.ETAPE_DEVIS_A_LA_DATE: _etape_devis_a_la_date,
    st.ETAPE_DECIDER_SUITE: _etape_decider_suite,
    st.ETAPE_DEPLACEE_A_LA_DATE: _etape_deplacee_a_la_date,
    st.SUIVI_PROPOSITION_DEMARRE: _suivi_proposition_demarre,
    st.ETAPE_PLANIFIER_VISITE: _etape_planifier_visite,
    st.ETAPE_MESSAGE_CRENEAU: _etape_message_creneau,
    st.ETAPE_DERNIER_APPEL: _etape_dernier_appel,
    st.SUITE_SI_PLUS_RIEN_OUVERT: _suite_si_plus_rien_ouvert,
    st.RIEN_APRES_SIGNATURE: _rien_apres_signature,
    st.ETIQUETTE_DECISION: _etiquette_decision,
    st.NE_PLUS_CONTACTER: _ne_plus_contacter,
    st.VEILLE_MEME_TOUCHE: _veille_meme_touche,
    st.QUESTION_PRIX_PAUSE: _question_prix_pause,
    st.QUESTION_PRIX_ETAPE: _question_prix,
    st.ETAPE_DEVIS_MODIFIE: _etape_devis_modifie,
    st.JOURNAL_SUITE_SI_RIEN_OUVERT: _journal_suite_si_rien_ouvert,
    st.JOURNAL_DECIDER_SI_RIEN_OUVERT: _journal_decider_si_rien_ouvert,
    st.JOURNAL_SANS_EFFET: _journal_sans_effet,
    st.LEAD_PERDU: _lead_perdu,
    st.VISITE_ABANDONNEE: _visite_abandonnee,
    st.ETAPE_RAPPEL_CONVENU_A_LA_DATE: _etape_rappel_convenu_a_la_date,
    st.ETAPE_PLANIFIER_DEMAIN: _etape_planifier_demain,
}


# ── 1. Le vocabulaire est UN ────────────────────────────────────────────────

class VocabulaireTests(SimpleTestCase):

    def test_codes_phrases_et_verificateurs_sont_le_meme_ensemble(self):
        self.assertEqual(set(PHRASES), set(st.CODES),
                         'une phrase d’écran sans code serveur, ou l’inverse')
        self.assertEqual(set(VERIFICATEURS), set(st.CODES),
                         'un code sans vérificateur — une promesse non gardée')

    def test_chaque_code_est_produit_par_la_grille(self):
        # Un code que la grille ne produit jamais ne serait jamais rejoué :
        # sa promesse échapperait à la garde.
        produits = set()
        for scenario in SCENARIOS:
            promesses = st.promesses_touche(
                _etape_non_enregistree(scenario),
                ordres=_ordres_defaut(scenario.cadence))
            for codes in promesses.values():
                produits.update(codes)
        for codes in st.promesses_journal().values():
            produits.update(codes)
        # D-CADV22-PROMESSE — dépend d'un COMPTE en base : la grille pure lui passe
        # sa condition, ``PariteFroidRefuseTests`` le rejoue par l'API.
        derniere = next(s for s in SCENARIOS if s.nom == 'contact_derniere_appel')
        for codes in st.promesses_touche(
                _etape_non_enregistree(derniere),
                ordres=_ordres_defaut(derniere.cadence),
                conditions={'non_joint': '1 appel sur 5 tracé'}).values():
            produits.update(codes)
        # CADV102, CADV29 — le segment du lead : ce même barreau et une étape de
        # filet, client industriel.
        for scenario in (derniere, next(s for s in SCENARIOS if s.nom == 'filet_appeler')):
            pro = _etape_non_enregistree(scenario)
            pro.lead.type_installation = 'industriel'
            for codes in st.promesses_touche(
                    pro, ordres=_ordres_defaut(scenario.cadence)).values():
                produits.update(codes)
        # 15/12/2026 — la fiche incomplète : un barreau d'appel et une étape de filet,
        # avec un lecteur qui dit « il manque la facture » (la grille pure n'a pas de base).

        class _FicheIncomplete(st.LecteurParcage):
            def infos(self, lead):
                return 0, ['facture']

        for nom in ('contact_appel', 'filet_appeler'):
            scenario = next(s for s in SCENARIOS if s.nom == nom)
            for codes in st.promesses_touche(
                    _etape_non_enregistree(scenario),
                    ordres=_ordres_defaut(scenario.cadence),
                    lecteur=_FicheIncomplete()).values():
                produits.update(codes)
        self.assertEqual(produits, set(st.CODES))

    def test_le_journal_de_l_ecran_est_le_calcul_du_moteur(self):
        # CAD15 — la table committée côté écran (journal d'appel) est ÉGALE
        # à la dérivation serveur : jamais deux listes qui divergent.
        self.assertEqual(JOURNAL_ECRAN, st.promesses_journal())

    def test_chaque_reponse_proposee_a_sa_promesse(self):
        for scenario in SCENARIOS:
            with self.subTest(scenario=scenario.nom):
                promesses = st.promesses_touche(
                    _etape_non_enregistree(scenario),
                    ordres=_ordres_defaut(scenario.cadence))
                self.assertEqual(list(promesses), _cles_servies(scenario))
                for cle, codes in promesses.items():
                    self.assertTrue(codes, f'{scenario.nom} : « {cle} » '
                                           'n’annonce aucune suite')

    def test_une_touche_traitee_n_annonce_plus_rien(self):
        etape = _etape_non_enregistree(SCENARIOS[0])
        etape.statut = FAIT
        self.assertEqual(st.promesses_touche(etape, ordres=frozenset()), {})


# ── 2. Le contrat committé est ce que le moteur annonce ─────────────────────

#: Les touches committées dans le contrat — SUIVI-PARCOURS 30/09/2026 : TOUS
#: ses états (l'exemple principal, la générique, le dernier réveil de CAD16,
#: le débrief de visite, la « WhatsApp uniquement »…), que l'écran importe :
#: leurs ``suites`` sont régénérées depuis le moteur, jamais écrites à la main.
TOUCHES_DU_CONTRAT = tuple(
    resultat for etat in CONTRAT.values()
    if isinstance(etat, dict) and isinstance(etat.get('results'), list)
    for resultat in etat['results'])


def _stage_du_contrat(resultat):
    """L'étape du dossier de chaque touche committée : un réveil vit au Froid,
    un suivi de proposition après un envoi, le reste en prise de contact."""
    if resultat['cadence'] == 'reveil':
        return stages.COLD
    if resultat['devis'] is not None:
        return stages.QUOTE_SENT
    return stages.CONTACTED


class ContratTests(SimpleTestCase):

    def test_l_exemple_committe_est_ce_que_le_moteur_annonce(self):
        for resultat in TOUCHES_DU_CONTRAT:
            with self.subTest(touche=resultat['id']):
                etape = RelanceEtape(
                    cadence=resultat['cadence'], ordre=resultat['ordre'],
                    canal=resultat['canal'], libelle=resultat['libelle'],
                    statut=resultat['statut'], devis_id=resultat['devis'])
                etape.lead = Lead(nom=resultat['lead_nom'],
                                  stage=_stage_du_contrat(resultat))
                self.assertEqual(
                    st.promesses_touche(
                        etape, ordres=_ordres_defaut(resultat['cadence'])),
                    resultat['suites'])

    def test_chaque_code_de_l_exemple_a_sa_phrase(self):
        for resultat in TOUCHES_DU_CONTRAT:
            for codes in resultat['suites'].values():
                self.assertTrue(set(codes) <= set(PHRASES))

    def test_les_autres_etats_ont_la_forme_de_l_exemple(self):
        # Un AUTRE état du serveur, jamais une autre forme (PACT10).
        forme = set(CONTRAT['exemple']['results'][0])
        for resultat in (CONTRAT['exemple_generique']['results']
                         + CONTRAT['exemple_dernier_reveil']['results']):
            self.assertEqual(set(resultat), forme)

    def test_un_filet_sur_dossier_signe_n_annonce_ni_devis_ni_decision(self):
        # ERR-CADV-FILET-SIGNE — « Préparer le devis » était promis à un signé.
        scenario = next(s for s in SCENARIOS if s.nom == 'filet_signe')
        promesses = st.promesses_touche(
            _etape_non_enregistree(scenario), ordres=_ordres_defaut('generique'))
        self.assertEqual(promesses['sans_issue'], [st.RIEN_APRES_SIGNATURE])
        self.assertEqual(promesses['refuse'],
                         [st.RELANCES_ARRETEES, st.RIEN_APRES_SIGNATURE])
        self.assertEqual(promesses['rappel'], [st.ETAPE_DEPLACEE_A_LA_DATE])
        self.assertEqual(promesses['visite_acceptee'], [st.ETAPE_PLANIFIER_VISITE])

    def test_cad97_le_barreau_generique_n_annonce_pas_demain(self):
        # CAD97 — barreau du gabarit : la touche suivante à SON délai ; étape
        # posée par le filet : la suite demain (ou le suivi d'un devis).
        barreau, filet = CONTRAT['exemple_generique']['results']
        self.assertEqual(barreau['suites']['sans_issue'], [st.TOUCHE_SUIVANTE])
        self.assertNotIn('demain', PHRASES[st.TOUCHE_SUIVANTE])
        self.assertEqual(filet['suites']['sans_issue'],
                         [st.ETAPE_DEVIS_DEMAIN_SAUF_SUIVI])
        self.assertIn('demain', PHRASES[st.ETAPE_DEVIS_DEMAIN_SAUF_SUIVI])

    def test_cad16_le_dernier_reveil_annonce_la_fin(self):
        # CAD16 — sur la touche de rang 2 du réveil, « Pas de réponse »
        # n'annonce plus de réveil suivant : la fin, et le Froid.
        [dernier] = CONTRAT['exemple_dernier_reveil']['results']
        self.assertEqual(dernier['ordre'], max(_ordres_defaut('reveil')))
        self.assertEqual(dernier['suites']['non_joint'], [st.DERNIER_REVEIL])
        self.assertNotIn(st.TOUCHE_SUIVANTE, dernier['suites']['non_joint'])


# ── 3. LA GARDE : chaque promesse est rejouée et son effet constaté ────────

_compteur = itertools.count(1)


class PariteBase(TestCase):
    slug = 'cad17'
    #: Appels tracés avant la dernière touche ; ``None`` : ceux qui parquent.
    appels_traces = None
    type_installation = None
    #: 15/12/2026 — le cas général : une fiche qui permet de chiffrer.
    fiche = {'conso_mensuelle_kwh': 450, 'ville': 'Casablanca'}

    def setUp(self):
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        self.company = Company.objects.create(
            nom=f'{self.slug} Solaire', slug=self.slug)
        CompanyProfile.objects.get_or_create(company=self.company)
        self.acteur = User.objects.create_user(
            username=f'{self.slug}-resp', password='x',
            role_legacy='responsable', company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')
        # Comme en production : les gabarits existent (seedés au premier
        # usage) — la lecture des barreaux actifs lit donc la vraie table.
        for cadence in CADENCES_DEFAUT:
            CadenceRelanceEtape.cadence_pour(self.company, cadence)
        # SUIVI E2 — la liste des motifs de perte de la société (Paramètres).
        MotifPerte.objects.create(company=self.company, nom=MOTIF_PERTE)

    # ── fabrique ──

    def _lead(self, scenario):
        n = next(_compteur)
        return Lead.objects.create(
            company=self.company, nom=f'CAD17 {scenario.nom} {n}',
            stage=scenario.stage, owner=self.acteur,
            telephone=f'+21266{n:07d}', type_installation=self.type_installation,
            **(self.fiche or {}))

    def _devis(self, lead):
        n = next(_compteur)
        client = Client.objects.create(
            company=self.company, nom=f'Client CAD17 {n}',
            email=f'cad17-{n}@example.com')
        return Devis.objects.create(
            company=self.company, reference=f'DEV-CAD17-{n:05d}',
            client=client, lead=lead, statut=Devis.Statut.ENVOYE,
            taux_tva=Decimal('20.00'),
            date_envoi=GEL - datetime.timedelta(days=7))

    def _touche(self, lead, *, cadence, ordre, canal, libelle, devis=None,
                statut=A_FAIRE, due=None, depart=None):
        due = due or GEL
        return RelanceEtape.objects.create(
            company=self.company, lead=lead, cadence=cadence, ordre=ordre,
            canal=canal, libelle=libelle, devis=devis, statut=statut,
            due_at=due, due_date=due.astimezone(horaires.CASABLANCA).date(),
            cadence_depart=depart,
            traite_par=None if statut == A_FAIRE else self.acteur,
            traite_le=None if statut == A_FAIRE else due)

    def _suivi_consomme(self, lead, devis, ordre):
        """Un suivi de proposition dont le barreau ``ordre`` est CONSOMMÉ."""
        gabarit = next(e for e in CADENCES_DEFAUT['apres_devis']
                       if e['ordre'] == ordre)
        self._touche(lead, cadence='apres_devis', ordre=ordre,
                     canal=gabarit['canal'], libelle=gabarit['libelle'],
                     devis=devis, statut=FAIT,
                     due=GEL - datetime.timedelta(days=5),
                     depart=GEL - datetime.timedelta(days=7))

    def _fabriquer(self, scenario, variante):
        """Le lead et la touche du scénario, dans la branche ``variante``."""
        lead = self._lead(scenario)
        appels = (self.appels_traces if self.appels_traces is not None
                  else _APPELS_TRACES_AVANT_LA_FIN.get(scenario.cadence))
        if appels and scenario.ordre == max(_ordres_defaut(scenario.cadence)):
            LeadActivity.objects.bulk_create([
                LeadActivity(company=lead.company, lead=lead, user=lead.owner,
                             kind=LeadActivity.Kind.APPEL, body='Pas de réponse.')
                for _ in range(appels)])
        devis = None
        if scenario.devis or scenario.famille == A_COTE or variante in (
                'devis_ouvert', 'devis_epuise', 'avec_autre'):
            devis = self._devis(lead)
        if scenario.famille == A_COTE or variante == 'avec_autre':
            self._suivi_consomme(
                lead, devis, 11 if variante == 'seule_epuise' else 2)
            if variante == 'avec_autre':
                # Le plan suspendu pendant la visite : une touche ouverte.
                gabarit = next(e for e in CADENCES_DEFAUT['apres_devis']
                               if e['ordre'] == 7)
                self._touche(lead, cadence='apres_devis', ordre=7,
                             canal=gabarit['canal'],
                             libelle=gabarit['libelle'], devis=devis,
                             due=GEL + datetime.timedelta(days=2),
                             depart=GEL - datetime.timedelta(days=7))
        elif variante == 'devis_ouvert':
            self._suivi_consomme(lead, devis, 2)
        elif variante == 'devis_epuise':
            self._suivi_consomme(lead, devis, 11)

        barreau = st.nature_touche(RelanceEtape(
            cadence=scenario.cadence,
            libelle=_libelle_du_gabarit(scenario))) == st.NATURE_BARREAU
        depart = None
        if barreau:
            depart = (GEL - datetime.timedelta(days=30)
                      if scenario.cadence == 'reveil' else GEL)
        if scenario.cadence == 'reveil':
            # Les deux réveils naissent ENSEMBLE (cadence non réactive) : la
            # touche 1 ouverte a sa sœur ouverte ; la touche 2, sa sœur close.
            autre = 2 if scenario.ordre == 1 else 1
            gabarit = next(e for e in CADENCES_DEFAUT['reveil']
                           if e['ordre'] == autre)
            self._touche(
                lead, cadence='reveil', ordre=autre, canal=gabarit['canal'],
                libelle=gabarit['libelle'],
                statut=A_FAIRE if autre == 2 else FAIT,
                due=(GEL + datetime.timedelta(days=30) if autre == 2
                     else GEL - datetime.timedelta(days=30)),
                depart=depart)
        etape = self._touche(
            lead, cadence=scenario.cadence, ordre=scenario.ordre,
            canal=scenario.canal, libelle=_libelle_du_gabarit(scenario),
            devis=devis if (scenario.devis or scenario.famille == A_COTE
                            and scenario.cadence == 'apres_devis') else None,
            depart=depart)
        if scenario.cle:
            etape.cle = scenario.cle
            etape.save(update_fields=['cle'])
        return lead, etape

    # ── rejeu ──

    def _promesses_servies(self, scenario):
        """Ce que l'écran LIT pour ce scénario : ``suites`` servie par l'API."""
        lead, etape = self._fabriquer(scenario, 'base')
        resp = self.api.get(
            f'/api/django/crm/relance-etapes/?lead={lead.pk}')
        self.assertEqual(resp.status_code, 200, resp.data)
        ligne = next(r for r in resp.data['results'] if r['id'] == etape.pk)
        self.assertEqual(list(ligne['suites']), _cles_servies(scenario),
                         scenario.nom)
        return ligne['suites']

    def _rejouer(self, etape, cle, variante):
        if cle == st.CLE_SAUTER:
            # CAD47 — le geste « Sauter » a sa propre action.
            return self.api.post(
                f'/api/django/crm/relance-etapes/{etape.pk}/sauter/',
                {'note': ''}, format='json')
        corps = {}
        if cle in REPONSES_TOUCHE:
            corps['reponse'] = cle
        elif cle != st.CLE_SANS_ISSUE:
            corps['outcome'] = cle
        if cle == 'rappel':
            corps['rappel_le'] = DATE_CHOISIE.isoformat()
            corps['rappel_heure'] = HEURE_CHOISIE
        # AGR520 — toute réponse à date OBLIGATOIRE (« Plus tard », « En
        # attente d'un accord ») est rejouée avec la date convenue.
        if REPONSES_TOUCHE.get(cle, {}).get('date_requise'):
            corps['rappel_le'] = (DATE_LOINTAINE if variante == 'loin'
                                  else DATE_CHOISIE).isoformat()
        # CIQ508 — « En attente d'un accord » exige sa RAISON (liste fermée).
        if REPONSES_TOUCHE.get(cle, {}).get('raison_requise'):
            corps['raison_attente'] = 'administration'
        if cle == 'perdu':
            # SUIVI E2 — le motif est OBLIGATOIRE (écrit en minuscules : la
            # comparaison est sans casse, le lead porte le libellé exact).
            corps['motif_perte'] = MOTIF_PERTE.lower()
        return self.api.post(
            f'/api/django/crm/relance-etapes/{etape.pk}/fait/', corps,
            format='json')

    def _garder(self, *noms):
        for scenario in SCENARIOS:
            if scenario.nom not in noms:
                continue
            promesses = self._promesses_servies(scenario)
            for cle, codes in promesses.items():
                variantes = []
                for code in codes:
                    for variante in VARIANTES.get(code, ('base',)):
                        if variante not in variantes:
                            variantes.append(variante)
                for variante in variantes:
                    with self.subTest(scenario=scenario.nom, reponse=cle,
                                      variante=variante):
                        lead, etape = self._fabriquer(scenario, variante)
                        avant = frozenset(
                            lead.relance_etapes.filter(statut=A_FAIRE)
                            .exclude(pk=etape.pk).values_list('pk', flat=True))
                        resp = self._rejouer(etape, cle, variante)
                        self.assertEqual(resp.status_code, 200, resp.data)
                        lead.refresh_from_db()
                        etape.refresh_from_db()
                        constat = Constat(
                            test=self, scenario=scenario, variante=variante,
                            lead=lead, etape=etape, avant=avant,
                            donnees=resp.data)
                        for code in codes:
                            if variante in VARIANTES.get(code, ('base',)):
                                VERIFICATEURS[code](constat)


class PariteContactTests(PariteBase):
    slug = 'cad17-contact'

    def test_prise_de_contact(self):
        self._garder('contact_message', 'contact_appel',
                     'contact_derniere_message', 'contact_derniere_appel')


class PariteSuiviPropositionTests(PariteBase):
    slug = 'cad17-proposition'

    def test_suivi_de_proposition(self):
        self._garder('apres_devis_message', 'apres_devis_appel',
                     'apres_devis_derniere_message',
                     'apres_devis_derniere_appel', 'apres_devis_sans_devis',
                     'apres_devis_sans_devis_derniere')


class PariteVisiteTests(PariteBase):
    slug = 'cad17-visite'

    def test_gestes_de_visite(self):
        self._garder('visite_confirmation', 'visite_debrief',
                     'visite_planifier', 'visite_devis_modifie')


class PariteReveilTests(PariteBase):
    slug = 'cad17-reveil'

    def test_reveils(self):
        self._garder('reveil_appel', 'reveil_dernier',
                     'reveil_dernier_hors_froid')


class PariteGeneriqueTests(PariteBase):
    slug = 'cad17-generique'

    def test_cadence_generique_et_filets(self):
        self._garder('generique_barreau', 'generique_dernier',
                     'filet_envoi_devis', 'filet_appeler', 'filet_creneau',
                     'filet_dernier_appel', 'filet_rappel_convenu',
                     'filet_pieces_recues', 'filet_infos_devis',
                     'filet_decider', 'filet_question_prix',
                     'filet_passation', 'filet_signe')


class PariteDeuxiemeAffaireTests(PariteBase):
    slug = 'cad17-deuxieme'

    def test_deuxieme_affaire(self):
        self._garder('deuxieme_message', 'deuxieme_appel')


class PariteFroidRefuseTests(PariteBase):
    """D-CADV22-PROMESSE — la dernière touche qui ne PEUT PAS parquer : la grille
    rejouée SANS les appels que ``_fabriquer`` sème pour atteindre le Froid. La
    promesse lue par l'API et l'effet en base disent la même chose."""
    slug = 'cad17-froid-refuse'

    def _codes(self, nom, appels):
        self.appels_traces = appels
        scenario = next(s for s in SCENARIOS if s.nom == nom)
        lead, etape = self._fabriquer(scenario, 'base')
        ligne = next(
            r for r in self.api.get(
                f'/api/django/crm/relance-etapes/?lead={lead.pk}').data['results']
            if r['id'] == etape.pk)
        return ligne['suites'], ligne['conditions_suite']

    def test_contact_trois_appels_sur_cinq(self):
        suites, conditions = self._codes('contact_derniere_appel', 2)
        self.assertEqual(suites['non_joint'], [st.ETAPE_APPEL_AVANT_FROID])
        # La touche close compte : deux tracés + celui-ci. « Sauter » n'en trace aucun.
        self.assertEqual(conditions['non_joint'], '3 appels sur 5 tracés')
        self.assertEqual(conditions[st.CLE_SAUTER], '2 appels sur 5 tracés')
        self.assertNotIn('joint', conditions)
        self.assertNotIn(st.ETAPE_DEVIS_DEMAIN, suites['non_joint'])
        self.appels_traces = 2
        self._garder('contact_derniere_appel', 'contact_derniere_message')

    def test_le_cinquieme_appel_parque_comme_promis(self):
        suites, conditions = self._codes('contact_derniere_appel', 4)
        self.assertEqual(suites['non_joint'], [st.DERNIERE_FROID_REVEILS])
        self.assertNotIn('non_joint', conditions)
        # « Sauter » n'en trace pas : il en reste un.
        self.assertEqual(suites[st.CLE_SAUTER], [st.ETAPE_APPEL_AVANT_FROID])
        self.appels_traces = 4
        self._garder('contact_derniere_appel')

    def test_deuxieme_affaire_aucune_touche(self):
        suites, conditions = self._codes('deuxieme_appel', 0)
        self.assertEqual(suites[st.CLE_SAUTER], [st.ETAPE_APPEL_AVANT_FROID])
        self.assertEqual(conditions, {st.CLE_SAUTER: 'Aucune étape tracée'})
        # L'appel fait est une touche : celle-là parque.
        self.assertEqual(suites['non_joint'], [st.DERNIERE_FROID_REVEILS])
        self.appels_traces = 0
        self._garder('deuxieme_appel')

    def test_suivi_sans_aucune_touche_tracee(self):
        suites, _conditions = self._codes('apres_devis_derniere_message', 0)
        self.assertEqual(suites[st.CLE_SAUTER], [st.ETAPE_APPEL_AVANT_FROID])
        self.appels_traces = 0
        self._garder('apres_devis_derniere_message')

    def test_l_appel_de_plus_rejoue_la_mise_au_froid(self):
        # Le chemin refusé se termine : 4 appels tracés, la dernière touche sautée,
        # l'appel de plus répondu « sans réponse » fait le cinquième et parque.
        self.appels_traces = 4
        scenario = next(s for s in SCENARIOS if s.nom == 'contact_derniere_appel')
        lead, etape = self._fabriquer(scenario, 'base')
        self.assertEqual(self._rejouer(etape, st.CLE_SAUTER, 'base').status_code, 200)
        lead.refresh_from_db()
        self.assertNotEqual(lead.stage, stages.COLD)
        appel = lead.relance_etapes.get(statut=A_FAIRE)
        self.assertEqual((appel.cadence, appel.canal), ('contact', APPEL))
        self.assertEqual(appel.type_etape if hasattr(appel, 'type_etape')
                         else st.type_etape(appel), st.TYPE_CONTACT_APPEL)
        self.assertEqual(st.promesses_touche(appel)['non_joint'],
                         [st.DERNIERE_FROID_REVEILS])
        self.assertEqual(self._rejouer(appel, 'non_joint', 'base').status_code, 200)
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.COLD)
        # CADV25 — ce lead n'a jamais été joint : au Froid, sans réveil.
        self.assertFalse(lead.relance_etapes.filter(
            cadence='reveil', statut=A_FAIRE).exists())


class PariteStandbyProTests(PariteBase):
    """CADV102 — la dernière touche d'un client commercial : Standby trimestriel
    annoncé et constaté ; résidentiel inchangé (les autres classes)."""
    slug = 'cad17-standby-pro'
    type_installation = 'commercial'

    def test_prise_de_contact_et_suivi(self):
        self._garder('contact_derniere_appel', 'apres_devis_derniere_appel')

    def test_etape_de_filet_du_pro_sans_piece(self):
        # CADV29 — chaque branche (suivi repris, épuisé, aucun devis) est rejouée.
        self._garder('filet_appeler')

    def test_la_promesse_suit_les_passages_de_pieces_recues(self):
        # CADV29 — J+3 annonce J+7, J+7 annonce le devis ; une pièce reçue aussi.
        scenario = next(s for s in SCENARIOS if s.nom == 'contact_derniere_appel')
        lead = self._lead(scenario)
        # Joint au téléphone (``canal_touche='appel'``) : le client a parlé, son
        # devis reste promis après les pièces (fondateur, 17/11/2026).
        LeadActivity.objects.bulk_create([LeadActivity(
            company=self.company, lead=lead, kind=LeadActivity.Kind.NOTE,
            outcome='joint', body='Joint au téléphone.')])
        premiere = assurer_prochaine_etape_apres_succes(
            lead, self.acteur, canal_touche='appel')
        self.assertEqual(st.promesses_touche(premiere)[st.CLE_SANS_ISSUE],
                         [st.ETAPE_PIECES_RECUES_SAUF_SUIVI])
        self.assertEqual(self._rejouer(premiere, st.CLE_SANS_ISSUE, 'base').status_code, 200)
        seconde = lead.relance_etapes.get(statut=A_FAIRE)
        self.assertEqual(seconde.cle, CLE_PIECES_RECUES)
        self.assertEqual(st.promesses_touche(seconde)[st.CLE_SANS_ISSUE],
                         [st.ETAPE_DEVIS_DEMAIN_SAUF_SUIVI])
        lead_piece, etape = self._fabriquer(scenario, 'base')
        LeadActivity.objects.create(company=self.company, lead=lead_piece, user=self.acteur,
                                    kind=LeadActivity.Kind.NOTE,
                                    body='Pièce reçue du client : facture.')
        self.assertIn(st.ETAPE_DEVIS_DEMAIN, st.promesses_touche(etape)['joint'])

    def test_une_fois_les_cycles_epuises_la_promesse_redevient_le_froid(self):
        scenario = next(s for s in SCENARIOS if s.nom == 'apres_devis_derniere_appel')
        lead, etape = self._fabriquer(scenario, 'base')
        for _cycle in range(3):
            activity.log_bulk_change(lead, self.acteur, 'parc_raison', None, 'plus_tard_date')
        promesses = st.promesses_touche(etape)
        self.assertEqual(promesses['non_joint'], [st.DERNIERE_FROID_REVEILS])


class PariteInfosDevisTests(PariteBase):
    """Fondateur, 15/12/2026 — « contacté » n'est pas « qualifié » : sur une
    fiche qui ne permet pas de chiffrer, « client joint » annonce ET pose l'appel
    « compléter les informations du devis », jamais l'étape devis."""
    slug = 'cad17-infos-devis'
    fiche = None

    def test_prise_de_contact_et_filet(self):
        self._garder('contact_appel', 'filet_appeler', 'filet_rappel_convenu')

    def test_un_seul_appel_puis_le_devis_avec_ce_qui_manque(self):
        scenario = next(s for s in SCENARIOS if s.nom == 'contact_appel')
        lead, etape = self._fabriquer(scenario, 'base')
        self.assertEqual(st.promesses_touche(etape)['joint'][-1], st.ETAPE_INFOS_DEVIS)
        self.assertEqual(self._rejouer(etape, 'joint', 'base').status_code, 200)
        infos = lead.relance_etapes.get(statut=A_FAIRE)
        self.assertEqual(infos.cle, CLE_INFOS_DEVIS)
        self.assertEqual(infos.canal, APPEL)
        self.assertIn('À demander au client avant de chiffrer', infos.note)
        self.assertEqual(st.type_etape(infos), st.TYPE_INFOS_DEVIS)
        # Sans réponse : un dernier essai, pas encore le devis.
        self.assertEqual(st.promesses_touche(infos)['non_joint'], [st.ETAPE_DERNIER_APPEL])
        # Joint, fiche toujours incomplète : le devis, avec ce qui manque — pas de boucle.
        self.assertIn(st.ETAPE_DEVIS_DEMAIN_SAUF_SUIVI, st.promesses_touche(infos)['joint'])
        self.assertEqual(self._rejouer(infos, 'joint', 'base').status_code, 200)
        devis = lead.relance_etapes.get(statut=A_FAIRE)
        self.assertEqual(devis.libelle, FILET_JOINT_LIBELLE)
        self.assertIn('Informations encore manquantes pour chiffrer', devis.note)

    def test_fiche_complete_le_devis_reste_la_suite(self):
        scenario = next(s for s in SCENARIOS if s.nom == 'contact_appel')
        lead, etape = self._fabriquer(scenario, 'base')
        Lead.objects.filter(pk=lead.pk).update(conso_mensuelle_kwh=450, ville='Casablanca')
        etape.refresh_from_db()
        self.assertEqual(st.promesses_touche(etape)['joint'][-1], st.ETAPE_DEVIS_DEMAIN)
        self.assertEqual(self._rejouer(etape, 'joint', 'base').status_code, 200)
        self.assertEqual(lead.relance_etapes.get(statut=A_FAIRE).libelle, FILET_JOINT_LIBELLE)


class PariteReleveEauTests(PariteBase):
    """AGR530 — pompage au point d'eau inconnu : « Client joint » annonce ET pose
    « Planifier la visite technique convenue », jamais l'étape devis."""
    slug = 'cad17-releve-eau'
    type_installation = 'agricole'
    fiche = None

    def test_prise_de_contact_filet_et_reveil(self):
        self._garder('contact_appel', 'contact_derniere_appel', 'filet_appeler',
                     'filet_rappel_convenu', 'filet_dernier_appel',
                     'reveil_appel', 'reveil_dernier')

    def _joindre(self, nom, variante='base', avant=None):
        """``(code annoncé, étape ouverte)`` pour « Client joint »."""
        scenario = next(s for s in SCENARIOS if s.nom == nom)
        lead, etape = self._fabriquer(scenario, variante)
        if avant is not None:
            avant(lead)
            etape = RelanceEtape.objects.select_related('lead').get(pk=etape.pk)
        servi = self.api.get(f'/api/django/crm/relance-etapes/?lead={lead.pk}')
        ligne = next(r for r in servi.data['results'] if r['id'] == etape.pk)
        self.assertEqual(self._rejouer(etape, 'joint', variante).status_code, 200)
        return ligne['suites']['joint'][-1], lead.relance_etapes.get(statut=A_FAIRE)

    def test_le_client_joint_recoit_la_visite_annoncee(self):
        for nom in ('contact_appel', 'filet_appeler'):
            with self.subTest(touche=nom):
                code, etape = self._joindre(nom)
                self.assertEqual(code, st.ETAPE_PLANIFIER_VISITE)
                self.assertEqual(etape.libelle, LIB_PLANIFIER)

    def test_un_suivi_de_devis_deja_parti(self):
        code, etape = self._joindre('filet_appeler', 'devis_ouvert')
        self.assertEqual(code, st.TOUCHE_SUIVANTE)
        self.assertEqual(etape.cadence, 'apres_devis')
        code, etape = self._joindre('filet_appeler', 'devis_epuise')
        self.assertEqual(code, st.ETAPE_PLANIFIER_VISITE)
        self.assertEqual(etape.libelle, LIB_PLANIFIER)

    def test_la_visite_deja_refusee_ou_calee_n_est_pas_annoncee(self):
        from apps.visites.models import VisiteTerrain

        def refusee(lead):
            etape = self._touche(
                lead, cadence='apres_devis', ordre=VISITE_ORDRE_FILET,
                canal=APPEL, libelle=LIB_PLANIFIER, statut=FAIT)
            etape.note = REPONSES_TOUCHE['visite_abandonnee']['note']
            etape.save(update_fields=['note'])

        def calee(lead):
            VisiteTerrain.objects.create(
                company=self.company, lead=lead,
                date_prevue=AUJOURDHUI + datetime.timedelta(days=2))

        for avant in (refusee, calee):
            with self.subTest(avant=avant.__name__):
                code, etape = self._joindre('contact_appel', avant=avant)
                self.assertEqual(code, st.ETAPE_INFOS_DEVIS)
                self.assertEqual(etape.cle, CLE_INFOS_DEVIS)

    def test_la_liste_ne_relit_pas_chaque_fiche(self):
        scenario = next(s for s in SCENARIOS if s.nom == 'contact_appel')

        def requetes():
            from django.db import connection
            from django.test.utils import CaptureQueriesContext
            with CaptureQueriesContext(connection) as ctx:
                resp = self.api.get('/api/django/crm/relance-etapes/?scope=all')
            self.assertEqual(resp.status_code, 200)
            return len(ctx.captured_queries)

        self._fabriquer(scenario, 'base')
        requetes()
        une = requetes()
        for _ in range(6):
            self._fabriquer(scenario, 'base')
        self.assertEqual(requetes(), une)


class PariteJournalTests(PariteBase):
    """CAD15 — le journal d'appel de la fiche : chaque issue est rejouée par
    l'API réelle (``log-interaction``) et l'effet de chaque code annoncé à
    l'écran est constaté, dans chacune de ses branches."""
    slug = 'cad17-journal'

    JOURNAL = Scenario('journal', 'contact', 2, APPEL)

    def _fabriquer_journal(self, variante):
        froid = variante == 'froid'
        lead = self._lead(Scenario(
            'journal', 'contact', 2, APPEL,
            stage=stages.COLD if froid else stages.CONTACTED))
        if froid:
            # Un dormant : ses deux réveils ouverts, rien d'autre.
            for entree in CADENCES_DEFAUT['reveil']:
                self._touche(lead, cadence='reveil', ordre=entree['ordre'],
                             canal=entree['canal'], libelle=entree['libelle'],
                             due=GEL + datetime.timedelta(
                                 days=entree['delai_jours']),
                             depart=GEL)
            return lead
        # La prise de contact en cours : une touche ouverte.
        self._touche(lead, cadence='contact', ordre=2, canal=APPEL,
                     libelle="Appel d'ouverture", depart=GEL)
        if variante == 'avec_autre':
            devis = self._devis(lead)
            self._touche(lead, cadence='apres_devis', ordre=4,
                         canal=WHATSAPP, libelle='Preuve — chantier comparable',
                         devis=devis, due=GEL + datetime.timedelta(days=2),
                         depart=GEL - datetime.timedelta(days=7))
        elif variante == 'generique_ouverte':
            self._touche(lead, cadence='generique', ordre=2, canal=WHATSAPP,
                         libelle='Relance WhatsApp',
                         due=GEL + datetime.timedelta(days=3), depart=GEL)
        return lead

    def test_journal_d_appel(self):
        for issue, codes in JOURNAL_ECRAN.items():
            variantes = []
            for code in codes:
                for variante in VARIANTES.get(code, ('base',)):
                    if variante not in variantes:
                        variantes.append(variante)
            for variante in variantes:
                with self.subTest(issue=issue, variante=variante):
                    lead = self._fabriquer_journal(variante)
                    avant = frozenset(
                        lead.relance_etapes.filter(statut=A_FAIRE)
                        .values_list('pk', flat=True))
                    resp = self.api.post(
                        f'/api/django/crm/leads/{lead.pk}/log-interaction/',
                        {'kind': 'appel', 'outcome': issue}, format='json')
                    self.assertIn(resp.status_code, (200, 201), resp.data)
                    lead.refresh_from_db()
                    constat = Constat(
                        test=self, scenario=self.JOURNAL, variante=variante,
                        lead=lead, etape=None, avant=avant, donnees=resp.data)
                    for code in codes:
                        if variante in VARIANTES.get(code, ('base',)):
                            VERIFICATEURS[code](constat)


class GlissementDuPlanTests(PariteBase):
    """CAD46 — la phrase affichée sous « Reporter au » et « À rappeler le… »
    (« Le reste du suivi glisse du même nombre de jours. ») est une promesse
    d'écran comme les autres : elle est GARDÉE ici. La preuve du glissement :
    la touche déplacée garde sa position par rapport à l'ancre de la cadence
    (``due_at - cadence_depart`` inchangé), donc toutes les touches à naître
    — datées depuis cette ancre — glissent du même écart."""
    slug = 'cad17-glissement'

    def test_reporter_au_fait_glisser_l_ancre_du_meme_ecart(self):
        scenario = Scenario('glissement', 'contact', 2, APPEL)
        lead, etape = self._fabriquer(scenario, 'base')
        position = etape.due_at - etape.cadence_depart
        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{etape.pk}/reporter/',
            {'rappel_le': DATE_CHOISIE.isoformat(),
             'rappel_heure': HEURE_CHOISIE}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        etape.refresh_from_db()
        self.assertEqual(etape.due_date, DATE_CHOISIE)
        self.assertNotEqual(etape.cadence_depart, GEL)
        self.assertEqual(etape.due_at - etape.cadence_depart, position)

    def test_a_rappeler_le_fait_glisser_le_reste_du_plan(self):
        scenario = Scenario('glissement', 'contact', 1, WHATSAPP)
        lead, etape = self._fabriquer(scenario, 'base')
        resp = self._rejouer(etape, 'rappel', 'base')
        self.assertEqual(resp.status_code, 200, resp.data)
        suivante = lead.relance_etapes.get(
            cadence='contact', ordre=2, statut=A_FAIRE)
        self.assertEqual(suivante.due_date, DATE_CHOISIE)
        # Sa position dans le protocole (J0 + 3 min) est conservée : l'ancre
        # a glissé exactement de l'écart qui l'a amenée à la date choisie.
        self.assertNotEqual(suivante.cadence_depart, GEL)
        self.assertEqual(suivante.due_at - suivante.cadence_depart,
                         datetime.timedelta(minutes=3))


class ContratServiTests(PariteBase):
    """Le sérialiseur RÉEL (liste de la file) sert l'exemple committé."""
    slug = 'cad17-contrat'

    def test_la_file_sert_les_suites_de_l_exemple(self):
        for resultat in TOUCHES_DU_CONTRAT:
            with self.subTest(touche=resultat['id']):
                scenario = Scenario(
                    'contrat', resultat['cadence'], resultat['ordre'],
                    resultat['canal'], resultat['libelle'],
                    devis=resultat['devis'] is not None,
                    stage=_stage_du_contrat(resultat))
                self.assertEqual(self._promesses_servies(scenario),
                                 resultat['suites'])

    def test_une_lecture_ne_seede_rien(self):
        # Une société sans gabarit : la lecture rejoue le seed À BLANC et
        # annonce les mêmes promesses, sans créer un seul barreau.
        vierge = Company.objects.create(nom='CAD17 vierge', slug='cad17-v')
        self.assertEqual(st.ordres_de_la_cadence(vierge.pk, 'contact'),
                         _ordres_defaut('contact'))
        self.assertFalse(CadenceRelanceEtape.objects.filter(
            company=vierge).exists())
