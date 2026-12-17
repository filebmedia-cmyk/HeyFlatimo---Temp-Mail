import MainMailView from '@/components/MainMailView';
import { getWelcomeScreenSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: {
    slug: string;
  };
}

export default async function SlugMailPage({ params }: PageProps) {
  const decodedSlug = params?.slug ? decodeURIComponent(params.slug) : '';
  const welcomeSettings = await getWelcomeScreenSettings();

  return (
    <MainMailView
      initialSlug={decodedSlug}
      initialWelcomeEnabled={welcomeSettings.enabled}
      initialWelcomeDisplayMode={welcomeSettings.displayMode}
    />
  );
}
