import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { BrowserRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { store } from './redux/store.js'
import { ThemeProvider } from './context/ThemeContext.jsx'
import { LiveProvider } from './context/LiveContext.jsx'


createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Provider store={store}>
      <ThemeProvider>
        <LiveProvider>
          <App />
        </LiveProvider>
      </ThemeProvider>
    </Provider>
  </BrowserRouter>
)


