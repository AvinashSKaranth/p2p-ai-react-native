import "@/lib/peer-polyfill";
import { Peer } from "peerjs";

export type PeerLike = {
  on: (event: string, handler: (...args: any[]) => void) => void;
  off: (event: string, handler: (...args: any[]) => void) => void;
  connect: (peerId: string, options?: Record<string, unknown>) => DataConnectionLike;
  destroy: () => void;
  reconnect: () => void;
};

export type DataConnectionLike = {
  on: (event: string, handler: (...args: any[]) => void) => void;
  send: (data: unknown) => void;
  close: () => void;
};

export type PeerServerConfig = {
  host: string;
  port: number;
  path: string;
  secure: boolean;
};

export async function createPeer(peerId: string | null | undefined, config: PeerServerConfig): Promise<PeerLike> {
  const options = {
    host: config.host,
    port: config.port,
    path: config.path,
    secure: config.secure,
    debug: __DEV__ ? 3 : 0,
    config: {
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
    }
  };
  if (peerId) {
    return new Peer(peerId, options) as unknown as PeerLike;
  }
  return new Peer(options) as unknown as PeerLike;
}
