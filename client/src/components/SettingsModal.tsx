import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'react-toastify'
import * as api from '../api/settings'
import { getErrorMessage } from '../http/makeHttp'
import type { LlmProviderType, LlmSettingType } from '../types'
import Modal from './Modal'
import Spinner from './Spinner'

const providers: Record<LlmProviderType, { label: string; keyUrl: string }> = {
  gemini: { label: 'Google Gemini', keyUrl: 'https://aistudio.google.com/apikey' },
  openai: { label: 'OpenAI', keyUrl: 'https://platform.openai.com/api-keys' },
  anthropic: { label: 'Anthropic', keyUrl: 'https://platform.claude.com/settings/keys' },
  groq: { label: 'Groq', keyUrl: 'https://console.groq.com/keys' },
  openrouter: { label: 'OpenRouter', keyUrl: 'https://openrouter.ai/settings/keys' },
}

export default function SettingsModal({ onClose }: { onClose: () => void }) {
  const [saved, setSaved] = useState<LlmSettingType | null>(null)
  const [provider, setProvider] = useState<LlmProviderType>('gemini')
  const [apiKey, setApiKey] = useState('')
  const [models, setModels] = useState<string[]>([])
  const [model, setModel] = useState('')
  const [complexModel, setComplexModel] = useState('')
  const [busy, setBusy] = useState<'' | 'loading' | 'models' | 'saving' | 'removing'>('loading')
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .getLlmSetting()
      .then(({ setting }) => {
        setSaved(setting)
        if (setting) setProvider(setting.provider)
      })
      .catch((error) => setError(getErrorMessage(error)))
      .finally(() => setBusy(''))
  }, [])

  const savedKey = saved?.provider === provider ? saved.keyHint : ''
  const hasModels = models.length > 0

  // the models belong to one provider and key, so load them again when one of them changes
  function resetModels() {
    setModels([])
    setModel('')
    setComplexModel('')
    setError('')
  }

  async function loadModels() {
    setBusy('models')
    setError('')
    try {
      const data = await api.getModels(provider, apiKey)
      // keep the saved models selected when they still exist
      const keepSaved = (name?: string) =>
        savedKey && name && data.models.includes(name) ? name : ''
      setModels(data.models)
      setModel(keepSaved(saved?.model) || data.defaultModel)
      setComplexModel(keepSaved(saved?.complexModel))
      if (!data.models.length) setError('This key has no chat models.')
    } catch (error) {
      setError(getErrorMessage(error))
    }
    setBusy('')
  }

  async function saveSetting() {
    setBusy('saving')
    setError('')
    try {
      await api.saveLlmSetting({ provider, model, complexModel, apiKey })
      toast.success('AI settings saved.')
      onClose()
    } catch (error) {
      setError(getErrorMessage(error))
      setBusy('')
    }
  }

  async function removeKey() {
    setBusy('removing')
    try {
      await api.deleteLlmSetting()
      toast.success('API key removed.')
      onClose()
    } catch (error) {
      setError(getErrorMessage(error))
      setBusy('')
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (hasModels) saveSetting()
    else loadModels()
  }

  return (
    <Modal title="AI settings" onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <p className="mb-5 text-sm text-muted">
          Use your own API key for chat, uploads and reports. It's stored encrypted.
        </p>

        <label htmlFor="provider" className="mb-1.5 block text-sm font-medium">
          Provider
        </label>
        <select
          id="provider"
          data-autofocus
          className="input"
          value={provider}
          disabled={busy !== ''}
          onChange={(e) => {
            setProvider(e.target.value as LlmProviderType)
            setApiKey('')
            resetModels()
          }}
        >
          {Object.entries(providers).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>

        <div className="mt-4 mb-1.5 flex items-baseline justify-between text-sm">
          <label htmlFor="api-key" className="font-medium">
            API key
          </label>
          <a
            href={providers[provider].keyUrl}
            target="_blank"
            rel="noreferrer"
            className="text-link hover:underline"
          >
            Get a key
          </a>
        </div>
        <input
          id="api-key"
          type="password"
          className="input"
          value={apiKey}
          disabled={busy !== ''}
          placeholder={savedKey ? `Saved key ending in ${savedKey}` : 'Paste your key'}
          autoComplete="new-password"
          onChange={(e) => {
            setApiKey(e.target.value)
            resetModels()
          }}
        />

        {hasModels && (
          <>
            <label htmlFor="model" className="mt-4 mb-1.5 block text-sm font-medium">
              Model for simple tasks
            </label>
            <select
              id="model"
              className="input"
              value={model}
              disabled={busy !== ''}
              onChange={(e) => setModel(e.target.value)}
            >
              <option value="" disabled>
                Choose a model
              </option>
              {models.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-sm text-muted">
              Quick questions and processing uploads. Choose a cheap one.
            </p>

            <label htmlFor="complex-model" className="mt-4 mb-1.5 block text-sm font-medium">
              Model for complex tasks
            </label>
            <select
              id="complex-model"
              className="input"
              value={complexModel}
              disabled={busy !== ''}
              onChange={(e) => setComplexModel(e.target.value)}
            >
              <option value="">Same as simple tasks</option>
              {models.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-sm text-muted">
              Comparisons, reasoning and final reports. Choose a stronger one.
            </p>
          </>
        )}

        {!hasModels && savedKey && saved && (
          <p className="mt-3 text-sm text-muted">
            Simple tasks: {saved.model}
            <br />
            Complex tasks: {saved.complexModel || saved.model}
          </p>
        )}

        {error && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        )}

        <div className="mt-6 flex items-center justify-end gap-2">
          {saved && (
            <button
              type="button"
              disabled={busy !== ''}
              onClick={removeKey}
              className="mr-auto text-sm text-danger hover:underline disabled:opacity-45"
            >
              Remove key
            </button>
          )}
          <button
            type="submit"
            disabled={busy !== '' || (hasModels ? !model : !apiKey.trim() && !savedKey)}
            className="btn-primary"
          >
            {(busy === 'models' || busy === 'saving') && <Spinner size={16} />}
            {hasModels
              ? busy === 'saving'
                ? 'Testing…'
                : 'Test and save'
              : savedKey && !apiKey
                ? 'Change models'
                : 'Choose models'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
