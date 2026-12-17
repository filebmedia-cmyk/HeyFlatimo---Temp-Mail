import { NextRequest, NextResponse } from 'next/server';
import dns from 'dns';
import { verifyAdminRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function withTimeout<T>(promise: Promise<T>, ms: number, fallbackCode = 'ETIMEOUT'): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      setTimeout(() => {
        const err = new Error('DNS lookup timeout') as Error & { code?: string };
        err.code = fallbackCode;
        reject(err);
      }, ms);
    }),
  ]);
}

export async function GET(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: 'Unauthorized: Akses ditolak. Anda wajib login sebagai admin.' },
        { status: 401 }
      );
    }

    const rawDomain = req.nextUrl.searchParams.get('domain') || '';
    const cleanDomain = rawDomain.trim().toLowerCase().replace(/^@+/, '');

    if (!cleanDomain || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(cleanDomain)) {
      return NextResponse.json(
        { error: 'Format nama domain tidak valid.' },
        { status: 400 }
      );
    }

    const resolver = new dns.promises.Resolver();
    resolver.setServers(['1.1.1.1', '8.8.8.8']);

    let mxRecords: { exchange: string; priority: number }[] = [];
    let mxErrorCode: string | null = null;

    try {
      const mxRes = await withTimeout(resolver.resolveMx(cleanDomain), 5000);
      mxRecords = [...mxRes]
        .sort((a, b) => a.priority - b.priority)
        .map((r) => ({ exchange: r.exchange, priority: r.priority }));
    } catch (err: any) {
      mxErrorCode = err?.code || 'ERR';
    }

    let spfRecord: string | null = null;
    try {
      const txtRes = await withTimeout(resolver.resolveTxt(cleanDomain), 4000);
      const flattened = txtRes.map((chunks) => chunks.join(''));
      spfRecord = flattened.find((txt) => txt.toLowerCase().startsWith('v=spf1')) || null;
    } catch {
      // Abaikan jika tidak ada TXT
    }

    let nsRecords: string[] = [];
    try {
      const nsRes = await withTimeout(resolver.resolveNs(cleanDomain), 4000);
      nsRecords = nsRes.slice(0, 4);
    } catch {
      // Subdomain seperti mail.domain.com biasanya tidak punya NS langsung; biarkan kosong
    }

    let status: 'ready' | 'no_mx' | 'error' = 'no_mx';
    let summary = '';

    if (mxRecords.length > 0) {
      status = 'ready';
      const topMx = mxRecords[0].exchange;
      const isCloudflareMx = mxRecords.some((m) => m.exchange.toLowerCase().includes('mx.cloudflare.net'));
      summary = isCloudflareMx
        ? `MX Aktif via Cloudflare (${mxRecords.length} record, utama: ${topMx})`
        : `MX Aktif (${mxRecords.length} record, utama: ${topMx})`;
    } else if (mxErrorCode === 'ENOTFOUND' && nsRecords.length === 0 && !spfRecord) {
      status = 'error';
      summary = `Domain tidak ditemukan di DNS publik (${mxErrorCode}). Pastikan domain aktif.`;
    } else if (mxErrorCode === 'ETIMEOUT') {
      status = 'error';
      summary = 'Lookup DNS timeout. Coba ulangi beberapa saat lagi.';
    } else {
      status = 'no_mx';
      summary = `MX Record kosong (${mxErrorCode || 'ENODATA'}). Email masuk belum diarahkan ke server.`;
    }

    return NextResponse.json({
      success: true,
      domain: cleanDomain,
      status,
      summary,
      mxRecords,
      spfRecord,
      nsRecords,
      checkedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: 'Gagal melakukan pengecekan DNS domain', details: err.message },
      { status: 500 }
    );
  }
}
