import { NextRequest, NextResponse } from 'next/server';
import { headers } from 'next/headers';
import Stripe from 'stripe';
import { getStripeServer } from '@/lib/stripe/server';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { syncSubscription } from '@/lib/plan-sync';
import { countUsage } from '@/lib/usage-server';
import { toUsageFeature } from '@/lib/usage-features';

// Lazy initialization for supabase admin client
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let supabaseAdminInstance: SupabaseClient<any, any, any> | null = null;

function getSupabaseAdmin() {
  if (!supabaseAdminInstance) {
    supabaseAdminInstance = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
  }
  return supabaseAdminInstance;
}

/**
 * Le compte d'un client Stripe. Le lien vit dans profile_private (lisible
 * par son seul proprietaire) : on le lit avec le service role.
 */
async function findProfileByCustomer(customerId: string): Promise<{ id: string } | null> {
  const { data } = await getSupabaseAdmin()
    .from('profile_private')
    .select('user_id')
    .eq('stripe_customer_id', customerId)
    .maybeSingle();
  return data ? { id: data.user_id as string } : null;
}

export async function POST(req: NextRequest) {
  const body = await req.text();
  const headersList = await headers();
  const signature = headersList.get('stripe-signature');

  if (!signature) {
    console.error('[Stripe Webhook] No signature found');
    return NextResponse.json({ error: 'No signature' }, { status: 400 });
  }

  let event: Stripe.Event;
  const stripe = getStripeServer();

  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'Unknown error';
    console.error('[Stripe Webhook] Signature verification failed:', errorMessage);
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  console.log(`[Stripe Webhook] Received event: ${event.type}`);

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.mode === 'subscription') {
          await syncCustomer(session.customer, session.metadata?.supabase_user_id);
          countUsage('subscribed', toUsageFeature(session.metadata?.source));
        }
        break;
      }

      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        await syncCustomer(subscription.customer, subscription.metadata?.supabase_user_id);
        break;
      }

      case 'invoice.payment_succeeded':
      case 'invoice.payment_failed':
        await syncCustomer((event.data.object as Stripe.Invoice).customer);
        break;

      default:
        console.log(`[Stripe Webhook] Unhandled event type: ${event.type}`);
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('[Stripe Webhook] Handler error:', error);
    return NextResponse.json({ error: 'Webhook handler failed' }, { status: 500 });
  }
}

/**
 * Tous les evenements menent au meme geste : relire l'abonnement du client et
 * recopier son etat. Une erreur remonte, pour que Stripe renvoie l'evenement.
 */
async function syncCustomer(
  customer: string | { id: string } | null,
  metadataUserId?: string
): Promise<void> {
  const customerId = typeof customer === 'string' ? customer : customer?.id;
  if (!customerId) return;

  const userId = metadataUserId ?? (await findProfileByCustomer(customerId))?.id;
  if (!userId) {
    console.error('[Stripe Webhook] Could not find user for customer');
    return;
  }

  // Un compte supprime entre-temps : son abonnement s'arrete, rien a ecrire.
  const { data: profile, error } = await getSupabaseAdmin()
    .from('profiles')
    .select('id')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!profile) return;

  await syncSubscription(userId, customerId);
  console.log(`[Stripe Webhook] Subscription synced for user ${userId}`);
}
