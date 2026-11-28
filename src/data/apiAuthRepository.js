import { AppError } from '../domain/errors';
import { alertLive } from './alertLive';
import { guard } from './apiErrors';
import { network } from './networkLayer';
import { TokenStore } from './tokenStore';

// DATA - the real server for sign-in. The server sends a token on login; we keep it in encrypted storage and
// the network layer adds it to every later request.
const wrong = 'Incorrect email or password. Check your details and try again.';

const toUser = (j) => ({
  id: j.id, name: j.fullName, email: j.email, phone: j.phoneNumber ?? '', role: j.role === 'Admin' ? 'admin' : 'guardian',
});

export class ApiAuthRepository {
  // The server decides the role from the account. A mismatch gives the SAME message as a wrong password, so nobody
  // can learn that an account exists.
  async signIn(email, password, role) {
    const json = await guard(() => network.send('/auth/login', 'POST', { body: { email, password } }), {
      overrides: { 401: wrong, 403: 'This account is suspended. Contact your administrator.' },
    });
    const user = toUser(json.user);
    if (user.role !== role) throw new AppError(wrong, 'wrongCredentials');
    await TokenStore.save(json.accessToken); // only after the role check
    alertLive.start(); // new alerts are pushed to the phone from now on
    return user;
  }

  // The backend always creates an Admin. We sign in right after so there is a token for the next calls.
  async register(name, email, password, phone) {
    await guard(
      () => network.send('/auth/register', 'POST', { body: { fullName: name, email, phoneNumber: phone, password } }),
      { conflict: 'An account with this email already exists.' },
    );
    return this.signIn(email, password, 'admin');
  }

  async signOut() {
    alertLive.stop();
    await TokenStore.delete();
  }
}
