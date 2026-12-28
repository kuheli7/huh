const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function newTeacherKey() {
  let key = ''
  while (key.length < 8) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1))
    // Reject the partial group so every character is equally likely.
    if (byte < 256 - 256 % alphabet.length) key += alphabet[byte % alphabet.length]
  }
  return key
}

export function validTeacherKey(key: unknown): key is string {
  return typeof key === 'string' && key.length === 8 && [...key].every((c) => alphabet.includes(c))
}
