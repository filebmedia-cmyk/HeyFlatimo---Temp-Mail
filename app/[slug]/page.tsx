import MainMailView from '@/components/MainMailView';
import { getCharactersSettings, getWelcomeScreenSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: {
    slug: string;
  };
}

export default async function SlugMailPage({ params }: PageProps) {
  const decodedSlug = params?.slug ? decodeURIComponent(params.slug) : '';
  const [welcomeSettings, charactersSettings] = await Promise.all([
    getWelcomeScreenSettings(),
    getCharactersSettings(),
  ]);

  return (
    <MainMailView
      initialSlug={decodedSlug}
      initialWelcomeEnabled={welcomeSettings.enabled}
      initialWelcomeDisplayMode={welcomeSettings.displayMode}
      initialCharactersEnabled={charactersSettings.enabled}
    />
  );
}
