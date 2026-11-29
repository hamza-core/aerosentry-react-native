import { AppError } from './errors';
import { FaceCaptureRules } from './faceCapture';

// DOMAIN - authorized people: recognised by face, so they are not treated as intruders.
// { id, name, phone, category, validUntil: Date|null, note, enrolledAt: Date, isEnabled }
// validUntil is the END of the last valid day (the next midnight); null = no expiry.
export const PersonCategories = ['Resident', 'Visitor', 'Guard', 'Other'];

export const initials = (name) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
export const isExpired = (p) => p.validUntil !== null && p.validUntil < new Date();
export const isAuthorized = (p) => p.isEnabled && !isExpired(p);

const badDate = 'Enter the date as day/month/year, for example 31/12/2026, or leave it empty.';

// "31/12/2026" -> the end of that day, or null for no expiry. Throws a clear message for a bad or past date.
export function parseValidUntil(text) {
  const value = text.trim();
  if (!value) return null;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (!m) throw new AppError(badDate);
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(year, month - 1, day);
  if (date.getDate() !== day || date.getMonth() !== month - 1) throw new AppError(badDate); // 31/02 and so on
  const endOfDay = new Date(year, month - 1, day + 1); // the pass is valid through the end of that day
  if (endOfDay < new Date()) throw new AppError('The expiry date must be in the future.');
  return endOfDay;
}

// The form is { name, phone, category, validUntil: "31/12/2026" or "", note }.
function fromForm(form, existing) {
  const name = form.name.trim();
  if (!name) throw new AppError("Enter the person's name.");
  const phone = form.phone.trim();
  if (phone && !/^[0-9+\-() ]+$/.test(phone)) throw new AppError('Enter a valid phone number, or leave it empty.');
  return {
    id: existing?.id ?? '',
    name,
    phone,
    category: form.category,
    validUntil: parseValidUntil(form.validUntil),
    note: form.note.trim(),
    enrolledAt: existing?.enrolledAt ?? new Date(),
    isEnabled: existing?.isEnabled ?? true,
  };
}

export class PersonService {
  constructor(repository) {
    this.repository = repository;
  }

  people(property) { return this.repository.people(property); }
  delete(person, property) { return this.repository.delete(person, property); }
  photo(person, angle, property) { return this.repository.photo(person, angle, property); }
  setEnabled(enabled, person, property) { return this.repository.update({ ...person, isEnabled: enabled }, property); }

  // The server's judgement of one live picture: { ok, message, box, sharpness }
  checkFace(picture, property) { return this.repository.checkFace(picture, property); }

  // `faces` are the pictures chosen by the face capture: [{ uri }]. The SERVER computes the face data from them.
  async enroll(form, faces, property) {
    const person = fromForm(form);
    if (!faces || faces.length < FaceCaptureRules.target) throw new AppError('Capture the face first.');
    return this.repository.enroll(person, faces, property);
  }

  async edit(existing, form, property) {
    return this.repository.update(fromForm(form, existing), property);
  }
}
