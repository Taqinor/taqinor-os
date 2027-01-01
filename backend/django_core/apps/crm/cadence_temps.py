"""CAD-B — Moteur du TEMPS de la cadence : les règles que `services.py` et
`selectors.py` appliquent, écrites une seule fois et hors des fichiers chauds.

Module PUR au sens des horaires : il ne crée rien, n'écrit rien, ne connaît
aucune vue ni aucun sérialiseur. Il répond à des questions de DATES posées par
le moteur de cadence :

  * `echeance_jamais_echue` (CAD22) — une touche ne naît jamais déjà en
    retard ;
  * `nee_en_retard` (CAD22) — la touche a-t-elle été CRÉÉE après son échéance
    (auquel cas personne n'a jamais eu la chance de la faire à l'heure) ?
  * `un_geste_par_jour` (CAD20) — jamais plus d'un appel ET d'un message le
    même jour, hors les trois touches du jour même ;
  * `echeances_signal` (CAD130) — quand tombe une touche déclenchée par un
    SIGNAL du client, et où glisse la touche du plan qu'elle remplace.

La règle du groupe reste entière : ni le NOMBRE, ni l'ORDRE, ni le J+N du
gabarit ne changent ici — seule change la DATE à laquelle une touche tombe
quand cette date serait déjà passée ou déjà prise.

Convention de temps : datetimes AWARE partout, raisonnement local
Africa/Casablanca via `apps.crm.horaires` (jamais un `datetime(...)` nu).
"""
from __future__ import annotations

import datetime

from django.utils import timezone

from . import horaires


# ── CAD-B ── CAD22 ──────────────────────────────────────────────────────────

def echeance_jamais_echue(echeance, *, company, dimanche=False,
                          canal='appel', maintenant=None, samedi=False,
                          heure_cible=None, rappel_apres=None):
    """CAD22 — l'échéance d'une touche qui NAÎT, jamais dans le passé.

    Les touches naissent dans l'ordre du PROTOCOLE, et leur échéance calculée
    depuis l'ancre était écrite telle quelle : après l'appel du dimanche —
    posé au premier dimanche atteignant J+5, donc entre J+5 et J+11 selon le
    jour d'arrivée — la touche J+7 naissait avec une date DÉJÀ passée. Elle ne
    pouvait alors jamais être « à l'heure » (grain JOUR,
    `selectors._a_lheure`) et le tableau d'adhérence comptait un manquement
    que personne n'avait commis.

    Règle : si l'échéance calculée est antérieure à `maintenant`, la touche
    est posée au PROCHAIN créneau joignable — le dimanche suivant pour une
    touche `dimanche_ok` (le seul rendez-vous dominical du protocole reste un
    dimanche), la prochaine ouverture du canal sinon. Le J+N du protocole
    n'est pas touché : c'est la date de CETTE touche, née en retard, qui est
    ramenée dans le présent.

    Rend l'échéance inchangée quand elle est future (cas normal), ou `None`
    tel quel.

    RAPPEL-LENDEMAIN — `rappel_apres` (``instant_appel_clos``) : jamais le
    même jour que cet appel sans réponse, au plus tôt le lendemain.

    ACRM36 (C-ACRM-031) — `samedi` (`samedi_ok` du barreau, CAD43) et
    `heure_cible` sont TRANSMIS au recalage : une touche née échue d'un
    barreau ouvert le samedi tombe le samedi, comme l'aperçu MRY30 l'annonce
    (`calculer_echeances_cadence`), au lieu du lundi.
    """
    if echeance is None:
        return echeance
    maintenant = maintenant if maintenant is not None else timezone.now()
    if echeance < maintenant:
        echeance = (horaires.prochain_dimanche(maintenant) if dimanche
                    else horaires.prochain_creneau_appel(
                        maintenant, company, canal=canal, samedi=samedi,
                        heure_cible=heure_cible))
    if rappel_apres is None:
        return echeance
    jour = rappel_apres.astimezone(horaires.CASABLANCA).date()
    if echeance.astimezone(horaires.CASABLANCA).date() > jour:
        return echeance
    return horaires.prochain_creneau_appel(
        datetime.datetime.combine(jour + datetime.timedelta(days=1),
                                  datetime.time(0, 0),
                                  tzinfo=horaires.CASABLANCA),
        company, canal=canal, samedi=samedi, heure_cible=heure_cible)


