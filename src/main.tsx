import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import PublicPaymentPage from './components/invoice/PublicPaymentPage.tsx'
import { readPaymentToken } from './services/vietQrPaymentApi.ts'
import { createRecoveryBootstrap } from './utils/recoveryNavigation'

const pathname = window.location.pathname
const publicPayment = pathname === '/pay' || pathname.startsWith('/pay/')
const recoveryEntry = publicPayment ? undefined : createRecoveryBootstrap()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {publicPayment ? <PublicPaymentPage token={readPaymentToken(pathname)} /> : <App initialRecovery={recoveryEntry} />}
  </StrictMode>,
)
