import '@fontsource-variable/fraunces/opsz.css';
import '@fontsource-variable/fraunces/opsz-italic.css';
import '@fontsource-variable/dm-sans/opsz.css';
import '@fontsource/dm-mono/latin-400.css';
import '@fontsource/dm-mono/latin-500.css';
import '../node_modules/@fontsource/big-shoulders-display/latin-700.css';
import '../node_modules/@fontsource/big-shoulders-display/latin-800.css';
import '../node_modules/@fontsource/big-shoulders-display/latin-ext-700.css';
import '../node_modules/@fontsource/big-shoulders-display/latin-ext-800.css';
import './styles/fonts.css';
import './styles/app.css';
import './styles/tokens.css';
import './styles/components.css';
import './styles/access.css';
import '@fontsource/atkinson-hyperlegible-next/400.css';
import '@fontsource/atkinson-hyperlegible-next/700.css';
import './styles/football-cards.css';
import './styles/cards-paint.css';
import './styles/living.css';
import './styles/walk.css';
import './styles/scene.css';
import './styles/you.css';
import './styles/live.css';
import './styles/region.css';
import './styles/football.css';
import './styles/football-tree.css';
import './styles/football-globe.css';
import './styles/football-cup.css';
import './styles/fb-b12.css';
import './styles/fb-b12-people.css';
import './styles/fb-b12-world.css';
import './styles/fb-b12-story.css';
import './styles/fb-b12-desk.css';
import './styles/fb-b12-club.css';
import './styles/kit.css';
import './styles/train.css';
import './look/look.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initPwa } from './pwa';
import { installCrestFallback } from './football/art/crest';
import { sendPostcards } from './shelf/send';
import { MomentsProvider } from './ui/Moments';
import { ToastProvider } from './ui/Toasts';
import { ChoiceHost, ConfirmHost } from './ui/Confirm';
import { db } from './db/db';
import { migrateToV2 } from './db/migrate';
import { resolveForecasts } from './db/forecasts';
import { logUsage } from './db/usage';
import { carryStatus } from './db/actions';
import { dayKey } from './domain/dates';

void initPwa();
installCrestFallback();

// Bring 1.x data up to v2 once; safe to run on every start.
void migrateToV2(db);
void resolveForecasts();
void carryStatus(dayKey());
void logUsage('open');

// Leave yesterday's postcard for Logbook on the shared shelf, now and whenever Health comes back to the front.
void sendPostcards();
document.addEventListener('visibilitychange', () => { if (!document.hidden) void sendPostcards(); });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <MomentsProvider>
        <App />
        <ConfirmHost />
        <ChoiceHost />
      </MomentsProvider>
    </ToastProvider>
  </StrictMode>,
);
