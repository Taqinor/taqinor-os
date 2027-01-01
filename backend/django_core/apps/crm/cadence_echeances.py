"""Calcul des échéances d'une cadence : dater sans rien écrire.

Sorti de ``cadence_plan.py`` (L5S-022) : la partition datée d'un gabarit, ce
qu'un lead a le droit d'en recevoir (réveils, preuve J4) et le créneau d'un
appel de plus. ``cadence_plan`` réexporte ces noms ; ce module ne l'importe
pas en tête.
"""
import datetime
import logging

from django.utils import timezone

from .cadence_messages import SEGMENTS_PRO
from .cadence_reperes import (
    _canal_effectif,
    _lead_porte_tag,
)
from .models import Lead, RelanceEtape

logger = logging.getLogger(__name__)


#: CADV86 (D-CADV-2, décision du 01/11/2026) — facture déclarée à partir de laquelle
#: un lead jamais joint ni chiffré garde le seul appel J30 : le pilote d'appels.
REVEIL_PILOTE_FACTURE_MIN_MAD = 2000


#: MRY4 — le gabarit « dimanche famille » du suivi après devis n'est PAS pour
#: tout le monde : le Guide v2.1 le réserve aux dossiers où la décision se
#: prend en famille, le dimanche. Posé sur tous, il envoyait un message
#: dominical inapproprié à des prospects qui décident seuls.
_TEMPLATE_DIMANCHE_FAMILLE = 'dimanche_famille'

_TEMPLATE_PREUVE_J4 = 'j4_preuve'


def _realisation_eligible(lead):
    """AGR514 — une réalisation éligible existe-t-elle pour ce lead ?

    Consomme le sélecteur de la fondation `parametres` (frontière respectée).
    Un catalogue illisible vaut « aucune » : jamais une preuve inventée."""
    try:
        from apps.parametres.selectors import realisation_pour_lead
        return realisation_pour_lead(lead) is not None
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning('Preuve J4 : catalogue illisible (lead #%s)',
                       getattr(lead, 'pk', '?'), exc_info=True)
        return False


def _a_un_historique_client(lead):
    """CADV25 — joint au moins une fois (``ISSUES_CLIENT_JOINT``) ou chiffré
    (``ventes.lead_a_un_devis``). Lue en lot par ``leads_reveil_sans_historique``
    (CADV3) et le placement : même définition, jamais une seconde notion."""
    from .cadence_plan import ISSUES_CLIENT_JOINT
    from apps.ventes.selectors import lead_a_un_devis

    if not getattr(lead, 'pk', None):
        return False
    return (lead.activites.filter(outcome__in=ISSUES_CLIENT_JOINT).exists()
            or bool(lead_a_un_devis(lead)))


def nombre_reveils_permis(lead, *, historique=None):
    """CADV25 (D-CADV-2, 01/11/2026) — LE « réveil permis » : combien de barreaux
    du gabarit ``reveil`` ce lead peut porter (``None`` = tous, ``0`` = aucun).

    157 messages de réveil à des leads jamais joints ni chiffrés ont donné 0
    conversation : ceux-là ne vivent plus que sur la liste saisonnière
    (``poser_reveils_saisonniers``). ``historique`` : la réponse déjà connue de
    l'appelant (lue en lot par le placement, ou établie par son geste).

    CADV86 — le pilote : une facture déclarée (hiver ou été) d'au moins
    ``REVEIL_PILOTE_FACTURE_MIN_MAD`` garde le premier barreau, l'appel J30 (les
    125 messages J30 ont donné 0 conversation, l'appel n'a jamais été essayé).
    Aucun quota : le volume est le résultat, pas une règle.

    CADV103 (D-CADV-10) — le lead commercial ou industriel : aucun, quel que soit
    son historique (27 réveils faits, 0 conversation)."""
    if getattr(lead, 'type_installation', None) in SEGMENTS_PRO:
        return 0
    if historique is None:
        historique = _a_un_historique_client(lead)
    if historique:
        return None
    facture = max(lead.facture_hiver or 0, lead.facture_ete or 0)
    return 1 if facture >= REVEIL_PILOTE_FACTURE_MIN_MAD else 0


