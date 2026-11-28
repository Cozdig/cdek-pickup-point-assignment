import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  defaultPickupRepository,
  filterAvailablePickupPoints,
} from '../services/pickupRegistryService';
import type {
  PickupPoint,
  PickupPointRepository,
  PickupRegistry,
} from '../types/pickupPoint';

interface PickupPointSelectorProps {
  repository?: PickupPointRepository;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; registry: PickupRegistry };

function formatVerifiedDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }

  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(parsed);
}

export function PickupPointSelector({
  repository = defaultPickupRepository,
}: PickupPointSelectorProps) {
  const searchInputId = useId();
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' });
  const [reloadToken, setReloadToken] = useState(0);

  const [query, setQuery] = useState('');
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [confirmedPoint, setConfirmedPoint] = useState<PickupPoint | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoadState({ status: 'loading' });

    repository
      .loadRegistry(controller.signal)
      .then((registry) => {
        if (!controller.signal.aborted) {
          setLoadState({ status: 'ready', registry });
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        const message =
          error instanceof Error && error.message
            ? error.message
            : 'Произошла ошибка при загрузке реестра пунктов выдачи.';
        setLoadState({ status: 'error', message });
      });

    return () => {
      controller.abort();
    };
  }, [repository, reloadToken]);

  const handleRetry = useCallback(() => {
    setSelectedCode(null);
    setConfirmedPoint(null);
    setVerificationError(null);
    setReloadToken((prev) => prev + 1);
  }, []);

  const handleQueryChange = useCallback((nextQuery: string) => {
    setQuery(nextQuery);
    setSelectedCode(null);
    setConfirmedPoint(null);
    setVerificationError(null);
  }, []);

  const handleSelectPoint = useCallback((code: string) => {
    setSelectedCode(code);
    setConfirmedPoint(null);
    setVerificationError(null);
  }, []);

  const filteredPoints = useMemo(() => {
    if (loadState.status !== 'ready') {
      return [];
    }
    return filterAvailablePickupPoints(loadState.registry.points, query);
  }, [loadState, query]);

  const handleConfirm = useCallback(() => {
    if (loadState.status !== 'ready' || !selectedCode) {
      return;
    }

    const result = repository.verifyCode(loadState.registry, selectedCode);
    if (!result.ok) {
      setConfirmedPoint(null);
      setVerificationError(result.message);
      return;
    }

    setVerificationError(null);
    setConfirmedPoint(result.point);
  }, [loadState, repository, selectedCode]);

  const canConfirm =
    loadState.status === 'ready' &&
    selectedCode !== null &&
    filteredPoints.some((point) => point.code === selectedCode);

  return (
    <main className="page">
      <section className="card" aria-labelledby="pvz-page-title">
        <header className="card-header">
          <div className="brand-row">
            <span className="brand-badge">СДЭК</span>
            <h1 id="pvz-page-title" className="title">
              Выбор пункта выдачи заказов
            </h1>
          </div>
          <p className="subtitle">
            Найдите доступный пункт выдачи по городу, адресу или коду ПВЗ и подтвердите выбор.
          </p>

          {loadState.status === 'ready' && (
            <p className="meta-bar">
              <span>
                Дата проверки данных:{' '}
                <time dateTime={loadState.registry.verifiedAt}>
                  {formatVerifiedDate(loadState.registry.verifiedAt)}
                </time>
              </span>
              <span aria-hidden="true">·</span>
              <a
                href={loadState.registry.source}
                target="_blank"
                rel="noreferrer"
                className="meta-link"
              >
                Каталог СДЭК
              </a>
            </p>
          )}
        </header>

        {loadState.status === 'loading' && (
          <div className="state-box" role="status" aria-live="polite">
            <p className="state-title">Загрузка реестра пунктов выдачи…</p>
          </div>
        )}

        {loadState.status === 'error' && (
          <div className="state-box state-box-error" role="alert">
            <p className="state-title">Не удалось загрузить данные о пунктах выдачи</p>
            <p className="state-description">{loadState.message}</p>
            <button type="button" className="btn btn-secondary" onClick={handleRetry}>
              Повторить загрузку
            </button>
          </div>
        )}

        {loadState.status === 'ready' && (
          <div className="selector-body">
            <div className="search-field">
              <label htmlFor={searchInputId} className="search-label">
                Город, адрес или код ПВЗ
              </label>
              <div className="search-input-wrap">
                <input
                  id={searchInputId}
                  type="search"
                  className="search-input"
                  value={query}
                  onChange={(event) => handleQueryChange(event.target.value)}
                  placeholder="Например: Москва, Полянка или MSK2692"
                  autoComplete="off"
                />
              </div>
            </div>

            {filteredPoints.length === 0 ? (
              <div className="state-box" role="status" aria-live="polite">
                <p className="state-title">Пункты выдачи не найдены</p>
                <p className="state-description">
                  Попробуйте изменить запрос или проверьте, что пункт доступен для выдачи.
                </p>
              </div>
            ) : (
              <fieldset className="points-fieldset">
                <legend className="points-legend">
                  Доступные пункты выдачи ({filteredPoints.length})
                </legend>
                <ul className="points-list">
                  {filteredPoints.map((point) => {
                    const isSelected = selectedCode === point.code;
                    return (
                      <li key={point.code} className="point-item">
                        <label className={`point-card ${isSelected ? 'point-card-selected' : ''}`}>
                          <input
                            type="radio"
                            name="pickup-point"
                            value={point.code}
                            checked={isSelected}
                            onChange={() => handleSelectPoint(point.code)}
                            className="point-radio"
                          />
                          <span className="point-content">
                            <span className="point-top">
                              <span className="point-city">{point.city}</span>
                              <span className="point-code">{point.code}</span>
                            </span>
                            <span className="point-address">{point.address}</span>
                            {point.weightLimit && (
                              <span className="point-extra">Лимит веса: {point.weightLimit}</span>
                            )}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </fieldset>
            )}

            <div className="actions-bar">
              <button
                type="button"
                className="btn btn-primary"
                disabled={!canConfirm}
                onClick={handleConfirm}
              >
                Подтвердить выбор
              </button>
            </div>

            {verificationError && (
              <div className="result-box result-box-error" role="alert">
                <p className="result-title">Выбор не подтверждён</p>
                <p className="result-text">{verificationError}</p>
              </div>
            )}

            {confirmedPoint && (
              <div className="result-box result-box-success" role="status" aria-live="polite">
                <p className="result-title">Пункт выдачи подтверждён</p>
                <dl className="result-details">
                  <div className="result-row">
                    <dt>Код ПВЗ:</dt>
                    <dd>
                      <strong>{confirmedPoint.code}</strong>
                    </dd>
                  </div>
                  <div className="result-row">
                    <dt>Адрес:</dt>
                    <dd>
                      {confirmedPoint.city}, {confirmedPoint.address}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
