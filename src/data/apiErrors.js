import { AppError, networkMessage, noPermissionMessage, sessionEndedMessage } from '../domain/errors';
import { ApiError } from './networkLayer';

// DATA - turns what the network layer throws into the AppError the screens show.
// Every repository call goes through guard(); `conflict` says what a 409 means for that call.
export async function guard(work, { conflict, overrides = {} } = {}) {
  try {
    return await work();
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    if (e.status === null) throw new AppError(networkMessage, 'network');
    if (overrides[e.status]) throw new AppError(overrides[e.status], `http${e.status}`);
    if (e.status === 401) throw new AppError(sessionEndedMessage, 'sessionEnded');
    if (e.status === 403) throw new AppError(noPermissionMessage, 'forbidden');
    if (e.status === 409 && conflict) throw new AppError(conflict, 'conflict');
    throw new AppError(e.message, `http${e.status}`);
  }
}

// The server sends UTC times with up to seven fraction digits, sometimes WITHOUT the "Z" that says so
// ("2026-11-28T20:26:06.160891"). Without it JavaScript would read the time as the phone's local time, so it is added.
// Three fraction digits are kept, which every JavaScript engine can read.
export function parseTime(text) {
  const short = String(text).replace(/(\.\d{3})\d+/, '$1');
  const zoned = /T[\d:.]+$/.test(short) ? `${short}Z` : short;
  const date = new Date(zoned);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}
