import * as React from "react";
import { exportRSAPublicKey, generateRSAKeyPair } from "@/lib/crypto";

export function useCryptoIdentity() {
  const [keyPair, setKeyPair] = React.useState<CryptoKeyPair | null>(null);
  const [publicKeyPem, setPublicKeyPem] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        const pair = await generateRSAKeyPair();
        const pem = await exportRSAPublicKey(pair.publicKey);
        if (!cancelled) {
          setKeyPair(pair);
          setPublicKeyPem(pem);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not create RSA keys");
      }
    }
    void run();
    return () => {
      cancelled = true;
      setKeyPair(null);
    };
  }, []);

  return { keyPair, publicKeyPem, error };
}
