
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

import { Alert, Platform } from 'react-native';
import DPDRSMessage from '../components/DPDRSMessage';

const MessageContext = createContext(null);

const getMessageType = (title = '') => {
  const value = String(title).toLowerCase();

  if (/success|updated|completed|sent/.test(value)) return 'success';
  if (/error|failed|failure|wrong/.test(value)) return 'error';
  if (/warning|attention|required/.test(value)) return 'warning';

  return 'info';
};

export const useGlobalDPDRSMessage = () => {
  const context = useContext(MessageContext);

  if (!context) {
    throw new Error(
      'useGlobalDPDRSMessage must be used inside DPDRSMessageProvider'
    );
  }

  return context;
};

export default function DPDRSMessageProvider({ children }) {
  const [dialog, setDialog] = useState({
    visible: false,
    title: '',
    message: '',
    type: 'info',
    buttons: [],
  });

  const hideMessage = useCallback(() => {
    setDialog((previous) => ({
      ...previous,
      visible: false,
      buttons: [],
    }));
  }, []);

  const showMessage = useCallback(
    ({ title, message, type, buttons } = {}) => {
      const safeButtons =
        Array.isArray(buttons) && buttons.length
          ? buttons
          : [{ text: 'OK' }];

      setDialog({
        visible: true,
        title: title || 'Information',
        message: String(message ?? ''),
        type: type || getMessageType(title),
        buttons: safeButtons.map((button, index) => ({
          ...button,
          text: button.text || (index === 0 ? 'OK' : 'Cancel'),
          onPress: () => {
            hideMessage();
            if (typeof button.onPress === 'function') {
              button.onPress();
            }
          },
        })),
      });
    },
    [hideMessage]
  );

  useEffect(() => {
    const originalAlert = Alert.alert;

    const patchedAlert = (title, message, buttons, options = {}) => {
      showMessage({
        title: title || 'Information',
        message: message || '',
        buttons,
      });
    };

    Alert.alert = patchedAlert;

    let originalWindowAlert;

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      originalWindowAlert = window.alert;

      window.alert = (message) => {
        showMessage({
          title: 'Information',
          message: String(message ?? ''),
        });
      };
    }

    return () => {
      Alert.alert = originalAlert;

      if (
        Platform.OS === 'web' &&
        typeof window !== 'undefined' &&
        originalWindowAlert
      ) {
        window.alert = originalWindowAlert;
      }
    };
  }, [showMessage]);

  return (
    <MessageContext.Provider value={{ showMessage, hideMessage }}>
      {children}

      <DPDRSMessage
        visible={dialog.visible}
        title={dialog.title}
        message={dialog.message}
        type={dialog.type}
        buttons={dialog.buttons}
        onConfirm={hideMessage}
        onCancel={hideMessage}
      />
    </MessageContext.Provider>
  );
}
