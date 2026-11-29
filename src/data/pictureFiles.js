import { File } from 'expo-file-system';

// DATA - face pictures are private: delete them from the phone as soon as they are not needed.
export function discardPictures(pictures) {
  (pictures ?? []).forEach((picture) => {
    try {
      new File(picture.uri).delete();
    } catch {
      // already gone
    }
  });
}
