import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/auth';
import { getAdminLoginHistory, clearAdminLoginHistory } from '@/lib/settings';
import { getLockedLoginIps, clearLoginLock } from '@/lib/rateLimiter';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: 'Unauthorized: Akses ditolak. Wajib login sebagai admin.' },
        { status: 401 }
      );
    }

    const [loginHistory, lockedIps] = await Promise.all([
      getAdminLoginHistory(),
      Promise.resolve(getLockedLoginIps()),
    ]);

    return NextResponse.json({
      success: true,
      loginHistory,
      lockedIps,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: 'Gagal memuat data keamanan admin', details: err.message },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: 'Unauthorized: Akses ditolak. Wajib login sebagai admin.' },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = body.action;

    if (action === 'clear_locks') {
      const targetIp = typeof body.ip === 'string' ? body.ip.trim() : undefined;
      const cleared = clearLoginLock(targetIp);
      return NextResponse.json({
        success: true,
        cleared,
        lockedIps: getLockedLoginIps(),
        message: targetIp
          ? `Lockout untuk IP ${targetIp} berhasil dibuka.`
          : `Seluruh lockout login brute-force (${cleared} entri) berhasil dibersihkan.`,
      });
    }

    if (action === 'clear_history') {
      await clearAdminLoginHistory();
      return NextResponse.json({
        success: true,
        loginHistory: [],
        message: 'Riwayat login admin berhasil dibersihkan.',
      });
    }

    return NextResponse.json(
      { success: false, error: 'Aksi keamanan tidak dikenal.' },
      { status: 400 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: 'Gagal memproses aksi keamanan', details: err.message },
      { status: 500 }
    );
  }
}