def _normaliser_depart(depart):
    """L'ANCRE de cadence, toujours un datetime AWARE (CKP2).

    Extrait de ``calculer_echeances_cadence`` pour que l'ancre ÉCRITE dans
    ``RelanceEtape.cadence_depart`` soit exactement celle depuis laquelle les
    échéances ont été calculées — deux normalisations parallèles auraient
    dérivé, et la touche J+5 matérialisée des semaines plus tard serait tombée
    ailleurs que là où l'aperçu l'avait annoncée."""
    from . import horaires

    if depart is None:
        return timezone.now()
    if not isinstance(depart, datetime.datetime):
        # Rétro-compat : un appelant historique passe une DATE. On la place à
        # l'ouverture de la fenêtre plutôt qu'à minuit (qui serait aussitôt
        # repoussé au lendemain par le recalage).
        return datetime.datetime.combine(
            depart, datetime.time(0, 0), tzinfo=horaires.CASABLANCA)
    if timezone.is_naive(depart):
        return timezone.make_aware(depart, datetime.timezone.utc)
    return depart


def _gabarits_de_la_cadence(lead, cadence, gabarits, reveil_justifie):
    """Étape GABARIT — les barreaux de la société, réveils bornés (CADV25).

    CADV25 — ``reveil`` sur un lead jamais joint ni chiffré : liste vide, sans
    exception (``nombre_reveils_permis``). Sauf ``reveil_justifie`` (l'appelant
    établit l'historique : date donnée par le client, suivi d'un devis) et le
    chemin humain ``exiger_confirmation`` : une décision, pas un réveil d'office.
    """
    from apps.parametres.models_relance import CadenceRelanceEtape

    if gabarits is None:
        gabarits = CadenceRelanceEtape.cadence_pour(lead.company, cadence)
    if cadence == 'reveil':
        gabarits = list(gabarits)[
            :None if reveil_justifie else nombre_reveils_permis(lead)]
    return gabarits


def _origines(lead, cadence, depart):
    """Étape ORIGINES — ``(origine, origine_samedi, ancre)``, les points zéro."""
    from . import horaires

    # MRY5/MRY8 — l'ORIGINE des touches du jour même : le premier instant
    # réellement joignable à partir du départ. Sans elle, chaque touche J0
    # était recalée INDÉPENDAMMENT, et un lead arrivé la nuit ou le week-end
    # voyait ses trois premières touches (J0+0, J0+3 min, J0+2 h 30) écrasées
    # sur la MÊME minute d'ouverture — 08:30, 08:30, 08:30 : trois rappels
    # simultanés au lieu d'une séquence, et un « rappelé dans les cinq
    # minutes » qui ne voulait plus rien dire.
    # L'origine est celle du MESSAGE (07/09/2026) : la touche 1 du protocole
    # est le message d'identité, posé dès 08:30. Les écarts du protocole se
    # comptent donc à partir de là, et chaque touche est ENSUITE recalée sur
    # la fenêtre de SON canal — l'appel d'ouverture calculé à 08:33 tombe à
    # 09:00, le suivant (08:30 + 2 h 30) à 11:00.
    origine = horaires.prochain_creneau_appel(
        depart, lead.company, canal='whatsapp')

    # CAD43 × CAD19 — l'origine d'une touche qui a LE DROIT AU SAMEDI.
    # `origine` ci-dessus ignore le drapeau `samedi_ok` : pour un lead arrivé
    # le samedi, elle vaut déjà le lundi, et la touche marquée `samedi_ok`
    # repartait donc du lundi — le drapeau par touche de CAD43 ne servait
    # plus à rien dès que le lead lui-même arrivait un samedi (exactement le
    # cas qu'il est fait pour servir : le lead du vendredi soir / du samedi).
    # Deux origines, pas une : celle du protocole ordinaire, et celle des
    # touches à qui la société a explicitement ouvert le samedi. Rien n'est
    # ouvert pour les autres — `samedi_ok` est FAUX partout par défaut.
    origine_samedi = horaires.prochain_creneau_appel(
        depart, lead.company, canal='whatsapp', samedi=True)

    # CAD19 — L'ANCRE EST UNIQUE : c'est `origine`, pour TOUTES les touches.
    # Les touches du jour même partaient déjà d'elle, mais les autres
    # partaient de `depart`, l'instant BRUT d'arrivée. Un lead arrivé samedi
    # 11 h voyait donc J0, J+1 et J+2 s'écraser sur le même lundi : trois
    # jours de protocole en un, des touches qui NAISSENT en retard, et une
    # adhérence fausse. Le même défaut frappait `apres_devis`, dont le départ
    # est l'instant d'envoi du devis — un devis fini un vendredi soir empilait
    # J+1, J+2 et J+3 sur deux jours. Les délais du protocole (J+N) ne
    # changent pas d'un jour : c'est le POINT ZÉRO depuis lequel on les compte
    # qui devient le premier instant réellement joignable.
    # EXCEPTION `reveil` : MRY30 rétrodate EXPRÈS son départ (créneau moins
    # `delai_jours`) pour que la touche J+30 tombe SUR le créneau d'étalement
    # qu'il vient de calculer. Recaler cette ancre-là sur l'ouverture
    # déplacerait le créneau dès que le départ rétrodaté tombe un week-end —
    # et ferait dérailler le quota de huit réveils par jour ouvré.
    ancre = depart if cadence == 'reveil' else origine

    return origine, origine_samedi, ancre


