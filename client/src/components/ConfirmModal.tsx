import { useState } from 'react'
import { getErrorMessage } from '../http/makeHttp'
import Modal from './Modal'

type Props = {
  title: string
  message: string
  buttonText: string
  onConfirm: () => Promise<void>
  onClose: () => void
}

export default function ConfirmModal({ title, message, buttonText, onConfirm, onClose }: Props) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleConfirm() {
    setSaving(true)
    setError('')
    try {
      await onConfirm()
      onClose()
    } catch (error) {
      setError(getErrorMessage(error))
      setSaving(false)
    }
  }

  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-muted [overflow-wrap:anywhere]">{message}</p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" data-autofocus onClick={onClose} className="btn-secondary">
          Cancel
        </button>
        <button type="button" onClick={handleConfirm} disabled={saving} className="btn-danger">
          {buttonText}
        </button>
      </div>
    </Modal>
  )
}
