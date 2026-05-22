import "react-native-get-random-values";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function getCrypto() {
  const cryptoImpl = globalThis.crypto;
  if (!cryptoImpl) {
    throw new Error("Secure random crypto is not available in this runtime");
  }
  return cryptoImpl;
}

function getSubtle() {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error(
      "WebCrypto SubtleCrypto is not available in this React Native build. Install a native WebCrypto provider before enabling encrypted P2P mode."
    );
  }
  return subtle;
}

function toBase64(bytes: ArrayBuffer | Uint8Array) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  view.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

function fromBase64(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function wrapPem(base64: string) {
  return base64.match(/.{1,64}/g)?.join("\n") ?? base64;
}

function unwrapPem(pem: string) {
  return pem
    .replace(/-----BEGIN PUBLIC KEY-----/g, "")
    .replace(/-----END PUBLIC KEY-----/g, "")
    .replace(/\s+/g, "");
}

export async function generateRSAKeyPair() {
  return getSubtle().generateKey(
    {
      name: "RSA-OAEP",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256"
    },
    true,
    ["encrypt", "decrypt"]
  );
}

export async function exportRSAPublicKey(key: CryptoKey) {
  const spki = await getSubtle().exportKey("spki", key);
  return `-----BEGIN PUBLIC KEY-----\n${wrapPem(toBase64(spki))}\n-----END PUBLIC KEY-----`;
}

export async function importRSAPublicKey(pem: string) {
  return getSubtle().importKey(
    "spki",
    fromBase64(unwrapPem(pem)),
    { name: "RSA-OAEP", hash: "SHA-256" },
    true,
    ["encrypt"]
  );
}

export function generateAESKey() {
  return getSubtle().generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
}

export async function encryptAESKeyWithRSA(aesKey: CryptoKey, rsaPubKey: CryptoKey) {
  const subtle = getSubtle();
  const raw = await subtle.exportKey("raw", aesKey);
  const encrypted = await subtle.encrypt({ name: "RSA-OAEP" }, rsaPubKey, raw);
  return toBase64(encrypted);
}

export async function decryptAESKeyWithRSA(encryptedB64: string, rsaPrivKey: CryptoKey) {
  const subtle = getSubtle();
  const raw = await subtle.decrypt({ name: "RSA-OAEP" }, rsaPrivKey, fromBase64(encryptedB64));
  return subtle.importKey("raw", raw, { name: "AES-GCM" }, true, ["encrypt", "decrypt"]);
}

export async function encryptPayload(aesKey: CryptoKey, plaintext: string) {
  const iv = new Uint8Array(12);
  getCrypto().getRandomValues(iv);
  const subtle = getSubtle();
  const ciphertext = await subtle.encrypt({ name: "AES-GCM", iv }, aesKey, textEncoder.encode(plaintext));
  return { iv: toBase64(iv), ciphertext: toBase64(ciphertext) };
}

export async function decryptPayload(aesKey: CryptoKey, ivB64: string, ciphertextB64: string) {
  const plaintext = await getSubtle().decrypt(
    { name: "AES-GCM", iv: fromBase64(ivB64) },
    aesKey,
    fromBase64(ciphertextB64)
  );
  return textDecoder.decode(plaintext);
}
