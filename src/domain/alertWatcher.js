import { isActive } from './incident';

// DOMAIN - which incidents are NEW, so the alarm sounds once for each of them (the same rule as web and iOS).
// What is already there when the app first reads the list is not new (the badge shows it), so signing in is quiet.
export class AlertWatcher {
  known = null; // null = the list has not been read yet

  newActive(incidents) {
    const known = this.known;
    const fresh = known ? incidents.filter((i) => isActive(i) && !known.has(i.id)) : [];
    this.known = new Set([...(known ?? []), ...incidents.map((i) => i.id)]);
    return fresh;
  }
}

// The alarm of one signed-in main screen: it is told every new incident list. `sound` has start() and stop().
export class IncidentAlarm {
  watcher = new AlertWatcher();
  ringing = []; // ids of new alerts nobody has looked at yet, newest first
  shown = null;
  closed = false;
  listeners = new Set();

  constructor(sound) {
    this.sound = sound;
  }

  get more() { return Math.max(0, this.ringing.length - 1); }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  update(incidents) {
    if (this.closed) return;
    const fresh = this.watcher.newActive(incidents).map((i) => i.id);
    const byId = new Map(incidents.map((i) => [i.id, i]));
    const before = this.ringing.join();
    // An alert somebody has acknowledged or closed (here or on another device) stops ringing.
    this.ringing = [...fresh, ...this.ringing].filter((id) => {
      const i = byId.get(id);
      return i && isActive(i) && i.status !== 'Acknowledged';
    });
    if (this.ringing.join() === before) return;
    this.shown = this.ringing.length ? byId.get(this.ringing[0]) : null;
    if (!this.shown) this.sound.stop();
    else if (fresh.length) this.sound.start();
    this.changed();
  }

  dismiss() {
    if (!this.ringing.length && !this.shown) return;
    this.ringing = [];
    this.shown = null;
    this.sound.stop();
    this.changed();
  }

  // Signed out, or another property: the main screen is gone, so is the alarm.
  close() {
    this.closed = true;
    this.dismiss();
  }

  changed() {
    this.listeners.forEach((listener) => listener());
  }
}
