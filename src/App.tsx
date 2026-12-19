import { useApp } from './context/app-context'
import { IconSprite } from './components/Icon'
import { LoginPage } from './components/LoginPage'
import { HomePage } from './components/HomePage'
import { RoomPage } from './components/RoomPage'
import './App.css'

function App() {
  const { screen } = useApp()

  if (screen === 'login')
    return (
      <>
        <IconSprite />
        <LoginPage />
      </>
    )
  if (screen === 'home')
    return (
      <>
        <IconSprite />
        <HomePage />
      </>
    )
  return <RoomPage />
}

export default App
