import MainMailView from '@/components/MainMailView';
import {
  getCharactersSettings,
  getMaintenanceSettings,
  getWelcomeScreenSettings,
} from '@/lib/settings';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [welcomeSettings, charactersSettings, maintenanceSettings] = await Promise.all([
    getWelcomeScreenSettings(),
    getCharactersSettings(),
    getMaintenanceSettings(),
  ]);

  return (
    <MainMailView
      initialWelcomeEnabled={welcomeSettings.enabled}
      initialWelcomeDisplayMode={welcomeSettings.displayMode}
      initialCharactersEnabled={charactersSettings.enabled}
      initialMaintenance={maintenanceSettings}
    />
  );
}
