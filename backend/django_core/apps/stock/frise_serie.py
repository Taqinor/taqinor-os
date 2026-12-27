"""La vie d'un numéro de série (ASTK294) : reçu, promis, échangé, chargé, posé, rendu.

Lecture seule, aucune table d'état en plus : la frise se relit dans la
réception, les gestes (numéros gardés par ligne), les échanges, les relevés de
pose, le registre du dépôt et le parc. Une requête par source, quel que soit le
nombre d'étapes."""
from django.db.models import Q
from django.utils import timezone

from apps.installations import selectors_series_relevees as chantiers
from apps.installations.nom_client import nom_personne
from apps.installations.selectors_rangement import rangements_du_depot
from core.permissions import _user_has_or_legacy

from .droits_magasin import est_son_chantier, gere_le_magasin
from .lieux import est_camionnette
from .models import EchangeNumero, LigneGeste, LigneReceptionFournisseur, Produit, ReceptionFournisseur
from .profil_article import poser_noms_courts
from .services_gestes import nom_du_chantier

PARTIE_MINIMALE = 3
ETATS = ('libre', 'promis', 'charge', 'pose', 'sorti', 'retourne')
ETAPES = ('recu', 'enregistre', 'promis', 'charge', 'rendu', 'pose', 'sorti', 'annule', 'retourne', 'echange')
_DU_REGISTRE = {'en_stock': 'libre', 'reserve': 'promis', 'sorti': 'sorti', 'pose': 'pose', 'retourne': 'retourne'}


def frise(company, numero, produit_id=None, user=None):
    """La réponse de ``GET series/frise/`` (forme : ``frise_serie.json``)."""
    numero = (numero or '').strip()
    servi = {'numero': numero, 'trouves': 0, 'appareils': [], 'appareil': None}
    if len(numero) < PARTIE_MINIMALE:
        return servi
    traces = _traces(company, numero)
    trouves = _retenus(traces, numero, produit_id)
    articles = {p.pk: p for p in Produit.objects.filter(company=company, pk__in={pk for pk, _n in trouves})}
    servi['appareils'] = [_appareil(articles[pk], n) for pk, n in sorted(trouves, key=lambda t: (t[1], t[0]))
                          if pk in articles]
    servi['trouves'] = len(servi['appareils'])
    if servi['trouves'] == 1:
        seul = servi['appareils'][0]
        cle = (seul['produit_id'], seul['numero_serie'])
        servi['appareil'] = {**seul, **_vie(company, articles[cle[0]], cle, traces, _regard(user))}
    return poser_noms_courts(company.pk, servi)


def _regard(user):
    """``(fournisseur montré ?, chantier montré)`` : hors magasin et achats, pas de
    fournisseur ; hors magasin, pas les chantiers des autres. Forme inchangée,
    valeur nulle."""
    if user is None or gere_le_magasin(user):
        return True, lambda chantier: chantier
    achete = any(_user_has_or_legacy(user, code) for code in ('achats_commander', 'achats_receptionner'))
    connus = {}

    def montre(chantier):
        if chantier is not None and chantier.pk not in connus:
            connus[chantier.pk] = est_son_chantier(user, chantier)
        return chantier if chantier is not None and connus[chantier.pk] else None
    return achete, montre


def _appareil(produit, numero):
    return {'numero_serie': numero, 'produit_id': produit.pk, 'nom': produit.nom, 'sku': produit.sku}


def _traces(company, fragment):
    """``{source: [((article, numéro), objet)]}`` de tout ce qui contient ``fragment``."""
    partie = fragment.casefold()

    def numeros_de(ligne):
        return [n for n in ligne.numeros_serie or [] if isinstance(n, str) and partie in n.casefold()]

    receptions = LigneReceptionFournisseur.objects.filter(
        reception__company=company, numeros_serie__icontains=fragment,
        reception__statut__in=[ReceptionFournisseur.Statut.CONFIRME, ReceptionFournisseur.Statut.ANNULE],
    ).select_related('reception__bon_commande__fournisseur', 'reception__recu_par', 'reception__created_by')
    gestes = LigneGeste.objects.filter(geste__company=company, numeros_serie__icontains=fragment).select_related(
        'geste__installation__client', 'geste__created_by', 'geste__destination', 'geste__annulation_de')
    echanges = EchangeNumero.objects.filter(
        Q(numero_pris__icontains=fragment) | Q(numero_rendu__icontains=fragment), company=company,
    ).select_related('installation__client', 'par')
    return {
        'echange': [((e.produit_id, n), e) for e in echanges
                    for n in (e.numero_pris, e.numero_rendu) if partie in n.casefold()],
        'reception': [((li.produit_id, n), li) for li in receptions.order_by('pk') for n in numeros_de(li)],
        'geste': [((li.produit_id, n), li) for li in gestes.order_by('pk') for n in numeros_de(li)],
        'releve': [((r.produit_id, r.numero_serie), r) for r in chantiers.releves_du_numero(company, fragment)],
        'registre': [((s.produit_id, s.numero_serie), s) for s in chantiers.registre_du_numero(company, fragment)],
        'parc': [((e.produit_id, e.numero_serie), e) for e in chantiers.parc_du_numero(company, fragment)],
    }


