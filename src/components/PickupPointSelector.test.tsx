import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PickupPointSelector } from './PickupPointSelector';
import { verifyPickupPointCode } from '../services/pickupRegistryService';
import type { PickupPointRepository, PickupRegistry } from '../types/pickupPoint';

const mockRegistry: PickupRegistry = {
  verifiedAt: '2026-11-28',
  source: 'https://www.cdek.ru/ru/offices/',
  points: [
    {
      code: 'MSK2692',
      city: 'Москва',
      address: 'пер. Большой Афанасьевский, 22',
      availableForPickup: true,
    },
    {
      code: 'MSK2626',
      city: 'Москва',
      address: 'ул. Шаболовка, 29к2',
      availableForPickup: false,
    },
    {
      code: 'SPB289',
      city: 'Санкт-Петербург',
      address: 'пр-т Литейный, 15 лит. А, 11-Н',
      availableForPickup: true,
    },
  ],
};

function createMockRepository(
  loadRegistry: PickupPointRepository['loadRegistry'],
): PickupPointRepository {
  return {
    loadRegistry,
    verifyCode: verifyPickupPointCode,
  };
}

describe('PickupPointSelector', () => {
  it('filters out unavailable points, displays verified date, confirms selection, and resets on search change', async () => {
    const user = userEvent.setup();
    const repository = createMockRepository(async () => mockRegistry);

    render(<PickupPointSelector repository={repository} />);

    expect(await screen.findByText('28.11.2026')).toBeInTheDocument();
    expect(screen.getByText('MSK2692')).toBeInTheDocument();
    expect(screen.getByText('SPB289')).toBeInTheDocument();
    expect(screen.queryByText('MSK2626')).not.toBeInTheDocument();

    const confirmButton = screen.getByRole('button', { name: 'Подтвердить выбор' });
    expect(confirmButton).toBeDisabled();

    await user.click(screen.getByText('MSK2692'));
    expect(confirmButton).toBeEnabled();

    await user.click(confirmButton);
    expect(screen.getByText('Пункт выдачи подтверждён')).toBeInTheDocument();
    expect(screen.getByText('Москва, пер. Большой Афанасьевский, 22')).toBeInTheDocument();

    const searchInput = screen.getByLabelText('Город, адрес или код ПВЗ');
    await user.type(searchInput, 'Санкт-Петербург');

    expect(screen.queryByText('Пункт выдачи подтверждён')).not.toBeInTheDocument();
    expect(confirmButton).toBeDisabled();
    expect(screen.getByText('SPB289')).toBeInTheDocument();
    expect(screen.queryByText('MSK2692')).not.toBeInTheDocument();
  });

  it('shows empty state and keeps confirmation disabled when nothing matches', async () => {
    const user = userEvent.setup();
    const repository = createMockRepository(async () => mockRegistry);

    render(<PickupPointSelector repository={repository} />);

    const searchInput = await screen.findByLabelText('Город, адрес или код ПВЗ');
    await user.type(searchInput, 'Красная площадь, 1');

    expect(screen.getByText('Пункты выдачи не найдены')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Подтвердить выбор' })).toBeDisabled();
  });

  it('shows load error and allows retrying registry load', async () => {
    const user = userEvent.setup();
    const loadMock = vi
      .fn<PickupPointRepository['loadRegistry']>()
      .mockRejectedValueOnce(new Error('Сеть недоступна'))
      .mockResolvedValueOnce(mockRegistry);

    const repository = createMockRepository(loadMock);
    render(<PickupPointSelector repository={repository} />);

    expect(
      await screen.findByText('Не удалось загрузить данные о пунктах выдачи'),
    ).toBeInTheDocument();
    expect(screen.getByText('Сеть недоступна')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Повторить загрузку' }));

    await waitFor(() => {
      expect(screen.getByText('MSK2692')).toBeInTheDocument();
    });
    expect(loadMock).toHaveBeenCalledTimes(2);
  });
});
