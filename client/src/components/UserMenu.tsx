import { KeyRound, LogOut, Pencil } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'react-toastify'
import { useAuth } from '../context/AuthContext'
import { getErrorMessage } from '../http/makeHttp'
import Menu from './Menu'
import NameModal from './NameModal'
import SettingsModal from './SettingsModal'

export default function UserMenu() {
  const { user, updateName, logout } = useAuth()
  const [editing, setEditing] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)

  if (!user) return null

  async function handleLogout() {
    try {
      await logout()
    } catch (error) {
      toast.error(getErrorMessage(error))
    }
  }

  return (
    <>
      <Menu
        label="Account"
        className="size-9 shrink-0 overflow-hidden rounded-full"
        items={[
          { label: 'Edit name', icon: <Pencil size={16} />, onClick: () => setEditing(true) },
          {
            label: 'AI settings',
            icon: <KeyRound size={16} />,
            onClick: () => setSettingsOpen(true),
          },
          { label: 'Log out', icon: <LogOut size={16} />, onClick: handleLogout },
        ]}
      >
        {user.image ? (
          <img
            src={user.image}
            alt=""
            referrerPolicy="no-referrer"
            className="size-full object-cover"
          />
        ) : (
          <span className="grid size-full place-items-center bg-fill font-semibold">
            {user.name.charAt(0).toUpperCase()}
          </span>
        )}
      </Menu>

      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}

      {editing && (
        <NameModal
          title="Edit name"
          label="Your name"
          defaultValue={user.name}
          buttonText="Save"
          onSave={updateName}
          onClose={() => setEditing(false)}
        />
      )}
    </>
  )
}
