import { useRef, useState, type FormEvent } from 'react'
import { ArrowRight, Check, Eye, EyeOff, LockKeyhole, Mail, Moon, Sun } from 'lucide-react'
import './login.css'

export type Credentials = Readonly<{email: string, password: string, rememberMe: boolean}>
export type LoginProps = {
  dark: boolean
  onToggleTheme: () => void
  /** Resolve only after confirming the session and redirecting. Reject on failure. */
  onSignIn: (input: Credentials) => Promise<void>
  /** Omit if the identity provider has not been configured. */
  onGoogle?: () => Promise<void>
  /** Omit when password recovery is unavailable. */
  resetHref?: string
  /** Omit when registration is closed. */
  registerHref?: string
  /** For a local preview only. Does not read or submit the password. */
  previewOnly?: boolean
}

export function StudyOSLogin({dark,onToggleTheme,onSignIn,onGoogle,resetHref,registerHref,previewOnly = false}: LoginProps) {
  const [visible,setVisible] = useState(false)
  const [notice,setNotice] = useState('')
  const [busy,setBusy] = useState<'email' | 'google' | null>(null)
  const locked = useRef(false)
  const showPreview = () => setNotice('Offline preview. No credentials are sent. Connect the authentication service to sign in.')
  async function run(kind: 'email' | 'google', action: () => Promise<void>) {
    if (locked.current) return
    if (previewOnly) return showPreview()
    locked.current = true
    setNotice('')
    setBusy(kind)
    try { await action() }
    catch {
      setNotice(kind === 'email' ? 'Sign-in failed. Check your details and try again.' : 'Google sign-in could not be completed. Try again.')
    } finally {
      locked.current = false
      setBusy(null)
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (previewOnly) return showPreview()
    const form = new FormData(event.currentTarget)
    void run('email', () => onSignIn({
      email: String(form.get('email') ?? '').trim(),
      password: String(form.get('password') ?? ''),
      rememberMe: form.has('rememberMe')
    }))
  }
  return (
    <main className="so-auth">
      <div className="so-scene">
        <div className="so-wordmark"><span aria-hidden="true"/>StudyOS</div>
      </div>
      <section className="so-pane" aria-labelledby="so-welcome">
        <button type="button" className="so-theme" onClick={onToggleTheme} aria-label={dark ? 'Use light mode' : 'Use dark mode'}>
          {dark ? <Moon size={19}/> : <Sun size={20}/>}
        </button>
        <div className="so-welcome">
          <h1 id="so-welcome">Welcome back</h1>
          <p>Sign in to your StudyOS workspace.</p>
          {onGoogle && <>
            <button type="button" disabled={!!busy} onClick={() => void run('google', onGoogle)} className="so-google">
              <span aria-hidden="true"/>{busy === 'google' ? 'Connecting…' : 'Continue with Google'}
            </button>
            <div className="so-divider">or</div>
          </>}
          <form onSubmit={submit} method="post" aria-busy={!!busy} autoComplete={previewOnly ? 'off' : 'on'}>
            <label htmlFor="so-email">Email address</label>
            <div className="so-field">
              <Mail size={17} aria-hidden="true"/>
              <input id="so-email" type="email" name="email" required placeholder="you@example.com" autoComplete={previewOnly ? 'off' : 'username'} autoCapitalize="none" spellCheck={false}/>
            </div>
            <div className="so-password-line">
              <label htmlFor="so-pass">Password</label>
              {resetHref && <a href={resetHref} onClick={previewOnly ? e=>{e.preventDefault();showPreview()} : undefined}>Forgot password?</a>}
            </div>
            <div className="so-field">
              <LockKeyhole size={17} aria-hidden="true"/>
              <input id="so-pass" type={visible ? 'text' : 'password'} name="password" required placeholder="Enter your password" autoComplete={previewOnly ? 'off' : 'current-password'}/>
              <button type="button" className="so-eye" aria-label={visible ? 'Hide password' : 'Show password'} onClick={()=>setVisible(!visible)}>
                {visible ? <EyeOff size={18}/> : <Eye size={18}/>}
              </button>
            </div>
            <label className="so-remember">
              <input type="checkbox" name="rememberMe"/><span><Check size={13} strokeWidth={3}/></span>Keep me signed in
            </label>
            {notice && <div role="alert" className="so-notice">{notice}</div>}
            <button className="so-submit" type="submit" disabled={!!busy}>
              {busy === 'email' ? 'Signing in…' : 'Sign in'} <ArrowRight size={17} aria-hidden="true"/>
            </button>
          </form>
          {registerHref && <div className="so-signup">New to StudyOS? <a href={registerHref} onClick={previewOnly ? e=>{e.preventDefault();showPreview()} : undefined}>Create an account</a></div>}
        </div>
      </section>
    </main>
  )
}