def instant_appel_clos(etape_close, gabarit, canal):
    """RAPPEL-LENDEMAIN (incident Asmaa du 09/11/2026) — l'instant de
    clôture de l'APPEL ``etape_close`` quand la touche qui en naît est un
    appel de PROTOCOLE (barreau J+N), sinon ``None``.

    Sur un plan en retard, l'« Appel de suivi » J+7 naissait déjà échu de la
    clôture « pas de réponse » de l'« Appel de suivi » J+2 et la règle CAD22
    le ramenait à « maintenant » : la même carte renaissait à la seconde du
    « Fait » (33 fois sur 76 en 14 jours, lecture prod) et la commerciale
    rappelait un client qui venait de ne pas répondre. Passé en
    ``rappel_apres`` à ``echeance_jamais_echue``, il repousse ce rappel au
    premier créneau du LENDEMAIN. Les touches du jour même
    (``delai_jours == 0``) gardent leur écart intra-journée voulu."""
    if ((getattr(gabarit, 'delai_jours', 0) or 0) <= 0
            or getattr(etape_close, 'canal', None) != 'appel'
            or canal != 'appel'):
        return None
    return getattr(etape_close, 'traite_le', None) or timezone.now()


def nee_en_retard(etape):
    """CAD22 — cette touche a-t-elle été CRÉÉE après son échéance ?

    Garde-fou d'adhérence : une touche née en retard n'a jamais donné à la
    commerciale la chance de la faire à l'heure ; la compter comme un
    manquement accuse quelqu'un à tort.

    Ne vaut que pour les touches MATÉRIALISÉES par la cadence réactive —
    celles qui portent leur ancre `cadence_depart` (CKP2). Sur une ligne
    d'avant CKP2, tout le plan était créé d'un bloc à l'initialisation :
    `created_at` n'y dit rien de la naissance d'une touche en particulier, et
    s'en servir inventerait une excuse plutôt que de constater un fait.
    """
    due_at = getattr(etape, 'due_at', None)
    cree_le = getattr(etape, 'created_at', None)
    if due_at is None or cree_le is None:
        return False
    if getattr(etape, 'cadence_depart', None) is None:
        return False
    return cree_le > due_at


# ── CAD-B ── CAD20 ──────────────────────────────────────────────────────────

#: Garde-fou de boucle : au pire deux semaines de décalages en cascade.
_MAX_DECALAGES = 14


def _genre(canal):
    """Les deux seuls « genres » que la règle distingue : un APPEL ou un
    MESSAGE. `horaires.est_un_message` reste l'unique autorité (WhatsApp et
    e-mail sont des messages ; une visite, comme un canal inconnu, compte du
    côté APPEL — le plus prudent)."""
    return 'message' if horaires.est_un_message(canal) else 'appel'


def _genre_du_protocole(gabarit):
    """CAD20 × CAD32 — le genre que le PROTOCOLE prévoit pour ce barreau.

    Sur un lead « WhatsApp uniquement », un appel est RENDU en message
    (`GabaritAdapte`) : compter son genre sur le canal rendu ferait percuter
    les deux touches du même jour et en décalerait une, alors que la
    préférence du client ne change que le canal."""
    canal = (getattr(gabarit, 'canal_protocole', None)
             or getattr(gabarit, 'canal', None))
    return _genre(canal)


def _lendemain_joignable(echeance, company, canal):
    """Le même horaire, le lendemain, recalé sur la fenêtre du canal."""
    locale = echeance.astimezone(horaires.CASABLANCA)
    demain = datetime.datetime.combine(
        locale.date() + datetime.timedelta(days=1), locale.time(),
        tzinfo=horaires.CASABLANCA)
    return horaires.prochain_creneau_appel(demain, company, canal=canal)


