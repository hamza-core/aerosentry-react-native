import { useState } from 'react';

import { errorText } from '../../domain/errors';
import { ErrorText, Field, Footnote, PrimaryButton, Screen } from '../../ui/components';
import { useNav } from '../../ui/navigation';
import { Session } from '../session';

// Creates an administrator account (guards are created by their administrator).
export function CreateAccountScreen() {
  const nav = useNav();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      await Session.createAccount(name, email, password, again, phone);
      nav.popToRoot();
      Session.refresh(); // the root screen now shows the next step
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Screen title="Create account">
      <Footnote>Create an administrator account. You add guards later from Settings.</Footnote>
      <Field label="Name" value={name} onChangeText={setName} icon="account-outline" />
      <Field label="Email" value={email} onChangeText={setEmail} keyboard="email-address" icon="email-outline" />
      <Field label="Phone (optional)" value={phone} onChangeText={setPhone} keyboard="phone-pad" icon="phone-outline" />
      <Field label="Password (8 or more)" value={password} onChangeText={setPassword} secure icon="lock-outline" />
      <Field label="Repeat password" value={again} onChangeText={setAgain} secure icon="lock-check-outline" />
      <ErrorText message={error} />
      <PrimaryButton title="Create Account" loading={busy} onPress={create} />
    </Screen>
  );
}
