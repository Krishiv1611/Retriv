import GoogleIcon from '../components/GoogleIcon'
import Logo from '../components/Logo'
import { googleLoginUrl } from '../api/auth'

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh place-items-center p-5">
      <div className="flex w-full max-w-sm flex-col items-center rounded-[28px] bg-surface px-8 py-12 text-center shadow-card">
        <Logo size={56} />
        <h1 className="mt-6 text-[28px] leading-tight">Sign in to Retriv</h1>
        <p className="mt-2 text-muted">Upload your documents and ask questions about them.</p>
        <a
          href={googleLoginUrl}
          className="btn mt-8 h-12 w-full border border-line hover:bg-hover"
        >
          <GoogleIcon />
          Continue with Google
        </a>
      </div>
    </main>
  )
}