def un_geste_par_jour(echeances, company):
    """CAD20 — applique « jamais plus d'un appel ET d'un message par jour ».

    La règle était ÉCRITE dans le référentiel des cadences
    (`apps/parametres/models_relance.py`) et exécutée NULLE PART : il
    suffisait de décaler un délai depuis Paramètres pour empiler trois appels
    le même jour sans qu'aucun garde-fou ne bronche. Le recalage sur les jours
    ouvrés y pousse d'ailleurs tout seul — un J+13 dominical et un J+14
    retombent tous deux sur le même lundi.

    Une touche en trop est décalée d'UN JOUR OUVRÉ (à la même heure, recalée
    sur la fenêtre de son canal), puis du suivant tant que la place est prise.
    Le nombre, l'ordre et le J+N du gabarit ne bougent pas.

    DEUX EXEMPTIONS, explicites :
      * les touches du JOUR MÊME (`delai_jours == 0`) — les trois gestes J0 du
        Protocole v3 (message d'identité, appel d'ouverture, appel 2) sont
        VOULUS ensemble ; ils occupent leur journée mais ne se décalent
        jamais ;
      * la touche `dimanche_ok` — c'est le seul rendez-vous dominical du
        protocole ; la décaler d'un jour ouvré la sortirait du dimanche.

    Rend une NOUVELLE liste ``[(gabarit, échéance), …]``, dans l'ordre reçu.
    """
    occupe = set()
    resultat = []
    for gabarit, echeance in echeances:
        canal = getattr(gabarit, 'canal', None) or 'appel'
        genre = _genre_du_protocole(gabarit)
        exemptee = (not (getattr(gabarit, 'delai_jours', 0) or 0)
                    or bool(getattr(gabarit, 'dimanche_ok', False)))
        if not exemptee:
            for _ in range(_MAX_DECALAGES):
                jour = echeance.astimezone(horaires.CASABLANCA).date()
                if (jour, genre) not in occupe:
                    break
                echeance = _lendemain_joignable(echeance, company, canal)
        occupe.add(
            (echeance.astimezone(horaires.CASABLANCA).date(), genre))
        resultat.append((gabarit, echeance))
    return resultat


# ── CAD-K ── CAD130 ─────────────────────────────────────────────────────────

#: CAD130 — l'écart MINIMAL entre un geste déclenché par un SIGNAL du client
#: (proposition rouverte, questionnaire complété) et les gestes qui
#: l'entourent : la dernière touche FAITE avant lui, la prochaine touche du
#: plan après lui. UN JOUR — le grain même de CAD20 (« un geste par jour ») :
#: un signal ne fait jamais revenir vers le client moins d'un jour après le
#: dernier geste (sinon il ne ferait que doubler l'échange qu'il vient
#: d'avoir), et la touche du plan qu'il remplace ne retombe jamais moins d'un
#: jour après lui.
SIGNAL_ECART_MIN = datetime.timedelta(days=1)


def echeances_signal(*, maintenant, derniere_faite, prochaine, jour_occupe,
                     creneau, lendemain, ecart_min=SIGNAL_ECART_MIN):
    """CAD130 — QUAND tombe la touche signal, et OÙ glisse la touche du plan.

    Module pur : les trois accès au monde sont INJECTÉS — ``creneau(dt)``
    rend le prochain instant joignable du canal de la touche signal
    (``horaires.prochain_creneau_appel``), ``lendemain(dt)`` le même horaire
    le jour joignable suivant, ``jour_occupe(date_locale)`` dit si ce jour
    porte déjà un geste du même genre que la touche signal (CAD20 : un appel
    ET un message par jour, jamais plus).

    ``derniere_faite`` : instant de la dernière touche FAITE, ou ``None`` ;
    ``prochaine`` : échéance de la prochaine touche du PLAN, ou ``None``.

    Les gardes, dans l'ordre :

      1. jamais moins de ``ecart_min`` après la dernière touche faite ;
      2. jamais hors fenêtre (``creneau``) — « la prochaine minute joignable » ;
      3. jamais un second geste du même genre le même jour (CAD20) : le jour
         pris, on passe au lendemain joignable ;
      4. la touche signal REMPLACE la prochaine touche du plan : si celle-ci
         tomberait avant, ou moins de ``ecart_min`` après, elle GLISSE à
         ``ecart_min`` après la touche signal — jamais EN AVANT (on ne tire
         pas une relance plus tôt), jamais doublée.

    Rend ``(echeance_signal, nouvelle_echeance_prochaine)`` — la seconde vaut
    ``None`` quand la touche du plan n'a pas à bouger (ou qu'il n'y en a pas).
    """
    depart = maintenant
    if derniere_faite is not None and derniere_faite + ecart_min > depart:
        depart = derniere_faite + ecart_min
    echeance = creneau(depart)
    for _ in range(_MAX_DECALAGES):
        if not jour_occupe(echeance.astimezone(horaires.CASABLANCA).date()):
            break
        echeance = lendemain(echeance)
    nouvelle = None
    if prochaine is not None and prochaine < echeance + ecart_min:
        nouvelle = echeance + ecart_min
    return echeance, nouvelle


