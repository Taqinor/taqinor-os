import { ancre } from './ancres'
import { useIsAdmin } from '../../hooks/useHasPermission'
import { useEffect, useState } from 'react'
import { Plus, Trash2, Send, CheckCircle2, XCircle } from 'lucide-react'
import notificationsApi from '../../api/notificationsApi'
import {
  Badge, Button, Card, CardContent, IconButton, Input, Label, Spinner, Switch, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem, toast,
} from '../../ui'
import { estFerieFixeMa } from '../../lib/feriesMaroc'
import toutesLesPages from './toutesLesPages'
import Chiffres from '../../features/notifications/admin/Chiffres'
import AnnoncesPanel from '../../features/notifications/admin/Annonces'
import CibleRegle from '../../features/notifications/admin/CibleRegle'
import { CIBLE_PAR_DEFAUT, NIVEAUX, corpsDeRegle } from '../../features/notifications/admin/cibles'