def _retenus(traces, numero, produit_id):
    """Le numéro exact d'abord ; à défaut, ceux qui contiennent ce qui est tapé."""
    cles = {cle for lignes in traces.values() for cle, _o in lignes if cle[0]}
    if produit_id:
        cles = {cle for cle in cles if cle[0] == produit_id}
    exacts = {cle for cle in cles if cle[1].casefold() == numero.casefold()}
    return exacts or cles


def _etape(etape, instant, etat, par=None, chantier=None, lieu=None, reception=None, jour=None, echange=None):
    jour = jour or timezone.localdate(instant)
    return {'etape': etape, 'date': jour, 'instant': instant, 'etat': etat, 'par': nom_personne(par),
            'chantier': chantier, 'lieu': lieu, 'reception': reception, 'echange': echange}


def _vie(company, produit, cle, traces, regard):
    fournisseur, montre = regard
    de = {source: [o for c, o in lignes if c == cle] for source, lignes in traces.items()}
    registre = de['registre'][0] if de['registre'] else None
    etapes = [_reception(li) for li in de['reception']]
    mouvements = [_geste(li.geste) for li in de['geste']] + _poses(de['releve'], de['parc'])
    # Une ligne du registre écrite PAR un geste (numéro inconnu jusque-là) n'est pas une étape de plus.
    if registre is not None and not etapes and not any(m['instant'] <= registre.date_creation for m in mouvements):
        etapes.append(_etape('enregistre', registre.date_creation, 'libre', registre.created_by))
    etapes = sorted(etapes + mouvements, key=_rang)
    etat, derniere = _etat(registre, etapes, mouvements)
    if derniere is None or (etat in ('promis', 'sorti', 'retourne') and derniere['etape'] != etat):
        derniere = _du_registre(registre, etat)
        if not _dit_par_un_echange(de['echange'], cle[1], registre, etat):
            etapes.append(derniere)
    # La trace des échanges se raconte à part : elle ne change rien à l'état servi.
    etapes = sorted(etapes + [_echange(e, cle[1]) for e in de['echange']], key=_rang)
    chantier = (registre.installation if registre else derniere['chantier']) if etat in (
        'promis', 'charge', 'pose', 'sorti') else None
    return {
        'etat': etat, 'lieu': _lieu(company, produit, etat, registre, derniere),
        'chantier': _chantier(montre(chantier)), 'depuis': derniere['date'].isoformat(),
        'jours_depuis_la_pose': (timezone.localdate() - derniere['date']).days if etat == 'pose' else None,
        'reception_connue': bool(de['reception']), 'garantie_mois': produit.garantie_mois,
        'photo_etiquette': _photo_etiquette(de['releve'], montre),
        'attendus': _attendus(company, cle, montre) if etat == 'libre' else [],
        'frise': [_servie(e, fournisseur, montre) for e in etapes],
    }


def _photo_etiquette(releves, montre):
    """La dernière photo de l'étiquette, parmi les relevés d'un chantier montré."""
    for releve in reversed(releves):
        if releve.plaque_attachment_id and montre(releve.intervention.installation):
            return {'url': chantiers.adresse_plaque(releve)}
    return None


def _etat(registre, etapes, mouvements):
    """Le registre fait foi quand il connaît le numéro : une seule vérité. Rend
    ``(état, étape qui l'a donné)`` ; None quand aucune étape ne le raconte."""
    bouge = max(mouvements, key=_rang, default=None)
    if registre is None:
        if bouge:
            return bouge['etat'], bouge
        annulee = etapes[-1]['reception'] is not None and etapes[-1]['etat'] == 'retourne'
        return ('retourne' if annulee else 'libre'), etapes[-1]
    etat = _DU_REGISTRE[registre.statut]
    if registre.statut in ('en_stock', 'reserve') and est_camionnette(registre.emplacement):
        etat = 'charge'
    du_meme = [m for m in mouvements if m['etat'] == etat and (
        etat not in ('charge', 'pose') or getattr(m['chantier'], 'pk', None) == registre.installation_id)]
    derniere = max(du_meme, key=_rang, default=None)
    if derniere is None and etat == 'libre':
        derniere = bouge or etapes[-1]
    return etat, derniere