def lendemain_joignable(echeance, company, canal):
    """CAD130 — le même horaire, le jour joignable suivant (public : c'est
    la brique ``lendemain`` que le service injecte dans
    ``echeances_signal``, la même que CAD20 utilise en interne)."""
    return _lendemain_joignable(echeance, company, canal)


# ── CAD-B ── CAD32 ──────────────────────────────────────────────────────────

#: La valeur de `crm.Lead.ContactPreference.WHATSAPP_ONLY`, reprise en
#: littéral : ce module de calcul ne dépend d'aucun modèle (même discipline
#: que `horaires.CANAUX_MESSAGE`).
PREFERENCE_WHATSAPP_ONLY = 'whatsapp_only'

#: Le canal dans lequel un barreau d'appel est RENDU pour un lead qui a
#: explicitement demandé WhatsApp. Valeur de `crm.RelanceEtape.Canal`.
CANAL_WHATSAPP = 'whatsapp'


class GabaritAdapte:
    """CAD32 — un barreau du protocole RENDU dans un autre canal.

    Le gabarit de la société n'est jamais muté : on l'enveloppe. Tout ce que
    le moteur lit (`ordre`, `libelle`, `delai_jours`, `delai_minutes`,
    `heure_cible`, `dimanche_ok`…) retombe sur l'original ; seuls le CANAL et
    la clé de gabarit de message changent.

    `canal_protocole` garde le canal d'ORIGINE : c'est lui que
    `un_geste_par_jour` (CAD20) regarde, pour que la règle « un appel ET un
    message par jour » continue de raisonner sur la FORME du protocole. Sans
    ça, un lead « WhatsApp uniquement » verrait ses touches du même jour se
    percuter et se décaler — alors que la tâche exige les MÊMES jours.
    """

    __slots__ = ('_gabarit', 'canal', 'template_cle', 'canal_protocole')

    def __init__(self, gabarit, canal, template_cle=''):
        self._gabarit = gabarit
        self.canal = canal
        self.canal_protocole = getattr(gabarit, 'canal', None)
        self.template_cle = template_cle

    def __getattr__(self, nom):
        return getattr(self._gabarit, nom)

    def __repr__(self):  # pragma: no cover — confort de débogage
        return (f'<GabaritAdapte ordre={getattr(self, "ordre", "?")} '
                f'{self.canal_protocole}→{self.canal}>')


def _prefere_whatsapp(lead):
    return (getattr(lead, 'contact_preference', '')
            == PREFERENCE_WHATSAPP_ONLY)


def adapter_canal_au_lead(gabarit, lead, *, dimanche_compris=True):
    """CAD32 — sur un lead « WhatsApp uniquement », un barreau d'APPEL naît
    en WhatsApp.

    « Ne m'appelez pas » est saisi par le client, une fois, explicitement — et
    la cadence ne le lisait nulle part : le prospect recevait quand même les
    six appels du protocole. Ce qui change est le CANAL, et lui seul : même
    nombre de touches, mêmes libellés, mêmes délais, mêmes jours.

    La clé de gabarit de message est RETIRÉE au passage. Les barreaux d'appel
    portent des SCRIPTS (« script d'appel d'ouverture », « message sur
    répondeur ») : des textes à DIRE, pas à envoyer. Les coller dans un
    WhatsApp serait pire que de n'envoyer rien — la commerciale écrit son
    message, exactement comme sur les barreaux d'appel qui n'ont déjà aucun
    gabarit. Poser des textes WhatsApp validés pour ces six moments est un
    travail de TEXTES (le catalogue des messages), pas de moteur.

    `dimanche_compris=False` laisse le rendez-vous dominical en appel (état de
    CAD32 avant la décision CAD33 du 21/09/2026).

    Rend le gabarit INCHANGÉ dans tous les autres cas.
    """
    if not _prefere_whatsapp(lead):
        return gabarit
    if horaires.est_un_message(getattr(gabarit, 'canal', None)):
        return gabarit
    if not dimanche_compris and getattr(gabarit, 'dimanche_ok', False):
        return gabarit
    return GabaritAdapte(gabarit, CANAL_WHATSAPP)


