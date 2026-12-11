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
// EVERY waiting alert has its own pop-up. Opening or closing one silences the siren and keeps the others; a newer alert
// starts it again.
export class IncidentAlarm {
  watcher = new AlertWatcher();
  ringing = []; // ids of new alerts nobody has looked at yet, newest first
  waiting = []; // one pop-up each, newest first
  closed = false;
  listeners = new Set();

  constructor(sound) {
    this.sound = sound;
  }

  get shown() { return this.waiting[0] ?? null; } // the newest one
  get more() { return Math.max(0, this.waiting.length - 1); }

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
    this.waiting = this.ringing.map((id) => byId.get(id));
    if (!this.waiting.length) this.sound.stop();
    else if (fresh.length) this.sound.start();
    this.changed();
  }

  // Removes ONE pop-up and silences the siren. The others stay. The alert itself is not changed.
  dismiss(id) {
    if (!this.ringing.includes(id)) return;
    this.ringing = this.ringing.filter((other) => other !== id);
    this.waiting = this.waiting.filter((i) => i.id !== id);
    this.sound.stop();
    this.changed();
  }

  dismissAll() {
    if (!this.ringing.length) return;
    this.ringing = [];
    this.waiting = [];
    this.sound.stop();
    this.changed();
  }

  // Signed out, or another property: the main screen is gone, so is the alarm.
  close() {
    this.closed = true;
    this.dismissAll();
  }

  changed() {
    this.listeners.forEach((listener) => listener());
  }
}
