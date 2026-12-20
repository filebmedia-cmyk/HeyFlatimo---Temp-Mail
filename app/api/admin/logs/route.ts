import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/mongodb';
import { BotLog } from '@/lib/models/BotLog';
import { Message } from '@/lib/models/Message';
import { verifyAdminRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * GET /api/admin/logs - Fetch recent bot logs & summary stats (Past 24 Hours)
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

    const { searchParams } = new URL(req.url);
    const limitParam = parseInt(searchParams.get('limit') || '300', 10);
    const limit = Math.min(Math.max(limitParam, 10), 1000);
    const actionFilter = searchParams.get('action')?.trim().toLowerCase();
    const querySearch = searchParams.get('q')?.trim();
    const sinceParam = searchParams.get('since')?.trim();

    const andConditions: any[] = [
      { keyName: { $ne: 'Public Web / Script' } },
    ];

    // Purge old public web entries in background
    BotLog.deleteMany({ keyName: 'Public Web / Script' }).catch(() => {});

    // Filter by action
    if (actionFilter && actionFilter !== 'all') {
      if (actionFilter === 'otp') {
        andConditions.push({
          $or: [
            { action: 'otp' },
            { otp: { $type: 'string', $ne: '' } },
          ],
        });
      } else if (actionFilter === 'links' || actionFilter === 'link') {
        andConditions.push({
          $or: [
            { action: 'links' },
            { link: { $type: 'string', $ne: '' } },
          ],
        });
      } else if (actionFilter === 'generate') {
        andConditions.push({ action: 'generate' });
      } else if (actionFilter === 'inbox') {
        andConditions.push({
          action: { $in: ['inbox', 'email_in', 'message_detail', 'delete_inbox'] },
        });
      } else if (actionFilter === 'error' || actionFilter === 'blocked') {
        andConditions.push({
          $or: [
            { status: { $in: ['error', 'blocked'] } },
            { action: 'auth_error' },
            { statusCode: { $gte: 400 } },
          ],
        });
      } else {
        andConditions.push({ action: actionFilter });
      }
    }

    // Filter by search term
    if (querySearch) {
      const reg = new RegExp(escapeRegex(querySearch), 'i');
      andConditions.push({
        $or: [
          { email: reg },
          { keyName: reg },
          { ip: reg },
          { otp: reg },
          { link: reg },
          { message: reg },
          { action: reg },
        ],
      });
    }

    // Filter newer than specific timestamp
    if (sinceParam) {
      const sinceDate = new Date(sinceParam);
      if (!isNaN(sinceDate.getTime())) {
        andConditions.push({ createdAt: { $gt: sinceDate } });
      }
    }

    const query = andConditions.length > 1 ? { $and: andConditions } : andConditions[0] || {};

    const logs = await BotLog.find(query)
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    // 24-hour summary metrics & WIB (+07:00) hourly traffic buckets
    const nowMs = Date.now();
    const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
    const HOUR_MS = 60 * 60 * 1000;
    const currentWibHourStartMs = Math.floor((nowMs + WIB_OFFSET_MS) / HOUR_MS) * HOUR_MS - WIB_OFFSET_MS;
    const firstBucketStartMs = currentWibHourStartMs - 23 * HOUR_MS;
    const past24h = new Date(firstBucketStartMs);
    const baseFilter = { keyName: { $ne: 'Public Web / Script' }, createdAt: { $gte: past24h } };
    const [totalHits, otpSuccess, linkSuccess, blockedOrError, recentBotLogs, recentMessages] = await Promise.all([
      BotLog.countDocuments(baseFilter),
      BotLog.countDocuments({
        ...baseFilter,
        $or: [
          { otp: { $type: 'string', $ne: '' } },
          { action: 'otp', status: 'success' },
        ],
      }),
      BotLog.countDocuments({
        ...baseFilter,
        $or: [
          { link: { $type: 'string', $ne: '' } },
          { action: 'links', status: 'success' },
        ],
      }),
      BotLog.countDocuments({
        ...baseFilter,
        status: { $in: ['error', 'blocked'] },
      }),
      BotLog.find(baseFilter, { createdAt: 1, status: 1 }).lean(),
      Message.find({ createdAt: { $gte: past24h } }, { createdAt: 1 }).lean(),
    ]);

    const buckets = Array.from({ length: 24 }, (_, idx) => {
      const bucketWibDate = new Date(firstBucketStartMs + idx * HOUR_MS + WIB_OFFSET_MS);
      const hour = String(bucketWibDate.getUTCHours()).padStart(2, '0');
      return {
        hourLabel: `${hour}:00`,
        apiHits: 0,
        emailsIn: 0,
        blocked: 0,
      };
    });

    for (const item of recentBotLogs as Array<{ createdAt?: Date | string; status?: string }>) {
      if (!item.createdAt) continue;
      const t = new Date(item.createdAt).getTime();
      const idx = Math.floor((t - firstBucketStartMs) / HOUR_MS);
      if (idx >= 0 && idx < 24) {
        buckets[idx].apiHits += 1;
        if (item.status === 'error' || item.status === 'blocked') {
          buckets[idx].blocked += 1;
        }
      }
    }

    for (const msg of recentMessages as Array<{ createdAt?: Date | string }>) {
      if (!msg.createdAt) continue;
      const t = new Date(msg.createdAt).getTime();
      const idx = Math.floor((t - firstBucketStartMs) / HOUR_MS);
      if (idx >= 0 && idx < 24) {
        buckets[idx].emailsIn += 1;
      }
    }

    const formattedLogs = logs.map((log: any) => ({
      id: log._id.toString(),
      action: log.action,
      keyName: log.keyName || 'Master Key',
      apiKeySnippet: log.apiKeySnippet || '',
      ip: log.ip || '127.0.0.1',
      botId: log.botId || '',
      email: log.email || '',
      otp: log.otp || null,
      link: log.link || null,
      status: log.status || 'success',
      statusCode: log.statusCode || 200,
      message: log.message || '',
      responseTimeMs: log.responseTimeMs || 0,
      createdAt: log.createdAt ? new Date(log.createdAt).toISOString() : new Date().toISOString(),
    }));

    return NextResponse.json({
      success: true,
      logs: formattedLogs,
      stats: {
        totalHits24h: totalHits,
        otpSuccess24h: otpSuccess,
        linkSuccess24h: linkSuccess,
        blockedOrError24h: blockedOrError,
        hourlyTraffic: buckets,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: 'Gagal mengambil logs bot', details: err.message },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/admin/logs - Clear / Flush all logs
 */
export async function DELETE(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: 'Unauthorized: Akses ditolak. Anda wajib login sebagai admin.' },
        { status: 401 }
      );
    }

    await connectToDatabase();

    const result = await BotLog.deleteMany({});
    return NextResponse.json({
      success: true,
      deletedCount: result.deletedCount || 0,
      message: `Semua riwayat console logs (${result.deletedCount || 0} entri) berhasil dibersihkan.`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: 'Gagal menghapus logs', details: err.message },
      { status: 500 }
    );
  }
}
