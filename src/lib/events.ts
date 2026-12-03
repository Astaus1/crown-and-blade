import { EventEmitter } from "node:events";
import type { LiveEventPayload } from "./types";

declare global {
  var __barberEventBus: EventEmitter | undefined;
}

function getEventBus(): EventEmitter {
  if (!globalThis.__barberEventBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(100);
    globalThis.__barberEventBus = emitter;
  }
  return globalThis.__barberEventBus;
}

export const EVENT_CHANNEL = "barber_live_event";

export function emitLiveEvent(payload: LiveEventPayload): void {
  const bus = getEventBus();
  bus.emit(EVENT_CHANNEL, payload);
}

export function subscribeLiveEvents(
  listener: (payload: LiveEventPayload) => void
): () => void {
  const bus = getEventBus();
  bus.on(EVENT_CHANNEL, listener);
  return () => {
    bus.off(EVENT_CHANNEL, listener);
  };
}
