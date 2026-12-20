import { NextResponse } from 'next/server';
import {
  getAccessSettings,
  getAnnouncementSettings,
  getHeroHeaderSettings,
  getWelcomeScreenSettings,
  getCharactersSettings,
  getMaintenanceSettings,
} from '@/lib/settings';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const access = await getAccessSettings();
    const announcement = await getAnnouncementSettings();
    const heroHeader = await getHeroHeaderSettings();
    const welcomeScreen = await getWelcomeScreenSettings();
    const characters = await getCharactersSettings();
    const maintenance = await getMaintenanceSettings();

    return NextResponse.json({
      success: true,
      accessKeyRequired: access.enabled,
      accessMessage: access.message,
      heroHeader: {
        badgeText: heroHeader.badgeText,
        titlePrefix: heroHeader.titlePrefix,
        titleHighlight: heroHeader.titleHighlight,
        subtitle: heroHeader.subtitle,
      },
      welcomeScreen: {
        enabled: Boolean(welcomeScreen.enabled),
        displayMode: welcomeScreen.displayMode || 'once_per_session',
      },
      characters: {
        enabled: Boolean(characters.enabled),
      },
      maintenance: {
        enabled: Boolean(maintenance.enabled),
        title: maintenance.title,
        message: maintenance.message,
      },
      announcement: {
        enabled: announcement.enabled,
        id: announcement.id,
        title: announcement.title,
        content: announcement.content,
        tag: announcement.tag,
        displayMode: announcement.displayMode,
        buttonEnabled: Boolean(announcement.buttonEnabled),
        buttonText: announcement.buttonText || '',
        buttonLink: announcement.buttonLink || '',
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
