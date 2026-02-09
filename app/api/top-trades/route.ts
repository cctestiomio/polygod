import { NextResponse } from 'next/server';

function extractSlug(input: string) {
  const u = new URL(input);
  const parts = u.pathname.split('/').filter(Boolean);
  const i = parts.findIndex((p) => p === 'event' || p === 'market');
  if (i === -1 || !parts[i + 1]) throw new Error('Could not find /event/{slug} or /market/{slug}');
  return parts[i + 1];
}

async function fetchJson(url: string, revalidateSeconds: number) {
  const res = await fetch(url, { next: { revalidate: revalidateSeconds } });
  if (!res.ok) throw new Error(`Fetch failed: ${res.status} ${res.statusText}`);
  return res.json();
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const inputUrl = searchParams.get('url');
    if (!inputUrl) return NextResponse.json({ error: 'Missing url' }, { status: 400 });

    const slug = extractSlug(inputUrl);

    // Gamma: slug -> market (conditionId)
    const market = await fetchJson(`https://gamma-api.polymarket.com/markets/slug/${encodeURIComponent(slug)}`, 15);
    const conditionId = market.conditionId ?? market.condition_id;
    if (!conditionId) return NextResponse.json({ error: 'No conditionId found for this market' }, { status: 500 });

    // Data API: trades for conditionId (pull >20 so we can rank by notional accurately)
    const trades = await fetchJson(
      `https://data-api.polymarket.com/trades?conditionId=${encodeURIComponent(conditionId)}&limit=250`,
      5
    );

    const rows = (Array.isArray(trades) ? trades : []).map((t: any) => {
      const size = Number(t.size ?? 0);
      const price = Number(t.price ?? 0);
      const notional = size * price;

      const pseudonym = (t.pseudonym as string | undefined) ?? null;
      const profileUrl = pseudonym ? `https://polymarket.com/@${encodeURIComponent(pseudonym)}` : null;

      const outcome = t.outcome ?? null;
      const side = t.side ?? null;
      const betText = Number.isFinite(price) && outcome ? `${Math.round(price * 100)}c on ${outcome}${side ? ` (${side})` : ''}` : '—';

      return {
        proxyWallet: t.proxyWallet,
        pseudonym,
        name: t.name ?? null,
        outcome,
        side,
        price,
        size,
        notional,
        betText,
        profileUrl,
        timestamp: t.timestamp ?? null,
      };
    });

    rows.sort((a: any, b: any) => (b.notional - a.notional));
    const top20 = rows.slice(0, 20);

    // Enrich with net position: Data API positions per user (then filter locally by conditionId)
    const uniqueWallets: string[] = Array.from(new Set(top20.map((t: any) => t.proxyWallet).filter(Boolean)));

    // naive concurrency limit
    const concurrency = 6;
    const positionsByWallet = new Map<string, any>();

    async function fetchPositionForWallet(w: string) {
      try {
        const posArr = await fetchJson(
          `https://data-api.polymarket.com/positions?user=${encodeURIComponent(w)}`,
          10
        );
        const arr = Array.isArray(posArr) ? posArr : [];
        const match = arr.find((p: any) => (p.conditionId ?? p.condition_id) === conditionId);
        positionsByWallet.set(w, match ?? null);
      } catch {
        positionsByWallet.set(w, null);
      }
    }

    for (let i = 0; i < uniqueWallets.length; i += concurrency) {
      const batch = uniqueWallets.slice(i, i + concurrency);
      await Promise.all(batch.map(fetchPositionForWallet));
    }

    const enriched = top20.map((t: any) => {
      const pos = positionsByWallet.get(t.proxyWallet);
      const netPosition = Number(pos?.size ?? 0);
      return { ...t, netPosition };
    });

    return NextResponse.json({ slug, conditionId, top20: enriched });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'Unknown error' }, { status: 500 });
  }
}