#: CADV87 (D-CADV-3) — le frein qui appelle la preuve plutôt que les garanties ;
#: seuls des textes déjà validés (MRY12), aucune clé de message nouvelle.
TEMPLATE_GARANTIES = 'j6_garanties'
TEMPLATE_PREUVE = 'j4_preuve'
FREINS_VERS_PREUVE = frozenset({'confiance', 'compare'})


def adapter_template_au_frein(gabarit, lead, *, preuve_eligible):
    """CADV87 — le WhatsApp J10 après devis suit ``Lead.frein_principal`` : un
    client qui doute ou compare lit un chantier comparable (``j4_preuve``) s'il
    en existe un à montrer, les autres gardent les garanties.

    Le gabarit de la société n'est jamais muté (patron CAD32). Une clé
    personnalisée n'est jamais remplacée : seule ``j6_garanties`` se lit ici.
    ``preuve_eligible`` : appelable, lu en dernier (une requête, si le frein la
    demande)."""
    if (getattr(gabarit, 'template_cle', '') != TEMPLATE_GARANTIES
            or getattr(lead, 'frein_principal', None) not in FREINS_VERS_PREUVE
            or not preuve_eligible()):
        return gabarit
    return GabaritAdapte(gabarit, gabarit.canal, template_cle=TEMPLATE_PREUVE)


# ── CAD-B ── CAD34 ──────────────────────────────────────────────────────────

#: Valeur de `crm.RelanceEtape.Canal.APPEL`.
CANAL_APPEL = 'appel'

#: Préfixe international d'une ligne FIXE marocaine. `_MA_LOCAL_RE`
#: (`apps/ventes/utils/phone.py`) accepte le 5 comme le 6 et le 7 —
#: « fixe (5) ou mobile (6, 7) » — donc un fixe passe toutes les gardes et la
#: cadence démarrait par un WhatsApp qui n'arrivera jamais.
PREFIXE_FIXE_MA = '2125'

#: Ce que l'écran doit dire d'un fixe : on ne BLOQUE pas wa.me (WhatsApp
#: Business accepte un fixe), on prévient et on démarre par un appel.
MOTIF_FIXE = 'fixe — WhatsApp improbable, vérifier'
MOTIF_SANS_NUMERO = 'aucun numéro exploitable'


def numero_joignable(lead):
    """CAD34 — le premier numéro EXPLOITABLE de la fiche, ou ``''``.

    `lead.whatsapp or lead.telephone` ne se repliait sur le téléphone que si
    le champ WhatsApp était VIDE — jamais s'il était INUTILISABLE. Une fiche
    dont le champ WhatsApp porte une saisie bancale et dont le téléphone,
    lui, est bon perdait donc sa cadence pour rien."""
    from apps.ventes.utils.whatsapp import build_wa_url

    for brut in (getattr(lead, 'whatsapp', '') or '',
                 getattr(lead, 'telephone', '') or ''):
        if brut and build_wa_url(brut, '') is not None:
            return brut
    return ''


def _chiffres(brut):
    """Les chiffres d'un numéro, normalisés marocain quand c'est possible —
    de quoi comparer deux graphies du MÊME numéro."""
    import re

    from apps.ventes.utils.phone import normalize_ma_phone

    return normalize_ma_phone(brut) or re.sub(r'\D', '', str(brut or ''))


def whatsapp_declare(lead):
    """CIQ505 — un numéro saisi dans ``whatsapp``, exploitable et DIFFÉRENT
    du téléphone, vaut DÉCLARATION : le client (ou la commerciale) a dit
    « c'est mon WhatsApp », l'heuristique du fixe ne la contredit pas.

    Même lecture que QJR584 (``LeadViewSet.perform_update``) : un WhatsApp
    qui n'est que la COPIE du téléphone n'est pas une déclaration."""
    from apps.ventes.utils.whatsapp import build_wa_url

    brut = (getattr(lead, 'whatsapp', '') or '').strip()
    if not brut or build_wa_url(brut, '') is None:
        return False
    telephone = (getattr(lead, 'telephone', '') or '').strip()
    if not telephone:
        return True
    return _chiffres(brut) != _chiffres(telephone)


