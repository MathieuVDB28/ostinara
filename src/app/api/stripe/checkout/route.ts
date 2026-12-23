import { getLocale } from "next-intl/server";
import { tErr } from "@/i18n/server";
import { NextRequest, NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { getStripeServer } from '@/lib/stripe/server';
import { getPlanFromPriceId, getPriceIdFromEnv, BillingInterval } from '@/lib/stripe/config';
import { UserPlan } from '@/types';
import { countUsage } from '@/lib/usage-server';
import { toUsageFeature } from '@/lib/usage-features';

export async function POST(req: NextRequest) {
  try {
    const stripe = getStripeServer();
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: await tErr("notAuthenticated") }, { status: 401 });
    }

    const { plan, interval, source: rawSource } = await req.json() as {
      plan: UserPlan;
      interval: BillingInterval;
      source?: string;
    };
    const source = toUsageFeature(rawSource);

    if (!plan || !interval) {
      return NextResponse.json({ error: await tErr("planIntervalRequired") }, { status: 400 });
    }

    const priceId = getPriceIdFromEnv(plan, interval);

    if (!priceId) {
      return NextResponse.json({ error: await tErr("priceMissing") }, { status: 400 });
    }

    // Récupérer ou créer le customer Stripe
    // Le plan est sur profiles (public), le client Stripe sur profile_private
    const [{ data: publicProfile }, { data: privateProfile }] = await Promise.all([
      supabase.from('profiles').select('plan').eq('id', user.id).single(),
      supabase
        .from('profile_private')
        .select('stripe_customer_id')
        .eq('user_id', user.id)
        .maybeSingle(),
    ]);
    const profile = {
      plan: publicProfile?.plan,
      stripe_customer_id: privateProfile?.stripe_customer_id,
    };

    // Sur la place d'un autre : un abonnement ecraserait ce plan, et la fin de
    // cet abonnement retirerait la place sans le dire.
    const { count: heldSeats } = await supabase
      .from('band_plan_seats')
      .select('id', { count: 'exact', head: true })
      .eq('member_id', user.id)
      .eq('status', 'active');
    if (heldSeats) {
      return NextResponse.json({ error: await tErr("seatLeaveFirst") }, { status: 409 });
    }

    let customerId = profile?.stripe_customer_id;

    if (!customerId) {
      // Créer un nouveau customer Stripe
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: {
          supabase_user_id: user.id,
        },
      });
      customerId = customer.id;

      // Sauvegarder le customer ID dans Supabase. Colonne verrouillee pour
      // les utilisateurs (cf. migration 20261104) : on passe par le service role.
      const supabaseAdmin = createAdminClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      );
      await supabaseAdmin
        .from('profile_private')
        .upsert({ user_id: user.id, stripe_customer_id: customerId }, { onConflict: 'user_id' });
    }

    // Stripe fait foi, pas la base : si un webhook s'est perdu, la base ne sait
    // rien de l'abonnement en cours, et un nouveau paiement ferait deux
    // abonnements debites chaque mois. Si Stripe ne repond pas, on ne vend rien.
    const { data: subscriptions } = await stripe.subscriptions.list({
      customer: customerId,
      status: 'all',
      limit: 20,
    });
    const current = subscriptions.find((subscription) =>
      ['active', 'trialing', 'past_due', 'unpaid', 'paused'].includes(subscription.status)
    );

    if (current) {
      if (current.status !== 'active' && current.status !== 'trialing') {
        return NextResponse.json({ error: await tErr("subscriptionPastDue") }, { status: 409 });
      }

      const item = current.items.data[0];
      const currentPlan = getPlanFromPriceId(item.price.id);

      // Deja sur ce plan et ce rythme : rien a changer. /pricing propose tous
      // les plans a tout le monde, et remplacer le prix ferait passer un ancien
      // abonne Band de 19 a 24 EUR sans qu'il l'ait demande.
      const sameInterval = item.price.recurring?.interval === (interval === 'yearly' ? 'year' : 'month');
      if (plan === currentPlan && sameInterval) {
        return NextResponse.json({ error: await tErr("alreadyOnPlan") }, { status: 409 });
      }

      // Changer de plan avec prorata
      const planOrder: Record<UserPlan, number> = { free: 0, pro: 1, band: 2 };
      const isDowngrade = planOrder[plan] < planOrder[currentPlan];

      await stripe.subscriptions.update(current.id, {
        items: [{ id: item.id, price: priceId }],
        proration_behavior: isDowngrade ? 'always_invoice' : 'create_prorations',
      });

      if (!isDowngrade) countUsage('subscribed', source);
      return NextResponse.json({
        success: true,
        message: await tErr("subscriptionUpdated"),
        action: 'updated',
      });
    }

    // Une page de paiement restee ouverte dans un autre onglet ne doit pas
    // pouvoir creer un second abonnement.
    const { data: openSessions } = await stripe.checkout.sessions.list({
      customer: customerId,
      status: 'open',
      limit: 10,
    });
    await Promise.all(openSessions.map((session) => stripe.checkout.sessions.expire(session.id)));

    // Un plan offert court encore et couvre le plan choisi : le premier paiement
    // attend la fin de l'offre. Stripe exige au moins 48 h.
    const { data: grant } = await supabase
      .from('plan_grants')
      .select('plan, ends_at')
      .is('ended_at', null)
      .gt('ends_at', new Date(Date.now() + 49 * 60 * 60 * 1000).toISOString())
      .order('ends_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const covered = grant && (grant.plan === 'band' || grant.plan === plan);
    const trialEnd = covered ? Math.floor(new Date(grant.ends_at).getTime() / 1000) : undefined;

    // Créer une session Checkout pour un nouvel abonnement
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${process.env.NEXT_PUBLIC_APP_URL}/account/subscription?success=true`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/pricing?canceled=true`,
      allow_promotion_codes: true,
      // La page de paiement Stripe dans la langue de l'app.
      locale: await getLocale(),
      billing_address_collection: 'auto',
      metadata: {
        supabase_user_id: user.id,
        source,
      },
      subscription_data: {
        ...(trialEnd ? { trial_end: trialEnd } : {}),
        metadata: {
          supabase_user_id: user.id,
        },
      },
    });

    countUsage('checkout', source);
    return NextResponse.json({ url: session.url, action: 'checkout' });
  } catch (error) {
    console.error('Error creating checkout session:', error);
    return NextResponse.json(
      { error: await tErr("checkoutFailed") },
      { status: 500 }
    );
  }
}
