import { LoaderCircle } from 'lucide-react'

export default function Spinner({ size = 22 }: { size?: number }) {
  return <LoaderCircle size={size} role="status" aria-label="Loading" className="animate-spin" />
}
