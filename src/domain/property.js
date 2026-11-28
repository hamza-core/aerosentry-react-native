import { AppError, toNumber } from './errors';

// DOMAIN - a property (the site being protected): { id, name, address, latitude, longitude, note }.
// The address is empty for a guard, because the server hides it from guards.

// Coordinates arrive as text from the form. The same checks apply when adding and editing.
function validated(name, address, latitude, longitude, note) {
  note = note.trim();
  if (note.length > 500) throw new AppError('The note can be at most 500 characters.');
  name = name.trim();
  address = address.trim();
  if (!name) throw new AppError('Enter a property name.');
  if (!address) throw new AppError('Enter the property address.');

  const latText = latitude.trim();
  const lonText = longitude.trim();
  if (!latText && !lonText) throw new AppError('Enter the location (latitude and longitude).');
  if (!latText !== !lonText) throw new AppError('Enter both latitude and longitude, or leave both empty.');
  const lat = toNumber(latText);
  const lon = toNumber(lonText);
  if (lat === null || lat < -90 || lat > 90) throw new AppError('Latitude must be a number from -90 to 90.');
  if (lon === null || lon < -180 || lon > 180) throw new AppError('Longitude must be a number from -180 to 180.');
  return { id: '', name, address, latitude: lat, longitude: lon, note };
}

export class PropertyService {
  constructor(repository) {
    this.repository = repository;
  }

  properties(user) { return this.repository.properties(user); }
  select(property, user) { return this.repository.select(property, user); }
  // null when the admin has not registered a property yet
  currentProperty(user) { return this.repository.currentProperty(user); }
  delete(property, user) { return this.repository.delete(property, user); }

  async register(name, address, latitude, longitude, user, note = '') {
    return this.repository.register(validated(name, address, latitude, longitude, note), user);
  }

  async update(property, name, address, latitude, longitude, user, note = property.note ?? '') {
    const edited = validated(name, address, latitude, longitude, note);
    return this.repository.update({ ...edited, id: property.id }, user);
  }
}