def _du_registre(registre, etat):
    """L'étape que seul le registre connaît, à la date où il a été écrit."""
    return _etape(etat, registre.date_modification, etat,
                  chantier=None if etat == 'retourne' else registre.installation,
                  lieu=registre.emplacement if etat == 'charge' else None)


def _echange(echange, numero):
    """L'échange vu de ``numero`` : pris par le chantier, ou rendu libre."""
    pris = echange.numero_pris == numero
    return _etape('echange', echange.created_at, 'promis' if pris else 'libre', echange.par,
                  chantier=echange.installation,
                  echange={'pris': pris, 'numero': echange.numero_rendu if pris else echange.numero_pris})


def _dit_par_un_echange(echanges, numero, registre, etat):
    """La promesse écrite au registre PAR un échange n'est pas une étape de plus."""
    return etat == 'promis' and any(
        e.numero_pris == numero and e.installation_id == registre.installation_id
        and e.created_at >= registre.date_modification for e in echanges)


def _rang(etape):
    return etape['date'], etape['instant']


def _reception(ligne):
    reception = ligne.reception
    annulee = reception.statut == ReceptionFournisseur.Statut.ANNULE
    return _etape(
        'recu', reception.date_creation, 'retourne' if annulee else 'libre',
        reception.recu_par or reception.created_by, jour=reception.date_reception,
        reception={'id': reception.pk, 'reference': reception.reference,
                   'fournisseur_nom': reception.bon_commande.fournisseur.nom,
                   'autres': max(len(ligne.numeros_serie) - 1, 0)})


def _geste(geste):
    annule = geste.annulation_de if geste.type == geste.Type.ANNULATION else None
    a_bord = geste.type == geste.Type.CHARGEMENT or (annule is not None and annule.type == geste.Type.RETOUR)
    etape = 'annule' if annule else {'chargement': 'charge'}.get(geste.type, 'rendu')
    return _etape(etape, geste.created_at, 'charge' if a_bord else 'libre', geste.created_by,
                  chantier=geste.installation, lieu=geste.destination)


def _poses(releves, parc):
    """Une pose par chantier : le relevé sur place, à défaut l'équipement du parc."""
    poses = {}
    for releve in releves:
        chantier = releve.intervention.installation
        poses.setdefault(chantier.pk, _etape('pose', releve.date_creation, 'pose', releve.created_by, chantier))
    for equipement in parc:
        if equipement.installation_id:
            poses.setdefault(equipement.installation_id, _etape(
                'pose', equipement.date_creation, 'pose', equipement.created_by, equipement.installation,
                jour=equipement.date_pose))
        elif equipement.client_vente_id:
            poses.setdefault('vente', _etape(
                'sorti', equipement.date_creation, 'sorti', equipement.created_by, jour=equipement.date_pose))
    return list(poses.values())


def _lieu(company, produit, etat, registre, derniere):
    """Où est l'appareil ; rien quand il a quitté la société."""
    if etat not in ('libre', 'promis', 'charge'):
        return None
    lieu = (registre and registre.emplacement) or derniere['lieu']
    if lieu is None:
        return None
    casier = None
    if etat != 'charge':
        casier = registre.bin.code if registre and registre.bin else rangements_du_depot(company).get(produit.pk)
    return {'id': lieu.pk, 'nom': lieu.nom, 'casier': casier}


def _attendus(company, cle, montre):
    return [{'chantier': _chantier(s.installation), 'numero_serie': s.numero_serie,
             'date_prevue': _jour(s.installation.date_pose_prevue)}
            for s in chantiers.numeros_promis(company, cle[0])
            if s.numero_serie != cle[1] and not est_camionnette(s.emplacement) and montre(s.installation)]


def _jour(date):
    return date.isoformat() if date else None


def _chantier(installation):
    if installation is None:
        return None
    return {'id': installation.pk, 'reference': installation.reference, 'nom': nom_du_chantier(installation),
            'ville': installation.site_ville or None, 'date_prevue': _jour(installation.date_pose_prevue)}


def _servie(etape, fournisseur, montre):
    lieu, reception = etape['lieu'], etape['reception']
    if reception and not fournisseur:
        reception = {**reception, 'fournisseur_nom': None}
    return {'etape': etape['etape'], 'date': _jour(etape['date']), 'par': etape['par'],
            'chantier': _chantier(montre(etape['chantier'])),
            'lieu': {'id': lieu.pk, 'nom': lieu.nom} if lieu else None, 'reception': reception,
            'echange': etape['echange']}
