"""Ventes L5 (V-F-01, V-E-16) — la page « À faire » : quatre groupes servis en UN
appel (factures en retard, devis acceptés à facturer, chantiers terminés à facturer,
devis envoyés sans suite prévue). Lecture seule : aucun statut touché, aucun prix d'achat ni marge."""
from datetime import timedelta
from decimal import Decimal

from django.utils import timezone

from core.money import quantize_mad
from core.scoping import scope_queryset

from .activity import DEBUT_RAPPEL_PREPARE
from .selectors_cadence import _CHAMPS_PORTEE
from .vente_facturation import STATUTS_EMIS, plan_facturation, ventes_prechargees

#: Les groupes, dans l'ordre de la page ; ``?groupe=`` rend toutes les lignes de l'un.
GROUPES = ('factures_en_retard', 'devis_a_facturer', 'chantiers_a_facturer', 'devis_sans_suite')
#: Lignes servies par groupe ; ``count`` et ``total`` portent sur TOUT le groupe.
LIGNES_MAX = 20
#: Un devis relancé depuis moins de N jours a sa suite : il quitte la page, puis y
#: revient sans réponse (même délai que « envoyés sans réponse » d'Action requise).
JOURS_APRES_RELANCE = 3
#: Notes posées par l'écran au chatter du devis : « Relance du devis X préparée par
#: WhatsApp. » puis « … envoyée par WhatsApp. » quand la personne le confirme.
DEBUT_RELANCE_DEVIS = 'Relance du devis '
MARQUE_PREPAREE = 'préparée'


def a_faire(user, *, today=None, groupe=None):
    """Les groupes de la page, bornés à la société de ``user`` et à sa portée.
    ``groupe`` : « Voir la liste » de ce groupe, toutes ses lignes sont servies. Sa
    liste est la page elle-même : même lecture, donc toujours le même compte."""
    today = today or timezone.localdate()
    factures = _factures_en_retard(user)
    chantiers = _chantiers_a_facturer(user)
    acceptes = _devis_a_facturer(user, {d.pk for d in chantiers})
    sans_suite = _devis_sans_suite(user, today)
    return {
        'date': today.isoformat(),
        'total': len(factures) + len(acceptes) + len(chantiers) + len(sans_suite),
        'factures_en_retard': _groupe(
            'factures_en_retard', factures, lambda f: f.montant_exigible, _lignes_factures, groupe),
        'devis_a_facturer': _groupe(
            'devis_a_facturer', acceptes, lambda d: d.reste_a_facturer, _lignes_acceptes, groupe),
        'chantiers_a_facturer': _groupe(
            'chantiers_a_facturer', chantiers, lambda d: d.reste_a_facturer, _lignes_chantiers, groupe),
        'devis_sans_suite': _groupe(
            'devis_sans_suite', sans_suite, lambda d: d.total_ttc, _lignes_sans_suite, groupe),
    }


def _groupe(cle, objets, montant, lignes, entier):
    return {
        'count': len(objets),
        'total': str(quantize_mad(sum((montant(o) for o in objets), Decimal('0')))),
        'lien': f'/ventes/a-faire?groupe={cle}',
        'lignes': lignes(objets if entier == cle else objets[:LIGNES_MAX]),
    }


def _jour(instant):
    return timezone.localtime(instant).date() if instant else None


def _iso(jour):
    return jour.isoformat() if jour else None


def _nom(personne):
    return f"{getattr(personne, 'prenom', None) or ''} {getattr(personne, 'nom', None) or ''}".strip()


def _dernieres_notes(modele, champ, ids, debut):
    """``{id: dernière note commençant par debut}`` en une requête."""
    notes = (modele.objects.filter(**{f'{champ}__in': ids}, kind=modele.Kind.NOTE, body__startswith=debut)
             .order_by('created_at', 'id'))
    return {getattr(n, champ): n for n in notes}


def _numero_bloque(telephone):
    from .utils.phone import normalize_phone_e164
    return None if normalize_phone_e164(telephone) else 'Numéro de téléphone invalide'


# ── Factures en retard ───────────────────────────────────────────────────────

