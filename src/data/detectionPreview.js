import { fetch as streamingFetch } from 'expo/fetch';

import { frameCutter } from './mjpegFrames';
import { network } from './networkLayer';
import { TokenStore } from './tokenStore';

// DATA - the live detection preview: detection/preview is the picture of a watched wall with the people the model found
// drawn on it. It needs the login token, so it cannot be a plain picture address; expo/fetch can read a reply that never
// ends, piece by piece.
//
// Calls onFrame(jpegBytes) for each picture. Returns when the server ends the stream (the camera worker stopped).
// Throws with a readable message when there is no preview.
export async function watchPreview({ propertyId, wallId, signal, onFrame }) {
  const token = TokenStore.get();
  const response = await streamingFetch(network.url('/detection/preview', { propertyId, wallId }), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal,
  });
  if (response.status === 401 && token) network.announceSessionExpired();
  if (!response.ok) {
    let message = `Server error (${response.status})`;
    try {
      message = JSON.parse(await response.text()).title ?? message;
    } catch {
      // keep the number
    }
    throw new Error(message);
  }
  const reader = response.body.getReader();
  const cut = frameCutter();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      const frame = cut(value);
      if (frame) onFrame(frame);
    }
  } finally {
    reader.cancel().catch(() => {});
  }
}
