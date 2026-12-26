export const getUtf8Size = (text: string) => {
  let bytes = 0;

  for (const character of text) {
    const code = character.charCodeAt(0);

    if (code <= 0x7f) {
      bytes += 1;
      continue;
    }

    if (code <= 0x7ff) {
      bytes += 2;
      continue;
    }

    if (character.length === 1) {
      bytes += 3;
      continue;
    }

    bytes += 4;
  }

  return bytes;
};
