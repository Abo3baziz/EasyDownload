import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { resolveDirection } from './utils/locale'
import './styles.css'

// Apply the system direction before the first React render. The provider
// replaces it with the persisted preference once settings load.
document.documentElement.dir = resolveDirection('system')

const container = document.getElementById('root')
if (!container) {
  throw new Error('The application root element was not found.')
}

createRoot(container).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
