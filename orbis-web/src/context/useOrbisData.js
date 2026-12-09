import { createContext, useContext } from 'react';

export const OrbisDataContext = createContext(null);

export function useOrbisData() {
  const ctx = useContext(OrbisDataContext);
  if (!ctx) throw new Error('useOrbisData must be used inside OrbisDataProvider');
  return ctx;
}
