export {
  decideInitialLanguage,
  isCourseForAudience,
  localeForLanguageTag,
  type InitialLanguage,
  type InitialLanguageInput,
} from './language.ts';
export {
  audienceHtmlLang,
  audienceLanguageName,
  courseAudience,
  courseIdFromPrefix,
  courseMeta,
  courseTargetLocale,
  targetHtmlLang,
  targetLanguageName,
  voiceLocales,
  type CourseLike,
} from './course.ts';
export { languageStorageKey, readStoredLanguage, writeStoredLanguage } from './device.ts';
export {
  isAccountRoute,
  LanguageGate,
  LanguageProvider,
  useLanguage,
} from './LanguageProvider.tsx';
export { LanguageChooser, type LanguageChooserProps } from './LanguageChooser.tsx';
export { LanguageSwitch, type LanguageSwitchProps } from './LanguageSwitch.tsx';
export { WrongAudience, type WrongAudienceProps } from './WrongAudience.tsx';
