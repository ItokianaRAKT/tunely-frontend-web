import { SignIn, UserButton, useAuth, useUser } from '@clerk/react'
import { Logo } from './Logo'

export function LoginPage() {
  const { isLoaded, isSignedIn } = useAuth()
  const { user } = useUser()

  return (
    <div className="page auth-shell">
      <header className="topbar">
        <Logo caption="Salles d’écoute collaboratives" />
      </header>

      <main className="auth-main">
        <section className="hero">
          <p className="eyebrow">The listening space</p>
          <h1>Different people. One frequency.</h1>
          <p>Créez une Room, invitez vos amis et construisez la playlist ensemble.</p>
        </section>

        {!isLoaded ? (
          <p className="auth-sub" role="status">
            Connexion en cours…
          </p>
        ) : isSignedIn && user ? (
          <div className="card auth-profile">
            <UserButton />
            <p className="auth-sub">Connecté en tant que {user.fullName ?? 'utilisateur'}</p>
          </div>
        ) : (
          <SignIn />
        )}
      </main>

      <footer className="page-foot">Tunely web · Different people. One frequency.</footer>
    </div>
  )
}
