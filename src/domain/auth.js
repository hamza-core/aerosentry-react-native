import { AppError, isValidEmail } from './errors';

// DOMAIN - who can sign in, and the rules for signing in. Checks the input first, then asks the repository.
// A user is { id, name, email, role: 'admin' | 'guardian' }.
export const UserRoles = {
  admin: { title: 'Security Admin', hint: 'Configure cameras, walls, laser grids and drones.' },
  guardian: { title: 'Guard', hint: 'Monitor incidents and respond when an alert comes in.' },
};

export const isAdmin = (user) => user?.role === 'admin';

function checkEmail(email) {
  if (!isValidEmail(email)) throw new AppError('Enter a valid email address.', 'invalidEmail');
}

export class AuthService {
  constructor(repository) {
    this.repository = repository;
  }

  async signIn(email, password, role) {
    checkEmail(email.trim());
    return this.repository.signIn(email.trim(), password, role);
  }

  async createAccount(name, email, password, confirm, phone = '') {
    if (!name.trim()) throw new AppError('Enter your name.', 'emptyName');
    checkEmail(email.trim());
    if (password.length < 8) throw new AppError('Password must be at least 8 characters.', 'weakPassword');
    if (password !== confirm) throw new AppError('The two passwords do not match.', 'passwordsDontMatch');
    return this.repository.register(name.trim(), email.trim(), password, phone.trim());
  }

  signOut() {
    return this.repository.signOut();
  }
}
