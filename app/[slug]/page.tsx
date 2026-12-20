import MainMailView from '@/components/MainMailView';
import {
  getCharactersSettings,
  getMaintenanceSettings,
  getWelcomeScreenSettings,
} from '@/lib/settings';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: {
    slug: string;
  };
}

export default async function SlugMailPage({ params }: PageProps) {
  const decodedSlug = params?.slug ? decodeURIComponent(params.slug) : '';
  const [welcomeSettings, charactersSettings, maintenanceSettings] = await Promise.all([
    getWelcomeScreenSettings(),
    getCharactersSettings(),
    getMaintenanceSettings(),
  ]);

  return (
    <MainMailView
      initialSlug={decodedSlug}
      initialWelcomeEnabled={welcomeSettings.enabled}
      initialWelcomeDisplayMode={welcomeSettings.displayMode}
      initialCharactersEnabled={charactersSettings.enabled}
      initialMaintenance={maintenanceSettings}
    />
  );
}
