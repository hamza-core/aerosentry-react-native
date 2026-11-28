// What React Native has and Node lacks: XMLHttpRequest (used for uploads) and a WebSocket that accepts headers.
const NodeWebSocket = globalThis.WebSocket;
globalThis.WebSocket = class extends NodeWebSocket {
  constructor(url, _protocols, options) {
    super(url, options);
  }
};

globalThis.XMLHttpRequest = class {
  headers = {};
  open(method, url) { this.method = method; this.url = url; }
  setRequestHeader(k, v) { this.headers[k] = v; }
  send(body) {
    fetch(this.url, { method: this.method, headers: this.headers, body }).then(async (response) => {
      this.status = response.status;
      this.responseText = await response.text();
      this.onload();
    }, () => this.onerror());
  }
};
