type Props = {
  title: string
  message: string
  onRetry: () => void
}

export default function ErrorState({ title, message, onRetry }: Props) {
  return (
    <div role="alert" className="flex flex-col items-center px-6 py-16 text-center">
      <h2 className="text-xl">{title}</h2>
      <p className="mt-1.5 max-w-sm text-muted">{message}</p>
      <button type="button" onClick={onRetry} className="btn-primary mt-5">
        Try again
      </button>
    </div>
  )
}
