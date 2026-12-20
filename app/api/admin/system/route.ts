import { NextRequest, NextResponse } from 'next/server';
import os from 'os';
import mongoose from 'mongoose';
import { connectToDatabase } from '@/lib/mongodb';
import { Message } from '@/lib/models/Message';
import { BotLog } from '@/lib/models/BotLog';
import { verifyAdminRequest } from '@/lib/auth';
import { getTelegramSettings } from '@/lib/settings';
import { sendTelegramAdminAlert } from '@/lib/telegram';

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

    const cpuStart = process.cpuUsage();
    const cpuWallStart = Date.now();

    await connectToDatabase();
    const db = mongoose.connection.db;

    // 1. Measure MongoDB Ping + Stats
    const dbPingStart = Date.now();
    let dbPingMs = 0;
    let dbStats: any = null;
    let messagesBytes = 0;
    let logsBytes = 0;
    let messagesCount = 0;
    let logsCount = 0;
    let trafficBytes24h = 0;

    try {
      if (db) {
        await db.admin().ping();
        dbPingMs = Math.max(1, Date.now() - dbPingStart);
        dbStats = await db.stats();

        const past24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const [msgCnt, logCnt, trafficAgg, msgCollStats, logCollStats] = await Promise.all([
          Message.estimatedDocumentCount().catch(() => 0),
          BotLog.estimatedDocumentCount().catch(() => 0),
          Message.aggregate([
            { $match: { createdAt: { $gte: past24h } } },
            { $group: { _id: null, totalBytes: { $sum: { $ifNull: ['$rawSize', 0] } } } },
          ]).catch(() => []),
          db.command({ collStats: Message.collection.collectionName }).catch(() => null),
          db.command({ collStats: BotLog.collection.collectionName }).catch(() => null),
        ]);

        messagesCount = Number(msgCnt || 0);
        logsCount = Number(logCnt || 0);
        trafficBytes24h = Number(trafficAgg?.[0]?.totalBytes || 0);
        messagesBytes = Number(msgCollStats?.size || 0) + Number(msgCollStats?.totalIndexSize || 0);
        logsBytes = Number(logCollStats?.size || 0) + Number(logCollStats?.totalIndexSize || 0);
      }
    } catch (err) {
      console.error('Error collecting MongoDB capacity stats:', err);
    }

    const quotaMb = Math.max(64, Number(process.env.MONGODB_QUOTA_MB || 512));
    const quotaBytes = quotaMb * 1024 * 1024;
    const dataBytes = Number(dbStats?.dataSize || 0);
    const indexBytes = Number(dbStats?.indexSize || 0);
    const storageBytes = Number(dbStats?.storageSize || 0);
    const usedBytes = dataBytes + indexBytes;
    const dbUsagePercent = Math.min(100, Number(((usedBytes / quotaBytes) * 100).toFixed(2)));

    // Trigger Telegram alert if DB usage reaches configured threshold
    try {
      const tg = await getTelegramSettings();
      const threshold = Math.min(98, Math.max(50, Number(tg.dbAlertThresholdPercent || 80)));
      if (tg.alertOnDbHigh !== false && dbUsagePercent >= threshold) {
        const usedMbText = (usedBytes / (1024 * 1024)).toFixed(2);
        void sendTelegramAdminAlert('db_high', 'ALERT KAPASITAS MONGODB TINGGI', [
          `Pemakaian saat ini: ${dbUsagePercent}% (${usedMbText} MB / ${quotaMb} MB)`,
          `Ambang alert: ${threshold}%`,
          `Saran: Jalankan pembersihan pesan lama atau kurangi masa retensi data di menu DB Cleaner.`,
        ]);
      }
    } catch {}

    // 2. Measure External Internet Connectivity Latency (Tiny Cloudflare trace)
    let externalPingMs: number | null = null;
    let externalStatus: 'online' | 'degraded' | 'offline' = 'offline';
    const netStart = Date.now();
    try {
      const netRes = await fetch('https://1.1.1.1/cdn-cgi/trace', {
        cache: 'no-store',
        signal: AbortSignal.timeout(3500),
      });
      externalPingMs = Math.max(1, Date.now() - netStart);
      externalStatus = netRes.ok ? (externalPingMs > 450 ? 'degraded' : 'online') : 'degraded';
    } catch {
      externalPingMs = null;
      externalStatus = 'offline';
    }

    // 3. Server Runtime CPU & RAM Snapshot
    const isServerless = Boolean(
      process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY
    );
    const runtimeLabel = process.env.VERCEL
      ? 'Vercel Serverless'
      : isServerless
      ? 'Cloud Serverless'
      : 'Node Host / VPS';
    const region = process.env.VERCEL_REGION || process.env.FLY_REGION || 'local';

    const cpus = os.cpus() || [];
    const cpuCores = Math.max(cpus.length, 1);
    const loadAvg1m = os.loadavg ? Number((os.loadavg()[0] || 0).toFixed(2)) : 0;

    const cpuDiff = process.cpuUsage(cpuStart);
    const wallElapsedUs = Math.max((Date.now() - cpuWallStart) * 1000, 1000);
    const processCpuPercent = Math.min(
      100,
      Math.max(1, Math.round(((cpuDiff.user + cpuDiff.system) / (wallElapsedUs * cpuCores)) * 100))
    );
    const hostCpuPercent =
      loadAvg1m > 0 ? Math.min(100, Math.max(1, Math.round((loadAvg1m / cpuCores) * 100))) : processCpuPercent;

    const mem = process.memoryUsage();
    const sysTotalBytes = os.totalmem();
    const sysFreeBytes = os.freemem();
    const lambdaMemMb = Number(process.env.AWS_LAMBDA_FUNCTION_MEMORY_SIZE || 0);
    const ramLimitBytes =
      isServerless && lambdaMemMb > 0 ? lambdaMemMb * 1024 * 1024 : sysTotalBytes;
    const ramUsedBytes = isServerless ? mem.rss : Math.max(0, sysTotalBytes - sysFreeBytes);
    const ramPercent =
      ramLimitBytes > 0
        ? Math.min(100, Math.max(1, Math.round((ramUsedBytes / ramLimitBytes) * 100)))
        : 0;

    return NextResponse.json({
      success: true,
      checkedAt: new Date().toISOString(),
      database: {
        pingMs: dbPingMs,
        usedBytes,
        dataBytes,
        indexBytes,
        storageBytes,
        quotaBytes,
        quotaMb,
        usagePercent: dbUsagePercent,
        totalDocuments: Number(dbStats?.objects || messagesCount + logsCount),
        messagesCount,
        logsCount,
        messagesBytes,
        logsBytes,
        trafficBytes24h,
      },
      runtime: {
        isServerless,
        runtimeLabel,
        region,
        nodeVersion: process.version,
        platform: os.platform(),
        uptimeSeconds: Math.floor(process.uptime()),
        cpuCores,
        loadAvg1m,
        cpuPercent: hostCpuPercent,
        ramUsedBytes,
        ramLimitBytes,
        ramPercent,
        heapUsedBytes: mem.heapUsed,
        heapTotalBytes: mem.heapTotal,
        rssBytes: mem.rss,
      },
      network: {
        dbPingMs,
        externalPingMs,
        externalStatus,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: 'Gagal memuat status sistem', details: err.message },
      { status: 500 }
    );
  }
}
