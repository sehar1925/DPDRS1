
import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor:"#F7F4EE",
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 40,
  },

  logoContainer: {
    width: 142,
    height: 142,
    borderRadius: 71,
    backgroundColor: '#EAE2F3',
    borderWidth: 2,
    borderColor: '#D8C9E8',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,

    shadowColor: '#8B72AD',
    shadowOffset: {
      width: 0,
      height: 8,
    },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 7,
  },

  logoIcon: {
    color: '#8B72AD',
  },

  appName: {
    fontSize: 39,
    fontWeight: '800',
    color: '#59466F',
    letterSpacing: 4,
    marginBottom: 10,
  },

  tagline: {
    fontSize: 11,
    fontWeight: '700',
    color: '#8B72AD',
    letterSpacing: 1.5,
    textAlign: 'center',
    marginBottom: 22,
  },

  description: {
    fontSize: 14,
    lineHeight: 23,
    color: '#777080',
    textAlign: 'center',
    fontWeight: '500',
    marginBottom: 48,
  },

  loading: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  loadingText: {
    fontSize: 12,
    color: '#8B72AD',
    marginTop: 14,
    fontWeight: '600',
    letterSpacing: 0.3,
    textAlign: 'center',
  },

  footer: {
    position: 'absolute',
    bottom: 30,
    alignItems: 'center',
  },

  footerText: {
    fontSize: 10,
    color: '#A49AAE',
    fontWeight: '700',
    letterSpacing: 2,
  },
});

export default styles;
