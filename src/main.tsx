import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, MemoryRouter } from 'react-router-dom'
import App, { PreviewApp } from './ui'
import './style.css'
import './theme.css'
import './gradeColors.css'
import './sidebar.css'
import { initPreferences } from './preferences'

initPreferences()

const preview = window.location.pathname === '/onizleme-demo'
createRoot(document.getElementById('root')!).render(<React.StrictMode>{preview ? <MemoryRouter><PreviewApp /></MemoryRouter> : <BrowserRouter><App /></BrowserRouter>}</React.StrictMode>)
