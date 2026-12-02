import { useState } from 'react';
import type { AppState } from '../../../shared/api';
import { checkAuthorName } from '../../../shared/validation';
import { api, codeOf } from '../api/client';
import { errorText, t } from '../i18n/i18n';
import { Button, Dialog, Icon, Input } from '../ui/components';

/** First start: ask for the Author's name. */
export function WelcomeScreen({ onDone }: { onDone: (state: AppState) => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = checkAuthorName(name);
    if (problem) return setError(errorText(problem));
    try {
      onDone(await api.setAuthorName(name));
    } catch (err) {
      setError(errorText(codeOf(err)));
    }
  };

  return (
    <main className="center-screen">
      <form className="welcome" onSubmit={submit}>
        <span className="welcome-mark">
          <Icon name="world" size={24} />
        </span>
        <h1 className="welcome-title text-title">{t('welcome.title')}</h1>
        <p className="welcome-body text-ui">{t('welcome.body')}</p>
        <Input
          label={t('welcome.nameLabel')}
          placeholder={t('welcome.namePlaceholder')}
          value={name}
          error={error}
          autoFocus
          onChange={(e) => setName(e.target.value)}
        />
        <div className="welcome-actions">
          <Button variant="primary" type="submit">
            {t('welcome.continue')}
          </Button>
        </div>
      </form>
    </main>
  );
}

export function AuthorDialog({ current, onSaved, onClose }: { current: string; onSaved: (s: AppState) => void; onClose: () => void }) {
  const [name, setName] = useState(current);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const problem = checkAuthorName(name);
    if (problem) return setError(errorText(problem));
    try {
      onSaved(await api.setAuthorName(name));
    } catch (err) {
      setError(errorText(codeOf(err)));
    }
  };

  return (
    <Dialog
      title={t('authorDialog.title')}
      onClose={onClose}
      onSubmit={submit}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('authorDialog.cancel')}
          </Button>
          <Button variant="primary" type="submit">
            {t('authorDialog.save')}
          </Button>
        </>
      }
    >
      <div className="form-stack">
        <p className="form-text">{t('authorDialog.body')}</p>
        <Input label={t('welcome.nameLabel')} value={name} error={error} onChange={(e) => setName(e.target.value)} />
      </div>
    </Dialog>
  );
}
