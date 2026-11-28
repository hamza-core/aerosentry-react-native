import { AppError, isValidEmail } from './errors';

// DOMAIN - guards: people an administrator lets sign in to monitor and respond.
// A guard is { id, name, email, isSuspended }.
export class GuardService {
  constructor(repository) {
    this.repository = repository;
  }

  guards(admin) { return this.repository.guards(admin); }
  setSuspended(suspended, guardId) { return this.repository.setSuspended(suspended, guardId); }
  remove(guardId) { return this.repository.remove(guardId); }

  // guard id -> the ids of the properties that guard may see
  assignments(properties) { return this.repository.assignments(properties); }
  setAssigned(guardId, propertyId, assigned) { return this.repository.setAssigned(guardId, propertyId, assigned); }

  // propertyIds: which properties the new guard sees. Left out = all of them.
  async add(name, email, password, admin, phone = '', propertyIds = null) {
    name = name.trim();
    email = email.trim();
    if (!name) throw new AppError("Enter the guard's name.");
    if (!isValidEmail(email)) throw new AppError('Enter a valid email address.');
    // The server requires 8 characters; the app says so up front.
    if (password.length < 8) throw new AppError('Password must be at least 8 characters.');
    return this.repository.add(name, email, password, phone.trim(), propertyIds);
  }
}
