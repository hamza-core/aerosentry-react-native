import { Vibration } from 'react-native';
import { createVideoPlayer } from 'expo-video';

// DATA - the alarm: a two-tone siren and vibration. The sound file is inside the app (assets/siren.wav, one second that
// repeats), so nothing is downloaded. The player already in the app (expo-video) also plays plain sound files.
// It stops by itself after a while.
const longestMs = 30000;

export class SirenSound {
  player = null;
  limit = null;
  playing = false;

  start() {
    this.stop();
    this.playing = true;
    Vibration.vibrate([0, 700, 600], true); // repeats until cancelled
    this.limit = setTimeout(() => this.stop(), longestMs);
    try {
      this.player = createVideoPlayer(require('../../assets/siren.wav'));
      this.player.loop = true;
      this.player.volume = 1;
      this.player.play();
    } catch {
      // no sound on this phone: the pop-up and the vibration still work
    }
  }

  stop() {
    this.playing = false;
    Vibration.cancel();
    clearTimeout(this.limit);
    const player = this.player;
    this.player = null;
    if (!player) return;
    try {
      player.pause();
      player.release();
    } catch {
      // already gone
    }
  }
}