def whatsapp_improbable(lead):
    """CAD34 — ``(improbable, motif)`` pour le numéro de CETTE fiche.

    Deux cas, deux phrases : aucun numéro exploitable du tout, ou un FIXE
    marocain (WhatsApp Business l'accepte, un particulier presque jamais).
    Dans les deux cas on ne bloque RIEN : on démarre par un appel et l'écran
    dit pourquoi.

    CIQ505 — un ``whatsapp`` DÉCLARÉ (distinct du téléphone) n'est jamais
    jugé improbable : l'heuristique du fixe ne vaut que pour le repli sur le
    téléphone, ou pour un ``whatsapp`` simple copie du téléphone."""
    from apps.ventes.utils.phone import normalize_ma_phone

    brut = numero_joignable(lead)
    if not brut:
        return True, MOTIF_SANS_NUMERO
    if whatsapp_declare(lead):
        return False, ''
    normalise = normalize_ma_phone(brut)
    if normalise and normalise.startswith(PREFIXE_FIXE_MA):
        return True, MOTIF_FIXE
    return False, ''


# ── CIQ505 — convention 8 : un fixe reçoit un E-MAIL, sinon un APPEL ────────

#: Valeur de `crm.RelanceEtape.Canal.EMAIL`.
CANAL_EMAIL = 'email'

#: Les deux causes servies par ``canal_adapte`` (contrat CIQ10,
#: ``relance_etape_v2.json``) — des phrases d'écran, jamais un comportement
#: caché.
CAUSE_FIXE_EMAIL = ('Numéro fixe : étape envoyée par e-mail '
                    '(texte prêt, PDF à joindre).')
CAUSE_FIXE_APPEL = ('Numéro fixe sans e-mail : appel — le texte du message '
                    'sert de fil de conversation.')


def _langue_francaise(lead, langue):
    """La langue de relance du lead est-elle le français ? ``langue`` donnée
    (déjà résolue par l'appelant) sinon résolue ici, paresseusement."""
    if langue is None:
        from .cadence_messages import langue_relance_du_lead
        langue = langue_relance_du_lead(lead)
    return (langue or 'fr') == 'fr'


def conversion_numero(lead, template_cle, *, langue=None):
    """CIQ505 — la FONCTION PURE de la conversion d'une touche WhatsApp sur
    un numéro fixe : ``(canal, cause)``, ou ``None`` quand rien ne change.

    Le moteur (``adapter_canal_au_numero``) et l'écran (``canal_adapte``)
    lisent CETTE fonction — jamais deux règles parallèles.

    (1) Fixe + ``Lead.email`` + langue de relance française + une FORME
    e-mail pour la clé du gabarit (``forme_email``, CIQ502) ⇒ ``email``.
    (2) Sinon ⇒ ``appel`` : la clé est CONSERVÉE, son texte sert de fil de
    conversation. La préférence « WhatsApp uniquement » gagne toujours, et
    sans aucun numéro on ne convertit rien (la garde de cadence refuse)."""
    if _prefere_whatsapp(lead):
        return None
    if not numero_joignable(lead):
        return None
    improbable, _motif = whatsapp_improbable(lead)
    if not improbable:
        return None
    if (template_cle and (getattr(lead, 'email', '') or '').strip()):
        from apps.parametres.models_messages import forme_email
        if forme_email(template_cle) and _langue_francaise(lead, langue):
            return CANAL_EMAIL, CAUSE_FIXE_EMAIL
    return CANAL_APPEL, CAUSE_FIXE_APPEL


def adapter_canal_au_numero(gabarit, lead, *, langue=None):
    """CAD34 — symétrique EXACT de CAD32 : sans WhatsApp joignable, un
    barreau de message naît en APPEL ou, CIQ505 (convention 8, 03/10/2026),
    en E-MAIL quand une adresse existe.

    La touche 1 du protocole est un WhatsApp : sur un lead arrivé par
    téléphone, la garde disait « cadence à lancer à la main » et rien ne
    proposait une composition « appel d'abord ». Le nombre de touches, les
    libellés et les jours restent ceux du protocole — seul le canal change.
    CIQ505 : la clé de gabarit est CONSERVÉE (le texte d'un appel sert de fil
    de conversation ; celui d'un e-mail est sa forme e-mail) — la règle est
    ``conversion_numero``, partagée avec l'écran.

    L'E-MAIL d'origine n'est jamais converti : il ne dépend d'aucun numéro.

    La PRÉFÉRENCE du client gagne toujours : sur un lead
    « WhatsApp uniquement », on ne rebascule rien en appel — un numéro
    WhatsApp manquant est alors un problème de FICHE, que l'écran doit
    nommer, pas quelque chose que le moteur contourne en silence.
    """
    canal = getattr(gabarit, 'canal', None)
    if canal != CANAL_WHATSAPP:
        return gabarit
    # AUCUN numéro : rien n'est joignable, ni message ni appel. La garde
    # `_garde_cadence_contact` refuse déjà la cadence en nommant les
    # champs à remplir ; convertir des touches ne rendrait pas la fiche plus
    # joignable et déplacerait des heures pour rien (`conversion_numero`
    # rend alors ``None``, comme pour la préférence « WhatsApp uniquement »).
    cle = getattr(gabarit, 'template_cle', '') or ''
    conversion = conversion_numero(lead, cle, langue=langue)
    if conversion is None:
        return gabarit
    return GabaritAdapte(gabarit, conversion[0], template_cle=cle)


