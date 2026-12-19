import React from 'react';
import { IraqThreatMapSection } from '../components/IraqThreatMapSection';
import { useApp } from '../context/AppContext';

export function IraqThreatMapPage() {
  const { lang } = useApp();
  return <IraqThreatMapSection lang={lang} standalone />;
}
