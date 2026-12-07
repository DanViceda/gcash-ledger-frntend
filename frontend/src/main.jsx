import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/global.css'
import './styles/shared/components.css'
import './styles/shared/buttons.css'
import './styles/shared/forms.css'
import './styles/shared/tables.css'
import './styles/shared/loading.css'
import App from './App.jsx'

localStorage.removeItem('ledger-theme')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