def _preuve_a_la_demande(lead):
    """La réalisation éligible, lue au plus UNE fois par calcul."""
    # Lu dans ``cadence_plan`` : c'est là que les appelants le remplacent.
    from .cadence_plan import _realisation_eligible

    # AGR514 (D-AGR-10) — J4 « preuve » n'est posée que s'il existe une
    # réalisation ÉLIGIBLE à montrer (sélecteur filtré par segment, AGR513).
    # Filtre sur une DONNÉE, pas sur un segment : le gabarit reste unique
    # (CAD124) et le trou de numérotation `ordre` est gardé. Calculé une seule
    # fois, et seulement si le gabarit porte cette touche.
    lue = []

    def preuve():
        if not lue:
            lue.append(_realisation_eligible(lead))
        return lue[0]

    return preuve


def _preuve_pour_le_frein(gabarits, preuve):
    """CADV87 — jamais deux fois la preuve : un gabarit qui porte encore sa
    touche ``j4_preuve`` (v3) garde ses garanties."""
    if any((getattr(g, 'template_cle', '') or '') == _TEMPLATE_PREUVE_J4
           for g in gabarits):
        return False
    return preuve()


def _barreau_ecarte(lead, gabarit, preuve):
    """Étape GABARIT — ce barreau ne se pose pas sur CE lead.

    ÉCARTE (MRY4) le barreau ``dimanche_famille`` du suivi après devis quand
    le lead ne porte PAS l'étiquette « Décision à plusieurs » : le Guide v2.1
    le réserve aux dossiers décidés en famille.
    """
    from .cadence_plan import _TAG_DECISION_A_PLUSIEURS

    if (getattr(gabarit, 'template_cle', '') or '') == _TEMPLATE_PREUVE_J4:
        if not preuve():
            return True
    if ((getattr(gabarit, 'template_cle', '') or '')
            == _TEMPLATE_DIMANCHE_FAMILLE
            and not _lead_porte_tag(lead, _TAG_DECISION_A_PLUSIEURS)):
        # MRY4 — touche RÉSERVÉE aux dossiers étiquetés « Décision à
        # plusieurs ». Posée sur tous, elle envoyait un message dominical
        # « parlez-en en famille » à des prospects qui décident seuls.
        # La numérotation `ordre` garde son trou : elle vient du gabarit
        # de la société, pas d'un compteur local.
        return True
    return False


def _gabarit_adapte(lead, cadence, gabarit, gabarits, preuve):
    """Étape GABARIT — le barreau tel qu'il naît sur CE lead (frein, canal)."""
    from . import cadence_temps

    if cadence == 'apres_devis':
        gabarit = cadence_temps.adapter_template_au_frein(
            gabarit, lead,
            preuve_eligible=lambda: _preuve_pour_le_frein(gabarits, preuve))
    # CAD32 — « WhatsApp uniquement » est saisi par le client, une fois,
    # explicitement, et la cadence ne le lisait NULLE PART : le prospect
    # qui a coché « ne m'appelez pas » recevait quand même les six appels
    # du protocole. Sur ce segment, un barreau d'appel naît en WhatsApp —
    # le canal change, rien d'autre : ni le nombre de touches, ni les
    # libellés, ni les délais, ni les jours.
    # CAD33 [TRANCHÉ 21/09/2026] — la préférence du client prime JUSQUE
    # sur le rendez-vous du dimanche : lui aussi naît en WhatsApp pour un
    # lead `whatsapp_only`. La fenêtre 16 h-19 h et l'unicité de la touche
    # ne changent pas — c'est le canal, et lui seul, qui suit le client.
    gabarit = cadence_temps.adapter_canal_au_lead(gabarit, lead)
    # CAD34 — le symétrique : sans WhatsApp joignable (aucun numéro
    # exploitable, ou une ligne FIXE), un barreau de message naît en
    # APPEL. La touche 1 du protocole est un WhatsApp : un lead arrivé
    # par téléphone n'avait sinon aucune cadence du tout.
    return cadence_temps.adapter_canal_au_numero(gabarit, lead)


