import { NextRequest, NextResponse } from 'next/server';
import {
  validateAdminCredentials,
  getCurrentApiKey,
  createAdminSessionToken,
  getClientIp,
} from '@/lib/auth';
import {
  checkLoginBruteForce,
  recordLoginFailure,
  resetLoginFailures,
} from '@/lib/rateLimiter';
import { getTurnstileSettings, recordAdminLoginAudit } from '@/lib/settings';
import { sendTelegramAdminAlert } from '@/lib/telegram';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const ts = await getTurnstileSettings();
    const isActive = Boolean(ts.enabled && ts.siteKey && ts.secretKey);
    return NextResponse.json({
      success: true,
      turnstileEnabled: isActive,
      siteKey: isActive ? ts.siteKey : '',
    });
  } catch {
    return NextResponse.json({
      success: true,
      turnstileEnabled: false,
      siteKey: '',
    });
  }
}

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);

    // 1. Anti Brute-Force Check
    const bruteStatus = checkLoginBruteForce(req);
    if (bruteStatus.isLocked) {
      const minutesLeft = Math.ceil(bruteStatus.lockRemainingMs / (60 * 1000));
      await recordAdminLoginAudit({
        ip: clientIp,
        username: '-',
        status: 'locked',
        message: `Akses ditolak: IP terkunci brute-force (${minutesLeft} menit tersisa).`,
      });
      return NextResponse.json(
        {
          error: `Terlalu banyak percobaan gagal. Akses login dikunci sementara selama ${minutesLeft} menit demi keamanan.`,
          locked: true,
          minutesLeft,
        },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const username = body.username?.trim();
    const password = body.password?.trim();
    const turnstileToken = typeof body.turnstileToken === 'string' ? body.turnstileToken.trim() : '';

    // 1.5 Cloudflare Turnstile CAPTCHA Verification (if enabled & configured)
    const ts = await getTurnstileSettings();
    if (ts.enabled && ts.siteKey && ts.secretKey) {
      if (!turnstileToken) {
        await recordAdminLoginAudit({
          ip: clientIp,
          username: username || '-',
          status: 'captcha_failed',
          message: 'Percobaan login tanpa menyelesaikan Turnstile CAPTCHA.',
        });
        return NextResponse.json(
          {
            error: 'Silakan selesaikan verifikasi CAPTCHA Cloudflare terlebih dahulu.',
            captchaRequired: true,
          },
          { status: 400 }
        );
      }

      try {
        const formData = new URLSearchParams();
        formData.append('secret', ts.secretKey);
        formData.append('response', turnstileToken);
        const clientIp = getClientIp(req);
        if (clientIp && clientIp !== 'unknown') {
          formData.append('remoteip', clientIp);
        }

        const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: formData.toString(),
          cache: 'no-store',
        });

        const verifyData = await verifyRes.json();
        if (!verifyData?.success) {
          await recordAdminLoginAudit({
            ip: clientIp,
            username: username || '-',
            status: 'captcha_failed',
            message: 'Verifikasi Cloudflare Turnstile gagal atau kedaluwarsa.',
          });
          return NextResponse.json(
            {
              error: 'Verifikasi CAPTCHA Cloudflare gagal atau kedaluwarsa. Silakan centang ulang.',
              captchaFailed: true,
            },
            { status: 403 }
          );
        }
      } catch (verifyErr) {
        console.error('Turnstile verification error:', verifyErr);
        return NextResponse.json(
          {
            error: 'Gagal menghubungi server verifikasi Cloudflare Turnstile. Coba lagi.',
            captchaFailed: true,
          },
          { status: 502 }
        );
      }
    }

    if (!username || !password) {
      return NextResponse.json(
        { error: 'Username dan password wajib diisi' },
        { status: 400 }
      );
    }

    // 2. Validate Credentials (PBKDF2 Hash Safe)
    const isValid = await validateAdminCredentials(username, password);

    if (!isValid) {
      const failureResult = recordLoginFailure(req);
      if (failureResult.isLocked) {
        await recordAdminLoginAudit({
          ip: clientIp,
          username: username || '-',
          status: 'locked',
          message: 'Salah password 5x berturut-turut — IP dikunci 15 menit.',
        });
        void sendTelegramAdminAlert('login_lock', 'ALERT KEAMANAN: LOGIN ADMIN TERKUNCI', [
          `IP Penyerang: ${clientIp}`,
          `Username dicoba: ${username || '-'}`,
          `Status: Salah password 5x berturut-turut (IP dikunci 15 menit).`,
        ]);
        return NextResponse.json(
          {
            error: `Password salah 5 kali berturut-turut! IP Anda dikunci selama 15 menit.`,
            locked: true,
          },
          { status: 429 }
        );
      }

      const attemptsRemaining = 5 - (bruteStatus.remainingAttempts > 0 ? (5 - bruteStatus.remainingAttempts + 1) : 1);
      await recordAdminLoginAudit({
        ip: clientIp,
        username: username || '-',
        status: 'wrong_password',
        message: `Username/password salah (sisa ${Math.max(1, attemptsRemaining)}x percobaan).`,
      });
      return NextResponse.json(
        {
          error: `Username atau password salah. (Sisa percobaan: ${Math.max(1, attemptsRemaining)}x)`,
          remainingAttempts: Math.max(1, attemptsRemaining),
        },
        { status: 401 }
      );
    }

    // 3. Login Success: Reset failures & create cryptographic Session Token
    resetLoginFailures(req);
    await recordAdminLoginAudit({
      ip: clientIp,
      username,
      status: 'success',
      message: 'Login Admin berhasil.',
    });
    const sessionToken = createAdminSessionToken(username);
    const apiKey = await getCurrentApiKey();

    return NextResponse.json({
      success: true,
      message: 'Login Admin Berhasil',
      sessionToken,
      admin: {
        username: username,
        apiKey: apiKey,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    );
  }
}
