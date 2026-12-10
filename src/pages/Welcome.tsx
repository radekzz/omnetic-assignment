import type {CSSProperties} from 'react';
import {useTranslation} from 'react-i18next';
import {colors, fontSizes} from '../theme/tokens';

const styles = {
  center: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100vh',
    padding: '40px',
  },
  stack: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '10px',
    width: '100%',
    maxWidth: '600px',
  },
  message: {
    fontSize: fontSizes.heading[2],
    color: colors.text.primary,
  },
} satisfies Record<string, CSSProperties>;

export function Welcome() {
  const {t} = useTranslation();

  return (
    <div style={styles.center}>
      <div style={styles.stack}>
        <p style={styles.message}>{t('welcome.message')}</p>
      </div>
    </div>
  );
}
