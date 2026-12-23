import { useId, useState, type CSSProperties } from 'react';
import { APPEARANCE_TOGGLES, DISCARDED_LIST_MODES, LINK_SUGGESTION_STYLES, accentColors, accentHex, parseAccentHex, type Accent, type AppearancePreferences } from '../../../shared/accent-colors';
import { ACCENT_CHOICES, THEMES, THEME_PREVIEW } from '../../../shared/design.generated';
import { t } from '../i18n/i18n';
import { Button, Checkbox, Icon, Input } from '../ui/components';
import { SettingsRow } from '../ui/SettingsRow';

interface Props {
  appearance: AppearancePreferences;
  canonStatusEnabled: boolean;
  onSave: (patch: Partial<AppearancePreferences>) => Promise<void>;
}

export function AppearanceSettings({ appearance, canonStatusEnabled, onSave }: Props) {
  const { theme, accent } = appearance;
  const [editingCustom, setEditingCustom] = useState(false);
  const [hexDraft, setHexDraft] = useState<string | null>(null);
  const [invalidHex, setInvalidHex] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const hintId = useId();
  const custom = editingCustom || accent.kind === 'custom';
  const hex = accentHex(theme, accent);
  const themeDefault = accentColors(theme, { kind: 'theme' }).variables;
  const showHint = accent.kind === 'custom' && accentColors(theme, accent).textAdjusted;

  const save = async (patch: Partial<AppearancePreferences>) => {
    try {
      await onSave(patch);
      setSaveFailed(false);
      return true;
    } catch {
      setSaveFailed(true);
      return false;
    }
  };

  const clearHexDraft = () => {
    setHexDraft(null);
    setInvalidHex(false);
  };

  const selectAccent = (next: Accent) => {
    setEditingCustom(false);
    clearHexDraft();
    void save({ accent: next });
  };

  const commitHex = async (value: string) => {
    const next = parseAccentHex(value);
    if (!next) {
      setInvalidHex(true);
      return;
    }
    setInvalidHex(false);
    if (await save({ accent: { kind: 'custom', hex: next } })) {
      setHexDraft((draft) => draft === value ? null : draft);
    }
  };

  return (
    <section className="settings-section">
      <h2 className="text-section">{t('appearance.title')}</h2>
      <SettingsRow label={t('appearance.theme')} group>
        <div className="appearance-themes">
          {THEMES.map((id) => {
            const preview = THEME_PREVIEW[id];
            const style = {
              '--preview-surface': preview.surface,
              '--preview-hover': preview.hover,
              '--preview-ink': preview.ink,
              '--preview-line': preview.line,
            } as CSSProperties;
            return (
              <Button key={id} style={style} aria-pressed={theme === id} onClick={() => void save({ theme: id })}>
                <span className="appearance-theme-preview">
                  <span className="appearance-theme-dots" aria-hidden="true">
                    <span style={{ backgroundColor: preview.raised }} />
                    <span style={{ backgroundColor: preview.accent }} />
                  </span>
                  <span>{t(`appearance.${id}`)}</span>
                </span>
              </Button>
            );
          })}
        </div>
      </SettingsRow>
      <SettingsRow label={t('appearance.accent')} group>
        <div className="appearance-swatches">
          <div className="appearance-swatch text-caption">
            <Button iconOnly icon="link"
              style={{ backgroundColor: themeDefault['--accent'], color: themeDefault['--on-accent'] }}
              aria-pressed={accent.kind === 'theme'} onClick={() => selectAccent({ kind: 'theme' })}>
              {t('appearance.themeDefault')}
            </Button>
            <span aria-hidden="true">{t('appearance.themeDefault')}</span>
          </div>
          {ACCENT_CHOICES.map((id) => (
            <div className="appearance-swatch text-caption" key={id}>
              <Button iconOnly style={{ backgroundColor: `var(--accent-choice-${id})` }}
                aria-pressed={accent.kind === 'choice' && accent.id === id}
                onClick={() => selectAccent({ kind: 'choice', id })}>
                {t(`appearance.${id}`)}
              </Button>
              <span aria-hidden="true">{t(`appearance.${id}`)}</span>
            </div>
          ))}
          <label className="appearance-swatch text-caption">
            <span className="wb-btn wb-btn-icon appearance-custom-swatch" data-selected={accent.kind === 'custom'}>
              {accent.kind !== 'custom' && <Icon name="plus" />}
              <input className="appearance-picker" type="color" aria-label={t('appearance.chooseCustom')}
                value={parseAccentHex(hexDraft) ?? hex}
                onClick={() => setEditingCustom(true)}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setHexDraft(value);
                  void commitHex(value);
                }} />
            </span>
            <span aria-hidden="true">{t('appearance.custom')}</span>
          </label>
        </div>
        {custom && (
          <div className="appearance-custom">
            <Input className="appearance-hex" label={t('appearance.hex')} value={hexDraft ?? hex}
              autoComplete="off" spellCheck={false}
              error={invalidHex ? t('appearance.invalidHex') : null}
              {...(showHint && !invalidHex ? { 'aria-describedby': hintId } : {})}
              onChange={(event) => {
                setHexDraft(event.currentTarget.value);
                setInvalidHex(false);
              }}
              onBlur={() => {
                if (hexDraft !== null) void commitHex(hexDraft);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && hexDraft !== null) void commitHex(hexDraft);
                if (event.key === 'Escape' && hexDraft !== null) {
                  event.stopPropagation();
                  clearHexDraft();
                }
              }} />
            {showHint && <p id={hintId} className="appearance-hint text-label" role="status">{t('appearance.textAdjusted')}</p>}
          </div>
        )}
      </SettingsRow>
      <div className="appearance-toggles">
        {APPEARANCE_TOGGLES.filter((key) => key !== 'showCanonStatusInLists').map((key) => (
          <SettingsRow key={key} label={t(`appearance.toggleGroups.${key}`)}>
            <div className="appearance-toggle-stack">
              <Checkbox label={t(`appearance.toggles.${key}`)} checked={appearance[key]}
                onChange={(checked) => void save({ [key]: checked })} />
              {key === 'underlineEntryNames' && canonStatusEnabled && <>
                <Checkbox label={t('appearance.toggles.showCanonStatusInLists')} checked={appearance.showCanonStatusInLists}
                  onChange={(showCanonStatusInLists) => void save({ showCanonStatusInLists })} />
                <div className="appearance-choice text-ui" role="group" aria-label={t('appearance.discardedEntries')}>
                  <span>{t('appearance.discardedEntries')}</span>
                  {DISCARDED_LIST_MODES.map((mode) => (
                    <Button key={mode} size="sm" aria-pressed={appearance.discardedEntriesInLists === mode}
                      onClick={() => void save({ discardedEntriesInLists: mode })}>{t(`appearance.${mode}`)}</Button>
                  ))}
                </div>
              </>}
              {key === 'linkSuggestions' && (
                <div className="appearance-choice text-ui" role="group" aria-label={t('appearance.linkSuggestionStyle')}>
                  <span>{t('appearance.linkSuggestionStyle')}</span>
                  {LINK_SUGGESTION_STYLES.map((style) => (
                    <Button key={style} size="sm" disabled={!appearance.linkSuggestions}
                      aria-pressed={appearance.linkSuggestionStyle === style} onClick={() => void save({ linkSuggestionStyle: style })}>
                      <span className={`link-suggestion ${style}`}>{t(`appearance.linkSuggestionStyles.${style}`)}</span>
                    </Button>
                  ))}
                </div>
              )}
            </div>
          </SettingsRow>
        ))}
      </div>
      {saveFailed && <p className="wb-field-error-text text-label" role="alert">{t('appearance.saveFailed')}</p>}
    </section>
  );
}
