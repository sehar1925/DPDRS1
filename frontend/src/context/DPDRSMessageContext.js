import React, {
  createContext,
  useContext,
} from 'react';

import DPDRSMessage from '../components/DPDRSMessage';
import useDPDRSMessage from '../hooks/useDPDRSMessage';

const DPDRSMessageContext = createContext(null);

export const DPDRSMessageProvider = ({ children }) => {
  const {
    showMessage,
    hideMessage,
    messageProps,
  } = useDPDRSMessage();

  return (
    <DPDRSMessageContext.Provider
      value={{
        showMessage,
        hideMessage,
      }}
    >
      {children}

      <DPDRSMessage {...messageProps} />
    </DPDRSMessageContext.Provider>
  );
};

export const useGlobalDPDRSMessage = () => {
  const context = useContext(DPDRSMessageContext);

  if (!context) {
    throw new Error(
      'useGlobalDPDRSMessage must be used inside DPDRSMessageProvider'
    );
  }

  return context;
};