def instant_utc(quand):
    """Instant d'une saisie humaine, ramené en UTC (naïf = UTC, comme partout
    ailleurs). Renvoie ``(instant, trop_ancien)`` :

    * ``(UTC, False)`` — cas normal ;
    * ``(None, True)`` — non représentable côté passé (an 1 + décalage) : un
      PASSÉ, que l'appelant refuse comme tel ;
    * ``(None, False)`` — non représentable côté futur (an 9999 + décalage).

    api-fuzz 24/10 — un décalage ``-17:25`` (valide en RFC 3339, hors plage
    ±15:59 de Postgres) passait tel quel jusqu'à la base : 500. Le calcul en
    heure de Casablanca (le contrôle « pas dans le passé ») doit lui aussi
    tenir, d'où sa vérification ici."""
    if timezone.is_naive(quand):
        quand = quand.replace(tzinfo=datetime.timezone.utc)
    try:
        en_utc = quand.astimezone(datetime.timezone.utc)
        en_utc.astimezone(horaires.CASABLANCA)
    except OverflowError:
        return None, quand.year < 5000
    return en_utc, False


# ── SS17 ── « Reporter » : la suite du plan ne tombe jamais hors des heures ──

def _jour_libre(etape, echeance, ancienne, occupe, company):
    """L5S-221 — ``echeance`` décalée au jour ouvré suivant tant que son jour
    porte déjà une étape du même genre (appel ou message) qui tombait un
    AUTRE jour avant le report : deux gestes voulus le même jour y restent.
    Inscrit la place prise dans ``occupe`` (``{(jour, genre): jour d'avant}``)."""
    canal = etape.canal or 'appel'
    avant = ancienne.astimezone(horaires.CASABLANCA).date()
    for _ in range(_MAX_DECALAGES):
        place = (echeance.astimezone(horaires.CASABLANCA).date(), _genre(canal))
        if occupe.setdefault(place, avant) == avant:
            break
        echeance = _lendemain_joignable(echeance, company, canal)
    return echeance


def recaler_suivantes(suivantes, *, delta, nouveau, company, canal='appel'):
    """EX-71 — ``[(étape, échéance), …]`` des étapes qui suivent une touche
    reportée à ``nouveau`` (glissée de ``delta``), sans rien écrire.

    Chaque échéance glisse de ``delta`` puis est recalée dans les heures de
    travail de son canal (``horaires.prochain_creneau_appel``). Celle à qui
    le PROTOCOLE ouvre le dimanche, et qui y est, reste un dimanche : le plus
    proche de la date décalée (CAD23) ; de même pour le samedi. Aucune ne
    passe avant la touche reportée, ni avant celle qui la précédait EN DATE
    avant le report (jamais le rang). Seule exception : une étape de week-end
    datée AVANT la touche reportée saute d'une semaine pour ne pas la
    précéder ; celles qui venaient APRÈS la touche reportée ne l'attendent pas.

    L5S-221 — CAD20 vaut aussi ici : deux étapes du même genre venues de jours
    différents ne se posent pas le même jour (``_jour_libre``), la touche
    reportée (``canal``) comprise. Une étape de week-end garde son jour.
    """
    from .controle_suivi import etape_datee_avant

    etapes = sorted(suivantes, key=lambda e: (e.due_at, e.ordre))
    if not etapes:
        return []
    ancien = nouveau - delta
    droits = _droits_du_week_end(company, etapes[0].cadence)
    # Deux chaînes : celles datées avant la touche reportée, et les autres.
    avant = apres = nouveau
    occupe = {(nouveau.astimezone(horaires.CASABLANCA).date(), _genre(canal)):
              ancien.astimezone(horaires.CASABLANCA).date()}
    resultat = []
    with horaires.cache_local():
        for etape in etapes:
            devancait = etape_datee_avant(etape, ancien)
            echeance, week_end = _echeance_recalee(
                etape, delta, company, avant if devancait else apres,
                droits.get(_repere_du_barreau(etape), (False, False)))
            if not week_end:
                echeance = _jour_libre(
                    etape, echeance, etape.due_at, occupe, company)
            if devancait:
                avant = echeance
                if not week_end:
                    apres = max(apres, echeance)
            else:
                apres = echeance
            resultat.append((etape, echeance))
    return resultat


