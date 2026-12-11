import { network } from './networkLayer';
import { TokenStore } from './tokenStore';

// DATA - the live channel for alerts. The backend pushes "AlertRaised" and "AlertUpdated" over SignalR (a WebSocket
// with a small JSON protocol). There is no package: the protocol is a few lines, so we speak it ourselves.
//
//   1. POST /hubs/alerts/negotiate        -> the server gives us a connection token (401 = not logged in / suspended)
//   2. open ws://server/hubs/alerts?id=<token>, then send the handshake   {"protocol":"json","version":1}
//   3. every message is JSON followed by the character 0x1E.  type 1 = a call from the server, type 6 = ping (we must
//      send pings too, or the server drops us after 30 s), type 7 = the server is closing.
//
// The screens do not read the pushed alert. They subscribe ("something changed") and reload the list.
const separator = '\u001e';

class AlertLive {
  running = false;
  generation = 0;
  socket = null;
  listeners = new Set();
  raisedListeners = new Set();
  stateListeners = new Set();
  laserListeners = new Set(); // "LaserState": which beams are cut now (the message itself)
  droneListeners = new Set(); // "DroneStatusChanged": where a drone is now
  state = 'offline'; // 'live' | 'connecting' | 'offline'

  // Returns "stop listening".
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  // Called with the pushed alert itself, for the "New incident" message. Returns "stop listening".
  onRaised(listener) {
    this.raisedListeners.add(listener);
    return () => this.raisedListeners.delete(listener);
  }

  // The laser grid and the drones are pushed on the same channel. Both return "stop listening".
  onLaserState(listener) {
    this.laserListeners.add(listener);
    return () => this.laserListeners.delete(listener);
  }

  onDroneStatus(listener) {
    this.droneListeners.add(listener);
    return () => this.droneListeners.delete(listener);
  }

  onState(listener) {
    this.stateListeners.add(listener);
    listener(this.state);
    return () => this.stateListeners.delete(listener);
  }

  setState(state) {
    this.state = state;
    this.stateListeners.forEach((listener) => listener(state));
  }

  changed() {
    this.listeners.forEach((listener) => listener());
  }

  // Called after sign-in / on sign-out.
  start() {
    if (this.running) return;
    this.running = true;
    this.run(++this.generation);
  }

  stop() {
    this.running = false;
    this.generation++;
    this.socket?.close();
    this.socket = null;
    this.setState('offline');
  }

  // Keeps the connection alive: when it drops, wait a little (1, 2, 4 ... 15 seconds) and connect again.
  async run(generation) {
    let wait = 1;
    while (this.running && generation === this.generation) {
      const token = TokenStore.get();
      if (!token) break;
      try {
        this.setState('connecting');
        await this.listen(token, generation);
        wait = 1;
      } catch (e) {
        if (e.unauthorized) {
          // The account was suspended or the token expired: the app must sign in again.
          network.announceSessionExpired();
          break;
        }
        // No network, or the server closed us: try again below.
      }
      if (!this.running || generation !== this.generation) break;
      this.setState('connecting');
      await new Promise((resolve) => setTimeout(resolve, wait * 1000));
      wait = Math.min(wait * 2, 15);
    }
    if (generation === this.generation) {
      this.running = false;
      this.setState('offline');
    }
  }

  async listen(token, generation) {
    // 1. negotiate
    const base = network.serverUrl;
    const authorization = { Authorization: `Bearer ${token}` };
    const response = await fetch(`${base}/hubs/alerts/negotiate?negotiateVersion=1`, { method: 'POST', headers: authorization });
    if (response.status === 401) throw Object.assign(new Error('unauthorized'), { unauthorized: true });
    if (!response.ok) throw new Error('negotiate failed');
    const info = await response.json();
    const id = encodeURIComponent(info.connectionToken ?? info.connectionId);
    if (generation !== this.generation) return;

    // 2. open the WebSocket (React Native accepts headers as the third argument) and say hello
    const wsBase = base.replace(/^http/, 'ws');
    const socket = new WebSocket(`${wsBase}/hubs/alerts?id=${id}`, null, { headers: authorization });
    this.socket = socket;

    // 3. listen until the connection closes
    await new Promise((resolve, reject) => {
      let handshakeDone = false;
      let ticks = 0;
      let keepAlive = null;
      const finish = (error) => {
        clearInterval(keepAlive);
        if (this.socket === socket) this.socket = null;
        if (error) reject(error);
        else resolve();
      };

      socket.onopen = () => {
        socket.send(`{"protocol":"json","version":1}${separator}`);
        // Every 10 s: a ping, so the server keeps us. Every 20 s: a refresh for the screens (a safety net).
        keepAlive = setInterval(() => {
          if (socket.readyState === 1) socket.send(`{"type":6}${separator}`);
          if (++ticks % 2 === 0) this.changed();
        }, 10000);
      };

      socket.onmessage = (event) => {
        for (const record of String(event.data).split(separator).filter(Boolean)) {
          const message = JSON.parse(record);
          if (!handshakeDone) {
            handshakeDone = true;
            if (message.error) socket.close();
            else {
              this.setState('live');
              this.changed(); // catch up on what we missed
            }
          } else if (message.type === 1 && (message.target === 'AlertRaised' || message.target === 'AlertUpdated')) {
            if (message.target === 'AlertRaised') {
              this.raisedListeners.forEach((listener) => listener(message.arguments?.[0] ?? {}));
            }
            this.changed();
          } else if (message.type === 1 && message.target === 'LaserState') {
            this.laserListeners.forEach((listener) => listener(message.arguments?.[0]));
          } else if (message.type === 1 && message.target === 'DroneStatusChanged') {
            this.droneListeners.forEach((listener) => listener(message.arguments?.[0]));
          } else if (message.type === 7) {
            socket.close(); // run() reconnects; negotiate answers 401 if we were suspended
          }
        }
      };

      socket.onerror = () => finish(new Error('socket error'));
      socket.onclose = () => finish();
    });
  }
}

export const alertLive = new AlertLive();
