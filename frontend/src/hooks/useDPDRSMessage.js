
import { useCallback, useState } from 'react';

const INITIAL_MESSAGE = {
  visible: false,
  type: 'info',
  title: '',
  message: '',
  confirmText: 'OK',
  cancelText: 'Cancel',
  showCancel: false,
  onConfirm: null,
  onCancel: null,
};

const useDPDRSMessage = () => {
  const [dialog, setDialog] = useState(INITIAL_MESSAGE);

  const hideMessage = useCallback(() => {
    setDialog(INITIAL_MESSAGE);
  }, []);

  const showMessage = useCallback((options = {}) => {
    setDialog({
      ...INITIAL_MESSAGE,
      ...options,
      visible: true,
    });
  }, []);

  const handleConfirm = useCallback(() => {
    const callback = dialog.onConfirm;
    hideMessage();
    callback?.();
  }, [dialog.onConfirm, hideMessage]);

  const handleCancel = useCallback(() => {
    const callback = dialog.onCancel;
    hideMessage();
    callback?.();
  }, [dialog.onCancel, hideMessage]);

  const messageProps = {
    visible: dialog.visible,
    type: dialog.type,
    title: dialog.title,
    message: dialog.message,
    confirmText: dialog.confirmText,
    cancelText: dialog.cancelText,
    showCancel: dialog.showCancel,
    onConfirm: handleConfirm,
    onCancel: handleCancel,
  };

  return {
    showMessage,
    hideMessage,
    messageProps,
  };
};

export default useDPDRSMessage;
