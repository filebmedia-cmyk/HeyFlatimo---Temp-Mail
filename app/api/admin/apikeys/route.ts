import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { connectToDatabase } from '@/lib/mongodb';
import { ApiKey } from '@/lib/models/ApiKey';
import { BotLog } from '@/lib/models/BotLog';
import { maskApiKey } from '@/lib/botLogger';
import { verifyAdminRequest, getCurrentApiKey } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/apikeys - List all API Keys
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: 'Unauthorized: Akses ditolak. Anda wajib login sebagai admin.' },
        { status: 401 }
      );
    }

    await connectToDatabase();

    let keys: any[] = await ApiKey.find({}).sort({ createdAt: -1 }).lean();

    // Auto-seed initial master key if collection is completely empty
    if (keys.length === 0) {
      const masterKey = await getCurrentApiKey();
      const defaultKey = await ApiKey.create({
        name: 'Master API Key (Default)',
        key: masterKey,
        isSingleBot: false,
        isActive: true,
      });
      keys = [defaultKey.toObject()];
    }

    const healthMap = new Map<
      string,
      {
        requests24h: number;
        usedLast24h: number;
        successCount24h: number;
        errorCount24h: number;
        blockedCount24h: number;
        avgLatencyMs: number;
      }
    >();

    try {
      const past24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const logAgg = await BotLog.aggregate([
        {
          $match: {
            apiKeySnippet: { $exists: true, $ne: '' },
            action: { $ne: 'email_in' },
          },
        },
        {
          $group: {
            _id: '$apiKeySnippet',
            requests24h: { $sum: 1 },
            usedLast24h: {
              $sum: { $cond: [{ $gte: ['$createdAt', past24h] }, 1, 0] },
            },
            successCount24h: {
              $sum: { $cond: [{ $in: ['$status', ['success', 'waiting']] }, 1, 0] },
            },
            errorCount24h: {
              $sum: { $cond: [{ $in: ['$status', ['error', 'blocked']] }, 1, 0] },
            },
            blockedCount24h: {
              $sum: { $cond: [{ $eq: ['$status', 'blocked'] }, 1, 0] },
            },
            totalLatencyMs: { $sum: { $ifNull: ['$responseTimeMs', 0] } },
            latencySamples: {
              $sum: { $cond: [{ $gt: ['$responseTimeMs', 0] }, 1, 0] },
            },
          },
        },
      ]);

      for (const row of logAgg) {
        const snippet = String(row._id || '').trim();
        if (snippet) {
          const samples = Number(row.latencySamples || 0);
          healthMap.set(snippet, {
            requests24h: Number(row.requests24h || 0),
            usedLast24h: Number(row.usedLast24h || 0),
            successCount24h: Number(row.successCount24h || 0),
            errorCount24h: Number(row.errorCount24h || 0),
            blockedCount24h: Number(row.blockedCount24h || 0),
            avgLatencyMs: samples > 0 ? Math.round(Number(row.totalLatencyMs || 0) / samples) : 0,
          });
        }
      }
    } catch {
      // Abaikan jika agregasi log gagal agar daftar API Key tetap tampil
    }

    const formattedKeys = keys.map((k: any) => {
      const snippet = maskApiKey(k.key);
      const health = healthMap.get(snippet);
      return {
        id: k._id.toString(),
        name: k.name || 'Untitled Bot',
        key: k.key,
        isSingleBot: Boolean(k.isSingleBot),
        boundIdentifier: k.boundIdentifier || null,
        boundAt: k.boundAt ? new Date(k.boundAt).toISOString() : null,
        lastUsedAt: k.lastUsedAt ? new Date(k.lastUsedAt).toISOString() : null,
        lastUsedIp: k.lastUsedIp || null,
        totalRequests: k.totalRequests || 0,
        isActive: k.isActive !== false,
        expiresAt: k.expiresAt ? new Date(k.expiresAt).toISOString() : null,
        dailyLimit: typeof k.dailyLimit === 'number' && k.dailyLimit > 0 ? k.dailyLimit : null,
        usedLast24h: health?.usedLast24h || 0,
        requests24h: health?.requests24h || 0,
        successCount24h: health?.successCount24h || 0,
        errorCount24h: health?.errorCount24h || 0,
        blockedCount24h: health?.blockedCount24h || 0,
        avgLatencyMs: health?.avgLatencyMs || 0,
        createdAt: k.createdAt ? new Date(k.createdAt).toISOString() : new Date().toISOString(),
      };
    });

    return NextResponse.json({
      success: true,
      keys: formattedKeys,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: 'Gagal mengambil daftar API Key', details: err.message },
      { status: 500 }
    );
  }
}

/**
 * POST /api/admin/apikeys - Create new API Key (Custom or Generated)
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: 'Unauthorized: Akses ditolak. Anda wajib login sebagai admin.' },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawName = body.name?.trim();
    const rawKey = body.key?.trim();
    const isSingleBot = Boolean(body.isSingleBot);

    if (!rawName) {
      return NextResponse.json(
        { error: 'Judul / Nama Bot wajib diisi.' },
        { status: 400 }
      );
    }

    await connectToDatabase();

    // Generate random key if empty, or clean custom key
    let finalKey = rawKey;
    if (!finalKey) {
      const randomHex = crypto.randomBytes(16).toString('hex');
      finalKey = `hfl_live_${randomHex}`;
    }

    // Check duplicate key
    const existing = await ApiKey.findOne({ key: finalKey });
    if (existing) {
      return NextResponse.json(
        { error: `API Key "${finalKey}" sudah digunakan oleh bot "${existing.name}". Silakan gunakan nilai key yang berbeda.` },
        { status: 400 }
      );
    }

    const created = await ApiKey.create({
      name: rawName,
      key: finalKey,
      isSingleBot: isSingleBot,
      boundIdentifier: null,
      boundAt: null,
      lastUsedAt: null,
      lastUsedIp: null,
      totalRequests: 0,
      isActive: true,
    });

    return NextResponse.json({
      success: true,
      message: 'API Key baru berhasil dibuat.',
      key: {
        id: created._id.toString(),
        name: created.name,
        key: created.key,
        isSingleBot: created.isSingleBot,
        boundIdentifier: null,
        boundAt: null,
        lastUsedAt: null,
        lastUsedIp: null,
        totalRequests: 0,
        isActive: created.isActive,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: 'Gagal membuat API Key', details: err.message },
      { status: 500 }
    );
  }
}
