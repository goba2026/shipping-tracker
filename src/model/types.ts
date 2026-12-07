import type { CarrierId } from '../carriers/types';

export type { CarrierId };

/**
 * Stored data shape. Later versions attach live status by filling in the
 * optional `status` field; nothing here needs to change for that.
 */
export type Package = {
  id: string; // uuid
  number: string; // normalized tracking number
  carrier: CarrierId;
  carrierSource: 'detected' | 'manual';
  label?: string; // the user's nickname
  addedAt: string; // ISO timestamp
  status?: StatusSnapshot;
};

export type StatusStage =
  | 'unknown'
  | 'label_created'
  | 'in_transit'
  | 'out_for_delivery'
  | 'available_for_pickup'
  | 'delivered'
  | 'exception'
  | 'returned';

export type StatusSnapshot = {
  source: 'dhl-api' | 'ship24' | 'email' | 'manual';
  fetchedAt: string;
  stage: StatusStage;
  summary?: string;
  location?: string;
  estimatedDelivery?: string;
  events: { at: string; text: string; location?: string }[];
  actions: ActionRequired[];
};

export type ActionRequired = {
  kind: 'pay_duties' | 'signature_needed' | 'held_for_pickup' | 'delivery_exception' | 'address_issue' | 'other';
  message: string;
  url?: string;
  detectedAt: string;
};

/**
 * Contract for future status providers (DHL API, Ship24, email parser).
 * Types only: there are deliberately no implementations in this version.
 */
export interface StatusSource {
  readonly id: StatusSnapshot['source'];
  fetchStatus(pkg: Pick<Package, 'number' | 'carrier'>): Promise<StatusSnapshot | null>;
}
