import AsyncStorage from '@react-native-async-storage/async-storage';

import { apiBase, apiPrefix } from '../config';
import { bytesToBase64 } from './base64';
import { TokenStore } from './tokenStore';

// DATA - the ONLY place that builds and sends HTTP requests (the same job as NetworkLayer.swift in the iOS app).
//   - adds the login token to every request:   Authorization: Bearer <token>
//   - turns an error reply (ProblemDetails JSON) into one readable message
//   - announces a 401 on a request that carried a token, so the app can return to the sign-in screen

export class ApiError extends Error {
  // status null = the server could not be reached
  constructor(status, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const noConnection = () =>
  new ApiError(null, 'Could not reach the server. Check that the backend is running and you are on the same network.');

// The error JSON (ProblemDetails) -> one readable sentence.
function errorMessage(status, text) {
  try {
    const data = JSON.parse(text);
    const first = data.errors && Object.values(data.errors)[0];
    if (Array.isArray(first) && first.length) return String(first[0]);
    if (data.detail) return data.detail;
    if (data.title) return data.title;
  } catch {
    // not JSON
  }
  return `Server error (${status})`;
}

class NetworkLayer {
  // The server address without /api/v1.
  serverUrl = apiBase;
  expiredListeners = new Set();

  async loadServerUrl() {
    try {
      const saved = await AsyncStorage.getItem('serverUrl');
      if (saved) this.serverUrl = saved;
    } catch {
      // keep the default
    }
  }

  // Returns null when the address is fine, otherwise what is wrong with it.
  checkServerUrl(text) {
    return /^https?:\/\/[^/\s?#]+\/*$/i.test(text.trim()) ? null : 'Enter an address like http://192.168.0.20:5078';
  }

  async setServerUrl(text) {
    this.serverUrl = text.trim().replace(/\/+$/, '');
    try {
      await AsyncStorage.setItem('serverUrl', this.serverUrl);
    } catch {
      // only not remembered
    }
  }

  // Called when the server refuses our token (it expired, or the account was suspended). Returns "stop listening".
  onSessionExpired(listener) {
    this.expiredListeners.add(listener);
    return () => this.expiredListeners.delete(listener);
  }

  announceSessionExpired() {
    this.expiredListeners.forEach((listener) => listener());
  }

  url(path, query) {
    const pairs = Object.entries(query ?? {}).map(([k, v]) => `${k}=${encodeURIComponent(v)}`);
    return `${this.serverUrl}${apiPrefix}${path}${pairs.length ? `?${pairs.join('&')}` : ''}`;
  }

  // GET, decoded JSON.
  async get(path, query) {
    return this.decode(await this.perform(this.url(path, query), { method: 'GET' }));
  }

  // POST / PUT / PATCH with a JSON body, decoded reply (null for 204 No Content).
  async send(path, method, { query, body } = {}) {
    const init = { method, headers: {} };
    if (body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    return this.decode(await this.perform(this.url(path, query), init));
  }

  async delete(path, query) {
    await this.perform(this.url(path, query), { method: 'DELETE' });
  }

  // GET a picture; its size comes back in the headers X-Frame-Width / X-Frame-Height.
  async getImage(path, query) {
    const response = await this.perform(this.url(path, query), { method: 'GET' });
    const bytes = new Uint8Array(await response.arrayBuffer());
    return {
      uri: `data:image/jpeg;base64,${bytesToBase64(bytes)}`,
      width: Number(response.headers.get('x-frame-width')) || 0,
      height: Number(response.headers.get('x-frame-height')) || 0,
    };
  }

  // POST a form with one or more files (multipart/form-data), for example enrolling a person with face pictures.
  // A file is { field, name, type, uri }. React Native reads the file at `uri` itself while sending.
  upload(path, query, fields, files) {
    const form = new FormData();
    Object.entries(fields).forEach(([k, v]) => form.append(k, v));
    files.forEach((f) => form.append(f.field, f.blob ?? { uri: f.uri, name: f.name, type: f.type }, f.name));
    const url = this.url(path, query);
    const token = TokenStore.get();
    // XMLHttpRequest is React Native's own sender and understands { uri, name, type } files.
    return new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open('POST', url);
      request.timeout = 150000; // the server needs time to look at the face pictures
      if (token) request.setRequestHeader('Authorization', `Bearer ${token}`);
      request.onload = () => {
        const { status, responseText } = request;
        if (status === 401 && token) this.announceSessionExpired();
        if (status < 200 || status > 299) return reject(new ApiError(status, errorMessage(status, responseText)));
        resolve(responseText ? JSON.parse(responseText) : null);
      };
      request.onerror = () => reject(noConnection());
      request.ontimeout = () => reject(noConnection());
      request.send(form);
    });
  }

  async perform(url, init, timeoutMs = 20000) {
    const token = TokenStore.get();
    const headers = { ...(init.headers ?? {}) };
    if (token) headers.Authorization = `Bearer ${token}`;

    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), timeoutMs);
    let response;
    try {
      response = await fetch(url, { ...init, headers, signal: abort.signal });
    } catch {
      throw noConnection();
    } finally {
      clearTimeout(timer);
    }

    if (response.status === 401 && token) this.announceSessionExpired();
    if (!response.ok) throw new ApiError(response.status, errorMessage(response.status, await response.text()));
    return response;
  }

  async decode(response) {
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }
}

export const network = new NetworkLayer();
