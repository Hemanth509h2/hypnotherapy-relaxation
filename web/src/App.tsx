import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Layout } from './components/Layout'
import { AuthProvider } from './lib/auth'
import { ClientPage } from './pages/ClientPage'
import { ClientsPage } from './pages/ClientsPage'
import { DescentPage } from './pages/DescentPage'
import { HomeAudioPage } from './pages/HomeAudioPage'
import { JourneyBuilderPage } from './pages/JourneyBuilderPage'
import { JourneyRunPage } from './pages/JourneyRunPage'
import { JourneysPage } from './pages/JourneysPage'
import { ListenPage } from './pages/ListenPage'
import { ScreenPage } from './pages/ScreenPage'
import { SessionPage } from './pages/SessionPage'
import { StudioPage } from './pages/StudioPage'

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public: the client's home-practice link, and the client screen window. */}
          <Route path="/listen/:token" element={<ListenPage />} />
          <Route path="/screen" element={<ScreenPage />} />
          <Route path="/screen/:code" element={<ScreenPage />} />
          <Route element={<Layout />}>
            <Route index element={<ClientsPage />} />
            <Route path="clients/:id" element={<ClientPage />} />
            <Route path="sessions/:id" element={<SessionPage />} />
            <Route path="descent" element={<DescentPage />} />
            <Route path="journeys" element={<JourneysPage />} />
            <Route path="journeys/new" element={<JourneyBuilderPage />} />
            <Route path="journeys/:id/edit" element={<JourneyBuilderPage />} />
            <Route path="journeys/:id/run" element={<JourneyRunPage />} />
            <Route path="journeys/:id/home" element={<HomeAudioPage />} />
            <Route path="studio" element={<StudioPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
