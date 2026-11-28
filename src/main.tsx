import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import ProjectionRoom from './projection/ProjectionRoom'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ProjectionRoom />
  </StrictMode>,
)
