import type {
  PickupPoint,
  PickupPointRepository,
  PickupRegistry,
  PickupVerificationResult,
} from '../types/pickupPoint';

const DEFAULT_REGISTRY_URL = `${import.meta.env.BASE_URL}data/pvz-registry.json`;

/**
 * Normalizes user search text: trims edges, collapses repeated whitespace,
 * and converts to lowercase for case-insensitive matching.
 */
export function normalizeSearchText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru-RU');
}

/**
 * Normalizes a CDEK pickup point code for exact comparison.
 */
export function normalizePickupCode(code: string): string {
  return code.trim().replace(/\s+/g, '').toUpperCase();
}

/**
 * Filters registry points by city, address fragment, or code,
 * returning only points available for pickup.
 */
export function filterAvailablePickupPoints(
  points: readonly PickupPoint[],
  rawQuery: string,
): PickupPoint[] {
  const normalizedQuery = normalizeSearchText(rawQuery);
  const availablePoints = points.filter((point) => point.availableForPickup);

  if (!normalizedQuery) {
    return availablePoints;
  }

  const tokens = normalizedQuery.split(' ');

  return availablePoints.filter((point) => {
    const searchable = normalizeSearchText(`${point.city} ${point.address} ${point.code}`);
    return tokens.every((token) => searchable.includes(token));
  });
}

/**
 * Verifies that the provided code exists in the loaded registry
 * and belongs to a pickup point available for pickup.
 */
export function verifyPickupPointCode(
  registry: PickupRegistry,
  rawCode: string,
): PickupVerificationResult {
  const normalizedCode = normalizePickupCode(rawCode);

  if (!normalizedCode) {
    return {
      ok: false,
      reason: 'not_found',
      message: 'Код пункта выдачи не указан.',
    };
  }

  const matchedPoint = registry.points.find(
    (point) => normalizePickupCode(point.code) === normalizedCode,
  );

  if (!matchedPoint) {
    return {
      ok: false,
      reason: 'not_found',
      message: `Пункт выдачи с кодом «${normalizedCode}» не найден в загруженном реестре.`,
    };
  }

  if (!matchedPoint.availableForPickup) {
    return {
      ok: false,
      reason: 'unavailable',
      message: `Пункт выдачи ${matchedPoint.code} (${matchedPoint.city}, ${matchedPoint.address}) недоступен для выдачи.`,
    };
  }

  return {
    ok: true,
    point: matchedPoint,
  };
}

function isValidPickupPoint(item: unknown): item is PickupPoint {
  if (typeof item !== 'object' || item === null) {
    return false;
  }

  const candidate = item as Record<string, unknown>;
  return (
    typeof candidate.code === 'string' &&
    candidate.code.trim().length > 0 &&
    typeof candidate.city === 'string' &&
    candidate.city.trim().length > 0 &&
    typeof candidate.address === 'string' &&
    candidate.address.trim().length > 0 &&
    typeof candidate.availableForPickup === 'boolean' &&
    (candidate.weightLimit === undefined || typeof candidate.weightLimit === 'string')
  );
}

function parsePickupRegistry(payload: unknown): PickupRegistry {
  if (typeof payload !== 'object' || payload === null) {
    throw new Error('Некорректный формат реестра ПВЗ.');
  }

  const data = payload as Record<string, unknown>;
  if (
    typeof data.verifiedAt !== 'string' ||
    typeof data.source !== 'string' ||
    !Array.isArray(data.points) ||
    !data.points.every(isValidPickupPoint)
  ) {
    throw new Error('Реестр ПВЗ повреждён или не содержит обязательных полей.');
  }

  return {
    verifiedAt: data.verifiedAt,
    source: data.source,
    points: data.points,
  };
}

/**
 * Creates a repository backed by a static JSON registry.
 * Can be swapped for an official CDEK API adapter without changing UI components.
 */
export function createStaticJsonPickupRepository(
  registryUrl: string = DEFAULT_REGISTRY_URL,
  fetcher: typeof fetch = fetch,
): PickupPointRepository {
  return {
    async loadRegistry(signal?: AbortSignal): Promise<PickupRegistry> {
      const response = await fetcher(registryUrl, {
        cache: 'no-store',
        signal,
      });

      if (!response.ok) {
        throw new Error(`Не удалось загрузить реестр ПВЗ (HTTP ${response.status}).`);
      }

      const json: unknown = await response.json();
      return parsePickupRegistry(json);
    },
    verifyCode: verifyPickupPointCode,
  };
}

export const defaultPickupRepository: PickupPointRepository = createStaticJsonPickupRepository();