def _dimanche_brut(gabarit, ancre):
    """Étape DATES BRUTES — la touche dominicale, PLACÉE sur un dimanche."""
    from datetime import timedelta

    from . import horaires

    heure_cible = getattr(gabarit, 'heure_cible', None)
    # MRY4/MRY8 — une touche dominicale se PLACE sur un dimanche, elle
    # ne s'y recale pas. `prochain_creneau_appel` ne sait que borner un
    # instant dans la fenêtre de SON jour : l'« appel du dimanche »
    # calculé en J+5 depuis un mercredi tombait un lundi, et le seul
    # rendez-vous dominical du protocole n'avait jamais lieu un
    # dimanche.
    # CAD24 — l'HEURE CIBLE du gabarit est désormais HONORÉE quand
    # elle tombe dans la fenêtre dominicale 16 h-19 h : le réglage de
    # l'écran Paramètres s'enregistrait sans le moindre effet ici.
    # Hors de cette fenêtre (10 h 30 un dimanche n'existe pas), on
    # garde 16 h 30 — le milieu de la fenêtre, jamais son bord.
    heure_dimanche = (
        heure_cible
        if (heure_cible is not None
            and horaires.DIMANCHE_DEBUT <= heure_cible
            < horaires.DIMANCHE_FIN)
        else horaires.DIMANCHE_HEURE_DEFAUT)
    # CAD23 (TRANCHÉ 21/09/2026) — le dimanche le PLUS PROCHE du J+N
    # visé, AVANT ou après : le premier dimanche ≥ J+5 faisait dériver
    # le rendez-vous de J+5 (lead du mardi) à J+11 (lead du mercredi),
    # et la touche J+7 naissait ensuite déjà en retard. `plancher`
    # garantit qu'il ne précède jamais l'ancre de la cadence.
    return horaires.dimanche_le_plus_proche(
        ancre + timedelta(days=gabarit.delai_jours), heure_dimanche,
        plancher=ancre)


def _date_brute(lead, cadence, gabarit, depart, origines):
    """Étape DATES BRUTES — ``(échéance, déjà dans sa fenêtre)``.

    ``depart`` est un datetime AWARE (défaut : maintenant). CAD19 — toutes les
    touches se comptent depuis l'ORIGINE (``prochain_creneau_appel(depart,
    canal='whatsapp')``, le premier instant réellement joignable), plus depuis
    l'instant brut d'arrivée : sans quoi un lead du week-end voyait J0, J+1 et
    J+2 s'écraser sur le même lundi. Seule la cadence ``reveil`` garde
    ``depart`` pour ancre (MRY30 le rétrodate exprès sur son créneau).
    Chaque touche vaut donc
    ``ancre + delai_jours + delai_minutes``, puis — si le gabarit porte une
    ``heure_cible`` — l'heure locale est REMPLACÉE par celle-ci, et enfin
    l'instant est recalé sur la fenêtre d'appel de la société
    (``horaires.prochain_creneau_appel``, MRY8) — sur la fenêtre de SON CANAL
    (07/09/2026) : un message dès ``message_heure_debut`` (08:30), un appel
    jamais avant ``appel_heure_debut`` (09:00). EXCEPTION pour les touches du
    JOUR MÊME (``delai_jours == 0`` sans ``heure_cible``) : elles s'enchaînent
    depuis l'ORIGINE ouvrable (``prochain_creneau_appel(depart,
    canal='whatsapp')``, l'ouverture du message d'identité) et non depuis
    l'heure brute d'arrivée, sans quoi un lead arrivé la nuit voyait ses trois
    premières touches écrasées sur la même minute d'ouverture. Une
    touche marquée
    ``dimanche_ok`` échappe à cette formule : elle est PLACÉE sur le premier
    dimanche atteignant ``depart + delai_jours``, à 16 h 30 (fenêtre
    dominicale 16 h-19 h du Protocole v3, ``horaires.prochain_dimanche``).
    ``due_date`` = date LOCALE de ``due_at`` : les filtres `scope` gardent
    leur grain jour.
    """
    from datetime import timedelta

    from . import horaires

    origine, origine_samedi, ancre = origines
    delai_minutes = getattr(gabarit, 'delai_minutes', 0) or 0
    heure_cible = getattr(gabarit, 'heure_cible', None)
    # CAD43 × CAD19 — cette touche-là compte ses jours depuis l'origine
    # qui lui ouvre le samedi. La cadence `reveil` garde son ancre
    # rétrodatée (MRY30) : son créneau d'étalement ne se déplace pas.
    samedi_ok = bool(getattr(gabarit, 'samedi_ok', False))
    depuis = (origine_samedi if (samedi_ok and cadence != 'reveil')
              else ancre)
    depuis_jour_meme = origine_samedi if samedi_ok else origine
    if getattr(gabarit, 'dimanche_ok', False):
        return _dimanche_brut(gabarit, ancre), False
    canal = _canal_effectif(gabarit)
    if (samedi_ok and gabarit.delai_jours == 0 and not delai_minutes
            and heure_cible is None and horaires.est_un_message(canal)
            and (balayage := horaires.prochain_balayage_weekend(
                depart, lead.company, canal=canal)) is not None):
        # CADV30 (D-CADV-6) — le message d'identité du lead du week-end part
        # au balayage (samedi 10 h, dimanche 17 h), déjà dans sa fenêtre : le
        # recalage ne connaît pas le dimanche d'un barreau ordinaire.
        return balayage, True
    if gabarit.delai_jours == 0 and heure_cible is None:
        # Les touches DU JOUR MÊME s'enchaînent depuis l'origine ouvrable,
        # pas depuis l'heure brute d'arrivée du lead : les écarts du
        # protocole (3 min, 2 h 30) sont ainsi PRÉSERVÉS quelle que soit
        # l'heure d'arrivée.
        return depuis_jour_meme + timedelta(minutes=delai_minutes), False
    echeance = depuis + timedelta(
        days=gabarit.delai_jours, minutes=delai_minutes)
    if heure_cible is not None:
        locale = echeance.astimezone(horaires.CASABLANCA)
        echeance = locale.replace(
            hour=heure_cible.hour, minute=heure_cible.minute,
            second=0, microsecond=0)
    return echeance, False


