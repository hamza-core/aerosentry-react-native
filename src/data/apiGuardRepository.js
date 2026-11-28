import { guard } from './apiErrors';
import { network } from './networkLayer';

// DATA - the real server for guards.
// The app thinks "a guard works for an administrator"; the server thinks "a guard is assigned to properties".
// To keep the app's behaviour, adding a guard also gives them access to ALL of this admin's properties, and
// ApiPropertyRepository.register gives every new property to the admin's existing guards.
// (The server saves a guard's phone number but does not send it back.)
const toGuard = (j) => ({ id: j.id, name: j.fullName, email: j.email, isSuspended: j.status === 'Suspended' });

export class ApiGuardRepository {
  async guards() {
    return (await guard(() => network.get('/guards/list'))).map(toGuard);
  }

  add(name, email, password, phone, propertyIds) {
    return guard(async () => {
      const created = await network.send('/guards/create', 'POST', { body: { fullName: name, email, phoneNumber: phone, password } });
      const ids = propertyIds ?? (await network.get('/properties/list')).map((p) => p.id);
      for (const propertyId of ids) await this.setAssigned(created.id, propertyId, true);
      return toGuard(created);
    }, { conflict: 'An account with this email already exists.' });
  }

  assignments(properties) {
    return guard(async () => {
      const result = {};
      for (const property of properties) {
        for (const g of await network.get('/properties/list-guards', { propertyId: property.id })) {
          (result[g.id] ??= []).push(property.id);
        }
      }
      return result;
    });
  }

  async setAssigned(guardId, propertyId, assigned) {
    const query = { propertyId, guardId };
    await guard(() => (assigned
      ? network.send('/properties/assign-guard', 'PUT', { query })
      : network.delete('/properties/unassign-guard', query)));
  }

  async setSuspended(suspended, guardId) {
    await guard(() => network.send('/guards/set-status', 'PATCH', { query: { guardId }, body: { status: suspended ? 'Suspended' : 'Active' } }));
  }

  async remove(guardId) {
    await guard(() => network.delete('/guards/delete', { guardId }));
  }
}
