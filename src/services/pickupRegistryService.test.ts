import { describe, expect, it } from 'vitest';
import {
  filterAvailablePickupPoints,
  verifyPickupPointCode,
} from './pickupRegistryService';
import type { PickupRegistry } from '../types/pickupPoint';

const sampleRegistry: PickupRegistry = {
  verifiedAt: '2026-11-28',
  source: 'https://www.cdek.ru/ru/offices/',
  points: [
    {
      code: 'MSK2692',
      city: 'Москва',
      address: 'пер. Большой Афанасьевский, 22',
      availableForPickup: true,
      weightLimit: 'до 35 кг',
    },
    {
      code: 'MSK2626',
      city: 'Москва',
      address: 'ул. Шаболовка, 29к2',
      availableForPickup: false,
      weightLimit: 'до 15 кг',
    },
    {
      code: 'SPB289',
      city: 'Санкт-Петербург',
      address: 'пр-т Литейный, 15 лит. А, 11-Н',
      availableForPickup: true,
      weightLimit: 'до 100 кг',
    },
  ],
};

describe('filterAvailablePickupPoints', () => {
  it('excludes points unavailable for pickup even when query is empty', () => {
    const results = filterAvailablePickupPoints(sampleRegistry.points, '');
    expect(results.map((point) => point.code)).toEqual(['MSK2692', 'SPB289']);
  });

  it('finds points by city, address fragment, or code ignoring case and extra spaces', () => {
    expect(
      filterAvailablePickupPoints(sampleRegistry.points, '  мОсКвА   афанасьевский  ').map(
        (point) => point.code,
      ),
    ).toEqual(['MSK2692']);

    expect(
      filterAvailablePickupPoints(sampleRegistry.points, '  spb289 ').map(
        (point) => point.code,
      ),
    ).toEqual(['SPB289']);

    expect(
      filterAvailablePickupPoints(sampleRegistry.points, 'Литейный').map((point) => point.code),
    ).toEqual(['SPB289']);
  });

  it('never returns unavailable points even when searching by their exact code or address', () => {
    expect(filterAvailablePickupPoints(sampleRegistry.points, 'MSK2626')).toEqual([]);
    expect(filterAvailablePickupPoints(sampleRegistry.points, 'Шаболовка, 29к2')).toEqual([]);
  });
});

describe('verifyPickupPointCode', () => {
  it('confirms an existing available pickup point from registry', () => {
    const result = verifyPickupPointCode(sampleRegistry, ' msk2692 ');
    expect(result).toEqual({
      ok: true,
      point: sampleRegistry.points[0],
    });
  });

  it('rejects an unknown pickup point code', () => {
    const result = verifyPickupPointCode(sampleRegistry, 'UNKNOWN999');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('not_found');
    }
  });

  it('rejects a pickup point that is unavailable for pickup', () => {
    const result = verifyPickupPointCode(sampleRegistry, 'MSK2626');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('unavailable');
    }
  });
});