def _recaler_sur_la_fenetre(lead, gabarit, echeance):
    """Étape RECALAGE — sur la fenêtre de la société pour SON canal (MRY8)."""
    from . import horaires

    return horaires.prochain_creneau_appel(
        echeance, lead.company,
        dimanche=bool(getattr(gabarit, 'dimanche_ok', False)),
        # CAD43 — drapeau PAR TOUCHE, faux partout par défaut.
        samedi=bool(getattr(gabarit, 'samedi_ok', False)),
        canal=_canal_effectif(gabarit),
        # CAD21 — l'heure imposée du gabarit SURVIT au passage au jour
        # ouvré suivant : l'« Appel 4 » de 18 h ne ressort plus à 09 h le
        # lundi. Jamais sur la touche dominicale : son heure est celle de
        # la fenêtre 16 h-19 h, et 10 h 30 un dimanche n'existe pas.
        heure_cible=(None
                     if getattr(gabarit, 'dimanche_ok', False)
                     else getattr(gabarit, 'heure_cible', None)))


#: D-SUIVI-1 (décision du 01/11/2026) — les appels vont de 10 h à 14 h et de
#: 16 h à 18 h. L'ouverture et la fermeture sont des réglages ; ce creux-là n'en
#: a pas (``horaires`` ne connaît de pause que le vendredi).
CREUX_APPELS = (datetime.time(14, 0), datetime.time(16, 0))


#: Les plans qui répondent à une demande : leur premier appel part tout de suite.
_CADENCES_D_UNE_DEMANDE = ('contact', 'deuxieme_affaire')


def hors_du_creux(gabarit, gabarits, echeance, company):
    """L5S-087 — un appel CALCULÉ entre 14 h et 16 h passe à 16 h, le même jour.

    N'y touchent pas : le premier appel d'une prise de contact (répondre tout
    de suite à une demande prime ; un réveil ou un suivi n'y répond pas), une
    heure réglée à la main sur le barreau, le rendez-vous du dimanche, et un
    jour qui ferme avant 16 h (Ramadan). Une heure promise au client ne passe
    jamais par ici."""
    from . import horaires

    if (getattr(gabarit, 'dimanche_ok', False)
            or getattr(gabarit, 'heure_cible', None) is not None
            or (gabarit.cadence in _CADENCES_D_UNE_DEMANDE
                and not any(g.ordre < gabarit.ordre
                            and not horaires.est_un_message(_canal_effectif(g))
                            for g in gabarits))):
        return echeance
    return apres_le_creux(echeance, company, _canal_effectif(gabarit),
                          samedi=bool(getattr(gabarit, 'samedi_ok', False)))