def _factures_en_retard(user):
    """Factures RELANÇABLES dont l'échéance est passée, la plus en retard d'abord
    (contestées, soldées et exclues des relances : jamais ici)."""
    from apps.facturation.recouvrement import facture_relancable, factures_dues_qs
    rows = [f for f in factures_dues_qs(user) if f.jours_retard > 0 and facture_relancable(f)[0]]
    return sorted(rows, key=lambda f: (-f.jours_retard, f.pk))


def _personnes_opposees(factures):
    """Les factures dont la personne a demandé de ne plus être contactée : sa fiche client
    (``lecteur_des_clients_opposes``) ou le lead du devis. Trois requêtes en tout."""
    from apps.crm.portee_selectors import partager_oppositions

    from .models import Facture
    if not factures:
        return set()
    societe, lecteurs = factures[0].company_id, {}
    partager_oppositions((), lecteurs, societe=societe)
    par_lead = Facture.objects.filter(
        pk__in=[f.pk for f in factures], devis__lead__ne_plus_contacter=True).values_list('pk', flat=True)
    return set(par_lead) | {f.pk for f in factures if lecteurs[societe](f.client)}


def _lignes_factures(factures):
    from .models import FactureActivity
    rappels = _dernieres_notes(
        FactureActivity, 'facture_id', [f.pk for f in factures], DEBUT_RAPPEL_PREPARE)
    opposees = _personnes_opposees(factures)
    lignes = []
    for f in factures:
        relance = max((r.date for r in f.relances.all()), default=None)
        prepare = _jour(rappels[f.pk].created_at) if f.pk in rappels else None
        if prepare and relance and relance >= prepare:
            prepare = None  # confirmée envoyée depuis
        lignes.append({
            'id': f.pk, 'reference': f.reference or '', 'client_nom': _nom(f.client),
            'jours_retard': f.jours_retard,
            'montant_du': str(f.montant_exigible),
            'montant_paye': str(f.montant_paye),
            # Encore détenue, donc hors de ``montant_du`` ; la liste des factures la compte.
            'retenue_garantie': str(f.retenue_non_liberee) if f.retenue_non_liberee else None,
            'derniere_relance': _iso(relance),
            'message_prepare_le': _iso(prepare),
            'relance_bloquee': _numero_bloque(f.client.telephone if f.client_id else ''),
            # Décision du fondateur, 02/01/2027 : un paiement dû n'est pas de la prospection.
            'ne_plus_contacter': f.pk in opposees,
        })
    return lignes


# ── Devis ────────────────────────────────────────────────────────────────────

def _pour_la_page(qs, user):
    from .selectors import devis_avec_totaux
    return devis_avec_totaux(
        scope_queryset(qs, user, _CHAMPS_PORTEE).select_related('client', 'lead', 'signature')
        .prefetch_related('share_links'))


def _ligne_devis(d):
    return {'id': d.pk, 'reference': d.reference or '',
            'client_nom': _nom(d.client if d.client_id else d.lead), 'total_ttc': str(d.total_ttc)}


def _avec_reste(devis):
    """Pose ``reste_a_facturer`` (prix convenu moins le net ÉMIS), ``emis_net`` et
    ``en_brouillon`` : ``plan_facturation``, la lecture unique de la vente."""
    with ventes_prechargees(devis):
        for d in devis:
            plan = plan_facturation(d)
            d.emis_net, d.en_brouillon = plan['emis_net'], plan['brouillons']
            d.reste_a_facturer = plan['prix_convenu_ttc'] - plan['emis_net']
    return [d for d in devis if d.reste_a_facturer > 0]


def _ventes_facturables(company):
    """Les ventes en vigueur qu'une personne peut FACTURER : la version courante du devis.
    Une version acceptée puis remplacée reste « la vente » pour les comptes tant que la
    suivante n'est pas acceptée, mais « Facturer » la refuse (409) et la liste la cache."""
    from .selectors import devis_en_jeu, devis_signes_en_vigueur
    return devis_en_jeu(devis_signes_en_vigueur(company))


