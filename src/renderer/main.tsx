import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { languageDirection, languageLocale, resolveLanguage } from '../shared/i18n'
import { getSystemLanguages } from './utils/locale'
import './styles.css'

// Apply the system language and direction before the first React render. The
// preferences provider replaces them with the persisted choice when it loads.
const systemLanguage = resolveLanguage('system', getSystemLanguages())
document.documentElement.lang = languageLocale(systemLanguage)
document.documentElement.dir = languageDirection(systemLanguage)

const container = document.getElementById('root')
if (!container) {
  throw new Error('The application root element was not found.')
}

createRoot(container).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
