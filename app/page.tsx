import MainMailView from '@/components/MainMailView';
import { getWelcomeScreenSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const welcomeSettings = await getWelcomeScreenSettings();

  return (
    <MainMailView
      initialWelcomeEnabled={welcomeSettings.enabled}
      initialWelcomeDisplayMode={welcomeSettings.displayMode}
    />
  );
}
