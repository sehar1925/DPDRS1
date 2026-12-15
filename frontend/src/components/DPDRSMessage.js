
import React from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const COLORS = {
  card: '#FFFFFF',
  primary: '#8B72AD',
  light: '#EFE9F6',
  text: '#302B38',
  muted: '#81798A',
  green: '#39866B',
  red: '#B65F59',
  orange: '#B58B42',
  border: '#E8E1ED',
};

const MESSAGE_CONFIG = {
  success: {
    title: 'Success',
    icon: 'checkmark-circle',
    color: COLORS.green,
  },
  error: {
    title: 'Something Went Wrong',
    icon: 'close-circle',
    color: COLORS.red,
  },
  warning: {
    title: 'Attention',
    icon: 'alert-circle',
    color: COLORS.orange,
  },
  info: {
    title: 'Information',
    icon: 'information-circle',
    color: COLORS.primary,
  },
  confirmation: {
    title: 'Please Confirm',
    icon: 'help-circle',
    color: COLORS.primary,
  },
};

const DPDRSMessage = ({
  visible = false,
  type = 'info',
  title,
  message = '',
  confirmText = 'OK',
  cancelText = 'Cancel',
  onConfirm,
  onCancel,
  showCancel = false,
  buttons,
}) => {
  const config = MESSAGE_CONFIG[type] || MESSAGE_CONFIG.info;

  const renderButton = (button, index) => {
    const isCancel = button.style === 'cancel';
    const isDestructive = button.style === 'destructive';

    return (
      <TouchableOpacity
        key={`${button.text}-${index}`}
        style={[
          styles.button,
          isCancel ? styles.cancelButton : styles.confirmButton,
          isDestructive && styles.destructiveButton,
        ]}
        onPress={button.onPress}
        activeOpacity={0.85}
      >
        <Text
          style={[
            styles.buttonText,
            isCancel && styles.cancelText,
            isDestructive && styles.destructiveText,
          ]}
        >
          {button.text}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel || onConfirm}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View
            style={[
              styles.iconContainer,
              { backgroundColor: `${config.color}18` },
            ]}
          >
            <Ionicons
              name={config.icon}
              size={36}
              color={config.color}
            />
          </View>

          <Text style={styles.title}>
            {title || config.title}
          </Text>

          <Text style={styles.message}>
            {message}
          </Text>

          <View style={styles.actions}>
            {Array.isArray(buttons) && buttons.length > 0 ? (
              buttons.map(renderButton)
            ) : (
              <>
                {showCancel && (
                  <TouchableOpacity
                    style={[styles.button, styles.cancelButton]}
                    onPress={onCancel}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.buttonText, styles.cancelText]}>
                      {cancelText}
                    </Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={[styles.button, styles.confirmButton]}
                  onPress={onConfirm}
                  activeOpacity={0.85}
                >
                  <Text style={styles.buttonText}>
                    {confirmText}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(30, 24, 38, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '90%',
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  iconContainer: {
    width: 66,
    height: 66,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 19,
    fontWeight: '900',
    color: COLORS.text,
    textAlign: 'center',
  },
  message: {
    fontSize: 14,
    color: COLORS.muted,
    textAlign: 'center',
    lineHeight: 22,
    marginTop: 12,
    marginBottom: 22,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: '100%',
    gap: 10,
  },
  button: {
    flex: 1,
    minWidth: 100,
    padding: 13,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButton: {
    backgroundColor: COLORS.light,
  },
  confirmButton: {
    backgroundColor: COLORS.primary,
  },
  destructiveButton: {
    backgroundColor: '#FCEDEC',
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    textAlign: 'center',
  },
  cancelText: {
    color: COLORS.primary,
  },
  destructiveText: {
    color: COLORS.red,
  },
});

export default DPDRSMessage;
