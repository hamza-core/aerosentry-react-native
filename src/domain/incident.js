import { AppError } from './errors';

// DOMAIN - incidents (a person detected at the perimeter). The server calls them ALERTS; there is no drone yet.
// { id: "INC-0042", alertId, wallId, wallName, cellLabel, cameraName, confidence, route, stage, status, startedAt, closedBy, events,
//   laserGridId, recognized: {name, category}|null, responseSkipped }
export const IncidentStages = {
  detected: { title: 'Person detected', isActive: true },
  resolved: { title: 'Resolved', isActive: false },
  falseAlarm: { title: 'False alarm', isActive: false },
  escalated: { title: 'Escalated', isActive: false },
};

// What a person can do with an alert. `from` = the server statuses it is allowed in (the server checks too: 409 / 403).
// No `confirm` = done at once.
export const IncidentActions = {
  acknowledge: { key: 'acknowledge', button: 'I am on it', from: ['New'] },
  resolved: { key: 'resolved', button: 'Resolved', from: ['New', 'Acknowledged', 'Escalated'], confirmTitle: 'Close incident?', message: 'The incident will be saved to history as resolved.', confirm: 'Close Incident' },
  authorized: { key: 'authorized', button: 'Authorized person', from: ['New', 'Acknowledged'], confirmTitle: 'Authorized person?', message: 'I looked at the picture and this is an authorized person. The incident will be closed.', confirm: 'Confirm' },
  falseAlarm: { key: 'falseAlarm', button: 'False alarm', from: ['New', 'Acknowledged'], confirmTitle: 'Mark as false alarm?', message: 'The incident will be saved to history as a false alarm.', confirm: 'False Alarm' },
  escalated: { key: 'escalated', button: 'Escalate to authority', from: ['New', 'Acknowledged'], adminOnly: true, confirmTitle: 'Escalate incident?', message: 'The incident will be passed to the authorities and saved to history as escalated.', confirm: 'Escalate' },
};

export const availableActions = (incident, admin) =>
  Object.values(IncidentActions).filter((a) => a.from.includes(incident.status) && (admin || !a.adminOnly));

export const isActive = (incident) => IncidentStages[incident.stage].isActive;
export const incidentTitle = (i) => `Person detected in ${i.cellLabel}`;
export const locationText = (i) => `${i.wallName} / ${i.cellLabel}`;

export class IncidentService {
  constructor(repository) {
    this.repository = repository;
  }

  incidents(property) { return this.repository.incidents(property); }
  // The picture taken at the moment of the alarm: { uri, width, height } that <Image> can show.
  snapshot(incident) { return this.repository.snapshot(incident); }

  // `action` is a key of IncidentActions; `note` is optional and kept in the history.
  async act(incident, action, property, note = '') {
    if (!IncidentActions[action].from.includes(incident.status)) throw new AppError('This incident is already closed.');
    return this.repository.act(incident, action, property, note.trim());
  }
}
