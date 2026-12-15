import { Select, SelectItem } from '@carbon/react';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './login.module.scss';

const loginLocaleStorageKey = 'sihsalus.login.locale';

export interface LoginLanguageOption {
  locale: string;
  label: string;
}

interface LanguageSwitcherProps {
  locales: Array<LoginLanguageOption>;
}

function normalizeLocale(locale: string) {
  return locale.replace('_', '-');
}

function getLanguageFamily(locale: string) {
  return normalizeLocale(locale).split('-')[0];
}

function findLocaleMatch(locale: string, locales: Array<LoginLanguageOption>) {
  const normalizedLocale = normalizeLocale(locale);
  return (
    locales.find((option) => normalizeLocale(option.locale) === normalizedLocale)?.locale ??
    locales.find((option) => getLanguageFamily(option.locale) === getLanguageFamily(normalizedLocale))?.locale
  );
}

function setDocumentLanguage(locale: string) {
  document.documentElement.setAttribute('lang', normalizeLocale(locale));
}

export function LanguageSwitcher({ locales }: LanguageSwitcherProps) {
  const { i18n, t } = useTranslation();
  const availableLocales = useMemo(() => locales.filter((option) => option.locale && option.label), [locales]);

  const activeLocale = useMemo(() => {
    const currentLocale = i18n.resolvedLanguage || i18n.language || document.documentElement.lang;
    return findLocaleMatch(currentLocale, availableLocales) ?? availableLocales[0]?.locale;
  }, [availableLocales, i18n.language, i18n.resolvedLanguage]);

  useEffect(() => {
    const storedLocale = window.localStorage.getItem(loginLocaleStorageKey);
    const locale = storedLocale
      ? findLocaleMatch(storedLocale, availableLocales)
      : findLocaleMatch(document.documentElement.lang, availableLocales);

    if (locale && normalizeLocale(locale) !== normalizeLocale(i18n.language)) {
      setDocumentLanguage(locale);
      i18n.changeLanguage(normalizeLocale(locale));
    }
  }, [availableLocales, i18n]);

  if (availableLocales.length < 2 || !activeLocale) {
    return null;
  }

  return (
    <Select
      className={styles.languageSwitcher}
      hideLabel
      id="login-language"
      inline
      labelText={t('selectLanguage', 'Select language')}
      onChange={(event) => {
        const locale = normalizeLocale(event.currentTarget.value);
        window.localStorage.setItem(loginLocaleStorageKey, locale);
        setDocumentLanguage(locale);
        i18n.changeLanguage(locale);
      }}
      size="sm"
      value={activeLocale}
    >
      {availableLocales.map(({ locale, label }) => (
        <SelectItem key={locale} lang={normalizeLocale(locale)} text={label} value={locale} />
      ))}
    </Select>
  );
}
