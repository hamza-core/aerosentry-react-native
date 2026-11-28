// DATA - bytes to base64 text (so a downloaded picture can be shown with <Image source={{ uri: 'data:...' }}>),
// and text to base64 (for a camera's Basic authorization header).
const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes) {
  const parts = [];
  let chunk = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    chunk += letters[a >> 2] + letters[((a & 3) << 4) | (b >> 4)];
    chunk += i + 1 < bytes.length ? letters[((b & 15) << 2) | (c >> 6)] : '=';
    chunk += i + 2 < bytes.length ? letters[c & 63] : '=';
    if (chunk.length > 8192) {
      parts.push(chunk);
      chunk = '';
    }
  }
  parts.push(chunk);
  return parts.join('');
}

export function textToBase64(text) {
  // UTF-8 bytes of the text
  const utf8 = encodeURIComponent(text).replace(/%([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  return bytesToBase64(Uint8Array.from(utf8, (ch) => ch.charCodeAt(0)));
}
