import { guard, parseTime } from './apiErrors';
import { network } from './networkLayer';

// DATA - authorized people on the real server.
//
// Enrolling uses the same two calls as the web and iOS apps: people/check-frame judges each live picture, and
// people/enroll-captured takes the pictures that were chosen. Removing a person deletes their pictures and face data
// for good.
const two = (n) => String(n).padStart(2, '0');

// The app keeps "valid until" as the END of the last day (the next midnight); the server keeps the last day itself.
function toServerDay(validUntil) {
  if (!validUntil) return null;
  const last = new Date(validUntil.getFullYear(), validUntil.getMonth(), validUntil.getDate() - 1);
  return `${last.getFullYear()}-${two(last.getMonth() + 1)}-${two(last.getDate())}`;
}

function endOfDay(text) {
  if (!text) return null;
  const [year, month, day] = text.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day + 1);
}

const toPerson = (j) => ({
  id: j.id,
  name: j.name,
  phone: j.phone ?? '',
  category: j.category,
  validUntil: endOfDay(j.validUntil),
  note: j.note ?? '',
  enrolledAt: parseTime(j.enrolledAtUtc),
  isEnabled: !j.accessDisabled,
  photoAngles: j.photoAngles ?? [],
});

export class ApiPersonRepository {
  async people(property) {
    return (await guard(() => network.get('/people/list', { propertyId: property.id }))).map(toPerson);
  }

  async checkFace(picture, property) {
    const file = { field: 'image', name: 'frame.jpg', type: 'image/jpeg', uri: picture.uri, blob: picture.blob };
    const json = await guard(() => network.upload('/people/check-frame', { propertyId: property.id }, {}, [file]));
    return { ok: json.ok, message: json.message ?? '', box: json.box ?? null, sharpness: json.sharpness ?? 0 };
  }

  async enroll(person, faces, property) {
    const day = toServerDay(person.validUntil);
    const fields = {
      name: person.name,
      category: person.category,
      ...(person.phone ? { phone: person.phone } : {}),
      ...(person.note ? { note: person.note } : {}),
      ...(day ? { validUntil: day } : {}),
    };
    const files = faces.map((face, i) => ({
      field: 'frames', name: `frame${String(i + 1).padStart(2, '0')}.jpg`, type: 'image/jpeg', uri: face.uri, blob: face.blob,
    }));
    return toPerson(await guard(() => network.upload('/people/enroll-captured', { propertyId: property.id }, fields, files)));
  }

  // Edit: send the details only if they changed, and switch access on or off if that changed.
  async update(person, property) {
    const query = { propertyId: property.id, personId: person.id };
    let current = await guard(() => network.get('/people/get', query));
    const details = {
      name: person.name,
      phone: person.phone || null,
      category: person.category,
      validUntil: toServerDay(person.validUntil),
      note: person.note || null,
    };
    const changed = Object.entries(details).some(([key, value]) => value !== (current[key] || null));
    if (changed) current = await guard(() => network.send('/people/update', 'PUT', { query, body: details }));
    if (person.isEnabled === current.accessDisabled) {
      await guard(() => network.send(person.isEnabled ? '/people/enable-access' : '/people/disable-access', 'POST', { query }));
      current = await guard(() => network.get('/people/get', query));
    }
    return toPerson(current);
  }

  // One of the face pictures the profile was built from: { uri, width, height }
  photo(person, angle, property) {
    return guard(() => network.getImage('/people/get-photo', { propertyId: property.id, personId: person.id, angle }));
  }

  async delete(person, property) {
    await guard(() => network.delete('/people/delete', { propertyId: property.id, personId: person.id }));
  }
}