def _poser_revisions(devis):
    """Pose ``revision`` : la dernière version, pas encore acceptée, d'une vente en cours
    de révision ; ``None`` sinon. Une requête par version suivie, jamais par vente."""
    from .models import Devis
    for d in devis:
        d.revision = None
    suivants = {d: d.superseded_by_id for d in devis if d.superseded_by_id}
    vus = set()
    while suivants:
        vus |= set(suivants.values())
        lus = Devis.objects.only('reference', 'statut', 'superseded_by_id').in_bulk(set(suivants.values()))
        for d, pk in suivants.items():
            d.revision = lus.get(pk, d.revision)
        suivants = {d: d.revision.superseded_by_id for d in suivants
                    if d.revision and d.revision.superseded_by_id not in vus | {None}}


def _chantiers_a_facturer(user):
    """Ventes en vigueur dont le chantier est terminé et la facturation non finie, le
    chantier fini depuis le plus longtemps d'abord. Lesquelles : la lecture des
    Chantiers (``chantiers_termines_a_facturer``), jamais refaite ici. Une vente en cours
    de révision y RESTE (le matériel est posé, l'argent reste dû) : sa ligne porte
    ``revision``, l'écran n'y propose pas « Facturer »."""
    from apps.installations.selectors_a_facturer import chantiers_termines_a_facturer

    from .selectors import devis_signes_en_vigueur
    visibles = scope_queryset(devis_signes_en_vigueur(user.company), user, _CHAMPS_PORTEE)
    chantiers = {c['devis_id']: c for c in chantiers_termines_a_facturer(
        user.company, visibles.values('pk'), user)}
    if not chantiers:
        return []
    rows = _avec_reste(list(_pour_la_page(
        devis_signes_en_vigueur(user.company).filter(pk__in=chantiers), user)))
    _poser_revisions(rows)
    for d in rows:
        d.chantier_fini = chantiers[d.pk]
    return sorted(rows, key=lambda d: (
        d.chantier_fini['termine_le'] is None, d.chantier_fini['termine_le'] or d.pk, d.pk))


def _lignes_chantiers(devis):
    return [{
        'id': d.chantier_fini['installation_id'], 'reference': d.chantier_fini['reference'],
        'client_nom': _nom(d.client if d.client_id else d.lead),
        'devis_id': d.pk, 'devis_reference': d.reference or '',
        'statut_libelle': d.chantier_fini['statut_libelle'],
        'termine_le': _iso(d.chantier_fini['termine_le']),
        'tranches': d.chantier_fini['tranches'],
        'revision': d.revision and {
            'id': d.revision.pk, 'reference': d.revision.reference or '',
            'statut_libelle': d.revision.get_statut_display()},
        'reste_a_facturer': str(d.reste_a_facturer),
        'brouillon': str(d.en_brouillon) if d.en_brouillon > 0 else None,
    } for d in devis]


def _devis_a_facturer(user, deja_dits):
    """Ventes en vigueur dont RIEN n'est encore facturé, la plus ancienne acceptation
    d'abord. Facturé = les factures ÉMISES de la vente (directes, du bon de commande,
    part d'une consolidée), nettes des avoirs de correction. Un BROUILLON (l'acompte
    créé à l'acceptation) n'est pas facturé. ``deja_dits`` : les ventes au chantier
    terminé, montrées dans leur groupe ; une vente n'a qu'une ligne."""
    from django.db.models import Exists, OuterRef

    from .models import Facture
    # Une facture directe émise et sans avoir règle la question sans calcul.
    emises = Facture.objects.filter(
        devis=OuterRef('pk'), statut__in=STATUTS_EMIS, avoirs__isnull=True, montant_ttc__gt=0)
    candidats = list(_pour_la_page(
        _ventes_facturables(user.company).exclude(Exists(emises)).exclude(pk__in=deja_dits), user))
    rows = [d for d in _avec_reste(candidats) if d.emis_net <= 0]
    return sorted(rows, key=lambda d: (d.date_acceptation is None, d.date_acceptation or d.pk, d.pk))


def _lignes_acceptes(devis):
    from .serializers import DevisSerializer
    lecteur = DevisSerializer()
    return [{
        **_ligne_devis(d),
        'reste_a_facturer': str(d.reste_a_facturer),
        'brouillon': str(d.en_brouillon) if d.en_brouillon > 0 else None,
        'date_acceptation': _iso(d.date_acceptation),
        'signee_par_client': bool((lecteur.get_signature_info(d) or {}).get('signee_par_client')),
    } for d in devis]