def _repere_du_barreau(etape):
    """``(cadence, clé ou ordre)`` du barreau qui décrit ``etape``. Un geste
    du moteur (clé) est décrit dans SA cadence (« Visite », « Après l'appel »),
    pas dans celle du plan qui le porte."""
    from .cadence_config import CADENCE_DE_LA_CLE

    if etape.cle:
        return (CADENCE_DE_LA_CLE.get(etape.cle, etape.cadence), etape.cle)
    return (etape.cadence, etape.ordre)


def _droits_du_week_end(company, cadence):
    """``{(cadence, clé ou ordre): (dimanche_ok, samedi_ok)}`` de ce que le
    protocole de ``company`` dit des étapes de ``cadence`` et des gestes du
    moteur. Une cadence sans barreau est lue comme son défaut.
    LECTURE PURE, une requête."""
    from apps.parametres.models_relance import (
        CADENCES_DEFAUT, CADENCES_MOTEUR, CadenceRelanceEtape)

    cadences = (cadence, *CADENCES_MOTEUR)
    lignes = list(CadenceRelanceEtape.objects.filter(
        company=company, cadence__in=cadences,
    ).values('cadence', 'cle', 'ordre', 'dimanche_ok', 'samedi_ok'))
    droits = {}
    for nom in cadences:
        for ligne in ([x for x in lignes if x['cadence'] == nom]
                      or CADENCES_DEFAUT.get(nom, [])):
            droits[(nom, ligne.get('cle') or ligne['ordre'])] = (
                bool(ligne.get('dimanche_ok')), bool(ligne.get('samedi_ok')))
    return droits


def _samedi_le_plus_proche(vise, heure, plancher):
    """Le samedi le plus proche de ``vise``, à ``heure``, jamais avant
    ``plancher`` (CAD23 ne dit que le dimanche)."""
    ecart = (5 - vise.weekday() + 3) % 7 - 3
    samedi = datetime.datetime.combine(
        vise.date() + datetime.timedelta(days=ecart), heure,
        tzinfo=horaires.CASABLANCA)
    while samedi < plancher:
        samedi += datetime.timedelta(days=7)
    return samedi


def _echeance_recalee(etape, delta, company, plancher, droits):
    """``(échéance, gardée le week-end ?)`` d'UNE étape suivante, jamais
    avant ``plancher``."""
    canal = etape.canal or 'appel'
    prevue = etape.due_at.astimezone(horaires.CASABLANCA)
    vise = (etape.due_at + delta).astimezone(horaires.CASABLANCA)
    dimanche = droits[0] and prevue.weekday() == 6
    samedi = droits[1] and prevue.weekday() == 5
    if (dimanche or samedi) and horaires.fenetre_du_jour(
            prevue.date(), company, canal=canal) is not None:
        dimanche = samedi = False  # jour ouvert à tous : une touche ordinaire
    if dimanche:
        vise = horaires.dimanche_le_plus_proche(
            datetime.datetime.combine(
                vise.date(), prevue.time(), tzinfo=horaires.CASABLANCA),
            prevue.time(), plancher=plancher)
    elif samedi:
        vise = _samedi_le_plus_proche(vise, prevue.time(), plancher)
    else:
        vise = max(vise, plancher)
    quand = horaires.prochain_creneau_appel(
        vise, company, canal=canal, dimanche=dimanche, samedi=samedi)
    # Le dimanche en Ramadan peut REMONTER l'heure dans sa fenêtre courte :
    # jamais sous la touche qui précède.
    return max(quand, plancher), dimanche or samedi
