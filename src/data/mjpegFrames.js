// DATA - cuts the pictures out of a never-ending "picture stream" (MJPEG). Each picture starts with the bytes FF D8 and
// ends with FF D9. Feed it the pieces as they arrive; it hands back the newest complete picture, or null.
const biggest = 4 * 1024 * 1024;

// The position of the byte pair FF <second>, or -1.
function find(bytes, second, from) {
  for (let i = from; i + 1 < bytes.length; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === second) return i;
  }
  return -1;
}

export function frameCutter() {
  let kept = new Uint8Array(0);
  return (piece) => {
    const joined = new Uint8Array(kept.length + piece.length);
    joined.set(kept);
    joined.set(piece, kept.length);
    let from = 0;
    let newest = null;
    for (;;) {
      const start = find(joined, 0xd8, from);
      if (start < 0) {
        from = Math.max(from, joined.length - 1); // the last byte may be the first half of FF D8
        break;
      }
      const end = find(joined, 0xd9, start + 2);
      if (end < 0) {
        from = start;
        break;
      }
      newest = joined.slice(start, end + 2);
      from = end + 2;
    }
    kept = joined.slice(from);
    if (kept.length > biggest) kept = new Uint8Array(0);
    return newest;
  };
}
