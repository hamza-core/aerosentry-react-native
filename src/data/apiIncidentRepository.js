import { guard, parseTime } from './apiErrors';
import { network } from './networkLayer';

// DATA - the real server for incidents.
// The server calls them ALERTS and has no drone yet:
//   New or Acknowledged  -> still active (stage "Person detected")
//   Closed -> Resolved, FalseAlarm -> False alarm, Escalated -> Escalated, ConfirmedAuthorized -> Resolved
// New alerts arrive by SignalR (alertLive); this repository only reads the list and sends the actions.
const stages = { FalseAlarm: 'falseAlarm', Escalated: 'escalated', Closed: 'resolved', ConfirmedAuthorized: 'resolved' };
const paths = {
  acknowledge: 'acknowledge', resolved: 'close', authorized: 'confirm-authorized', falseAlarm: 'mark-false-alarm',
  escalated: 'escalate', // admins only
};
const sentences = {
  acknowledge: 'acknowledged the alert',
  markfalsealarm: 'marked it as a false alarm',
  close: 'closed the incident',
  escalate: 'escalated it to the authorities',
  confirmauthorized: 'confirmed it is an authorized person',
};

const sentence = (a) =>
  `${a.byName} (${a.byRole}) ${sentences[a.action.toLowerCase()] ?? a.action}${a.note ? `: ${a.note}` : ''}`;

function toIncident(a, walls, actions) {
  const startedAt = parseTime(a.createdAtUtc);
  const cell = walls.find((w) => w.id === a.wallId)?.cells.find((c) => c.id === a.cellId);
  const cellText = a.cellLabel ?? 'outside the cells';
  const confidence = Math.round(a.probability * 100);
  const stage = stages[a.status] ?? 'detected'; // New, Acknowledged
  const events = [
    { id: `${a.id}-detected`, time: startedAt, text: `Person detected in ${a.wallName} / ${cellText} (${confidence}%) by ${a.cameraName}` },
    ...(a.autoResponseSkipped
      ? [{ id: `${a.id}-skipped`, time: startedAt, text: 'Looks like an authorized person: no automatic response. A guard must confirm.' }]
      : []),
    ...actions.map((x) => ({ id: x.id, time: parseTime(x.atUtc), text: sentence(x) })),
  ];
  const last = actions[actions.length - 1];
  const closed = stage !== 'detected';
  const wall = walls.find((w) => w.id === a.wallId);
  return {
    id: a.incidentCode,
    alertId: a.id,
    wallId: a.wallId,
    wallName: a.wallName,
    cellLabel: a.cellLabel ?? '—',
    cameraName: a.cameraName,
    confidence,
    route: cell ? cell.route.map((r) => ({ row: r.row, column: r.col })) : [],
    stage,
    status: a.status,
    laserGridId: wall?.laserGridId ?? null,
    recognized: a.recognizedPerson ?? null,
    responseSkipped: !!a.autoResponseSkipped,
    startedAt,
    closedBy: closed && last ? last.byName : null,
    events,
  };
}

export class ApiIncidentRepository {
  history = new Map(); // alert id -> { status, actions }

  incidents(property) {
    return guard(async () => {
      const page = await network.get('/alerts/list', { propertyId: property.id, pageSize: '100' });
      let walls = [];
      try {
        walls = await network.get('/walls/list', { propertyId: property.id });
      } catch {
        // without the walls only the laser route is missing
      }
      const result = [];
      for (const alert of page.items) result.push(toIncident(alert, walls, await this.actionsOf(alert)));
      return result;
    });
  }

  // Who did what. Asked only when the alert's status changed since last time (a new alert has no history).
  async actionsOf(alert) {
    if (alert.status === 'New') return [];
    const cached = this.history.get(alert.id);
    if (cached?.status === alert.status) return cached.actions;
    let actions = [];
    try {
      actions = await network.get('/alerts/list-actions', { alertId: alert.id });
    } catch {
      return [];
    }
    this.history.set(alert.id, { status: alert.status, actions });
    return actions;
  }

  async act(incident, action, property, note) {
    const done = 'This incident is already closed.';
    await guard(
      () => network.send(`/alerts/${paths[action]}`, 'POST', { query: { alertId: incident.alertId }, body: { note: note || null } }),
      { overrides: { 403: 'You do not have permission to do this. Only an administrator can escalate.', 404: done, 409: done } },
    );
    return (await this.incidents(property)).find((i) => i.id === incident.id) ?? incident;
  }

  snapshot(incident) {
    return guard(() => network.getImage('/alerts/get-snapshot', { alertId: incident.alertId }));
  }
}
