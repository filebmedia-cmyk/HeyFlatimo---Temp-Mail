import MainMailView from '@/components/MainMailView';
import { getCharactersSettings, getWelcomeScreenSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [welcomeSettings, charactersSettings] = await Promise.all([
    getWelcomeScreenSettings(),
    getCharactersSettings(),
  ]);

  return (
    <MainMailView
      initialWelcomeEnabled={welcomeSettings.enabled}
      initialWelcomeDisplayMode={welcomeSettings.displayMode}
      initialCharactersEnabled={charactersSettings.enabled}
    />
  );
}
