import React, { useMemo } from 'react';
import type { AppState } from '../types';
import { buildPublicPortfolioDataFromApp } from '../services/publicPortfolio';
import { PublicPortfolioView } from './PublicPortfolioView';

interface MonPortfolioViewProps {
  state: AppState;
}

export const MonPortfolioView: React.FC<MonPortfolioViewProps> = ({ state }) => {
  const publicData = useMemo(
    () => buildPublicPortfolioDataFromApp(state.profile, state.portfolio),
    [state.profile, state.portfolio]
  );

  return (
    <PublicPortfolioView
      data={publicData}
      initialLanguage={state.language}
      embedded
    />
  );
};