def apres_le_creux(echeance, company, canal, *, samedi=False):
    """``echeance``, ou 16 h le même jour pour un appel tombé dans le creux."""
    from . import horaires

    debut, reprise = CREUX_APPELS
    locale = echeance.astimezone(horaires.CASABLANCA)
    if (horaires.est_un_message(canal)
            or not debut <= locale.time() < reprise):
        return echeance
    fenetre = horaires.fenetre_du_jour(
        locale.date(), company, canal=canal, samedi=samedi)
    if fenetre is None or fenetre[1] <= reprise:
        return echeance
    return locale.replace(
        hour=reprise.hour, minute=reprise.minute, second=0, microsecond=0
    ).astimezone(echeance.tzinfo)


def calculer_echeances_cadence(lead, cadence, depart, *, gabarits=None,
                               reveil_justifie=False):
    """Les ÉCHÉANCES d'une cadence, SANS RIEN ÉCRIRE :
    ``[(gabarit, échéance aware), …]`` dans l'ordre du gabarit.

    C'est le cœur de calcul d'``initialiser_plan_relance``, extrait pour que
    l'APERÇU du placement (MRY30) puisse DATER une cadence sans la
    matérialiser. L'aperçu créait auparavant les touches des 277 candidats
    dans une transaction annulée : plus de 20 s de calcul pour un écran dont
    le navigateur abandonne au bout de 20 s — les deux 499 lus dans nginx le
    07/09/2026.

    ``initialiser_plan_relance`` appelle CETTE fonction : les deux ne peuvent
    donc pas diverger — ce que l'aperçu annonce EST ce que l'application
    créera. C'était déjà l'intention du dry-run en transaction annulée ; c'en
    est la version qui ne coûte rien.

    Ne lit la base que pour le gabarit
    (``CadenceRelanceEtape.cadence_pour``, qui SEEDE la cadence à son premier
    usage — comportement pré-existant, assumé) et pour les horaires de la
    société. ``gabarits`` permet de réutiliser un gabarit déjà chargé et
    d'éviter cette lecture : un placement en lit trois, pas trois cents.

    CADV25 — ``reveil`` : seuls les barreaux que ``nombre_reveils_permis`` laisse
    au lead ; ``reveil_justifie`` : l'appelant sait que le client a un historique.
    """
    from . import cadence_temps

    gabarits = _gabarits_de_la_cadence(lead, cadence, gabarits, reveil_justifie)
    if not gabarits:
        return []

    depart = _normaliser_depart(depart)
    origines = _origines(lead, cadence, depart)
    preuve = _preuve_a_la_demande(lead)

    echeances = []
    for gabarit in gabarits:
        if _barreau_ecarte(lead, gabarit, preuve):
            continue
        gabarit = _gabarit_adapte(lead, cadence, gabarit, gabarits, preuve)
        echeance, placee = _date_brute(
            lead, cadence, gabarit, depart, origines)
        if not placee:
            echeance = hors_du_creux(
                gabarit, gabarits,
                _recaler_sur_la_fenetre(lead, gabarit, echeance), lead.company)
        echeances.append((gabarit, echeance))
    # CAD20 — « jamais plus d'un appel ET d'un message par jour » était écrite
    # dans le référentiel des cadences et exécutée nulle part : le recalage sur
    # les jours ouvrés empile tout seul un J+13 dominical et un J+14 sur le
    # même lundi, et un délai retouché depuis Paramètres pouvait poser trois
    # appels le même jour. La garde s'exécute ICI, en dernier, sur la partition
    # complète — les trois gestes J0 et le rendez-vous dominical en sont
    # exemptés, et rien n'est ajouté, retiré ni réordonné.
    return cadence_temps.un_geste_par_jour(echeances, lead.company)


def _canal_touche_de_plus(lead):
    """Un appel, un WhatsApp sur un lead « WhatsApp uniquement » (CAD32)."""
    return (RelanceEtape.Canal.WHATSAPP
            if lead.contact_preference == Lead.ContactPreference.WHATSAPP_ONLY
            else RelanceEtape.Canal.APPEL)


def _creneau_dans(lead, jours):
    from . import horaires

    return horaires.prochain_creneau_appel(
        timezone.now() + datetime.timedelta(days=jours), lead.company,
        canal=_canal_touche_de_plus(lead))
