// Small date helpers (no date package needed).
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const two = (n) => String(n).padStart(2, '0');
export const timeOnly = (d) => `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
export const dateOnly = (d) => `${two(d.getDate())} ${months[d.getMonth()]} ${d.getFullYear()}`;
export const dateTime = (d) => `${dateOnly(d)}, ${two(d.getHours())}:${two(d.getMinutes())}`;

// "+0 s", "+23 s", "+4 min": how long after the incident started.
export function offsetText(date, start) {
  const seconds = Math.max(0, Math.floor((date - start) / 1000));
  return seconds < 120 ? `+${seconds} s` : `+${Math.floor(seconds / 60)} min`;
}
