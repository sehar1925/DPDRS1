
import React from 'react';
import AppNavigator from './src/navigation';
import DPDRSMessageProvider from './src/context/DPDRSMessageProvider';

export default function App() {
  return (
    <DPDRSMessageProvider>
      <AppNavigator />
    </DPDRSMessageProvider>
  );
}
