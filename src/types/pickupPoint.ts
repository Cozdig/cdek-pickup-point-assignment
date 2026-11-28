export interface PickupPoint {
  code: string;
  city: string;
  address: string;
  availableForPickup: boolean;
  weightLimit?: string;
}

export interface PickupRegistry {
  verifiedAt: string;
  source: string;
  points: PickupPoint[];
}

export type PickupVerificationFailureReason = 'not_found' | 'unavailable';

export type PickupVerificationResult =
  | {
      ok: true;
      point: PickupPoint;
    }
  | {
      ok: false;
      reason: PickupVerificationFailureReason;
      message: string;
    };

export interface PickupPointRepository {
  loadRegistry: (signal?: AbortSignal) => Promise<PickupRegistry>;
  verifyCode: (registry: PickupRegistry, code: string) => PickupVerificationResult;
}
