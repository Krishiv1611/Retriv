import { useState, type FormEvent } from 'react'
import { getErrorMessage } from '../http/makeHttp'
import Modal from './Modal'

type Props = {
  title: string
  label: string
  defaultValue?: string
  placeholder?: string
  buttonText: string
  onSave: (value: string) => Promise<void>
  onClose: () => void
}

// one modal for everything that only needs a name: projects, documents and the user
export default function NameModal(props: Props) {
  const { title, label, defaultValue = '', placeholder, buttonText, onSave, onClose } = props
  const [value, setValue] = useState(defaultValue)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSave(value.trim())
      onClose()
    } catch (error) {
      setError(getErrorMessage(error))
      setSaving(false)
    }
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <label htmlFor="name-input" className="mb-1.5 block text-sm font-medium">
          {label}
        </label>
        <input
          id="name-input"
          data-autofocus
          className="input"
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          onChange={(e) => setValue(e.target.value)}
        />
        {error && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={!value.trim() || saving} className="btn-primary">
            {buttonText}
          </button>
        </div>
      </form>
    </Modal>
  )
}
