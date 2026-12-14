import { useId, useState } from 'react';
import { accentColors, accentHex, parseAccentHex, type AppearancePreferences } from '../../../shared/accent-colors';
import { ACCENT_CHOICES, THEMES } from '../../../shared/design.generated';
import { t } from '../i18n/i18n';
import { Button, Icon, Input } from '../ui/components';

interface Props {
  appearance: AppearancePreferences;
  onSave: (patch: Partial<AppearancePreferences>) => Promise<void>;
}

export function AppearanceSettings({ appearance: { theme, accent }, onSave }: Props) {
  const [editingCustom, setEditingCustom] = useState(false);
  const [hexDraft, setHexDraft] = useState<string | null>(null);
  const [invalidHex, setInvalidHex] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const hintId = useId();
  const custom = editingCustom || accent.kind === 'custom';
  const hex = accentHex(theme, accent);
  const showHint = accent.kind === 'custom' && accentColors(theme, accent).lightened;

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
    <section className="appearance-settings">
      <h2 className="text-section">{t('appearance.title')}</h2>
      <fieldset>
        <legend className="text-label">{t('appearance.theme')}</legend>
        <div className="appearance-themes">
          {THEMES.map((id) => (
            <Button key={id} aria-pressed={theme === id} onClick={() => void save({ theme: id })}>
              {t(`appearance.${id}`)}
            </Button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-label">{t('appearance.accent')}</legend>
        <div className="appearance-swatches">
          {ACCENT_CHOICES.map((id) => (
            <div className="appearance-swatch text-caption" key={id}>
              <Button iconOnly style={{ backgroundColor: `var(--accent-choice-${id})` }}
                aria-pressed={accent.kind === 'choice' && accent.id === id}
                onClick={() => {
                  setEditingCustom(false);
                  clearHexDraft();
                  void save({ accent: { kind: 'choice', id } });
                }}>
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
            {showHint && <p id={hintId} className="appearance-hint text-label" role="status">{t('appearance.lightened')}</p>}
          </div>
        )}
      </fieldset>
      {saveFailed && <p className="wb-field-error-text text-label" role="alert">{t('appearance.saveFailed')}</p>}
    </section>
  );
}
