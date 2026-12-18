import { NextRequest, NextResponse } from 'next/server';
import {
  DomainItem,
  getAllDomainDetails,
  addDomainToDb,
  toggleDomainVip,
  removeDomainFromDb,
  normalizeDomain,
} from '@/lib/domains';
import { verifyAdminRequest } from '@/lib/auth';
import { connectToDatabase } from '@/lib/mongodb';
import { BotLog } from '@/lib/models/BotLog';
import { Message } from '@/lib/models/Message';

export const dynamic = 'force-dynamic';

async function enrichDomainsWithStats(domains: DomainItem[]) {
  if (!domains || domains.length === 0) return [];

  const botMap = new Map<string, { requests24h: number; emailsIn24h: number; lastSeenAt?: Date }>();
  const msgMap = new Map<string, { activeMessages: number; activeMailboxes: number; lastMessageAt?: Date }>();

  try {
    await connectToDatabase();
    const [botAgg, msgAgg] = await Promise.all([
      BotLog.aggregate([
        { $match: { email: { $regex: '@' }, status: { $in: ['success', 'waiting'] } } },
        {
          $project: {
            domain: { $toLower: { $arrayElemAt: [{ $split: ['$email', '@'] }, 1] } },
            isEmailIn: { $eq: ['$action', 'email_in'] },
            createdAt: 1,
          },
        },
        {
          $group: {
            _id: '$domain',
            requests24h: { $sum: { $cond: ['$isEmailIn', 0, 1] } },
            emailsIn24h: { $sum: { $cond: ['$isEmailIn', 1, 0] } },
            lastSeenAt: { $max: '$createdAt' },
          },
        },
      ]),
      Message.aggregate([
        { $match: { recipient: { $regex: '@' } } },
        {
          $project: {
            domain: { $toLower: { $arrayElemAt: [{ $split: ['$recipient', '@'] }, 1] } },
            recipient: 1,
            createdAt: 1,
          },
        },
        {
          $group: {
            _id: '$domain',
            activeMessages: { $sum: 1 },
            uniqueRecipients: { $addToSet: '$recipient' },
            lastMessageAt: { $max: '$createdAt' },
          },
        },
        {
          $project: {
            activeMessages: 1,
            activeMailboxes: { $size: '$uniqueRecipients' },
            lastMessageAt: 1,
          },
        },
      ]),
    ]);

    for (const row of botAgg) {
      const key = normalizeDomain(String(row._id || ''));
      if (key) {
        botMap.set(key, {
          requests24h: Number(row.requests24h || 0),
          emailsIn24h: Number(row.emailsIn24h || 0),
          lastSeenAt: row.lastSeenAt ? new Date(row.lastSeenAt) : undefined,
        });
      }
    }

    for (const row of msgAgg) {
      const key = normalizeDomain(String(row._id || ''));
      if (key) {
        msgMap.set(key, {
          activeMessages: Number(row.activeMessages || 0),
          activeMailboxes: Number(row.activeMailboxes || 0),
          lastMessageAt: row.lastMessageAt ? new Date(row.lastMessageAt) : undefined,
        });
      }
    }
  } catch (err) {
    console.error('Error aggregating domain usage stats:', err);
  }

  return domains.map((d) => {
    const key = normalizeDomain(d.domain);
    const bot = botMap.get(key);
    const msg = msgMap.get(key);
    const requests24h = bot?.requests24h || 0;
    const emailsIn24h = bot?.emailsIn24h || 0;
    const activeMessages = msg?.activeMessages || 0;
    const activeMailboxes = msg?.activeMailboxes || 0;
    const totalRequests = Math.max(Number(d.totalRequests || 0), requests24h);
    const totalEmailsReceived = Math.max(Number(d.totalEmailsReceived || 0), emailsIn24h, activeMessages);

    const candidates = [d.lastUsedAt, bot?.lastSeenAt, msg?.lastMessageAt]
      .filter(Boolean)
      .map((dt) => new Date(dt as Date).getTime())
      .filter((ts) => !Number.isNaN(ts));
    const latestTs = candidates.length > 0 ? Math.max(...candidates) : null;

    return {
      ...d,
      requests24h,
      emailsIn24h,
      activeMessages,
      activeMailboxes,
      totalRequests,
      totalEmailsReceived,
      lastUsedAt: latestTs ? new Date(latestTs).toISOString() : null,
    };
  });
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

    const domains = await getAllDomainDetails();
    const enrichedDomains = await enrichDomainsWithStats(domains);
    return NextResponse.json({
      success: true,
      domains: enrichedDomains,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: 'Gagal mengambil daftar domain', details: err.message },
      { status: 500 }
    );
  }
}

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
    const { domain, isVip } = body;

    if (!domain) {
      return NextResponse.json(
        { error: 'Parameter "domain" wajib diisi' },
        { status: 400 }
      );
    }

    const result = await addDomainToDb(domain, Boolean(isVip));
    const enrichedDomains = await enrichDomainsWithStats(result.domains);
    return NextResponse.json({ ...result, domains: enrichedDomains });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Gagal menambahkan domain' },
      { status: 400 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: 'Unauthorized: Akses ditolak. Anda wajib login sebagai admin.' },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { domain, isVip } = body;

    if (!domain) {
      return NextResponse.json(
        { error: 'Parameter "domain" wajib diisi' },
        { status: 400 }
      );
    }

    const result = await toggleDomainVip(domain, isVip);
    const enrichedDomains = await enrichDomainsWithStats(result.domains);
    return NextResponse.json({ ...result, domains: enrichedDomains });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Gagal mengubah status VIP domain' },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: 'Unauthorized: Akses ditolak. Anda wajib login sebagai admin.' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    let domain = searchParams.get('domain');

    if (!domain) {
      const body = await req.json().catch(() => ({}));
      domain = body.domain;
    }

    if (!domain) {
      return NextResponse.json(
        { error: 'Parameter "domain" wajib diisi' },
        { status: 400 }
      );
    }

    const result = await removeDomainFromDb(domain);
    const enrichedDomains = await enrichDomainsWithStats(result.domains);
    return NextResponse.json({ ...result, domains: enrichedDomains });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Gagal menghapus domain' },
      { status: 400 }
    );
  }
}