def _devis_sans_suite(user, today):
    """Devis ENVOYÉS, en jeu, dont le lead n'a aucune touche À FAIRE dans la file
    du CRM, et que personne n'a relancés depuis ``JOURS_APRES_RELANCE`` jours."""
    from apps.crm.selectors import prochaine_touche_par_lead

    from .models import Devis, DevisActivity
    from .selectors import devis_en_jeu
    envoyes = scope_queryset(
        devis_en_jeu(Devis.objects.filter(company=user.company, statut=Devis.Statut.ENVOYE)),
        user, _CHAMPS_PORTEE)
    leads = dict(envoyes.values_list('pk', 'lead_id'))
    suivis = prochaine_touche_par_lead(user.company, {i for i in leads.values() if i})
    gardes = [pk for pk, lead_id in leads.items() if lead_id not in suivis]
    notes = _dernieres_notes(DevisActivity, 'devis_id', gardes, DEBUT_RELANCE_DEVIS)
    limite = today - timedelta(days=JOURS_APRES_RELANCE)
    gardes = [pk for pk in gardes if not (
        pk in notes and MARQUE_PREPAREE not in notes[pk].body and _jour(notes[pk].created_at) > limite)]
    rows = sorted(_pour_la_page(Devis.objects.filter(pk__in=gardes), user),
                  key=lambda d: (d.date_envoi is None, d.date_envoi or d.pk, d.pk))
    for d in rows:
        d.derniere_note_relance = notes.get(d.pk)
        d.relance_par = user
    return rows


def _relance_bloquee(devis, seuil_remise):
    """Pourquoi le serveur refuserait de préparer ce WhatsApp (``whatsapp-preview``),
    avec ses propres règles ; ``None`` s'il l'accepte."""
    from apps.crm.selectors import peut_contacter

    from .domain.tarification import RemiseNonApprouvee, exiger_approbation_remise
    from .utils.whatsapp import devis_recipient_phone
    lead = devis.lead if devis.lead_id else None
    if not peut_contacter(devis):
        return 'Ne plus contacter'
    if lead is not None and (lead.perdu or lead.is_archived):
        return 'Lead perdu ou archivé'
    if seuil_remise is not None:
        try:
            exiger_approbation_remise(devis, devis.relance_par, enregistrer=False)
        except RemiseNonApprouvee:
            return "Remise à faire approuver avant l'envoi"
    return _numero_bloque(devis_recipient_phone(devis))


def _parties_lues(lien):
    """Les parties de la proposition où le client s'est arrêté, la plus lue d'abord
    (« accueil » n'en est pas une : toute ouverture y passe)."""
    from .public.lecture_views import ENGAGEMENT_SECTION_LABELS
    lues = {cle: v['seconds'] for cle, v in (lien.engagement_summary if lien else {}).items()
            if v['seconds'] > 0 and cle != 'hero' and cle in ENGAGEMENT_SECTION_LABELS}
    return [ENGAGEMENT_SECTION_LABELS[cle] for cle in sorted(lues, key=lambda c: (-lues[c], c))]


def _lignes_sans_suite(devis):
    from .domain.tarification import seuil_approbation_remise
    from .serializers import DevisSerializer
    lecteur = DevisSerializer()
    seuil = seuil_approbation_remise(devis[0].company) if devis else None
    lignes = []
    for d in devis:
        lien, note = lecteur._active_share_link(d), d.derniere_note_relance
        le, preparee = (_jour(note.created_at), MARQUE_PREPAREE in note.body) if note else (None, False)
        lignes.append({
            **_ligne_devis(d),
            'date_envoi': _iso(_jour(d.date_envoi)),
            'date_validite': _iso(d.date_validite),
            'nombre_vues': lien.view_count if lien else 0,
            'derniere_vue': _iso(_jour(lien.last_viewed_at)) if lien else None,
            'parties_lues': _parties_lues(lien),
            'derniere_relance': None if preparee else _iso(le),
            'message_prepare_le': _iso(le) if preparee else None,
            'relance_bloquee': _relance_bloquee(d, seuil),
        })
    return lignes
